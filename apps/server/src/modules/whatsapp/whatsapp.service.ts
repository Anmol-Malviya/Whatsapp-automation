import fs from 'fs';
import path from 'path';
import makeWASocket, {
  DisconnectReason,
  fetchLatestBaileysVersion,
  makeCacheableSignalKeyStore,
  useMultiFileAuthState,
  WASocket,
  WAMessage,
} from '@whiskeysockets/baileys';
import QRCode from 'qrcode';
import { Server as SocketIOServer } from 'socket.io';
import { WhatsAppConnectionState } from '@adhritverse/types';
import { env } from '../../config/env';
import { logger } from '../../config/logger';
import { WhatsAppConnectionLogModel, WhatsAppSessionModel } from './whatsapp.model';

export type IncomingMessageHandler = (msg: WAMessage) => Promise<void>;

const MAX_RECONNECT_ATTEMPTS = 5;
const DEFAULT_SESSION_ID = 'adhritverse-primary';

class WhatsAppService {
  private socket: WASocket | null = null;
  private io: SocketIOServer | null = null;
  private state: WhatsAppConnectionState = WhatsAppConnectionState.DISCONNECTED;
  private currentQr: string | null = null;
  private qrExpiresAt: number | null = null;
  private reconnectAttempts = 0;
  private reconnectTimer: NodeJS.Timeout | null = null;
  private isInitializing = false;
  private incomingHandler: IncomingMessageHandler | null = null;

  public setSocketIO(io: SocketIOServer): void {
    this.io = io;
  }

  public setIncomingMessageHandler(handler: IncomingMessageHandler): void {
    this.incomingHandler = handler;
  }

  public getState() {
    return {
      state: this.state,
      qrCode: this.currentQr,
      qrExpiresAt: this.qrExpiresAt,
      reconnectAttempts: this.reconnectAttempts,
    };
  }

  private async transitionState(
    toState: WhatsAppConnectionState,
    reason?: string,
    extra?: Partial<{ phoneNumber: string; displayName: string; lastError: string }>
  ): Promise<void> {
    const fromState = this.state;
    this.state = toState;

    await WhatsAppSessionModel.findOneAndUpdate(
      { sessionId: DEFAULT_SESSION_ID },
      {
        $set: {
          state: toState,
          reconnectAttempts: this.reconnectAttempts,
          ...(toState === WhatsAppConnectionState.CONNECTED ? { lastConnectedAt: new Date() } : {}),
          ...extra,
        },
      },
      { upsert: true, new: true }
    );

    if (fromState !== toState) {
      await WhatsAppConnectionLogModel.create({
        sessionId: DEFAULT_SESSION_ID,
        fromState,
        toState,
        reason,
      });
    }

    this.io?.emit('whatsapp:state', {
      state: toState,
      qrCode: this.currentQr,
      qrExpiresAt: this.qrExpiresAt,
      reason,
      ...extra,
    });
  }

