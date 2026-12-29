import React, {
  createContext,
  useContext,
  useReducer,
  useEffect,
  useRef,
  type ReactNode,
} from 'react';
import {
  DEFAULT_BUSINESS_LOGO_URL,
  type Lead,
  type Appointment,
  type Deal,
  type Call,
  type Conversation,
  type Campaign,
  type Automation,
  type CostEntry,
  type BusinessSettings,
  type ActivityEvent,
  type PipelineStage,
  type Invoice,
} from '../types';

import { api, ApiError, getAuthToken, removeAuthToken } from '../api/client';
import { normalizeExplicitLeadStatus, resolveLeadStatus } from '../utils/leadStatus';
import { doesAppointmentBelongToLead, doesDealBelongToLead } from '../utils/entityMatching';
import {
  computeNextLeadPipelineState,
  getEffectiveAppointmentStatus,
} from '../utils/appointmentLifecycle';

function applyLeadLifecycleStatuses(
  leads: Lead[],
  appointments: Appointment[],
  deals: Deal[],
  options?: { forceFromEntities?: boolean; isTargetLead?: (lead: Lead) => boolean },
): Lead[] {
  const nowMs = Date.now();
  return leads.map(lead => {
    if (options?.isTargetLead && !options.isTargetLead(lead)) return lead;
    const nextStatus = resolveLeadStatus(lead, appointments, deals, {
      nowMs,
      forceFromEntities: options?.forceFromEntities,
    });
    return lead.status === nextStatus ? lead : { ...lead, status: nextStatus };
  });
}

// ─── State shape ───
export interface CRMState {
  isAuthenticated: boolean;
  isLoading: boolean;
  brandingLoaded: boolean;
  playDashboardEntrance: boolean;
  error?: string | null;
  leads: Lead[];
  appointments: Appointment[];
  deals: Deal[];
  invoices: Invoice[];
  calls: Call[];
  conversations: Conversation[];
  campaigns: Campaign[];
  automations: Automation[];
  costs: CostEntry[];
  activities: ActivityEvent[];
  // start with an empty settings object – it will be filled by the API
  settings: BusinessSettings;
}

// ─── Actions ───
export type CRMAction =
  | { type: 'SET_LOADING'; isLoading: boolean }
  | { type: 'SET_INITIAL_DATA'; payload: Partial<CRMState> }
  | { type: 'SET_BRANDING'; businessName: string; logoUrl?: string | null }
  | { type: 'SET_BRANDING_LOADED' }
  | { type: 'LOGIN_SUCCESS'; payload?: Partial<CRMState>; fromLogin?: boolean }
  | { type: 'FINISH_DASHBOARD_ENTRANCE' }
  | { type: 'LOGIN_FAILURE'; error: string }
  | { type: 'LOGIN'; pin: string }
  | { type: 'LOGOUT' }
  | { type: 'ADD_LEAD'; lead: Lead }
  | { type: 'UPDATE_LEAD'; lead: Lead }
  | { type: 'DELETE_LEAD'; id: string }
  | { type: 'UPDATE_LEAD_STAGE'; id: string; stage: PipelineStage }
  | { type: 'ADD_APPOINTMENT'; appointment: Appointment }
  | { type: 'UPDATE_APPOINTMENT'; appointment: Appointment }
  | { type: 'ADD_DEAL'; deal: Deal }
  | { type: 'UPDATE_DEAL'; deal: Deal }
  | { type: 'DELETE_DEAL'; id: string }
  | { type: 'SET_INVOICES'; invoices: Invoice[] }
  | { type: 'UPSERT_INVOICE'; invoice: Invoice }
  | { type: 'REMOVE_INVOICE'; id: string }
  | { type: 'SYNC_LEAD_LIFECYCLES' }
  | { type: 'SET_SYNC_ERROR'; error: string | null }
  | { type: 'UPDATE_SETTINGS'; settings: Partial<BusinessSettings> }
  | { type: 'CHANGE_PIN'; newPin: string };

