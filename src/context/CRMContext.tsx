import React, { createContext, useContext, useReducer, useEffect, type ReactNode } from 'react';
import type {
  Lead, Appointment, Deal, Call, Conversation, Campaign,
  Automation, CostEntry, BusinessSettings, ActivityEvent, PipelineStage,
} from '../types';
import * as demo from '../data/demo-data';
import { api, getAuthToken, removeAuthToken } from '../api/client';

// ─── State shape ───
export interface CRMState {
  isAuthenticated: boolean;
  isLoading: boolean;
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
  settings: BusinessSettings;
}

// ─── Actions ───
export type CRMAction =
  | { type: 'SET_LOADING'; isLoading: boolean }
  | { type: 'SET_INITIAL_DATA'; payload: Partial<CRMState> }
  | { type: 'SET_BRANDING'; businessName: string; logoUrl?: string | null }
  | { type: 'LOGIN_SUCCESS'; payload?: Partial<CRMState> }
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
  | { type: 'UPDATE_SETTINGS'; settings: Partial<BusinessSettings> }
  | { type: 'CHANGE_PIN'; newPin: string };

const initialState: CRMState = {
  isAuthenticated: Boolean(getAuthToken()),
  isLoading: true,
  error: null,
  leads: demo.leads,
  appointments: demo.appointments,
  deals: demo.deals,
  calls: demo.calls,
  conversations: demo.conversations,
  campaigns: [],
  automations: demo.automations,
  costs: demo.costs,
  activities: demo.activities,
  settings: demo.settings,
};

