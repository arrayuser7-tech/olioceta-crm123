import {
  DEFAULT_BUSINESS_LOGO_URL,
  type Lead, type Appointment, type Deal, type Call, type Conversation, type Campaign,
  type Automation, type CostEntry, type BusinessSettings, type ActivityEvent,
} from '../types';

export const settings: BusinessSettings = {
  businessName: 'Olioceta CRM',
  logoUrl: DEFAULT_BUSINESS_LOGO_URL,
  industry: '',
  phone: '',
  address: '',
  timezone: 'UTC',
  currency: 'USD',
  pin: '123456',
  businessHours: {
    monday: { open: '09:00', close: '17:00', closed: false },
    tuesday: { open: '09:00', close: '17:00', closed: false },
    wednesday: { open: '09:00', close: '17:00', closed: false },
    thursday: { open: '09:00', close: '17:00', closed: false },
    friday: { open: '09:00', close: '17:00', closed: false },
    saturday: { open: '09:00', close: '13:00', closed: true },
    sunday: { open: '09:00', close: '13:00', closed: true },
  },
  appointmentDuration: 30,
  bufferTime: 10,
  notifications: {
    newLeads: true,
    appointments: true,
    deals: true,
    failedAutomations: true,
    dailySummary: false,
  },
};

export const leads: Lead[] = [];
export const appointments: Appointment[] = [];
export const deals: Deal[] = [];
export const calls: Call[] = [];
export const conversations: Conversation[] = [];
export const campaigns: Campaign[] = [];
export const automations: Automation[] = [];
export const costs: CostEntry[] = [];
export const activities: ActivityEvent[] = [];
