import mongoose, { Schema, Document } from 'mongoose';
import { KnowledgeCategory } from '@adhritverse/types';

export interface IKnowledgeDocument extends Document {
  tenantId: string;
  title: string;
  content: string;
  category: KnowledgeCategory;
  sourceName: string;
  fileType: 'text' | 'pdf' | 'docx' | 'md' | 'txt';
  version: number;
  status: 'PENDING' | 'PROCESSING' | 'INDEXED' | 'FAILED';
  sourceType: 'OFFICIAL_WEBSITE' | 'APPROVED_INTERNAL_DOCUMENT' | 'APPROVED_ADMIN_ENTRY' | 'VERIFIED_BUSINESS_RECORD' | 'UNVERIFIED_INFORMATION';
  sourceUrl?: string;
  verificationStatus: 'VERIFIED' | 'NEEDS_VERIFICATION';
  approvalStatus: 'APPROVED' | 'PENDING' | 'REJECTED';
  lastVerifiedAt?: Date;
  chunkCount: number;
  error?: string;
  metadata?: Record<string, unknown>;
  createdAt: Date;
  updatedAt: Date;
}

const KnowledgeDocumentSchema = new Schema<IKnowledgeDocument>(
  {
    tenantId: { type: String, required: true, default: 'adhritverse-default', index: true },
    title: { type: String, required: true, trim: true },
    content: { type: String, required: true },
    category: {
      type: String,
      enum: Object.values(KnowledgeCategory),
      default: KnowledgeCategory.CUSTOM_KNOWLEDGE,
      index: true,
    },
    sourceName: { type: String, default: 'admin-input' },
    fileType: { type: String, enum: ['text', 'pdf', 'docx', 'md', 'txt'], default: 'text' },
    version: { type: Number, default: 1 },
    status: {
      type: String,
      enum: ['PENDING', 'PROCESSING', 'INDEXED', 'FAILED'],
      default: 'PENDING',
    },
    sourceType: {
      type: String,
      enum: [
        'OFFICIAL_WEBSITE',
        'APPROVED_INTERNAL_DOCUMENT',
        'APPROVED_ADMIN_ENTRY',
        'VERIFIED_BUSINESS_RECORD',
        'UNVERIFIED_INFORMATION',
      ],
      default: 'APPROVED_ADMIN_ENTRY',
    },
    sourceUrl: { type: String },
    verificationStatus: {
      type: String,
      enum: ['VERIFIED', 'NEEDS_VERIFICATION'],
      default: 'VERIFIED',
    },
    approvalStatus: {
      type: String,
      enum: ['APPROVED', 'PENDING', 'REJECTED'],
      default: 'APPROVED',
    },
    lastVerifiedAt: { type: Date },
    chunkCount: { type: Number, default: 0 },
    error: { type: String },
    metadata: { type: Schema.Types.Mixed },
  },
  { timestamps: true }
);

export interface IKnowledgeChunk extends Document {
  tenantId: string;
  documentId: mongoose.Types.ObjectId;
  documentVersion: number;
  category: string;
  sourceName: string;
  chunkIndex: number;
  content: string;
  qdrantPointId: string;
  embeddingModel: string;
  createdAt: Date;
}

const KnowledgeChunkSchema = new Schema<IKnowledgeChunk>(
  {
    tenantId: { type: String, required: true, default: 'adhritverse-default', index: true },
    documentId: {
      type: Schema.Types.ObjectId,
      ref: 'KnowledgeDocument',
      required: true,
      index: true,
    },
    documentVersion: { type: Number, required: true },
    category: { type: String, required: true },
    sourceName: { type: String, required: true },
    chunkIndex: { type: Number, required: true },
    content: { type: String, required: true },
    qdrantPointId: { type: String, required: true },
    embeddingModel: { type: String, required: true },
  },
  { timestamps: { createdAt: true, updatedAt: false } }
);

KnowledgeChunkSchema.index({ content: 'text' });

export interface IRetrievalLog extends Document {
  tenantId: string;
  conversationId?: string;
  originalQuery: string;
  rewrittenQuery: string;
  retrievedCount: number;
  topScore: number;
  latencyMs: number;
  sources: string[];
  createdAt: Date;
}

const RetrievalLogSchema = new Schema<IRetrievalLog>(
  {
    tenantId: { type: String, required: true, default: 'adhritverse-default', index: true },
    conversationId: { type: String },
    originalQuery: { type: String, required: true },
    rewrittenQuery: { type: String, required: true },
    retrievedCount: { type: Number, default: 0 },
    topScore: { type: Number, default: 0 },
    latencyMs: { type: Number, default: 0 },
    sources: { type: [String], default: [] },
  },
  { timestamps: { createdAt: true, updatedAt: false } }
);

export const KnowledgeDocumentModel = mongoose.model<IKnowledgeDocument>(
  'KnowledgeDocument',
  KnowledgeDocumentSchema,
  'knowledge_documents'
);
export const KnowledgeChunkModel = mongoose.model<IKnowledgeChunk>(
  'KnowledgeChunk',
  KnowledgeChunkSchema,
  'knowledge_chunks'
);
export const RetrievalLogModel = mongoose.model<IRetrievalLog>(
  'RetrievalLog',
  RetrievalLogSchema,
  'retrieval_logs'
);
