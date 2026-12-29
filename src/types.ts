// ─── Core types for Olioceta CRM ───

export type LeadSource = 'meta_ads' | 'google_ads' | 'website' | 'direct_call' | 'whatsapp' | 'manual' | 'referral';
export type LeadStatus = 'new' | 'regular' | 'booked' | 'cancelled' | 'dealed' | 'won' | 'lost';
export type LeadTemperature = 'hot' | 'warm' | 'cold';
export type PipelineStage = 'leads' | 'contacted' | 'responded' | 'follow_up' | 'meeting_booked' | 'deal_won';
export type TimePeriod =
  | 'current_month'
  | 'last_30_days'
  | 'prior_month'
  | 'previous_month'
  | 'last_quarter'
  | 'last_3_months'
  | 'last_6_months'
  | 'year_to_date'
  | 'yearly'
  | 'all';

export interface Lead {
  id: string;
  name: string;
  email: string;
  phone: string;
  source: LeadSource;
  status: LeadStatus;
  temperature: LeadTemperature;
  pipelineStage: PipelineStage;
  stageHistory?: PipelineStage[];
  dateReceived: string;
  lastActivity: string;
  nextAction?: string;
  aiSummary?: string;
  aiQualification?: string;
  customerIntent?: string;
  urgency?: 'high' | 'medium' | 'low';
  notes: string[];
  firstTouchSource: LeadSource;
  lastTouchSource: LeadSource;
  isDeleted?: boolean;
  deletedAt?: string;
}

export type AppointmentStatus = 'upcoming' | 'in_progress' | 'completed' | 'cancelled' | 'no_show';

export interface Appointment {
  id: string;
  leadId: string;
  customerName: string;
  customerPhone?: string;
  customerEmail?: string;
  type: string;
  date: string;
  time: string;
  duration: number; // minutes
  assignedTo?: string;
  assignedTechnician?: string;
  location: string;
  address?: string;
  status: AppointmentStatus;
  notes: string;
  outcome?: string;
  dealId?: string;
  reminders: { date: string; method: string; status: string }[];
  createdAt?: string;
  updatedAt?: string;
  isDeleted?: boolean;
  deletedAt?: string;
}

export type DealStatus = 'pending' | 'won' | 'lost';

export type InvoiceDecision = 'pending' | 'generated' | 'ignored';

export interface Deal {
  id: string;
  leadId: string;
  appointmentId?: string;
  customerName: string;
  customerPhone?: string;
  contractValue: number;
  status: DealStatus;
  lossReason?: string;
  aiSummary?: string;
  createdDate: string;
  closedDate?: string;
  followUpDate?: string;
  potentialValue?: number;
  invoiceDecision?: InvoiceDecision;
  invoiceDecisionAt?: string;
  isDeleted?: boolean;
  deletedAt?: string;
}

export type InvoiceStatus = 'draft' | 'issued' | 'paid' | 'overdue' | 'cancelled';
export type InvoiceBillingType = 'one_time' | 'recurring';
export type InvoiceRecurringInterval = 'weekly' | 'monthly' | 'quarterly' | 'yearly';

export interface InvoiceItem {
  id?: string;
  invoiceId?: string;
  position: number;
  description: string;
  quantity: number;
  unitPrice: number;
  total: number;
  createdAt?: string;
}

export interface InvoiceCustomerSnapshot {
  name: string;
  phone?: string;
  email?: string;
  companyName?: string;
  billingAddress?: string;
}

export interface InvoiceIssuerSnapshot {
  businessName: string;
  logoUrl?: string;
  phone?: string;
  email?: string;
  address?: string;
  taxId?: string;
}

export interface Invoice {
  id: string;
  leadId?: string | null;
  dealId?: string | null;
  replacesInvoiceId?: string | null;
  invoiceNumber?: string | null;
  issueIdempotencyKey?: string | null;
  status: InvoiceStatus;
  currency: string;
  subtotal: number;
  taxRate: number;
  taxAmount: number;
  discountAmount: number;
  totalAmount: number;
  billingType: InvoiceBillingType;
  recurringInterval?: InvoiceRecurringInterval | null;
  issueDate: string;
  dueDate: string;
  paymentTerms?: string | null;
  customerSnapshot: InvoiceCustomerSnapshot;
  issuerSnapshot: InvoiceIssuerSnapshot;
  notes?: string | null;
  cancellationReason?: string | null;
  pdfStoragePath?: string | null;
  issuedAt?: string | null;
  paidAt?: string | null;
  cancelledAt?: string | null;
  createdAt: string;
  updatedAt: string;
  items: InvoiceItem[];
}

export type CallOutcome = 'answered' | 'no_answer' | 'busy' | 'failed' | 'voicemail' | 'rejected' | 'transferred';
export type CallDirection = 'inbound' | 'outbound';

export interface Call {
  id: string;
  leadId: string;
  customerName: string;
  direction: CallDirection;
  aiAgent: string;
  phoneNumber: string;
  provider?: string;
  externalCallId?: string;
  callStatus?: string;
  date: string;
  duration: number; // seconds
  cost: number; // USD
  outcome: CallOutcome;
  transcript?: string;
  aiSummary?: string;
  customerIntent?: string;
  questionsAndObjections?: string[];
  nextAction?: string;
  linkedAppointmentId?: string;
  linkedDealId?: string;
  recordingUrl?: string;
  costBreakdown?: {
    telephony?: number;
    aiVoice?: number;
    llm?: number;
    other?: number;
  };
  tokens?: {
    model?: string;
    promptTokens?: number;
    completionTokens?: number;
  };
}

export type MessageChannel = 'whatsapp' | 'sms';