function crmReducer(state: CRMState, action: CRMAction): CRMState {
  switch (action.type) {
    case 'SET_LOADING':
      return { ...state, isLoading: action.isLoading };

    case 'SET_INITIAL_DATA':
      return {
        ...state,
        ...action.payload,
        isLoading: false,
      };

    case 'SET_BRANDING':
      return {
        ...state,
        settings: {
          ...state.settings,
          businessName: action.businessName,
          logoUrl: action.logoUrl || undefined,
        },
      };

    case 'LOGIN_SUCCESS':
      return {
        ...state,
        isAuthenticated: true,
        error: null,
        ...(action.payload || {}),
      };

    case 'LOGIN_FAILURE':
      return {
        ...state,
        isAuthenticated: false,
        error: action.error,
      };

    case 'LOGIN':
      // Local fallback check only if backend is unreachable and matches custom PIN
      if (state.settings.pin && action.pin === state.settings.pin) {
        return { ...state, isAuthenticated: true, error: null };
      }
      return { ...state, error: 'Invalid PIN' };

    case 'LOGOUT':
      removeAuthToken();
      return { ...state, isAuthenticated: false };

    case 'ADD_LEAD': {
      const stage = action.lead.pipelineStage || 'leads';
      const history = action.lead.stageHistory && action.lead.stageHistory.length > 0
        ? action.lead.stageHistory
        : [stage];
      const normalizedLead = { ...action.lead, pipelineStage: stage, stageHistory: history };
      return { ...state, leads: [normalizedLead, ...state.leads] };
    }

    case 'UPDATE_LEAD':
      return { ...state, leads: state.leads.map(l => l.id === action.lead.id ? action.lead : l) };

    case 'DELETE_LEAD':
      return {
        ...state,
        leads: state.leads.filter(l => l.id !== action.id),
        deals: state.deals.filter(d => d.leadId !== action.id),
        appointments: state.appointments.filter(a => a.leadId !== action.id),
      };

    case 'UPDATE_LEAD_STAGE': {
      const movedLead = state.leads.find(l => l.id === action.id);
      const updatedLeads = state.leads.map(l => {
        if (l.id !== action.id) return l;
        const history = l.stageHistory || [l.pipelineStage];
        const newHistory = history.includes(action.stage) ? history : [...history, action.stage];
        return {
          ...l,
          pipelineStage: action.stage,
          stageHistory: newHistory,
          lastActivity: new Date().toISOString(),
        };
      });

      let updatedDeals = state.deals;
      if (action.stage === 'deal_won') {
        const existingDeal = state.deals.find(d => d.leadId === action.id);
        if (existingDeal) {
          updatedDeals = state.deals.map(d =>
            d.id === existingDeal.id
              ? {
                  ...d,
                  status: 'won',
                  contractValue: d.contractValue || d.potentialValue || 1200,
                  closedDate: d.closedDate || new Date().toISOString().split('T')[0],
                }
              : d
          );
        } else if (movedLead) {
          const newDeal: Deal = {
            id: `deal-${Date.now()}`,
            leadId: movedLead.id,
            customerName: movedLead.name,
            contractValue: 1200,
            status: 'won',
            createdDate: new Date().toISOString().split('T')[0],
            closedDate: new Date().toISOString().split('T')[0],
            aiSummary: `Deal automatically created when ${movedLead.name} progressed to Won stage.`,
          };
          updatedDeals = [newDeal, ...state.deals];
        }
      } else {
        const existingDeal = state.deals.find(d => d.leadId === action.id && d.status === 'won');
        if (existingDeal) {
          updatedDeals = state.deals.map(d =>
            d.id === existingDeal.id ? { ...d, status: 'pending' as const } : d
          );
        }
      }

      const newActivity: ActivityEvent = {
        id: `act-${Date.now()}`,
        leadId: action.id,
        type: 'status_change',
        description: `${movedLead ? movedLead.name : 'Lead'} moved to ${action.stage.replace(/_/g, ' ')} stage`,
        date: new Date().toISOString(),
      };
      return {
        ...state,
        leads: updatedLeads,
        deals: updatedDeals,
        activities: [newActivity, ...state.activities],
      };
    }

    case 'ADD_APPOINTMENT': {
      const updatedLeads = state.leads.map(l => {
        if (l.id !== action.appointment.leadId) return l;
        const history = l.stageHistory || [l.pipelineStage];
        const newHistory = history.includes('meeting_booked') ? history : [...history, 'meeting_booked' as const];
        return {
          ...l,
          pipelineStage: 'meeting_booked' as const,
          stageHistory: newHistory,
          lastActivity: new Date().toISOString(),
          nextAction: `${action.appointment.type} on ${action.appointment.date} at ${action.appointment.time}`,
        };
      });
      const newActivity: ActivityEvent = {
        id: `act-${Date.now()}`,
        leadId: action.appointment.leadId,
        type: 'appointment',
        description: `Appointment scheduled: ${action.appointment.type} on ${action.appointment.date} at ${action.appointment.time}`,
        date: new Date().toISOString(),
      };
      return {
        ...state,
        appointments: [action.appointment, ...state.appointments],
        leads: updatedLeads,
        activities: [newActivity, ...state.activities],
      };
    }

    case 'UPDATE_APPOINTMENT':
      return {
        ...state,
        appointments: state.appointments.map(a =>
          a.id === action.appointment.id ? action.appointment : a
        ),
      };

    case 'ADD_DEAL': {
      const deal = action.deal;
      const isWon = deal.status === 'won';
      let updatedLeads = state.leads;
      let newActivities = state.activities;

      if (isWon && deal.leadId) {
        updatedLeads = state.leads.map(l => {
          if (l.id !== deal.leadId) return l;
          const history = l.stageHistory || [l.pipelineStage];
          const newHistory = history.includes('deal_won') ? history : [...history, 'deal_won' as const];
          return {
            ...l,
            pipelineStage: 'deal_won' as const,
            stageHistory: newHistory,
            lastActivity: new Date().toISOString(),
          };
        });
      }

      newActivities = [
        {
          id: `act-${Date.now()}`,
          leadId: deal.leadId || '',
          type: 'deal',
          description: isWon
            ? `Deal won for ${deal.customerName} ($${Number(deal.contractValue).toLocaleString()})`
            : `Deal created for ${deal.customerName} (${deal.status})`,
          date: new Date().toISOString(),
        },
        ...newActivities,
      ];

      return {
        ...state,
        deals: [deal, ...state.deals],
        leads: updatedLeads,
        activities: newActivities,
      };
    }

    case 'UPDATE_DEAL': {
      const deal = action.deal;
      const isWon = deal.status === 'won';
      let updatedLeads = state.leads;
      let newActivities = state.activities;

      if (deal.leadId) {
        updatedLeads = state.leads.map(l => {
          if (l.id !== deal.leadId) return l;
          const history = l.stageHistory || [l.pipelineStage];
          if (isWon) {
            const newHistory = history.includes('deal_won') ? history : [...history, 'deal_won' as const];
            return {
              ...l,
              pipelineStage: 'deal_won' as const,
              stageHistory: newHistory,
              lastActivity: new Date().toISOString(),
            };
          } else if (l.pipelineStage === 'deal_won') {
            const prevStage = history.filter(s => s !== 'deal_won').slice(-1)[0] || 'meeting_booked';
            return {
              ...l,
              pipelineStage: prevStage as any,
              lastActivity: new Date().toISOString(),
            };
          }
          return l;
        });
      }

      newActivities = [
        {
          id: `act-${Date.now()}`,
          leadId: deal.leadId || '',
          type: 'deal',
          description: isWon
            ? `Deal finalized as WON for ${deal.customerName} ($${Number(deal.contractValue).toLocaleString()})`
            : `Deal for ${deal.customerName} updated to ${deal.status}`,
          date: new Date().toISOString(),
        },
        ...newActivities,
      ];

      return {
        ...state,
        deals: state.deals.map(d => d.id === deal.id ? deal : d),
        leads: updatedLeads,
        activities: newActivities,
      };
    }

    case 'DELETE_DEAL':
      return {
        ...state,
        deals: state.deals.filter(d => d.id !== action.id),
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

const CRMContext = createContext<{
  state: CRMState;
  dispatch: React.Dispatch<CRMAction>;
  refreshData: () => Promise<void>;
  loginWithBackend: (pin: string) => Promise<boolean>;
} | null>(null);

export function CRMProvider({ children }: { children: ReactNode }) {
  const [state, rawDispatch] = useReducer(crmReducer, initialState);

  // Load all remote data from backend
  const loadRemoteData = async () => {
    try {
      rawDispatch({ type: 'SET_LOADING', isLoading: true });
      const [leads, appointments, deals, calls, automations, campaigns, costs, activities, settings] = await Promise.all([
        api.getLeads().catch(() => demo.leads),
        api.getAppointments().catch(() => demo.appointments),
        api.getDeals().catch(() => demo.deals),
        api.getCalls().catch(() => demo.calls),
        api.getAutomations().catch(() => demo.automations),
        api.getCampaigns().catch(() => []),
        api.getCosts().catch(() => demo.costs),
        api.getActivities().catch(() => demo.activities),
        api.getSettings().catch(() => demo.settings),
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

  // On mount: fetch branding & verify session
  useEffect(() => {
    // 1. Fetch public branding
    api.getBranding()
      .then(b => {
        if (b.businessName) {
          rawDispatch({ type: 'SET_BRANDING', businessName: b.businessName, logoUrl: b.logoUrl });
        }
      })
      .catch(() => {});

    // 2. Check auth
    const token = getAuthToken();
    if (token) {
      api.checkAuth()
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

  // Async login handler
  const loginWithBackend = async (pin: string): Promise<boolean> => {
    try {
      const res = await api.login(pin);
      if (res.success) {
        rawDispatch({ type: 'LOGIN_SUCCESS' });
        await loadRemoteData();
        return true;
      }
      return false;
    } catch (err: any) {
      // If the backend actively rejected the PIN, do not bypass with fallback
      const msg = (err?.message || '').toLowerCase();
      if (msg.includes('401') || msg.includes('incorrect') || msg.includes('invalid') || msg.includes('pin')) {
        return false;
      }
      // Offline fallback only when backend is unreachable AND pin matches current settings
      if (state.settings.pin && pin === state.settings.pin) {
        rawDispatch({ type: 'LOGIN_SUCCESS' });
        await loadRemoteData();
        return true;
      }
      return false;
    }
  };
  // Intercepting dispatch that updates optimistic UI and performs backend persistence
  const dispatch: React.Dispatch<CRMAction> = (action: CRMAction) => {
    rawDispatch(action);

    // Sync with backend asynchronously
    switch (action.type) {
      case 'LOGIN':
        loginWithBackend(action.pin);
        break;

      case 'LOGOUT':
        api.logout().catch(() => {});
        break;

      case 'ADD_LEAD':
        api.createLead(action.lead).catch(err => console.error('Failed to sync lead:', err));
        break;

      case 'UPDATE_LEAD':
        api.updateLead(action.lead.id, action.lead).catch(err => console.error('Failed to sync lead:', err));
        break;

      case 'DELETE_LEAD':
        api.deleteLead(action.id).catch(err => console.error('Failed to delete lead:', err));
        break;

      case 'UPDATE_LEAD_STAGE':
        api.updateLeadStage(action.id, action.stage)
          .then(() => {
            // refresh deals and activities
            Promise.all([api.getDeals(), api.getActivities()]).then(([deals, activities]) => {
              rawDispatch({ type: 'SET_INITIAL_DATA', payload: { deals, activities } });
            }).catch(() => {});
          })
          .catch(err => console.error('Failed to sync lead stage:', err));
        break;

      case 'ADD_APPOINTMENT':
        api.createAppointment(action.appointment)
          .then(() => {
            Promise.all([api.getLeads(), api.getActivities()]).then(([leads, activities]) => {
              rawDispatch({ type: 'SET_INITIAL_DATA', payload: { leads, activities } });
            }).catch(() => {});
          })
          .catch(err => console.error('Failed to sync appointment:', err));
        break;

      case 'UPDATE_APPOINTMENT':
        api.updateAppointment(action.appointment.id, action.appointment).catch(err => console.error('Failed to sync appointment:', err));
        break;

      case 'ADD_DEAL':
        api.createDeal(action.deal)
          .then(() => {
            Promise.all([api.getLeads(), api.getActivities()]).then(([leads, activities]) => {
              rawDispatch({ type: 'SET_INITIAL_DATA', payload: { leads, activities } });
            }).catch(() => {});
          })
          .catch(err => console.error('Failed to sync deal:', err));
        break;

      case 'UPDATE_DEAL':
        api.updateDeal(action.deal.id, action.deal)
          .then(() => {
            Promise.all([api.getLeads(), api.getActivities()]).then(([leads, activities]) => {
              rawDispatch({ type: 'SET_INITIAL_DATA', payload: { leads, activities } });
            }).catch(() => {});
          })
          .catch(err => console.error('Failed to sync deal:', err));
        break;

      case 'DELETE_DEAL':
        api.deleteDeal(action.id).catch(err => console.error('Failed to delete deal:', err));
        break;

      case 'UPDATE_SETTINGS':
        api.updateSettings(action.settings).catch(err => console.error('Failed to sync settings:', err));
        break;

      case 'CHANGE_PIN':
        api.changePin('', action.newPin).catch(err => console.error('Failed to change PIN:', err));
        break;
    }
  };

  return (
    <CRMContext.Provider value={{ state, dispatch, refreshData: loadRemoteData, loginWithBackend }}>
      {children}
    </CRMContext.Provider>
  );
}

export function useCRM() {
  const ctx = useContext(CRMContext);
  if (!ctx) throw new Error('useCRM must be used within CRMProvider');
  return ctx;
}
