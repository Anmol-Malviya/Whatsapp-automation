import mongoose, { Schema, Document } from 'mongoose';
import { LeadStatus } from '@adhritverse/types';

export interface ILead extends Document {
  tenantId: string;
  customerName?: string;
  whatsappNumber: string;
  email?: string;
  country?: string;
  requiredService?: string;
  businessType?: string;
  requirements?: string;
  budget?: string;
  timeline?: string;
  referenceLinks: string[];
  leadScore: number;
  leadScoreReason?: string;
  status: LeadStatus;
  conversationId?: string;
  assignedTo?: string;
  createdAt: Date;
  updatedAt: Date;
}

const LeadSchema = new Schema<ILead>(
  {
    tenantId: { type: String, required: true, default: 'adhritverse-default', index: true },
    customerName: { type: String, trim: true },
    whatsappNumber: { type: String, required: true, unique: true, index: true },
    email: { type: String, trim: true, lowercase: true },
    country: { type: String },
    requiredService: { type: String },
    businessType: { type: String },
    requirements: { type: String },
    budget: { type: String },
    timeline: { type: String },
    referenceLinks: { type: [String], default: [] },
    leadScore: { type: Number, default: 0, min: 0, max: 100 },
    leadScoreReason: { type: String },
    status: { type: String, enum: Object.values(LeadStatus), default: LeadStatus.NEW },
    conversationId: { type: String },
    assignedTo: { type: String },
  },
  { timestamps: true }
);

export const LeadModel = mongoose.model<ILead>('Lead', LeadSchema, 'leads');
