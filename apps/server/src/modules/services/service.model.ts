import mongoose, { Schema, Document } from 'mongoose';
import { QuotationStatus } from '@adhritverse/types';

export interface IService extends Document {
  tenantId: string;
  name: string;
  description: string;
  category: string;
  features: string[];
  pricingType: 'FIXED' | 'RANGE' | 'CUSTOM';
  startingPrice?: number;
  minimumPrice?: number;
  maximumPrice?: number;
  currency: string;
  deliveryEstimate?: string;
  isActive: boolean;
  approvalStatus: 'DRAFT' | 'APPROVED' | 'ARCHIVED';
  createdAt: Date;
  updatedAt: Date;
}

const ServiceSchema = new Schema<IService>(
  {
    tenantId: { type: String, required: true, default: 'adhritverse-default', index: true },
    name: { type: String, required: true, trim: true },
    description: { type: String, required: true },
    category: { type: String, required: true, index: true },
    features: { type: [String], default: [] },
    pricingType: { type: String, enum: ['FIXED', 'RANGE', 'CUSTOM'], default: 'RANGE' },
    startingPrice: { type: Number },
    minimumPrice: { type: Number },
    maximumPrice: { type: Number },
    currency: { type: String, default: 'INR' },
    deliveryEstimate: { type: String },
    isActive: { type: Boolean, default: true },
    approvalStatus: { type: String, enum: ['DRAFT', 'APPROVED', 'ARCHIVED'], default: 'APPROVED' },
  },
  { timestamps: true }
);

export interface IQuotation extends Document {
  tenantId: string;
  leadId: string;
  conversationId?: string;
  serviceIds: string[];
  title: string;
  scopeSummary: string;
  estimatedAmount?: number;
  currency: string;
  validUntil?: Date;
  status: QuotationStatus;
  approvedBy?: string;
  approvedAt?: Date;
  sentAt?: Date;
  createdAt: Date;
  updatedAt: Date;
}

const QuotationSchema = new Schema<IQuotation>(
  {
    tenantId: { type: String, required: true, default: 'adhritverse-default', index: true },
    leadId: { type: String, required: true, index: true },
    conversationId: { type: String },
    serviceIds: { type: [String], default: [] },
    title: { type: String, required: true },
    scopeSummary: { type: String, required: true },
    estimatedAmount: { type: Number },
    currency: { type: String, default: 'INR' },
    validUntil: { type: Date },
    status: {
      type: String,
      enum: Object.values(QuotationStatus),
      default: QuotationStatus.DRAFT,
    },
    approvedBy: { type: String },
    approvedAt: { type: Date },
    sentAt: { type: Date },
  },
  { timestamps: true }
);

export const ServiceModel = mongoose.model<IService>('Service', ServiceSchema, 'services');
export const QuotationModel = mongoose.model<IQuotation>(
  'Quotation',
  QuotationSchema,
  'quotations'
);