  public async connect(): Promise<void> {
    if (this.isInitializing || this.state === WhatsAppConnectionState.CONNECTED) {
      return;
    }

    this.isInitializing = true;
    if (this.reconnectTimer) {
      clearTimeout(this.reconnectTimer);
      this.reconnectTimer = null;
    }

    try {
      await this.transitionState(WhatsAppConnectionState.INITIALIZING, 'Admin initiated connection');

      const sessionDir = path.resolve(env.WHATSAPP_SESSION_PATH, DEFAULT_SESSION_ID);
      fs.mkdirSync(sessionDir, { recursive: true });

      const { state: authState, saveCreds } = await useMultiFileAuthState(sessionDir);
      const { version } = await fetchLatestBaileysVersion();

      const sock = makeWASocket({
        version,
        auth: {
          creds: authState.creds,
          keys: makeCacheableSignalKeyStore(authState.keys, logger as any),
        },
        logger: logger.child({ module: 'baileys' }) as any,
        printQRInTerminal: false,
        browser: ['Adhritverse AI', 'Chrome', '3.0.0'],
        syncFullHistory: false,
      });

      this.socket = sock;

      sock.ev.on('creds.update', saveCreds);

      sock.ev.on('connection.update', async (update) => {
        const { connection, lastDisconnect, qr } = update;

        if (qr) {
          this.currentQr = await QRCode.toDataURL(qr);
          this.qrExpiresAt = Date.now() + 45_000;
          await this.transitionState(WhatsAppConnectionState.WAITING_FOR_QR, 'QR code generated');
        }

        if (connection === 'connecting') {
          await this.transitionState(WhatsAppConnectionState.CONNECTING, 'Connecting to WhatsApp');
        }

        if (connection === 'open') {
          this.currentQr = null;
          this.qrExpiresAt = null;
          this.reconnectAttempts = 0;
          const phoneNumber = sock.user?.id?.split(':')[0] || sock.user?.id;
          const displayName = sock.user?.name || 'Adhritverse WhatsApp';
          await this.transitionState(WhatsAppConnectionState.CONNECTED, 'Connected', {
            phoneNumber,
            displayName,
            lastError: undefined,
          });
          logger.info({ phoneNumber }, 'WhatsApp connected');
        }

        if (connection === 'close') {
          const statusCode = (lastDisconnect?.error as any)?.output?.statusCode;
          const isLoggedOut = statusCode === DisconnectReason.loggedOut;
          const errorMsg = lastDisconnect?.error?.message || 'Connection closed';

          this.currentQr = null;
          this.qrExpiresAt = null;

          if (isLoggedOut) {
            this.socket = null;
            await this.transitionState(WhatsAppConnectionState.LOGGED_OUT, 'Logged out from device', {
              lastError: errorMsg,
            });
            fs.rmSync(sessionDir, { recursive: true, force: true });
          } else if (this.reconnectAttempts < MAX_RECONNECT_ATTEMPTS) {
            this.reconnectAttempts += 1;
            const baseDelay = Math.min(1000 * 2 ** this.reconnectAttempts, 30000);
            const jitter = Math.floor(Math.random() * 1000);
            await this.transitionState(
              WhatsAppConnectionState.RECONNECTING,
              `Reconnecting (attempt ${this.reconnectAttempts}/${MAX_RECONNECT_ATTEMPTS})`,
              { lastError: errorMsg }
            );
            this.reconnectTimer = setTimeout(() => {
              this.isInitializing = false;
              void this.connect();
            }, baseDelay + jitter);
          } else {
            await this.transitionState(
              WhatsAppConnectionState.CONNECTION_LOST,
              'Max reconnection attempts reached',
              { lastError: errorMsg }
            );
          }
        }
      });

      sock.ev.on('messages.upsert', async ({ messages, type }) => {
        if (type !== 'notify') return;
        for (const msg of messages) {
          if (msg.key.fromMe) continue;
          if (!msg.key.remoteJid || msg.key.remoteJid === 'status@broadcast') continue;

          await WhatsAppSessionModel.updateOne(
            { sessionId: DEFAULT_SESSION_ID },
            { $set: { lastMessageReceivedAt: new Date() } }
          );

          if (this.incomingHandler) {
            try {
              await this.incomingHandler(msg);
            } catch (err) {
              logger.error({ err, messageId: msg.key.id }, 'Error in incoming message handler');
            }
          }
        }
      });
    } catch (err: any) {
      logger.error({ err }, 'Failed to initialize WhatsApp connection');
      await this.transitionState(WhatsAppConnectionState.AUTHENTICATION_FAILED, err.message, {
        lastError: err.message,
      });
    } finally {
      this.isInitializing = false;
    }
  }

  public async disconnect(): Promise<void> {
    if (this.reconnectTimer) {
      clearTimeout(this.reconnectTimer);
      this.reconnectTimer = null;
    }
    if (this.socket) {
      try {
        await this.socket.logout();
      } catch {
        this.socket.end(undefined);
      }
      this.socket = null;
    }
    this.currentQr = null;
    this.qrExpiresAt = null;
    this.reconnectAttempts = 0;
    await this.transitionState(WhatsAppConnectionState.DISCONNECTED, 'Admin disconnected');
  }

  public async sendTextMessage(jid: string, text: string): Promise<string | undefined> {
    if (!this.socket || this.state !== WhatsAppConnectionState.CONNECTED) {
      throw new Error('WhatsApp is not connected');
    }
    const result = await this.socket.sendMessage(jid, { text });
    return result?.key?.id || undefined;
  }
}

export const whatsappService = new WhatsAppService();