const defaultSettings: BusinessSettings = {
  businessName: 'Olioceta CRM',
  logoUrl: DEFAULT_BUSINESS_LOGO_URL,
  industry: '',
  phone: '',
  address: '',
  timezone: 'UTC',
  currency: 'USD',
  pin: '',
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

const initialState: CRMState = {
  isAuthenticated: Boolean(getAuthToken()),
  isLoading: true,
  brandingLoaded: false,
  playDashboardEntrance: false,
  error: null,
  leads: [],
  appointments: [],
  deals: [],
  invoices: [],
  calls: [],
  conversations: [],
  campaigns: [],
  automations: [],
  costs: [],
  activities: [],
  settings: defaultSettings,
};

function crmReducer(state: CRMState, action: CRMAction): CRMState {
  switch (action.type) {
    case 'SET_LOADING':
      return { ...state, isLoading: action.isLoading };

    case 'SET_INITIAL_DATA': {
      const nextAppointments = action.payload.appointments ?? state.appointments;
      const nextDeals = action.payload.deals ?? state.deals;
      const baseLeads = action.payload.leads ?? state.leads;
      const nextLeads = applyLeadLifecycleStatuses(baseLeads, nextAppointments, nextDeals);
      return {
        ...state,
        ...action.payload,
        leads: nextLeads,
        isLoading: false,
      };
    }

    case 'SET_BRANDING':
      return {
        ...state,
        brandingLoaded: true,
        settings: {
          ...state.settings,
          businessName: action.businessName,
          logoUrl:
            action.logoUrl === undefined || action.logoUrl === null
              ? DEFAULT_BUSINESS_LOGO_URL
              : action.logoUrl || undefined,
        },
      };

    case 'SET_BRANDING_LOADED':
      return { ...state, brandingLoaded: true };

    case 'LOGIN_SUCCESS':
      return {
        ...state,
        isAuthenticated: true,
        playDashboardEntrance: action.fromLogin ? true : state.playDashboardEntrance,
        error: null,
        ...(action.payload || {}),
      };

    case 'FINISH_DASHBOARD_ENTRANCE':
      return { ...state, playDashboardEntrance: false };

    case 'LOGIN_FAILURE':
      return { ...state, isAuthenticated: false, playDashboardEntrance: false, error: action.error };

    case 'LOGIN':
      return { ...state, error: null };

    case 'LOGOUT':
      removeAuthToken();
      return { ...state, isAuthenticated: false, playDashboardEntrance: false, invoices: [] };

    case 'ADD_LEAD': {
      const normalizedLead: Lead = {
        ...action.lead,
        status: normalizeExplicitLeadStatus(action.lead.status, action.lead.dateReceived),
      };
      return { ...state, leads: [normalizedLead, ...state.leads] };
    }

    case 'UPDATE_LEAD':
      return {
        ...state,
        leads: state.leads.map(l => (l.id === action.lead.id ? action.lead : l)),
      };

    case 'DELETE_LEAD':
      return {
        ...state,
        leads: state.leads.filter(l => l.id !== action.id),
      };

    case 'UPDATE_LEAD_STAGE':
      return {
        ...state,
        leads: state.leads.map(l =>
          l.id === action.id
            ? {
                ...l,
                pipelineStage: action.stage,
                stageHistory: [...(l.stageHistory || [l.pipelineStage]), action.stage],
                lastActivity: new Date().toISOString(),
              }
            : l,
        ),
      };

    case 'ADD_APPOINTMENT': {
      const nowMs = Date.now();
      const nowIso = new Date(nowMs).toISOString();
      const effectiveStatus = getEffectiveAppointmentStatus(action.appointment, nowMs);
      const aptWithTimestamps: Appointment = {
        ...action.appointment,
        status: effectiveStatus,
        createdAt: action.appointment.createdAt || nowIso,
        updatedAt: nowIso,
      };
      const nextAppointments = [aptWithTimestamps, ...state.appointments];
      const initialAction =
        aptWithTimestamps.status === 'cancelled'
          ? 'cancelled'
          : aptWithTimestamps.status === 'no_show'
          ? 'no_show'
          : aptWithTimestamps.status === 'completed'
          ? 'completed'
          : 'booked';
      const initialDesc =
        initialAction === 'cancelled'
          ? `Appointment cancelled: ${aptWithTimestamps.type} (was ${aptWithTimestamps.date} at ${aptWithTimestamps.time})`
          : initialAction === 'no_show'
          ? `Appointment marked no-show: ${aptWithTimestamps.type} (${aptWithTimestamps.date} at ${aptWithTimestamps.time})`
          : initialAction === 'completed'
          ? `Appointment completed: ${aptWithTimestamps.type} (${aptWithTimestamps.date} at ${aptWithTimestamps.time})`
          : aptWithTimestamps.status === 'in_progress'
          ? `Appointment in progress: ${aptWithTimestamps.type} (${aptWithTimestamps.date} at ${aptWithTimestamps.time})`
          : `Appointment scheduled: ${aptWithTimestamps.type} on ${aptWithTimestamps.date} at ${aptWithTimestamps.time}`;

      const optimisticAct: ActivityEvent = {
        id: `act-opt-${nowMs}`,
        leadId: aptWithTimestamps.leadId || aptWithTimestamps.id,
        type: 'appointment',
        description: initialDesc,
        date: nowIso,
        metadata: {
          appointmentId: aptWithTimestamps.id,
          action: initialAction,
          status: aptWithTimestamps.status,
          date: aptWithTimestamps.date,
          time: aptWithTimestamps.time,
          customerName: aptWithTimestamps.customerName,
          customerPhone: aptWithTimestamps.customerPhone,
        },
      };
      const nextActivities = [optimisticAct, ...state.activities];

      const nextLeads = applyLeadLifecycleStatuses(state.leads, nextAppointments, state.deals, {
        isTargetLead: (l) => doesAppointmentBelongToLead(aptWithTimestamps, l),
        forceFromEntities: true,
      }).map(l => {
        if (!doesAppointmentBelongToLead(aptWithTimestamps, l)) return l;
        const nextPipeline = computeNextLeadPipelineState(l, nextAppointments, {
          activities: nextActivities,
          justUpdatedApt: aptWithTimestamps,
          isRescheduled: false,
        });
        return {
          ...l,
          pipelineStage: nextPipeline.pipelineStage,
          stageHistory: nextPipeline.stageHistory,
          nextAction: nextPipeline.nextAction,
          lastActivity: nowIso,
        };
      });
      return {
        ...state,
        appointments: nextAppointments,
        leads: nextLeads,
        activities: nextActivities,
      };
    }

    case 'UPDATE_APPOINTMENT': {
      const nowMs = Date.now();
      const nowIso = new Date(nowMs).toISOString();
      const prevApt = state.appointments.find(a => a.id === action.appointment.id);
      const prevEffectiveStatus = prevApt
        ? getEffectiveAppointmentStatus(prevApt, nowMs)
        : undefined;
      const nextEffectiveStatus = getEffectiveAppointmentStatus(action.appointment, nowMs);

      const isCancelled = nextEffectiveStatus === 'cancelled' && prevEffectiveStatus !== 'cancelled';
      const isCompleted = nextEffectiveStatus === 'completed' && prevEffectiveStatus !== 'completed';
      const isNoShow = nextEffectiveStatus === 'no_show' && prevEffectiveStatus !== 'no_show';
      const isReactivated = Boolean(
        prevApt &&
        (prevEffectiveStatus === 'cancelled' || prevEffectiveStatus === 'no_show') &&
        (nextEffectiveStatus === 'upcoming' || nextEffectiveStatus === 'in_progress'),
      );
      const dateOrTimeChanged = Boolean(
        prevApt && (prevApt.date !== action.appointment.date || prevApt.time !== action.appointment.time),
      );
      const isRescheduled =
        (nextEffectiveStatus === 'upcoming' || nextEffectiveStatus === 'in_progress') &&
        !isCancelled &&
        !isCompleted &&
        !isNoShow &&
        (dateOrTimeChanged || isReactivated);

      const updatedApt: Appointment = {
        ...action.appointment,
        status: nextEffectiveStatus,
        updatedAt: nowIso,
      };
      const nextAppointments = state.appointments.map(a =>
        a.id === action.appointment.id ? updatedApt : a,
      );

      let nextActivities = state.activities;
      if (isCancelled || isNoShow || isCompleted || isRescheduled) {
        const actionKind = isCancelled
          ? 'cancelled'
          : isNoShow
          ? 'no_show'
          : isCompleted
          ? 'completed'
          : 'rescheduled';
        const desc =
          actionKind === 'cancelled'
            ? `Appointment cancelled: ${updatedApt.type} (was ${updatedApt.date} at ${updatedApt.time})`
            : actionKind === 'no_show'
            ? `Appointment marked no-show: ${updatedApt.type} (${updatedApt.date} at ${updatedApt.time})`
            : actionKind === 'completed'
            ? `Appointment completed: ${updatedApt.type} (${updatedApt.date} at ${updatedApt.time})`
            : `Appointment rescheduled: ${updatedApt.type} moved${prevApt ? ` from ${prevApt.date} ${prevApt.time}` : ''} to ${updatedApt.date} at ${updatedApt.time}`;

        const optimisticAct: ActivityEvent = {
          id: `act-opt-${Date.now()}`,
          leadId: updatedApt.leadId || updatedApt.id,
          type: 'appointment',
          description: desc,
          date: nowIso,
          metadata: {
            appointmentId: updatedApt.id,
            action: actionKind,
            status: updatedApt.status,
            date: updatedApt.date,
            time: updatedApt.time,
            previousDate: prevApt?.date,
            previousTime: prevApt?.time,
            customerName: updatedApt.customerName,
            customerPhone: updatedApt.customerPhone,
          },
        };
        nextActivities = [optimisticAct, ...state.activities];
      }

      const nextLeads = applyLeadLifecycleStatuses(state.leads, nextAppointments, state.deals, {
        isTargetLead: (l) => doesAppointmentBelongToLead(updatedApt, l),
        forceFromEntities: true,
      }).map(l => {
        if (!doesAppointmentBelongToLead(updatedApt, l)) return l;
        const nextPipeline = computeNextLeadPipelineState(l, nextAppointments, {
          activities: nextActivities,
          justUpdatedApt: updatedApt,
          isRescheduled,
        });
        return {
          ...l,
          pipelineStage: nextPipeline.pipelineStage,
          stageHistory: nextPipeline.stageHistory,
          nextAction: nextPipeline.nextAction,
          lastActivity: nowIso,
        };
      });
      return {
        ...state,
        appointments: nextAppointments,
        leads: nextLeads,
        activities: nextActivities,
      };
    }

    case 'ADD_DEAL': {
      const nextDeals = [action.deal, ...state.deals];
      const nextLeads = applyLeadLifecycleStatuses(state.leads, state.appointments, nextDeals, {
        isTargetLead: (l) => doesDealBelongToLead(action.deal, l, state.appointments),
        forceFromEntities: true,
      }).map(l => {
        if (!doesDealBelongToLead(action.deal, l, state.appointments) || action.deal.status !== 'won') return l;
        const history = l.stageHistory || [l.pipelineStage];
        const newHistory = history.includes('deal_won') ? history : [...history, 'deal_won' as const];
        return { ...l, pipelineStage: 'deal_won' as const, stageHistory: newHistory };
      });
      return { ...state, deals: nextDeals, leads: nextLeads };
    }

    case 'UPDATE_DEAL': {
      const nextDeals = state.deals.map(d => (d.id === action.deal.id ? action.deal : d));
      const nextLeads = applyLeadLifecycleStatuses(state.leads, state.appointments, nextDeals, {
        isTargetLead: (l) => doesDealBelongToLead(action.deal, l, state.appointments),
        forceFromEntities: true,
      }).map(l => {
        if (!doesDealBelongToLead(action.deal, l, state.appointments)) return l;
        const history = l.stageHistory || [l.pipelineStage];
        if (action.deal.status === 'won') {
          const newHistory = history.includes('deal_won') ? history : [...history, 'deal_won' as const];
          return { ...l, pipelineStage: 'deal_won' as const, stageHistory: newHistory };
        }
        if (l.pipelineStage === 'deal_won') {
          const prevStage = history.filter(s => s !== 'deal_won').slice(-1)[0] || 'meeting_booked';
          return { ...l, pipelineStage: prevStage as PipelineStage };
        }
        return l;
      });
      return { ...state, deals: nextDeals, leads: nextLeads };
    }

    case 'DELETE_DEAL': {
      const deleted = state.deals.find(d => d.id === action.id);
      const nextDeals = state.deals.filter(d => d.id !== action.id);
      const nextLeads = deleted
        ? applyLeadLifecycleStatuses(state.leads, state.appointments, nextDeals, {
            isTargetLead: (l) => doesDealBelongToLead(deleted, l, state.appointments),
            forceFromEntities: true,
          })
        : state.leads;
      return {
        ...state,
        deals: nextDeals,
        leads: nextLeads,
      };
    }

    case 'SET_INVOICES':
      return { ...state, invoices: action.invoices };

    case 'UPSERT_INVOICE': {
      const exists = state.invoices.some(inv => inv.id === action.invoice.id);
      const nextInvoices = exists
        ? state.invoices.map(inv => (inv.id === action.invoice.id ? action.invoice : inv))
        : [action.invoice, ...state.invoices];
      return { ...state, invoices: nextInvoices };
    }

    case 'REMOVE_INVOICE':
      return {
        ...state,
        invoices: state.invoices.filter(inv => inv.id !== action.id),
      };

    case 'SYNC_LEAD_LIFECYCLES':
      return {
        ...state,
        leads: applyLeadLifecycleStatuses(state.leads, state.appointments, state.deals),
      };

    case 'SET_SYNC_ERROR':
      return { ...state, error: action.error };

    case 'UPDATE_SETTINGS': {
      const updatedSettings = { ...state.settings, ...action.settings };
      return { ...state, settings: updatedSettings };
    }

    case 'CHANGE_PIN': {
      const updatedSettings = { ...state.settings, pin: action.newPin };
      return { ...state, settings: updatedSettings };
    }

    default:
      return state;
  }
}

// ------------------------------------------------------------------
// Context creation
// ------------------------------------------------------------------
export interface LoginResult {
  ok: boolean;
  error?: string;
  locked?: boolean;
  remainingSeconds?: number;
  attemptsRemaining?: number;
  maxAttempts?: number;
}

const CRMContext = createContext<{
  state: CRMState;
  dispatch: React.Dispatch<CRMAction>;
  refreshData: () => Promise<void>;
  syncIfIdle: () => void;
  loginWithBackend: (pin: string) => Promise<LoginResult>;
} | null>(null);

export function CRMProvider({ children }: { children: ReactNode }) {
  const [state, rawDispatch] = useReducer(crmReducer, initialState);
  const pendingMutationsRef = useRef(0);
  const lastSyncAtRef = useRef(0);
  const isAuthenticatedRef = useRef(false);
  isAuthenticatedRef.current = state.isAuthenticated;

  // ----------------------------------------------------------------
  // Load all remote data from backend
  // ----------------------------------------------------------------
  const loadRemoteData = async () => {
    try {
      rawDispatch({ type: 'SET_LOADING', isLoading: true });
      const [
        leads,
        appointments,
        deals,
        invoices,
        calls,
        conversations,
        automations,
        campaigns,
        costs,
        activities,
        settings,
      ] = await Promise.all([
        api.getLeads().catch(() => []),
        api.getAppointments().catch(() => []),
        api.getDeals().catch(() => []),
        api.getInvoices().catch(() => []),
        api.getCalls().catch(() => []),
        api.getConversations().catch(() => []),
        api.getAutomations().catch(() => []),
        api.getCampaigns().catch(() => []),
        api.getCosts().catch(() => []),
        api.getActivities().catch(() => []),
        api.getSettings().catch(() => defaultSettings),
      ]);

      rawDispatch({
        type: 'SET_INITIAL_DATA',
        payload: {
          leads,
          appointments,
          deals,
          invoices,
          calls,
          conversations,
          automations,
          campaigns,
          costs,
          activities,
          settings,
        },
      });
    } catch (err) {
      console.warn('Backend unavailable, using initial data:', err);
      rawDispatch({ type: 'SET_LOADING', isLoading: false });
    }
  };

  // Silent background sync (only updates slices that succeed, never sets isLoading, skips while mutations are in-flight)
  const silentSync = async () => {
    if (!isAuthenticatedRef.current || pendingMutationsRef.current > 0) return;
    lastSyncAtRef.current = Date.now();
    try {
      const results = await Promise.allSettled([
        api.getLeads(),
        api.getAppointments(),
        api.getDeals(),
        api.getInvoices(),
        api.getCalls(),
        api.getConversations(),
        api.getAutomations(),
        api.getActivities(),
      ]);

      if (pendingMutationsRef.current > 0) return;

      const payload: Partial<CRMState> = {};
      if (results[0].status === 'fulfilled') payload.leads = results[0].value;
      if (results[1].status === 'fulfilled') payload.appointments = results[1].value;
      if (results[2].status === 'fulfilled') payload.deals = results[2].value;
      if (results[3].status === 'fulfilled') payload.invoices = results[3].value;
      if (results[4].status === 'fulfilled') payload.calls = results[4].value;
      if (results[5].status === 'fulfilled') payload.conversations = results[5].value;
      if (results[6].status === 'fulfilled') payload.automations = results[6].value;
      if (results[7].status === 'fulfilled') payload.activities = results[7].value;

      if (Object.keys(payload).length > 0) {
        rawDispatch({ type: 'SET_INITIAL_DATA', payload });
      }
    } catch {
      // ignore transient background poll failure
    }
  };

  const syncIfIdle = () => {
    if (!isAuthenticatedRef.current || pendingMutationsRef.current > 0 || state.isLoading) return;
    if (Date.now() - lastSyncAtRef.current < 1500) return;
    void silentSync();
  };

  // ----------------------------------------------------------------
  // Mount: fetch branding & verify session
  // ----------------------------------------------------------------
  useEffect(() => {
    // 1. Public branding
    api
      .getBranding()
      .then((b) => {
        rawDispatch({
          type: 'SET_BRANDING',
          businessName: b.businessName || defaultSettings.businessName,
          logoUrl: b.logoUrl,
        });
      })
      .catch(() => {
        rawDispatch({ type: 'SET_BRANDING_LOADED' });
      });

    // 2. Auth check
    const token = getAuthToken();
    if (token) {
      api
        .checkAuth()
        .then(() => {
          rawDispatch({ type: 'LOGIN_SUCCESS' });
          loadRemoteData();
        })
        .catch(() => {
          removeAuthToken();
          rawDispatch({ type: 'LOGOUT' });
          rawDispatch({ type: 'SET_LOADING', isLoading: false });
        });
    } else {
      rawDispatch({ type: 'SET_LOADING', isLoading: false });
    }
  }, []);

  // Periodic background sync for live header notifications when authenticated
  useEffect(() => {
    if (!state.isAuthenticated) return;

    const handleSyncIfVisible = () => {
      if (document.visibilityState === 'visible') {
        void silentSync();
      }
    };

    const intervalId = window.setInterval(handleSyncIfVisible, 30_000);
    const lifecycleIntervalId = window.setInterval(() => {
      rawDispatch({ type: 'SYNC_LEAD_LIFECYCLES' });
    }, 60_000);
    window.addEventListener('focus', handleSyncIfVisible);
    document.addEventListener('visibilitychange', handleSyncIfVisible);

    return () => {
      window.clearInterval(intervalId);
      window.clearInterval(lifecycleIntervalId);
      window.removeEventListener('focus', handleSyncIfVisible);
      document.removeEventListener('visibilitychange', handleSyncIfVisible);
    };
  }, [state.isAuthenticated]);

  // ----------------------------------------------------------------
  // Clear dashboard entrance flag once the ~3.5s choreography finishes
  // ----------------------------------------------------------------
  useEffect(() => {
    if (!state.playDashboardEntrance) return;
    const timer = window.setTimeout(() => {
      rawDispatch({ type: 'FINISH_DASHBOARD_ENTRANCE' });
    }, 3500);
    return () => window.clearTimeout(timer);
  }, [state.playDashboardEntrance]);

  // ----------------------------------------------------------------
  // Helper: login via backend
  // ----------------------------------------------------------------
  const loginWithBackend = async (pin: string): Promise<LoginResult> => {
    try {
      const res = await api.login(pin);
      if (res.success) {
        rawDispatch({ type: 'LOGIN_SUCCESS', fromLogin: true });
        await loadRemoteData();
        return { ok: true };
      }
      return { ok: false, error: 'Incorrect PIN. Please try again.' };
    } catch (err) {
      if (err instanceof ApiError) {
        const data = err.data || {};
        return {
          ok: false,
          error: err.message,
          locked: Boolean(data.locked || err.status === 429),
          remainingSeconds: typeof data.remainingSeconds === 'number' ? data.remainingSeconds : undefined,
          attemptsRemaining: typeof data.attemptsRemaining === 'number' ? data.attemptsRemaining : undefined,
          maxAttempts: typeof data.maxAttempts === 'number' ? data.maxAttempts : undefined,
        };
      }
      return {
        ok: false,
        error: err instanceof Error ? err.message : 'Unable to sign in. Please try again.',
      };
    }
  };

  const trackMutation = <T,>(
    promise: Promise<T>,
    onSuccess: (result: T) => void | Promise<unknown>,
    errorLabel: string,
    rollbackSlices?: Array<'leads' | 'appointments' | 'deals'>,
  ) => {
    pendingMutationsRef.current += 1;
    promise
      .then((result) => onSuccess(result))
      .catch(async (err) => {
        console.error(`${errorLabel}:`, err);
        const msg = err instanceof Error && err.message ? err.message : errorLabel;
        rawDispatch({ type: 'SET_SYNC_ERROR', error: `${errorLabel}: ${msg}` });
        if (rollbackSlices && rollbackSlices.length > 0) {
          try {
            const payload: Partial<CRMState> = {};
            await Promise.all([
              rollbackSlices.includes('leads') ? api.getLeads().then(v => { payload.leads = v; }) : Promise.resolve(),
              rollbackSlices.includes('appointments') ? api.getAppointments().then(v => { payload.appointments = v; }) : Promise.resolve(),
              rollbackSlices.includes('deals') ? api.getDeals().then(v => { payload.deals = v; }) : Promise.resolve(),
            ]);
            if (Object.keys(payload).length > 0) {
              rawDispatch({ type: 'SET_INITIAL_DATA', payload });
            }
          } catch {
            // ignore secondary rollback fetch error
          }
        }
      })
      .finally(() => {
        pendingMutationsRef.current = Math.max(0, pendingMutationsRef.current - 1);
      });
  };

  // ----------------------------------------------------------------
  // Dispatch wrapper – syncs optimistic UI with backend
  // ----------------------------------------------------------------
  const dispatch: React.Dispatch<CRMAction> = (action) => {
    rawDispatch(action);
    switch (action.type) {
      case 'LOGIN':
        loginWithBackend(action.pin);
        break;
      case 'LOGOUT':
        api.logout().catch(() => {});
        break;
      case 'ADD_LEAD':
        trackMutation(
          api.createLead(action.lead),
          () => {
            Promise.all([api.getLeads(), api.getActivities()]).then(([leads, activities]) => {
              rawDispatch({ type: 'SET_INITIAL_DATA', payload: { leads, activities } });
            });
          },
          'Failed to save lead',
          ['leads'],
        );
        break;
      case 'UPDATE_LEAD':
        trackMutation(
          api.updateLead(action.lead.id, action.lead),
          () => {},
          'Failed to update lead',
          ['leads'],
        );
        break;
      case 'DELETE_LEAD':
        trackMutation(
          api.deleteLead(action.id),
          () => {},
          'Failed to delete lead',
          ['leads'],
        );
        break;
      case 'UPDATE_LEAD_STAGE':
        trackMutation(
          api.updateLeadStage(action.id, action.stage),
          () => {
            Promise.all([api.getDeals(), api.getActivities()]).then(([deals, activities]) => {
              rawDispatch({ type: 'SET_INITIAL_DATA', payload: { deals, activities } });
            });
          },
          'Failed to update stage',
          ['leads', 'deals'],
        );
        break;
      case 'ADD_APPOINTMENT':
        trackMutation(
          api.createAppointment(action.appointment),
          (savedApt) =>
            Promise.all([
              api.getAppointments(),
              api.getLeads(),
              api.getActivities(),
            ]).then(([appointments, leads, activities]) => {
              const hasSaved = appointments.some(a => a.id === savedApt.id);
              const nextAppointments = hasSaved ? appointments : [savedApt, ...appointments];
              rawDispatch({
                type: 'SET_INITIAL_DATA',
                payload: { appointments: nextAppointments, leads, activities },
              });
            }),
          'Failed to save appointment',
          ['appointments', 'leads'],
        );
        break;
      case 'UPDATE_APPOINTMENT':
        trackMutation(
          api.updateAppointment(action.appointment.id, action.appointment),
          (savedApt) =>
            Promise.all([
              api.getAppointments(),
              api.getLeads(),
              api.getDeals(),
              api.getActivities(),
            ]).then(([appointments, leads, deals, activities]) => {
              const nextAppointments = appointments.some(a => a.id === savedApt.id)
                ? appointments.map(a => (a.id === savedApt.id ? savedApt : a))
                : [savedApt, ...appointments];
              rawDispatch({
                type: 'SET_INITIAL_DATA',
                payload: { appointments: nextAppointments, leads, deals, activities },
              });
            }),
          'Failed to update appointment',
          ['appointments', 'leads', 'deals'],
        );
        break;
      case 'ADD_DEAL':
        trackMutation(
          api.createDeal(action.deal),
          (savedDeal) => {
            Promise.all([
              api.getDeals(),
              api.getLeads(),
              api.getActivities(),
            ]).then(([deals, leads, activities]) => {
              const hasSaved = deals.some(d => d.id === savedDeal.id);
              const nextDeals = hasSaved ? deals : [savedDeal, ...deals];
              rawDispatch({
                type: 'SET_INITIAL_DATA',
                payload: { deals: nextDeals, leads, activities },
              });
            });
          },
          'Failed to save deal',
          ['deals', 'leads'],
        );
        break;
      case 'UPDATE_DEAL':
        trackMutation(
          api.updateDeal(action.deal.id, action.deal),
          () => {
            Promise.all([
              api.getDeals(),
              api.getLeads(),
              api.getActivities(),
            ]).then(([deals, leads, activities]) => {
              rawDispatch({
                type: 'SET_INITIAL_DATA',
                payload: { deals, leads, activities },
              });
            });
          },
          'Failed to update deal',
          ['deals', 'leads'],
        );
        break;
      case 'DELETE_DEAL':
        trackMutation(
          api.deleteDeal(action.id),
          () => {
            Promise.all([api.getDeals(), api.getLeads(), api.getActivities()]).then(
              ([deals, leads, activities]) => {
                rawDispatch({
                  type: 'SET_INITIAL_DATA',
                  payload: { deals, leads, activities },
                });
              },
            );
          },
          'Failed to delete deal',
          ['deals', 'leads'],
        );
        break;
      case 'UPDATE_SETTINGS':
        api
          .updateSettings(action.settings)
          .catch((err) =>
            console.error('Failed to sync settings:', err),
          );
        break;
      // CHANGE_PIN is handled locally in Settings.tsx, no API call needed here
    }
  };

  // ----------------------------------------------------------------
  // Provider render
  // ----------------------------------------------------------------
  return (
    <CRMContext.Provider
      value={{
        state,
        dispatch,
        refreshData: loadRemoteData,
        syncIfIdle,
        loginWithBackend,
      }}
    >
      {children}
    </CRMContext.Provider>
  );
}

// ----------------------------------------------------------------
// Hook
// ----------------------------------------------------------------
export function useCRM() {
  const ctx = useContext(CRMContext);
  if (!ctx) throw new Error('useCRM must be used within CRMProvider');
  return ctx;
}
