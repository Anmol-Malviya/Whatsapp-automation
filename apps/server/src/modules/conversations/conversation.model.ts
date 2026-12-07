import mongoose, { Schema, Document } from 'mongoose';
import {
  AutomationMode,
  CustomerStage,
  MessageDirection,
  MessageSenderType,
  MessageState,
} from '@adhritverse/types';

export interface IConversation extends Document {
  tenantId: string;
  customerJid: string;
  customerPhone: string;
  customerName?: string;
  automationMode: AutomationMode;
  customerStage: CustomerStage;
  status: 'OPEN' | 'CLOSED';
  version: number;
  unreadCount: number;
  lastMessagePreview?: string;
  lastMessageAt?: Date;
  assignedTo?: string;
  leadId?: string;
  createdAt: Date;
  updatedAt: Date;
}

const ConversationSchema = new Schema<IConversation>(
  {
    tenantId: { type: String, required: true, default: 'adhritverse-default', index: true },
    customerJid: { type: String, required: true, unique: true },
    customerPhone: { type: String, required: true, index: true },
    customerName: { type: String },
    automationMode: {
      type: String,
      enum: Object.values(AutomationMode),
      default: AutomationMode.AUTO,
    },
    customerStage: {
      type: String,
      enum: Object.values(CustomerStage),
      default: CustomerStage.NEW,
    },
    status: { type: String, enum: ['OPEN', 'CLOSED'], default: 'OPEN' },
    version: { type: Number, default: 1 },
    unreadCount: { type: Number, default: 0 },
    lastMessagePreview: { type: String },
    lastMessageAt: { type: Date, index: true },
    assignedTo: { type: String },
    leadId: { type: String },
  },
  { timestamps: true }
);

export interface IMessage extends Document {
  tenantId: string;
  conversationId: mongoose.Types.ObjectId;
  waMessageId?: string;
  direction: MessageDirection;
  senderType: MessageSenderType;
  messageType: string;
  content: string;
  state: MessageState;
  pendingApproval?: boolean;
  aiMetadata?: {
    intent?: string;
    model?: string;
    latencyMs?: number;
    retrievedSources?: string[];
  };
  error?: string;
  createdAt: Date;
  updatedAt: Date;
}

const MessageSchema = new Schema<IMessage>(
  {
    tenantId: { type: String, required: true, default: 'adhritverse-default', index: true },
    conversationId: { type: Schema.Types.ObjectId, ref: 'Conversation', required: true, index: true },
    waMessageId: { type: String, sparse: true, index: true },
    direction: { type: String, enum: Object.values(MessageDirection), required: true },
    senderType: { type: String, enum: Object.values(MessageSenderType), required: true },
    messageType: { type: String, default: 'text' },
    content: { type: String, required: true },
    state: { type: String, enum: Object.values(MessageState), default: MessageState.RECEIVED },
    pendingApproval: { type: Boolean, default: false },
    aiMetadata: { type: Schema.Types.Mixed },
    error: { type: String },
  },
  { timestamps: true }
);

MessageSchema.index({ conversationId: 1, createdAt: -1 });

export interface IProcessedMessage extends Document {
  waMessageId: string;
  processedAt: Date;
}

const ProcessedMessageSchema = new Schema<IProcessedMessage>({
  waMessageId: { type: String, required: true, unique: true },
  processedAt: { type: Date, default: Date.now, expires: 60 * 60 * 24 * 30 },
});

export const ConversationModel = mongoose.model<IConversation>(
  'Conversation',
  ConversationSchema,
  'conversations'
);
export const MessageModel = mongoose.model<IMessage>('Message', MessageSchema, 'messages');
export const ProcessedMessageModel = mongoose.model<IProcessedMessage>(
  'ProcessedMessage',
  ProcessedMessageSchema,
  'processed_messages'
);
