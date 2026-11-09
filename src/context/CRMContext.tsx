import React, { createContext, useContext, useReducer, type ReactNode } from 'react';
import type {
  Lead, Appointment, Deal, Call, Conversation, Campaign,
  Automation, CostEntry, BusinessSettings, ActivityEvent, PipelineStage,
} from '../types';
import * as demo from '../data/demo-data';

// ─── State shape ───
interface CRMState {
  isAuthenticated: boolean;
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
type CRMAction =
  | { type: 'LOGIN'; pin: string }
  | { type: 'LOGOUT' }
  | { type: 'ADD_LEAD'; lead: Lead }
  | { type: 'UPDATE_LEAD'; lead: Lead }
  | { type: 'DELETE_LEAD'; id: string }
  | { type: 'UPDATE_LEAD_STAGE'; id: string; stage: PipelineStage }
  | { type: 'ADD_APPOINTMENT'; appointment: Appointment }
  | { type: 'UPDATE_APPOINTMENT'; appointment: Appointment }
  | { type: 'UPDATE_DEAL'; deal: Deal }
  | { type: 'UPDATE_SETTINGS'; settings: Partial<BusinessSettings> }
  | { type: 'CHANGE_PIN'; newPin: string };

const initialState: CRMState = {
  isAuthenticated: false,
  leads: demo.leads,
  appointments: demo.appointments,
  deals: demo.deals,
  calls: demo.calls,
  conversations: demo.conversations,
  campaigns: demo.campaigns,
  automations: demo.automations,
  costs: demo.costs,
  activities: demo.activities,
  settings: demo.settings,
};

function crmReducer(state: CRMState, action: CRMAction): CRMState {
  switch (action.type) {
    case 'LOGIN':
      return { ...state, isAuthenticated: action.pin === state.settings.pin };
    case 'LOGOUT':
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
      return { ...state, leads: state.leads.filter(l => l.id !== action.id) };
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
      const newActivity: ActivityEvent = {
        id: `act-${Date.now()}`,
        leadId: action.id,
        type: 'status_change',
        description: `${movedLead ? movedLead.name : 'Lead'} moved to ${action.stage.replace('_', ' ')} stage`,
        date: new Date().toISOString(),
      };
      return {
        ...state,
        leads: updatedLeads,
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
    case 'UPDATE_DEAL':
      return {
        ...state,
        deals: state.deals.map(d => d.id === action.deal.id ? action.deal : d),
      };
    case 'UPDATE_SETTINGS':
      return { ...state, settings: { ...state.settings, ...action.settings } };
    case 'CHANGE_PIN':
      return { ...state, settings: { ...state.settings, pin: action.newPin } };
    default:
      return state;
  }
}

const CRMContext = createContext<{
  state: CRMState;
  dispatch: React.Dispatch<CRMAction>;
} | null>(null);

export function CRMProvider({ children }: { children: ReactNode }) {
  const [state, dispatch] = useReducer(crmReducer, initialState);
  return (
    <CRMContext.Provider value={{ state, dispatch }}>
      {children}
    </CRMContext.Provider>
  );
}

export function useCRM() {
  const ctx = useContext(CRMContext);
  if (!ctx) throw new Error('useCRM must be used within CRMProvider');
  return ctx;
}
