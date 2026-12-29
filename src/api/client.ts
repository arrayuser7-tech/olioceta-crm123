import type {
  Lead, Appointment, Deal, Call, Campaign, Automation,
  CostEntry, BusinessSettings, ActivityEvent, PipelineStage,
  Invoice, InvoiceCustomerSnapshot, InvoiceIssuerSnapshot,
  InvoiceBillingType, InvoiceRecurringInterval, InvoiceDecision,
} from '../types';
import {
  generateInvoicePdfBlob,
  type InvoicePdfBrandingFallback,
} from '../utils/invoicePdf';

export interface ApiKeyItem {
  id: string;
  name: string;
  keyPrefix: string;
  scopes: string[];
  isActive: boolean;
  lastUsedAt: string | null;
  createdAt: string;
}

export interface ApiKeyCreatedResponse {
  success: boolean;
  message: string;
  apiKey: ApiKeyItem & { rawKey: string };
}

export interface ApiKeyLogItem {
  id: string;
  apiKeyId?: string;
  endpoint: string;
  method: string;
  statusCode: number;
  action?: string;
  ipAddress?: string;
  payloadSummary?: string;
  createdAt: string;
}

const API_BASE = '/api';

export function getAuthToken(): string | null {
  return localStorage.getItem('crm_token');
}

export function setAuthToken(token: string) {
  localStorage.setItem('crm_token', token);
}

export function removeAuthToken() {
  localStorage.removeItem('crm_token');
}

export class ApiError extends Error {
  status: number;
  data?: Record<string, any>;

  constructor(status: number, message: string, data?: Record<string, any>) {
    super(message);
    this.name = 'ApiError';
    this.status = status;
    this.data = data;
  }
}

export interface LoginStatusResponse {
  locked: boolean;
  remainingSeconds: number;
  remainingMinutes: number;
  lockedUntil?: number;
  attemptsRemaining: number;
  maxAttempts: number;
}

async function request<T>(endpoint: string, options: RequestInit = {}): Promise<T> {
  const token = getAuthToken();
  const headers = new Headers(options.headers || {});

  if (!headers.has('Content-Type') && !(options.body instanceof FormData)) {
    headers.set('Content-Type', 'application/json');
  }

  if (token && !headers.has('Authorization')) {
    headers.set('Authorization', `Bearer ${token}`);
  }

  const res = await fetch(`${API_BASE}${endpoint}`, {
    ...options,
    headers,
  });

  if (!res.ok) {
    let errorMsg = `HTTP Error ${res.status}`;
    let errorJson: Record<string, any> | undefined;
    try {
      errorJson = await res.json();
      errorMsg = errorJson?.message || errorJson?.error || errorMsg;
    } catch {
      // ignore
    }
    throw new ApiError(res.status, errorMsg, errorJson);
  }

  const contentType = res.headers.get('content-type');
  if (contentType && contentType.includes('application/json')) {
    return res.json() as Promise<T>;
  }
  return res.text() as unknown as Promise<T>;
}

