export type AudioCategory =
  | 'navigation'
  | 'interface'
  | 'charts'
  | 'leads'
  | 'appointments'
  | 'pipeline'
  | 'calls'
  | 'automation'
  | 'notifications'
  | 'auth_dashboard';

export interface AudioCategoryMeta {
  id: AudioCategory;
  label: string;
  description: string;
  previewSound: string;
}

export const AUDIO_CATEGORY_META: AudioCategoryMeta[] = [
  {
    id: 'navigation',
    label: 'Navigation',
    description: 'Sidebar tab clicks and drawer collapse/expand feedback.',
    previewSound: 'navigation.sidebarClick',
  },
  {
    id: 'interface',
    label: 'Interface Interactions',
    description: 'Primary buttons, toggles, modals, tabs, and filter controls.',
    previewSound: 'interface.buttonPrimary',
  },
  {
    id: 'charts',
    label: 'Charts & Analytics',
    description: 'Data point selection, date range changes, and report exports.',
    previewSound: 'charts.pointSelect',
  },
  {
    id: 'leads',
    label: 'Leads & Contacts',
    description: 'Lead creation, temperature updates, status changes, and removal.',
    previewSound: 'leads.created',
  },
  {
    id: 'appointments',
    label: 'Appointments & Calendar',
    description: 'Bookings, reschedules, completions, cancellations, and calendar views.',
    previewSound: 'appointments.booked',
  },
  {
    id: 'pipeline',
    label: 'Pipeline & Deals',
    description: 'Kanban stage drops, deal creation, contract wins, and status changes.',
    previewSound: 'pipeline.dealWon',
  },
  {
    id: 'calls',
    label: 'Calls & Communication',
    description: 'Call recording playback toggles and outcome overrides.',
    previewSound: 'calls.logSaved',
  },
  {
    id: 'automation',
    label: 'Automation & API Keys',
    description: 'Workflow monitoring inspection and API key activation states.',
    previewSound: 'automation.active',
  },
  {
    id: 'notifications',
    label: 'Notifications & Alerts',
    description: 'Success confirmations, validation alerts, errors, and save states.',
    previewSound: 'notifications.success',
  },
  {
    id: 'auth_dashboard',
    label: 'Authentication & Dashboard',
    description: 'PIN keypad ticks, verification chimes, and entrance sequences.',
    previewSound: 'auth.pinAccepted',
  },
];

export interface AudioSettings {
  muted: boolean;
  masterVolume: number; // 0.0 to 1.0 (default 0.22)
  reducedSoundMode: boolean;
  categories: Record<AudioCategory, boolean>;
  categoryVolumes: Record<AudioCategory, number>;
  disabledSounds: Record<string, boolean>;
}

export const AUDIO_SETTINGS_STORAGE_KEY = 'olioceta_audio_settings_v1';

export const DEFAULT_DISABLED_SOUNDS: Record<string, boolean> = {
  'interface.tooltipCue': true,
  'charts.hover': true,
  'dashboard.logoArrive': true,
  'dashboard.navTick': true,
};

export function createDefaultAudioSettings(): AudioSettings {
  return {
    muted: false,
    masterVolume: 0.22,
    reducedSoundMode: false,
    categories: {
      navigation: true,
      interface: true,
      charts: true,
      leads: true,
      appointments: true,
      pipeline: true,
      calls: true,
      automation: true,
      notifications: true,
      auth_dashboard: true,
    },
    categoryVolumes: {
      navigation: 1.0,
      interface: 0.9,
      charts: 0.85,
      leads: 1.0,
      appointments: 1.0,
      pipeline: 1.0,
      calls: 0.95,
      automation: 0.95,
      notifications: 1.0,
      auth_dashboard: 1.0,
    },
    disabledSounds: { ...DEFAULT_DISABLED_SOUNDS },
  };
}

function clamp01(val: unknown, fallback: number): number {
  if (typeof val !== 'number' || Number.isNaN(val)) return fallback;
  return Math.max(0, Math.min(1, val));
}

export function loadAudioSettings(): AudioSettings {
  const defaults = createDefaultAudioSettings();
  if (typeof window === 'undefined' || !window.localStorage) {
    return defaults;
  }

  try {
    const raw = window.localStorage.getItem(AUDIO_SETTINGS_STORAGE_KEY);
    if (!raw) return defaults;
    const parsed = JSON.parse(raw) as Partial<AudioSettings>;

    const categories = { ...defaults.categories };
    const categoryVolumes = { ...defaults.categoryVolumes };

    for (const key of Object.keys(defaults.categories) as AudioCategory[]) {
      if (parsed.categories && typeof parsed.categories[key] === 'boolean') {
        categories[key] = parsed.categories[key];
      }
      if (parsed.categoryVolumes && typeof parsed.categoryVolumes[key] === 'number') {
        categoryVolumes[key] = clamp01(parsed.categoryVolumes[key], defaults.categoryVolumes[key]);
      }
    }

    const disabledSounds: Record<string, boolean> = { ...defaults.disabledSounds };
    if (parsed.disabledSounds && typeof parsed.disabledSounds === 'object') {
      for (const [k, v] of Object.entries(parsed.disabledSounds)) {
        if (typeof v === 'boolean') {
          disabledSounds[k] = v;
        }
      }
    }

    return {
      muted: typeof parsed.muted === 'boolean' ? parsed.muted : defaults.muted,
      masterVolume: clamp01(parsed.masterVolume, defaults.masterVolume),
      reducedSoundMode:
        typeof parsed.reducedSoundMode === 'boolean'
          ? parsed.reducedSoundMode
          : defaults.reducedSoundMode,
      categories,
      categoryVolumes,
      disabledSounds,
    };
  } catch {
    return defaults;
  }
}

export function saveAudioSettings(settings: AudioSettings): void {
  if (typeof window === 'undefined' || !window.localStorage) return;
  try {
    window.localStorage.setItem(AUDIO_SETTINGS_STORAGE_KEY, JSON.stringify(settings));
  } catch {
    // Ignore quota or storage restriction errors
  }
}

export function resetStoredAudioSettings(): AudioSettings {
  const defaults = createDefaultAudioSettings();
  saveAudioSettings(defaults);
  return defaults;
}
