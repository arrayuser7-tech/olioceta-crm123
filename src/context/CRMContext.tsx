import React, {
  createContext,
  useContext,
  useReducer,
  useEffect,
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
} from '../types';

import { api, ApiError, getAuthToken, removeAuthToken } from '../api/client';
import { normalizeExplicitLeadStatus, resolveLeadStatus } from '../utils/leadStatus';

function applyLeadLifecycleStatuses(
  leads: Lead[],
  appointments: Appointment[],
  deals: Deal[],
  options?: { targetLeadId?: string; forceFromEntities?: boolean },
): Lead[] {
  const nowMs = Date.now();
  return leads.map(lead => {
    if (options?.targetLeadId && lead.id !== options.targetLeadId) return lead;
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
  | { type: 'SYNC_LEAD_LIFECYCLES' }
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
      return { ...state, isAuthenticated: false, playDashboardEntrance: false };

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
      const nextAppointments = [action.appointment, ...state.appointments];
      const nextLeads = applyLeadLifecycleStatuses(state.leads, nextAppointments, state.deals, {
        targetLeadId: action.appointment.leadId,
        forceFromEntities: true,
      }).map(l => {
        if (l.id !== action.appointment.leadId) return l;
        const history = l.stageHistory || [l.pipelineStage];
        const newHistory = history.includes('meeting_booked') ? history : [...history, 'meeting_booked' as const];
        const nextStage: PipelineStage = l.pipelineStage === 'deal_won' ? 'deal_won' : 'meeting_booked';
        return {
          ...l,
          pipelineStage: nextStage,
          stageHistory: newHistory,
          nextAction: `${action.appointment.type} on ${action.appointment.date} at ${action.appointment.time}`,
        };
      });
      return { ...state, appointments: nextAppointments, leads: nextLeads };
    }

    case 'UPDATE_APPOINTMENT': {
      const nextAppointments = state.appointments.map(a =>
        a.id === action.appointment.id ? action.appointment : a,
      );
      const nextLeads = applyLeadLifecycleStatuses(state.leads, nextAppointments, state.deals, {
        targetLeadId: action.appointment.leadId,
        forceFromEntities: true,
      }).map(l => {
        if (l.id !== action.appointment.leadId) return l;
        if (action.appointment.status === 'upcoming' && l.pipelineStage !== 'deal_won') {
          const history = l.stageHistory || [l.pipelineStage];
          const newHistory = history.includes('meeting_booked') ? history : [...history, 'meeting_booked' as const];
          return {
            ...l,
            pipelineStage: 'meeting_booked' as const,
            stageHistory: newHistory,
            nextAction: `${action.appointment.type} on ${action.appointment.date} at ${action.appointment.time}`,
          };
        }
        return l;
      });
      return { ...state, appointments: nextAppointments, leads: nextLeads };
    }

    case 'ADD_DEAL': {
      const nextDeals = [action.deal, ...state.deals];
      const nextLeads = applyLeadLifecycleStatuses(state.leads, state.appointments, nextDeals, {
        targetLeadId: action.deal.leadId,
        forceFromEntities: true,
      }).map(l => {
        if (l.id !== action.deal.leadId || action.deal.status !== 'won') return l;
        const history = l.stageHistory || [l.pipelineStage];
        const newHistory = history.includes('deal_won') ? history : [...history, 'deal_won' as const];
        return { ...l, pipelineStage: 'deal_won' as const, stageHistory: newHistory };
      });
      return { ...state, deals: nextDeals, leads: nextLeads };
    }

    case 'UPDATE_DEAL': {
      const nextDeals = state.deals.map(d => (d.id === action.deal.id ? action.deal : d));
      const nextLeads = applyLeadLifecycleStatuses(state.leads, state.appointments, nextDeals, {
        targetLeadId: action.deal.leadId,
        forceFromEntities: true,
      }).map(l => {
        if (l.id !== action.deal.leadId) return l;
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
      const nextLeads = deleted?.leadId
        ? applyLeadLifecycleStatuses(state.leads, state.appointments, nextDeals, {
            targetLeadId: deleted.leadId,
            forceFromEntities: true,
          })
        : state.leads;
      return {
        ...state,
        deals: nextDeals,
        leads: nextLeads,
      };
    }

    case 'SYNC_LEAD_LIFECYCLES':
      return {
        ...state,
        leads: applyLeadLifecycleStatuses(state.leads, state.appointments, state.deals),
      };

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
  loginWithBackend: (pin: string) => Promise<LoginResult>;
} | null>(null);

export function CRMProvider({ children }: { children: ReactNode }) {
  const [state, rawDispatch] = useReducer(crmReducer, initialState);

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
        calls,
        automations,
        campaigns,
        costs,
        activities,
        settings,
      ] = await Promise.all([
        api.getLeads().catch(() => []),
        api.getAppointments().catch(() => []),
        api.getDeals().catch(() => []),
        api.getCalls().catch(() => []),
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
          calls,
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

  // Silent background sync (only updates slices that succeed, never sets isLoading)
  const silentSync = async () => {
    try {
      const results = await Promise.allSettled([
        api.getLeads(),
        api.getAppointments(),
        api.getDeals(),
        api.getCalls(),
        api.getAutomations(),
        api.getActivities(),
      ]);

      const payload: Partial<CRMState> = {};
      if (results[0].status === 'fulfilled') payload.leads = results[0].value;
      if (results[1].status === 'fulfilled') payload.appointments = results[1].value;
      if (results[2].status === 'fulfilled') payload.deals = results[2].value;
      if (results[3].status === 'fulfilled') payload.calls = results[3].value;
      if (results[4].status === 'fulfilled') payload.automations = results[4].value;
      if (results[5].status === 'fulfilled') payload.activities = results[5].value;

      if (Object.keys(payload).length > 0) {
        rawDispatch({ type: 'SET_INITIAL_DATA', payload });
      }
    } catch {
      // ignore transient background poll failure
    }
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
        api.createLead(action.lead).catch((err) =>
          console.error('Failed to sync lead:', err),
        );
        break;
      case 'UPDATE_LEAD':
        api.updateLead(action.lead.id, action.lead).catch((err) =>
          console.error('Failed to sync lead:', err),
        );
        break;
      case 'DELETE_LEAD':
        api.deleteLead(action.id).catch((err) =>
          console.error('Failed to delete lead:', err),
        );
        break;
      case 'UPDATE_LEAD_STAGE':
        api
          .updateLeadStage(action.id, action.stage)
          .then(() => {
            // refresh deals & activities after a stage change
            Promise.all([api.getDeals(), api.getActivities()]).then(
              ([deals, activities]) => {
                rawDispatch({
                  type: 'SET_INITIAL_DATA',
                  payload: { deals, activities },
                });
              },
            );
          })
          .catch((err) =>
            console.error('Failed to sync lead stage:', err),
          );
        break;
      case 'ADD_APPOINTMENT':
        api
          .createAppointment(action.appointment)
          .then(() => {
            Promise.all([
              api.getAppointments(),
              api.getLeads(),
              api.getActivities(),
            ]).then(([appointments, leads, activities]) => {
              rawDispatch({
                type: 'SET_INITIAL_DATA',
                payload: { appointments, leads, activities },
              });
            });
          })
          .catch((err) =>
            console.error('Failed to sync appointment:', err),
          );
        break;
      case 'UPDATE_APPOINTMENT':
        api
          .updateAppointment(action.appointment.id, action.appointment)
          .then(() => {
            Promise.all([
              api.getAppointments(),
              api.getLeads(),
              api.getActivities(),
            ]).then(([appointments, leads, activities]) => {
              rawDispatch({
                type: 'SET_INITIAL_DATA',
                payload: { appointments, leads, activities },
              });
            });
          })
          .catch((err) =>
            console.error('Failed to sync appointment:', err),
          );
        break;
      case 'ADD_DEAL':
        api
          .createDeal(action.deal)
          .then(() => {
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
          })
          .catch((err) =>
            console.error('Failed to sync deal:', err),
          );
        break;
      case 'UPDATE_DEAL':
        api
          .updateDeal(action.deal.id, action.deal)
          .then(() => {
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
          })
          .catch((err) =>
            console.error('Failed to sync deal:', err),
          );
        break;
      case 'DELETE_DEAL':
        api
          .deleteDeal(action.id)
          .then(() => {
            Promise.all([api.getDeals(), api.getLeads(), api.getActivities()]).then(
              ([deals, leads, activities]) => {
                rawDispatch({
                  type: 'SET_INITIAL_DATA',
                  payload: { deals, leads, activities },
                });
              },
            );
          })
          .catch((err) =>
            console.error('Failed to delete deal:', err),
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
