import mongoose, { Schema, Document } from 'mongoose';
import { WhatsAppConnectionState } from '@adhritverse/types';

export interface IWhatsAppSession extends Document {
  tenantId: string;
  sessionId: string;
  state: WhatsAppConnectionState;
  phoneNumber?: string;
  displayName?: string;
  lastConnectedAt?: Date;
  lastMessageReceivedAt?: Date;
  lastError?: string;
  reconnectAttempts: number;
  createdAt: Date;
  updatedAt: Date;
}

const WhatsAppSessionSchema = new Schema<IWhatsAppSession>(
  {
    tenantId: { type: String, required: true, default: 'adhritverse-default', index: true },
    sessionId: { type: String, required: true, unique: true },
    state: {
      type: String,
      enum: Object.values(WhatsAppConnectionState),
      default: WhatsAppConnectionState.DISCONNECTED,
    },
    phoneNumber: { type: String },
    displayName: { type: String },
    lastConnectedAt: { type: Date },
    lastMessageReceivedAt: { type: Date },
    lastError: { type: String },
    reconnectAttempts: { type: Number, default: 0 },
  },
  { timestamps: true }
);

export interface IWhatsAppConnectionLog extends Document {
  tenantId: string;
  sessionId: string;
  fromState: WhatsAppConnectionState;
  toState: WhatsAppConnectionState;
  reason?: string;
  metadata?: Record<string, unknown>;
  createdAt: Date;
}

const WhatsAppConnectionLogSchema = new Schema<IWhatsAppConnectionLog>(
  {
    tenantId: { type: String, required: true, default: 'adhritverse-default', index: true },
    sessionId: { type: String, required: true, index: true },
    fromState: { type: String, enum: Object.values(WhatsAppConnectionState), required: true },
    toState: { type: String, enum: Object.values(WhatsAppConnectionState), required: true },
    reason: { type: String },
    metadata: { type: Schema.Types.Mixed },
  },
  { timestamps: { createdAt: true, updatedAt: false } }
);

export const WhatsAppSessionModel = mongoose.model<IWhatsAppSession>(
  'WhatsAppSession',
  WhatsAppSessionSchema,
  'whatsapp_sessions'
);

export const WhatsAppConnectionLogModel = mongoose.model<IWhatsAppConnectionLog>(
  'WhatsAppConnectionLog',
  WhatsAppConnectionLogSchema,
  'whatsapp_connection_logs'
);
