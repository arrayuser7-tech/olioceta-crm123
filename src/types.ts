// ─── Core types for Olioceta CRM ───

export type LeadSource = 'meta_ads' | 'google_ads' | 'website' | 'direct_call' | 'whatsapp' | 'manual' | 'referral';
export type LeadStatus = 'new' | 'contacted' | 'responded' | 'qualified' | 'unqualified' | 'converted' | 'lost';
export type LeadTemperature = 'hot' | 'warm' | 'cold';
export type PipelineStage = 'leads' | 'contacted' | 'responded' | 'follow_up' | 'meeting_booked' | 'deal_won';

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
}

export type AppointmentStatus = 'upcoming' | 'completed' | 'cancelled' | 'no_show';

export interface Appointment {
  id: string;
  leadId: string;
  customerName: string;
  type: string;
  date: string;
  time: string;
  duration: number; // minutes
  assignedTo?: string;
  location: string;
  status: AppointmentStatus;
  notes: string;
  outcome?: string;
  dealId?: string;
  reminders: { date: string; method: string; status: string }[];
}

export type DealStatus = 'pending' | 'won' | 'lost';

export interface Deal {
  id: string;
  leadId: string;
  appointmentId?: string;
  customerName: string;
  contractValue: number;
  cashCollected: number;
  status: DealStatus;
  lossReason?: string;
  aiSummary?: string;
  createdDate: string;
  closedDate?: string;
  followUpDate?: string;
  potentialValue?: number;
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
  date: string;
  duration: number; // seconds
  cost: number;
  outcome: CallOutcome;
  transcript?: string;
  aiSummary?: string;
  customerIntent?: string;
  questionsAndObjections?: string[];
  nextAction?: string;
  linkedAppointmentId?: string;
  linkedDealId?: string;
  recordingUrl?: string;
}

export type MessageChannel = 'whatsapp' | 'sms';

export interface Message {
  id: string;
  leadId: string;
  customerName: string;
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

export interface CostEntry {
  id: string;
  category: string;
  provider: string;
  amount: number;
  currency: string;
  date: string;
  description: string;
}

export interface BusinessSettings {
  businessName: string;
  industry: string;
  phone: string;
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
