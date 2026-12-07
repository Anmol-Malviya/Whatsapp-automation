import mongoose, { Schema, Document } from 'mongoose';
import { DEFAULT_SYSTEM_PROMPT } from '@adhritverse/shared';

export interface IAISettings extends Document {
  tenantId: string;
  groqModel: string;
  temperature: number;
  maxTokens: number;
  systemPrompt: string;
  responseLanguage: string;
  responseTone: string;
  maxMessageLength: number;
  contextWindowSize: number;
  ragEnabled: boolean;
  ragTopK: number;
  ragSimilarityThreshold: number;
  globalAutomationEnabled: boolean;
  fallbackResponse: string;
  updatedAt: Date;
}

const AISettingsSchema = new Schema<IAISettings>(
  {
    tenantId: { type: String, required: true, unique: true, default: 'adhritverse-default' },
    groqModel: { type: String, default: 'openai/gpt-oss-120b' },
    temperature: { type: Number, default: 0.3 },
    maxTokens: { type: Number, default: 1024 },
    systemPrompt: { type: String, default: DEFAULT_SYSTEM_PROMPT },
    responseLanguage: { type: String, default: 'hinglish_english' },
    responseTone: { type: String, default: 'professional_friendly' },
    maxMessageLength: { type: Number, default: 1500 },
    contextWindowSize: { type: Number, default: 10 },
    ragEnabled: { type: Boolean, default: true },
    ragTopK: { type: Number, default: 5 },
    ragSimilarityThreshold: { type: Number, default: 0.45 },
    globalAutomationEnabled: { type: Boolean, default: true },
    fallbackResponse: {
      type: String,
      default:
        'Thank you for reaching out to Adhritverse Technologies. Our team will review your query and get back to you shortly.',
    },
  },
  { timestamps: true }
);

export interface IAIUsageLog extends Document {
  tenantId: string;
  conversationId?: string;
  modelName: string;
  inputTokens: number;
  outputTokens: number;
  latencyMs: number;
  success: boolean;
  error?: string;
  createdAt: Date;
}

const AIUsageLogSchema = new Schema<IAIUsageLog>(
  {
    tenantId: { type: String, required: true, default: 'adhritverse-default', index: true },
    conversationId: { type: String, index: true },
    modelName: { type: String, required: true },
    inputTokens: { type: Number, default: 0 },
    outputTokens: { type: Number, default: 0 },
    latencyMs: { type: Number, default: 0 },
    success: { type: Boolean, default: true },
    error: { type: String },
  },
  { timestamps: { createdAt: true, updatedAt: false } }
);

export interface ICustomerMemory extends Document {
  tenantId: string;
  conversationId: string;
  summary: string;
  preferences: Record<string, unknown>;
  discussedServices: string[];
  requirements: string;
  budget?: string;
  updatedAt: Date;
}

const CustomerMemorySchema = new Schema<ICustomerMemory>(
  {
    tenantId: { type: String, required: true, default: 'adhritverse-default' },
    conversationId: { type: String, required: true, unique: true },
    summary: { type: String, default: '' },
    preferences: { type: Schema.Types.Mixed, default: {} },
    discussedServices: { type: [String], default: [] },
    requirements: { type: String, default: '' },
    budget: { type: String },
  },
  { timestamps: true }
);

export const AISettingsModel = mongoose.model<IAISettings>(
  'AISettings',
  AISettingsSchema,
  'ai_settings'
);
export const AIUsageLogModel = mongoose.model<IAIUsageLog>(
  'AIUsageLog',
  AIUsageLogSchema,
  'ai_usage_logs'
);
export const CustomerMemoryModel = mongoose.model<ICustomerMemory>(
  'CustomerMemory',
  CustomerMemorySchema,
  'customer_memories'
);