export const api = {
  // Public & Auth
  getBranding: () => request<{ businessName: string; logoUrl?: string | null }>('/branding'),
  getLoginStatus: () => request<LoginStatusResponse>('/auth/login-status'),
  login: async (pin: string) => {
    const data = await request<{ success: boolean; token: string; businessName: string; logoUrl?: string }>('/auth/login', {
      method: 'POST',
      body: JSON.stringify({ pin }),
    });
    if (data.token) setAuthToken(data.token);
    return data;
  },
  checkAuth: () => request<{ authenticated: boolean; user: any }>('/auth/check'),
  logout: async () => {
    try {
      await request('/auth/logout', { method: 'POST' });
    } finally {
      removeAuthToken();
    }
  },
  changePin: (currentPin: string, newPin: string) =>
    request<{ success: boolean; message: string }>('/auth/change-pin', {
      method: 'POST',
      body: JSON.stringify({ currentPin, newPin }),
    }),

  // API Keys (Automations)
  getApiKeys: () => request<ApiKeyItem[]>('/api-keys'),
  createApiKey: (name: string, scopes: string[]) =>
    request<ApiKeyCreatedResponse>('/api-keys', {
      method: 'POST',
      body: JSON.stringify({ name, scopes }),
    }),
  toggleApiKey: (id: string, isActive: boolean) =>
    request<{ success: boolean; message: string }>(`/api-keys/${id}/toggle`, {
      method: 'PATCH',
      body: JSON.stringify({ isActive }),
    }),
  deleteApiKey: (id: string) =>
    request<{ success: boolean; message: string }>(`/api-keys/${id}`, {
      method: 'DELETE',
    }),
  getApiKeyLogs: () => request<ApiKeyLogItem[]>('/api-keys/logs'),

  // Leads
  getLeads: (params?: Record<string, string>) => {
    const query = params ? '?' + new URLSearchParams(params).toString() : '';
    return request<Lead[]>(`/leads${query}`);
  },
  createLead: (lead: Partial<Lead>) =>
    request<Lead>('/leads', {
      method: 'POST',
      body: JSON.stringify(lead),
    }),
  updateLead: (id: string, patch: Partial<Lead>) =>
    request<Lead>(`/leads/${id}`, {
      method: 'PATCH',
      body: JSON.stringify(patch),
    }),
  updateLeadStage: (id: string, stage: PipelineStage) =>
    request<{ success: boolean; lead: Lead; activity: ActivityEvent }>(`/leads/${id}/stage`, {
      method: 'POST',
      body: JSON.stringify({ stage }),
    }),
  deleteLead: (id: string) =>
    request<{ success: boolean; message: string }>(`/leads/${id}`, {
      method: 'DELETE',
    }),
  exportLeadsCsv: () => `${API_BASE}/leads/export`,

  // Appointments
  getAppointments: () => request<Appointment[]>('/appointments'),
  createAppointment: (appointment: Partial<Appointment>) =>
    request<Appointment>('/appointments', {
      method: 'POST',
      body: JSON.stringify(appointment),
    }),
  updateAppointment: (id: string, patch: Partial<Appointment>) =>
    request<Appointment>(`/appointments/${id}`, {
      method: 'PATCH',
      body: JSON.stringify(patch),
    }),
  deleteAppointment: (id: string) =>
    request<{ success: boolean; message: string }>(`/appointments/${id}`, {
      method: 'DELETE',
    }),

  // Deals
  getDeals: () => request<Deal[]>('/deals'),
  createDeal: (deal: Partial<Deal>) =>
    request<Deal>('/deals', {
      method: 'POST',
      body: JSON.stringify(deal),
    }),
  updateDeal: (id: string, patch: Partial<Deal>) =>
    request<Deal>(`/deals/${id}`, {
      method: 'PATCH',
      body: JSON.stringify(patch),
    }),
  deleteDeal: (id: string) =>
    request<{ success: boolean; message: string }>(`/deals/${id}`, {
      method: 'DELETE',
    }),
  setDealInvoiceDecision: (id: string, invoiceDecision: InvoiceDecision) =>
    request<Deal>(`/deals/${id}/invoice-decision`, {
      method: 'PATCH',
      body: JSON.stringify({ invoiceDecision }),
    }),

  // Invoices
  getInvoices: (params?: { status?: string; leadId?: string; dealId?: string; search?: string }) => {
    const clean: Record<string, string> = {};
    if (params?.status) clean.status = params.status;
    if (params?.leadId) clean.leadId = params.leadId;
    if (params?.dealId) clean.dealId = params.dealId;
    if (params?.search) clean.search = params.search;
    const query = Object.keys(clean).length > 0 ? '?' + new URLSearchParams(clean).toString() : '';
    return request<Invoice[]>(`/invoices${query}`);
  },
  getInvoice: (id: string) => request<Invoice>(`/invoices/${id}`),
  createInvoiceDraft: (payload: {
    leadId?: string | null;
    dealId?: string | null;
    replacesInvoiceId?: string | null;
    currency?: string;
    taxRate?: number;
    discountAmount?: number;
    billingType?: InvoiceBillingType;
    recurringInterval?: InvoiceRecurringInterval | null;
    issueDate?: string;
    dueDate?: string;
    paymentTerms?: string | null;
    customerSnapshot?: Partial<InvoiceCustomerSnapshot>;
    issuerSnapshot?: Partial<InvoiceIssuerSnapshot>;
    notes?: string | null;
    items?: Array<{ description: string; quantity: number; unitPrice: number }>;
  }) =>
    request<Invoice>('/invoices/draft', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),
  updateInvoiceDraft: (id: string, payload: Record<string, any>) =>
    request<Invoice>(`/invoices/${id}/draft`, {
      method: 'PATCH',
      body: JSON.stringify(payload),
    }),
  deleteInvoiceDraft: (id: string) =>
    request<{ success: boolean; message: string }>(`/invoices/${id}/draft`, {
      method: 'DELETE',
    }),
  issueInvoice: (
    id: string,
    payload: {
      confirmDates: true;
      issueDate: string;
      dueDate: string;
      idempotencyKey: string;
    },
  ) =>
    request<Invoice>(`/invoices/${id}/issue`, {
      method: 'POST',
      body: JSON.stringify(payload),
    }),
  markInvoicePaid: (id: string) =>
    request<Invoice>(`/invoices/${id}/mark-paid`, {
      method: 'POST',
      body: JSON.stringify({ confirmPermanent: true }),
    }),
  cancelInvoice: (id: string, reason?: string) =>
    request<Invoice>(`/invoices/${id}/cancel`, {
      method: 'POST',
      body: JSON.stringify({ reason }),
    }),
  replaceInvoice: (id: string, reason?: string) =>
    request<Invoice>(`/invoices/${id}/replace`, {
      method: 'POST',
      body: JSON.stringify({ reason }),
    }),
  fetchInvoicePdfBlob: async (
    invoice: Invoice,
    fallback?: InvoicePdfBrandingFallback,
    download = false,
  ): Promise<Blob> => {
    if (!invoice.pdfStoragePath) {
      return generateInvoicePdfBlob(invoice, fallback);
    }

    const token = getAuthToken();
    const headers = new Headers();
    if (token) headers.set('Authorization', `Bearer ${token}`);
    const q = download ? '?download=1' : '';
    const res = await fetch(`${API_BASE}/invoices/${invoice.id}/pdf${q}`, { headers });
    if (!res.ok) {
      let errorJson: Record<string, any> | undefined;
      let msg = `Failed to load saved PDF (${res.status})`;
      try {
        errorJson = await res.json();
        msg = errorJson?.message || errorJson?.error || msg;
      } catch {
        // ignore JSON parse errors
      }
      // Only generate in the browser when no saved PDF exists in storage.
      if (res.status === 404 && errorJson?.code === 'PDF_NOT_STORED') {
        return generateInvoicePdfBlob(invoice, fallback);
      }
      throw new ApiError(res.status, msg, errorJson);
    }
    return res.blob();
  },

  // Calls
  getCalls: (params?: Record<string, string>) => {
    const query = params ? '?' + new URLSearchParams(params).toString() : '';
    return request<Call[]>(`/calls${query}`);
  },
  getCall: (id: string) => request<Call>(`/calls/${id}`),
  updateCallOutcome: (id: string, outcome: string) =>
    request<Call>(`/calls/${id}/outcome`, {
      method: 'PATCH',
      body: JSON.stringify({ outcome }),
    }),

  // Automations
  getAutomations: () => request<Automation[]>('/automations'),
  recordAutomationExecution: (id: string, data: { status: 'success' | 'failed'; message: string; relatedCustomer?: string }) =>
    request<{ success: boolean; message: string }>(`/automations/${id}/executions`, {
      method: 'POST',
      body: JSON.stringify(data),
    }),

  // Campaigns
  getCampaigns: () => request<Campaign[]>('/campaigns'),

  // Costs
  getCosts: () => request<CostEntry[]>('/costs'),
  createCost: (cost: Partial<CostEntry>) =>
    request<CostEntry>('/costs', {
      method: 'POST',
      body: JSON.stringify(cost),
    }),

  // Activities
  getActivities: (leadId?: string) => {
    const query = leadId ? `?leadId=${leadId}` : '';
    return request<ActivityEvent[]>(`/activities${query}`);
  },

  // Settings
  getSettings: () => request<BusinessSettings>('/settings'),
  updateSettings: (patch: Partial<BusinessSettings>) =>
    request<BusinessSettings>('/settings', {
      method: 'PATCH',
      body: JSON.stringify(patch),
    }),

  // Conversations & WhatsApp Messages
  getConversations: () => request<any[]>('/conversations'),
  getMessages: (params?: { conversationId?: string; leadId?: string }) => {
    const q = params ? '?' + new URLSearchParams(params as any).toString() : '';
    return request<any[]>(`/messages${q}`);
  },
  ingestMessage: (message: any) =>
    request<{ success: boolean; message: any }>('/messages', {
      method: 'POST',
      body: JSON.stringify(message),
    }),

  // Analytics
  getOverview: () => request<any>('/overview'),
  getAnalytics: () => request<any>('/analytics'),
};