export interface Message {
  id: string;
  leadId: string;
  customerName: string;
  customerPhone?: string;
  channel: MessageChannel;
  direction: 'inbound' | 'outbound';
  content: string;
  date: string;
  status: 'sent' | 'delivered' | 'read' | 'failed';
}

export interface Conversation {
  id: string;
  leadId: string;
  customerName: string;
  customerPhone?: string;
  channel: MessageChannel;
  messages: Message[];
  lastMessageDate: string;
}

export type CampaignStatus = 'active' | 'paused' | 'completed' | 'draft';

export interface CampaignCustomer {
  id: string;
  name: string;
  phone: string;
  email?: string;
  status: string;
  lastContact?: string;
  outcome?: string;
  notes?: string;
  [key: string]: unknown; // campaign-specific custom fields
}

export interface Campaign {
  id: string;
  name: string;
  status: CampaignStatus;
  startDate: string;
  endDate?: string;
  totalCustomers: number;
  contactedCustomers: number;
  respondedCustomers: number;
  successfulOutcomes: number;
  description: string;
  fields: { key: string; label: string; type: string }[];
  customers: CampaignCustomer[];
  metrics: { label: string; value: string | number }[];
}

export type AutomationStatus = 'active' | 'paused' | 'error';

export interface AutomationExecution {
  id: string;
  date: string;
  status: 'success' | 'failed';
  relatedCustomer?: string;
  message: string;
}

export interface Automation {
  id: string;
  name: string;
  description: string;
  status: AutomationStatus;
  totalExecutions: number;
  successfulExecutions: number;
  failedExecutions: number;
  lastRun?: string;
  recentExecutions: AutomationExecution[];
}

export const COST_CATEGORIES = [
  'Voice & Telephony',
  'AI Voice Agent',
  'LLM APIs',
  'WhatsApp',
  'Automation',
  'Software & Hosting',
] as const;

export type CostCategory = (typeof COST_CATEGORIES)[number];

export function normalizeCostCategory(raw?: string | null): CostCategory | 'Advertising' {
  const val = (raw || '').trim().toLowerCase();
  if (!val) return 'Software & Hosting';
  if (val === 'advertising' || val === 'ads') return 'Advertising';
  if (
    val === 'voice & telephony' ||
    val === 'telephony' ||
    val === 'voice' ||
    val === 'telnyx'
  ) {
    return 'Voice & Telephony';
  }
  if (
    val === 'ai voice agent' ||
    val === 'ai voice' ||
    val === 'ai_voice' ||
    val === 'vapi'
  ) {
    return 'AI Voice Agent';
  }
  if (
    val === 'llm apis' ||
    val === 'llm' ||
    val === 'llm_apis' ||
    val === 'openai' ||
    val === 'gemini' ||
    val === 'groq'
  ) {
    return 'LLM APIs';
  }
  if (
    val === 'whatsapp' ||
    val === 'meta whatsapp' ||
    val === 'meta-whatsapp' ||
    val === 'messaging'
  ) {
    return 'WhatsApp';
  }
  if (val === 'automation' || val === 'make' || val === 'make.com') {
    return 'Automation';
  }
  if (val === 'software & hosting' || val === 'software' || val === 'hosting') {
    return 'Software & Hosting';
  }
  return 'Software & Hosting';
}

export interface CostEntry {
  id: string;
  category: CostCategory | string;
  provider: string;
  amount: number; // USD
  currency: string;
  date: string;
  description: string;
  usageQuantity?: number;
  usageUnit?: string;
  modelName?: string;
  recordType?: 'actual' | 'estimated' | 'illustrative';
  callId?: string;
  externalCallId?: string;
  needsReview?: boolean;
  reviewReason?: string;
  durationSeconds?: number;
  promptTokens?: number;
  completionTokens?: number;
}

export const DEFAULT_BUSINESS_LOGO_URL =
  'https://i.postimg.cc/nhpV9fjg/oliocet-logo-removebg-preview.png';

export interface BusinessBranding {
  businessName: string;
  logoUrl?: string;
}

export interface BusinessSettings {
  businessName: string;
  logoUrl?: string;
  industry: string;
  phone: string;
  email?: string;
  taxId?: string;
  address: string;
  timezone: string;
  currency: string;
  pin: string;
  businessHours: {
    [day: string]: { open: string; close: string; closed: boolean };
  };
  appointmentDuration: number;
  bufferTime: number;
  notifications: {
    newLeads: boolean;
    appointments: boolean;
    deals: boolean;
    failedAutomations: boolean;
    dailySummary: boolean;
  };
}

// Activity timeline event
export interface ActivityEvent {
  id: string;
  leadId: string;
  type: 'call' | 'message' | 'appointment' | 'deal' | 'note' | 'form_submission' | 'status_change';
  description: string;
  date: string;
  metadata?: Record<string, unknown>;
}

// Transactional Outbox Types
export type OutboxStatus = 'pending' | 'processing' | 'delivered' | 'retry_pending' | 'dead_letter';

export interface OutboxEvent {
  id: string;
  eventName: string;
  eventOrigin: 'crm_manual';
  recordType: 'lead' | 'appointment' | 'deal' | 'customer' | 'job';
  recordId: string;
  payload: {
    eventId: string;
    eventName: string;
    eventTimestamp: string;
    eventOrigin: 'crm_manual';
    recordType: string;
    recordId: string;
    attempt?: number;
    idempotencyKey: string;
    completeRecord: Record<string, any>;
    metadata?: Record<string, any>;
  };
  status: OutboxStatus;
  attempts: number;
  maxAttempts: number;
  nextRetryAt?: string | null;
  leaseExpiresAt?: string | null;
  lockedBy?: string | null;
  lastError?: string | null;
  errorType?: string | null;
  deliveredAt?: string | null;
  createdAt: string;
  updatedAt: string;
}

