export const SETTINGS_TABS = [
  'branding',
  'hours',
  'profile',
  'appointments',
  'security',
  'notifications',
  'sound',
  'apikeys',
] as const;

export type SettingsTab = (typeof SETTINGS_TABS)[number];

export const COSTS_TABS = ['overview', 'voice', 'llm', 'whatsapp'] as const;
export type CostsTab = (typeof COSTS_TABS)[number];

export const LEADS_TABS = ['all', 'hot', 'warm', 'cold', 'new', 'regular'] as const;
export type LeadsTab = (typeof LEADS_TABS)[number];

export const DEALS_TABS = ['all', 'pending', 'won', 'lost'] as const;
export type DealsTab = (typeof DEALS_TABS)[number];

export const MEETINGS_TABS = ['all', 'upcoming', 'in_progress', 'completed', 'cancelled', 'no_show'] as const;
export type MeetingsTab = (typeof MEETINGS_TABS)[number];

export const CALLS_TABS = ['all', 'inbound', 'outbound'] as const;
export type CallsTab = (typeof CALLS_TABS)[number];

export const INVOICES_TABS = ['all', 'draft', 'issued', 'paid', 'overdue', 'cancelled'] as const;
export type InvoicesTab = (typeof INVOICES_TABS)[number];

export function isValidTab<T extends readonly string[]>(
  allowed: T,
  value: string | null | undefined,
): value is T[number] {
  return Boolean(value && (allowed as readonly string[]).includes(value));
}

export function resolveTabWithFallback<T extends readonly string[]>(
  allowed: T,
  defaultTab: T[number],
  routeTab: string | undefined,
  queryTab?: string | null,
): {
  activeTab: T[number];
  isInvalidRouteTab: boolean;
} {
  if (routeTab !== undefined) {
    if (isValidTab(allowed, routeTab)) {
      return { activeTab: routeTab, isInvalidRouteTab: false };
    }
    return { activeTab: defaultTab, isInvalidRouteTab: true };
  }

  if (isValidTab(allowed, queryTab)) {
    return { activeTab: queryTab, isInvalidRouteTab: false };
  }

  return { activeTab: defaultTab, isInvalidRouteTab: false };
}

export function buildTabUrl(
  basePath: string,
  tab: string,
  searchParams?: URLSearchParams,
  keysToStrip: string[] = [],
): string {
  const cleanBase = basePath.endsWith('/') ? basePath.slice(0, -1) : basePath;
  const path = `${cleanBase}/${tab}`;
  if (!searchParams) return path;

  const next = new URLSearchParams(searchParams);
  keysToStrip.forEach((k) => next.delete(k));
  const query = next.toString();
  return query ? `${path}?${query}` : path;
}

export const TAB_PAGE_LABELS: Record<string, Record<string, string>> = {
  settings: {
    branding: 'Business Branding',
    hours: 'Business Hours',
    profile: 'Business Profile',
    appointments: 'Booking & Availability',
    security: 'PIN & Security',
    notifications: 'Alerts & Notifications',
    sound: 'Sound & Audio',
    apikeys: 'API Keys & Webhooks',
  },
  costs: {
    overview: 'Telemetry Overview',
    voice: 'Voice Usage & Telephony',
    llm: 'LLM Token Inferences',
    whatsapp: 'WhatsApp Messaging',
  },
  leads: {
    all: 'All Leads',
    hot: 'Hot Leads',
    warm: 'Warm Leads',
    cold: 'Cold Leads',
    new: 'New Leads',
    regular: 'Regular Leads',
  },
  deals: {
    all: 'All Deals',
    pending: 'Pending Owner Action',
    won: 'Deals Won',
    lost: 'Deals Lost',
  },
  meetings: {
    all: 'All Appointments',
    upcoming: 'Upcoming',
    in_progress: 'In Progress',
    completed: 'Completed',
    cancelled: 'Cancelled',
    no_show: 'No-Show',
  },
  calls: {
    all: 'All Calls',
    inbound: 'Inbound',
    outbound: 'Outbound',
  },
  invoices: {
    all: 'All Invoices',
    draft: 'Drafts',
    issued: 'Issued',
    paid: 'Paid',
    overdue: 'Overdue',
    cancelled: 'Cancelled',
  },
};

export function getSubPageLabel(pathname: string, search: string = ''): string | null {
  const parts = pathname.split('/').filter(Boolean);
  const section = parts[0];
  if (!section || !(section in TAB_PAGE_LABELS)) return null;

  const tabSegment = parts[1];
  const params = new URLSearchParams(search);

  let effectiveTab = tabSegment;
  if (!effectiveTab) {
    if (section === 'settings') {
      const q = params.get('tab');
      effectiveTab = isValidTab(SETTINGS_TABS, q) ? q : 'branding';
    } else if (section === 'costs') {
      const q = params.get('tab');
      effectiveTab = isValidTab(COSTS_TABS, q) ? q : 'overview';
    } else if (section === 'leads') {
      effectiveTab = 'all';
    } else if (section === 'deals') {
      const q = params.get('status');
      effectiveTab = isValidTab(DEALS_TABS, q) ? q : 'pending';
    } else if (section === 'meetings') {
      const q = params.get('status');
      effectiveTab = isValidTab(MEETINGS_TABS, q) ? q : 'all';
    } else if (section === 'calls') {
      effectiveTab = 'all';
    } else if (section === 'invoices') {
      effectiveTab = 'all';
    }
  }

  return effectiveTab ? TAB_PAGE_LABELS[section]?.[effectiveTab] || null : null;
}
