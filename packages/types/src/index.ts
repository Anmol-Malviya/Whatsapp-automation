export enum WhatsAppConnectionState {
  DISCONNECTED = 'DISCONNECTED',
  INITIALIZING = 'INITIALIZING',
  WAITING_FOR_QR = 'WAITING_FOR_QR',
  QR_EXPIRED = 'QR_EXPIRED',
  CONNECTING = 'CONNECTING',
  CONNECTED = 'CONNECTED',
  RECONNECTING = 'RECONNECTING',
  CONNECTION_LOST = 'CONNECTION_LOST',
  LOGGED_OUT = 'LOGGED_OUT',
  AUTHENTICATION_FAILED = 'AUTHENTICATION_FAILED',
}

export enum MessageState {
  RECEIVED = 'RECEIVED',
  QUEUED = 'QUEUED',
  PROCESSING = 'PROCESSING',
  GENERATED = 'GENERATED',
  SENT = 'SENT',
  DELIVERED = 'DELIVERED',
  READ = 'READ',
  FAILED = 'FAILED',
}

export enum MessageDirection {
  INBOUND = 'INBOUND',
  OUTBOUND = 'OUTBOUND',
}

export enum MessageSenderType {
  CUSTOMER = 'CUSTOMER',
  AI = 'AI',
  HUMAN = 'HUMAN',
  SYSTEM = 'SYSTEM',
}

export enum AutomationMode {
  AUTO = 'AUTO',
  REVIEW = 'REVIEW',
  HUMAN = 'HUMAN',
}

export enum IntentCategory {
  GREETING = 'greeting',
  COMPANY_INFO = 'company_information',
  SERVICE_ENQUIRY = 'service_enquiry',
  PRICING_ENQUIRY = 'pricing_enquiry',
  PORTFOLIO_ENQUIRY = 'portfolio_enquiry',
  TECHNICAL_QUESTION = 'technical_question',
  PROJECT_REQUIREMENTS = 'project_requirements',
  QUOTATION_REQUEST = 'quotation_request',
  EXISTING_CUSTOMER_SUPPORT = 'existing_customer_support',
  COMPLAINT = 'complaint',
  HUMAN_ASSISTANCE = 'human_assistance',
  UNRELATED = 'unrelated_enquiry',
}

export enum CustomerStage {
  NEW = 'NEW',
  DISCOVERING = 'DISCOVERING',
  SERVICE_INTERESTED = 'SERVICE_INTERESTED',
  REQUIREMENT_COLLECTION = 'REQUIREMENT_COLLECTION',
  BUDGET_DISCUSSION = 'BUDGET_DISCUSSION',
  QUALIFIED = 'QUALIFIED',
  QUOTATION_REQUESTED = 'QUOTATION_REQUESTED',
  NEGOTIATION = 'NEGOTIATION',
  CONVERTED = 'CONVERTED',
  SUPPORT = 'SUPPORT',
}

export enum LeadStatus {
  NEW = 'NEW',
  CONTACTED = 'CONTACTED',
  QUALIFIED = 'QUALIFIED',
  PROPOSAL_SENT = 'PROPOSAL_SENT',
  NEGOTIATION = 'NEGOTIATION',
  CONVERTED = 'CONVERTED',
  LOST = 'LOST',
}

export enum QuotationStatus {
  DRAFT = 'DRAFT',
  PENDING_REVIEW = 'PENDING_REVIEW',
  APPROVED = 'APPROVED',
  SENT = 'SENT',
  ACCEPTED = 'ACCEPTED',
  REJECTED = 'REJECTED',
  EXPIRED = 'EXPIRED',
}

export enum KnowledgeCategory {
  COMPANY_PROFILE = 'Company Profile',
  ABOUT_ADHRITVERSE = 'About Adhritverse',
  SERVICES = 'Services',
  PRICING = 'Pricing',
  PACKAGES = 'Packages',
  FAQS = 'FAQs',
  PORTFOLIO = 'Portfolio',
  TECHNOLOGIES = 'Technologies',
  POLICIES = 'Policies',
  CONTACT_DETAILS = 'Contact Details',
  DEVELOPMENT_PROCESS = 'Development Process',
  CUSTOM_KNOWLEDGE = 'Custom Knowledge',
}

export enum UserRole {
  ADMIN = 'ADMIN',
  MANAGER = 'MANAGER',
  AGENT = 'AGENT',
}

export interface ApiResponse<T = unknown> {
  success: boolean;
  data?: T;
  error?: {
    code: string;
    message: string;
    details?: unknown;
  };
  meta?: {
    page?: number;
    limit?: number;
    total?: number;
    totalPages?: number;
  };
}

export interface StructuredAIOutput {
  intent: IntentCategory;
  customer_stage: CustomerStage;
  extracted_entities: Record<string, unknown>;
  response: string;
  required_action: string | null;
  lead_update: Record<string, unknown>;
  escalation_required: boolean;
}
