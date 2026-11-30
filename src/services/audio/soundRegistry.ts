import type { AudioCategory } from './audioSettings';

export type SoundPriority = 1 | 2 | 3 | 4;

export interface SoundDefinition {
  name: SoundName;
  url: string;
  masterUrl: string;
  category: AudioCategory;
  priority: SoundPriority;
  baseGain: number;
  startOffsetSec: number;
  cooldownMs: number;
  singleInstance: boolean;
  preload: boolean;
  defaultEnabled: boolean;
  reducedSoundAllowed: boolean;
  description: string;
}

export type SoundName =
  // Preserved original audio assets
  | 'auth.signupAnimation'
  | 'dashboard.entrance'
  | 'navigation.sidebarClick'
  // A. Authentication & PIN
  | 'auth.pinKey'
  | 'auth.pinAccepted'
  | 'auth.pinRejected'
  | 'auth.complete'
  // B. Dashboard
  | 'dashboard.logoArrive'
  | 'dashboard.navTick'
  | 'dashboard.dataReveal'
  // C. Navigation secondary
  | 'navigation.collapse'
  // D. Interface interactions
  | 'interface.buttonPrimary'
  | 'interface.buttonSecondary'
  | 'interface.toggleOn'
  | 'interface.toggleOff'
  | 'interface.checkboxOn'
  | 'interface.checkboxOff'
  | 'interface.dropdownOpen'
  | 'interface.dropdownClose'
  | 'interface.tabSelect'
  | 'interface.modalOpen'
  | 'interface.modalClose'
  | 'interface.tooltipCue'
  // E. Charts & data visualization
  | 'charts.hover'
  | 'charts.pointSelect'
  | 'charts.filter'
  | 'charts.dateRange'
  | 'charts.refresh'
  // F. Leads & contacts
  | 'leads.created'
  | 'leads.saved'
  | 'leads.stageChange'
  | 'leads.deleted'
  // G. Appointments & calendar
  | 'appointments.booked'
  | 'appointments.rescheduled'
  | 'appointments.completed'
  | 'appointments.cancelled'
  | 'appointments.calendarSelect'
  // H. Deals & pipeline
  | 'pipeline.dealCreated'
  | 'pipeline.dealUpdated'
  | 'pipeline.drop'
  | 'pipeline.dealWon'
  | 'pipeline.dealLost'
  // I. Calls & communication
  | 'calls.play'
  | 'calls.ended'
  | 'calls.logSaved'
  | 'calls.messageSent'
  | 'calls.missed'
  // J. Automation
  | 'automation.active'
  | 'automation.paused'
  | 'automation.success'
  // K. Analytics & exports
  | 'analytics.reportExported'
  | 'analytics.dataRefreshed'
  // L. Notifications & status feedback
  | 'notifications.success'
  | 'notifications.error'
  | 'notifications.warning'
  | 'notifications.info'
  | 'notifications.saveComplete'
  | 'notifications.deleteComplete'
  | 'notifications.actionUnavailable'
  // M. Settings
  | 'settings.saved'
  | 'settings.soundEnabled'
  | 'settings.apiKeyCreated';

function def(
  name: SoundName,
  path: string,
  category: AudioCategory,
  options: {
    priority: SoundPriority;
    baseGain?: number;
    cooldownMs?: number;
    singleInstance?: boolean;
    preload?: boolean;
    defaultEnabled?: boolean;
    reducedSoundAllowed?: boolean;
    description: string;
  },
): SoundDefinition {
  return {
    name,
    url: `/sounds/${path}.mp3`,
    masterUrl: `/audio-masters/sounds/${path}.wav`,
    category,
    priority: options.priority,
    baseGain: options.baseGain ?? 0.85,
    startOffsetSec: 0,
    cooldownMs: options.cooldownMs ?? 55,
    singleInstance: options.singleInstance ?? true,
    preload: options.preload ?? false,
    defaultEnabled: options.defaultEnabled ?? true,
    reducedSoundAllowed: options.reducedSoundAllowed ?? options.priority <= 2,
    description: options.description,
  };
}

export const SOUND_REGISTRY: Record<SoundName, SoundDefinition> = {
  // ─── Preserved Original Audio Assets ───
  'auth.signupAnimation': {
    name: 'auth.signupAnimation',
    url: '/assets/audio/signup-animation.mp3',
    masterUrl: '/assets/audio/signup-animation.mp3',
    category: 'auth_dashboard',
    priority: 2,
    baseGain: 1.35,
    startOffsetSec: 0.22,
    cooldownMs: 250,
    singleInstance: true,
    preload: true,
    defaultEnabled: true,
    reducedSoundAllowed: true,
    description: 'Original synchronized 5.6s authentication entrance soundtrack.',
  },
  'dashboard.entrance': {
    name: 'dashboard.entrance',
    url: '/assets/audio/dashboard-animation.mp3',
    masterUrl: '/assets/audio/dashboard-animation.mp3',
    category: 'auth_dashboard',
    priority: 2,
    baseGain: 1.35,
    startOffsetSec: 0,
    cooldownMs: 250,
    singleInstance: true,
    preload: true,
    defaultEnabled: true,
    reducedSoundAllowed: true,
    description: 'Original synchronized 3.1s post-login dashboard entrance soundtrack.',
  },
  'navigation.sidebarClick': {
    name: 'navigation.sidebarClick',
    url: '/assets/audio/navigation-click.mp3',
    masterUrl: '/assets/audio/navigation-click.mp3',
    category: 'navigation',
    priority: 3,
    baseGain: 1.15,
    startOffsetSec: 0.095,
    cooldownMs: 40,
    singleInstance: true,
    preload: true,
    defaultEnabled: true,
    reducedSoundAllowed: true,
    description: 'Original physical mouse-click feedback for all 11 sidebar navigation tabs.',
  },

  // ─── A. Authentication & PIN ───
  'auth.pinKey': def('auth.pinKey', 'auth/pin-key', 'auth_dashboard', {
    priority: 3,
    baseGain: 0.72,
    cooldownMs: 30,
    preload: true,
    reducedSoundAllowed: false,
    description: 'Clean tactile micro-click when entering or clearing a PIN digit.',
  }),
  'auth.pinAccepted': def('auth.pinAccepted', 'auth/pin-accepted', 'auth_dashboard', {
    priority: 2,
    baseGain: 0.9,
    cooldownMs: 120,
    preload: true,
    reducedSoundAllowed: true,
    description: 'Warm ascending D5–A5 verification interval when PIN succeeds.',
  }),
  'auth.pinRejected': def('auth.pinRejected', 'auth/pin-rejected', 'auth_dashboard', {
    priority: 1,
    baseGain: 0.92,
    cooldownMs: 120,
    preload: true,
    reducedSoundAllowed: true,
    description: 'Muted low-register E4–C4 error tone when PIN verification fails.',
  }),
  'auth.complete': def('auth.complete', 'auth/auth-complete', 'auth_dashboard', {
    priority: 2,
    baseGain: 0.88,
    cooldownMs: 150,
    reducedSoundAllowed: true,
    description: 'Three-note major triad confirmation when security credentials are updated.',
  }),

  // ─── B. Dashboard (Optional Subtle Sub-Cues, disabled by default) ───
  'dashboard.logoArrive': def('dashboard.logoArrive', 'dashboard/logo-arrive', 'auth_dashboard', {
    priority: 4,
    baseGain: 0.7,
    defaultEnabled: false,
    reducedSoundAllowed: false,
    description: 'Optional gentle G5 accent on logo arrival (off by default to preserve original track).',
  }),
  'dashboard.navTick': def('dashboard.navTick', 'dashboard/nav-tick', 'auth_dashboard', {
    priority: 4,
    baseGain: 0.65,
    defaultEnabled: false,
    reducedSoundAllowed: false,
    description: 'Optional sidebar entrance tick (off by default to preserve original track).',
  }),
  'dashboard.dataReveal': def('dashboard.dataReveal', 'dashboard/data-reveal', 'auth_dashboard', {
    priority: 3,
    baseGain: 0.75,
    reducedSoundAllowed: false,
    description: 'Soft E5–B5 interval for subtle workspace refresh confirmation.',
  }),

  // ─── C. Navigation Secondary ───
  'navigation.collapse': def('navigation.collapse', 'navigation/nav-collapse', 'navigation', {
    priority: 3,
    baseGain: 0.75,
    cooldownMs: 60,
    preload: true,
    reducedSoundAllowed: false,
    description: 'Dual-stage mechanical toggle click when collapsing or expanding the sidebar.',
  }),

  // ─── D. Interface Interactions ───
  'interface.buttonPrimary': def('interface.buttonPrimary', 'interface/button-primary', 'interface', {
    priority: 3,
    baseGain: 0.7,
    cooldownMs: 55,
    preload: true,
    reducedSoundAllowed: false,
    description: 'Crisp tactile micro-click for primary CTA buttons.',
  }),
  'interface.buttonSecondary': def('interface.buttonSecondary', 'interface/button-secondary', 'interface', {
    priority: 3,
    baseGain: 0.62,
    cooldownMs: 55,
    preload: true,
    reducedSoundAllowed: false,
    description: 'Light dry tap for secondary actions, inspect triggers, and copy actions.',
  }),
  'interface.toggleOn': def('interface.toggleOn', 'interface/toggle-on', 'interface', {
    priority: 3,
    baseGain: 0.74,
    cooldownMs: 50,
    preload: true,
    reducedSoundAllowed: false,
    description: 'Upward mechanical switch click when enabling a setting.',
  }),
  'interface.toggleOff': def('interface.toggleOff', 'interface/toggle-off', 'interface', {
    priority: 3,
    baseGain: 0.7,
    cooldownMs: 50,
    preload: true,
    reducedSoundAllowed: false,
    description: 'Lower-pitched switch click when disabling a setting.',
  }),
  'interface.checkboxOn': def('interface.checkboxOn', 'interface/checkbox-on', 'interface', {
    priority: 3,
    baseGain: 0.68,
    cooldownMs: 45,
    reducedSoundAllowed: false,
    description: 'Subtle crisp check click when selecting a checkbox.',
  }),
  'interface.checkboxOff': def('interface.checkboxOff', 'interface/checkbox-off', 'interface', {
    priority: 3,
    baseGain: 0.64,
    cooldownMs: 45,
    reducedSoundAllowed: false,
    description: 'Subtle soft release click when unchecking a checkbox.',
  }),
  'interface.dropdownOpen': def('interface.dropdownOpen', 'interface/dropdown-open', 'interface', {
    priority: 4,
    baseGain: 0.6,
    cooldownMs: 65,
    reducedSoundAllowed: false,
    description: 'Soft ascending air cue when opening a dropdown menu.',
  }),
  'interface.dropdownClose': def('interface.dropdownClose', 'interface/dropdown-close', 'interface', {
    priority: 4,
    baseGain: 0.56,
    cooldownMs: 65,
    reducedSoundAllowed: false,
    description: 'Soft descending air cue when closing a dropdown menu.',
  }),
  'interface.tabSelect': def('interface.tabSelect', 'interface/tab-select', 'interface', {
    priority: 3,
    baseGain: 0.66,
    cooldownMs: 45,
    preload: true,
    reducedSoundAllowed: false,
    description: 'Clean crisp tab switch click across segmented controls and section tabs.',
  }),
  'interface.modalOpen': def('interface.modalOpen', 'interface/modal-open', 'interface', {
    priority: 3,
    baseGain: 0.62,
    cooldownMs: 90,
    preload: true,
    reducedSoundAllowed: false,
    description: 'Short soft air breath when a modal dialog opens.',
  }),
  'interface.modalClose': def('interface.modalClose', 'interface/modal-close', 'interface', {
    priority: 3,
    baseGain: 0.56,
    cooldownMs: 90,
    preload: true,
    reducedSoundAllowed: false,
    description: 'Gentle downward breath when a modal dialog closes.',
  }),
  'interface.tooltipCue': def('interface.tooltipCue', 'interface/tooltip-cue', 'interface', {
    priority: 4,
    baseGain: 0.5,
    cooldownMs: 120,
    defaultEnabled: false,
    reducedSoundAllowed: false,
    description: 'Optional whisper-soft tooltip micro-cue (disabled by default).',
  }),

  // ─── E. Charts & Data Visualizations ───
  'charts.hover': def('charts.hover', 'charts/chart-hover', 'charts', {
    priority: 4,
    baseGain: 0.45,
    cooldownMs: 140,
    defaultEnabled: false,
    reducedSoundAllowed: false,
    description: 'Optional chart datapoint hover tick (disabled by default to avoid noise).',
  }),
  'charts.pointSelect': def('charts.pointSelect', 'charts/chart-point-select', 'charts', {
    priority: 3,
    baseGain: 0.72,
    cooldownMs: 60,
    reducedSoundAllowed: false,
    description: 'Tactile selection click when drilling into a chart slice, bar, or metric.',
  }),
  'charts.filter': def('charts.filter', 'charts/chart-filter', 'charts', {
    priority: 3,
    baseGain: 0.72,
    cooldownMs: 60,
    reducedSoundAllowed: false,
    description: 'Clean filter snap when changing dropdown filters or attribution models.',
  }),
  'charts.dateRange': def('charts.dateRange', 'charts/chart-daterange', 'charts', {
    priority: 3,
    baseGain: 0.76,
    cooldownMs: 70,
    reducedSoundAllowed: false,
    description: 'Crisp tap with soft G5 glint when switching reporting time windows.',
  }),
  'charts.refresh': def('charts.refresh', 'charts/chart-refresh', 'charts', {
    priority: 3,
    baseGain: 0.76,
    cooldownMs: 100,
    reducedSoundAllowed: false,
    description: 'Light rising E5–A5 pair when dashboard datasets refresh.',
  }),

  // ─── F. Leads & Contacts ───
  'leads.created': def('leads.created', 'leads/lead-created', 'leads', {
    priority: 2,
    baseGain: 0.9,
    cooldownMs: 120,
    reducedSoundAllowed: true,
    description: 'Warm rising E5–B5 chime confirming a new lead was added.',
  }),
  'leads.saved': def('leads.saved', 'leads/lead-saved', 'leads', {
    priority: 2,
    baseGain: 0.84,
    cooldownMs: 80,
    reducedSoundAllowed: true,
    description: 'Concise G5 confirmation tone when lead details or status are saved.',
  }),
  'leads.stageChange': def('leads.stageChange', 'leads/lead-stage-change', 'leads', {
    priority: 2,
    baseGain: 0.82,
    cooldownMs: 75,
    reducedSoundAllowed: true,
    description: 'Crisp click + F#5 confirmation when updating lead temperature or stage.',
  }),
  'leads.deleted': def('leads.deleted', 'leads/lead-deleted', 'leads', {
    priority: 2,
    baseGain: 0.8,
    cooldownMs: 120,
    reducedSoundAllowed: true,
    description: 'Clean neutral B4 release tone confirming lead deletion.',
  }),

  // ─── G. Appointments & Calendar ───
  'appointments.booked': def('appointments.booked', 'appointments/appointment-booked', 'appointments', {
    priority: 2,
    baseGain: 0.92,
    cooldownMs: 140,
    reducedSoundAllowed: true,
    description: 'Warm D5–F#5–A5 triad confirming a newly scheduled appointment.',
  }),
  'appointments.rescheduled': def('appointments.rescheduled', 'appointments/appointment-rescheduled', 'appointments', {
    priority: 2,
    baseGain: 0.86,
    cooldownMs: 120,
    reducedSoundAllowed: true,
    description: 'Smooth two-step E5–G5 shift confirming an appointment reschedule.',
  }),
  'appointments.completed': def('appointments.completed', 'appointments/appointment-completed', 'appointments', {
    priority: 2,
    baseGain: 0.92,
    cooldownMs: 120,
    reducedSoundAllowed: true,
    description: 'Bright D5–D6 octave confirmation when a consultation is completed.',
  }),
  'appointments.cancelled': def('appointments.cancelled', 'appointments/appointment-cancelled', 'appointments', {
    priority: 2,
    baseGain: 0.82,
    cooldownMs: 120,
    reducedSoundAllowed: true,
    description: 'Gentle downward C5–A4 release tone when an appointment is cancelled.',
  }),
  'appointments.calendarSelect': def('appointments.calendarSelect', 'appointments/calendar-select', 'appointments', {
    priority: 3,
    baseGain: 0.7,
    cooldownMs: 55,
    reducedSoundAllowed: false,
    description: 'Light calendar tick when changing calendar views or stepping dates.',
  }),

  // ─── H. Deals & Pipeline ───
  'pipeline.dealCreated': def('pipeline.dealCreated', 'pipeline/deal-created', 'pipeline', {
    priority: 2,
    baseGain: 0.9,
    cooldownMs: 120,
    reducedSoundAllowed: true,
    description: 'Balanced D5–A5 fifth confirming a new sales deal record.',
  }),
  'pipeline.dealUpdated': def('pipeline.dealUpdated', 'pipeline/deal-updated', 'pipeline', {
    priority: 2,
    baseGain: 0.84,
    cooldownMs: 90,
    reducedSoundAllowed: true,
    description: 'Focused F#5 confirmation when reopening a deal or saving a follow-up.',
  }),
  'pipeline.drop': def('pipeline.drop', 'pipeline/pipeline-drop', 'pipeline', {
    priority: 2,
    baseGain: 0.86,
    cooldownMs: 90,
    reducedSoundAllowed: true,
    description: 'Tactile thump + E5 confirmation played strictly once when dropping a card into a new stage.',
  }),
  'pipeline.dealWon': def('pipeline.dealWon', 'pipeline/deal-won', 'pipeline', {
    priority: 2,
    baseGain: 0.96,
    cooldownMs: 180,
    reducedSoundAllowed: true,
    description: 'Signature warm D-major chord arpeggio celebrating a closed-won contract.',
  }),
  'pipeline.dealLost': def('pipeline.dealLost', 'pipeline/deal-lost', 'pipeline', {
    priority: 2,
    baseGain: 0.8,
    cooldownMs: 120,
    reducedSoundAllowed: true,
    description: 'Calm neutral B4–A4 step confirming a deal was documented as lost.',
  }),

  // ─── I. Calls & Communication ───
  'calls.play': def('calls.play', 'calls/call-play', 'calls', {
    priority: 3,
    baseGain: 0.78,
    cooldownMs: 80,
    reducedSoundAllowed: false,
    description: 'Clean start cue when starting call recording playback.',
  }),
  'calls.ended': def('calls.ended', 'calls/call-ended', 'calls', {
    priority: 3,
    baseGain: 0.75,
    cooldownMs: 80,
    reducedSoundAllowed: false,
    description: 'Soft pause/end release cue when stopping recording playback.',
  }),
  'calls.logSaved': def('calls.logSaved', 'calls/call-log-saved', 'calls', {
    priority: 2,
    baseGain: 0.85,
    cooldownMs: 90,
    reducedSoundAllowed: true,
    description: 'Clear confirmation chime when saving a call outcome override.',
  }),
  'calls.messageSent': def('calls.messageSent', 'calls/message-sent', 'calls', {
    priority: 2,
    baseGain: 0.82,
    cooldownMs: 90,
    reducedSoundAllowed: true,
    description: 'Light upward A5 dispatch cue for outbound messages.',
  }),
  'calls.missed': def('calls.missed', 'calls/call-missed', 'calls', {
    priority: 1,
    baseGain: 0.86,
    cooldownMs: 140,
    reducedSoundAllowed: true,
    description: 'Measured muted alert tone for missed call attention.',
  }),

  // ─── J. Automation ───
  'automation.active': def('automation.active', 'automation/automation-active', 'automation', {
    priority: 2,
    baseGain: 0.86,
    cooldownMs: 100,
    reducedSoundAllowed: true,
    description: 'Rising E5–B5 confirmation when activating an API key or automation.',
  }),
  'automation.paused': def('automation.paused', 'automation/automation-paused', 'automation', {
    priority: 2,
    baseGain: 0.82,
    cooldownMs: 100,
    reducedSoundAllowed: true,
    description: 'Calm downward F#5–D5 tone when disabling an API key or pausing automation.',
  }),
  'automation.success': def('automation.success', 'automation/automation-success', 'automation', {
    priority: 2,
    baseGain: 0.88,
    cooldownMs: 120,
    reducedSoundAllowed: true,
    description: 'Smooth harmonic chime confirming successful workflow execution.',
  }),

  // ─── K. Analytics & Exports ───
  'analytics.reportExported': def('analytics.reportExported', 'analytics/report-exported', 'charts', {
    priority: 2,
    baseGain: 0.88,
    cooldownMs: 140,
    reducedSoundAllowed: true,
    description: 'Polished D5–A5 export chime when CSV reports download.',
  }),
  'analytics.dataRefreshed': def('analytics.dataRefreshed', 'analytics/data-refreshed', 'charts', {
    priority: 2,
    baseGain: 0.84,
    cooldownMs: 120,
    reducedSoundAllowed: true,
    description: 'Crisp G5 sync tone when refreshing API keys or audit telemetry.',
  }),

  // ─── L. Notifications & Status Feedback ───
  'notifications.success': def('notifications.success', 'notifications/feedback-success', 'notifications', {
    priority: 2,
    baseGain: 0.88,
    cooldownMs: 100,
    preload: true,
    reducedSoundAllowed: true,
    description: 'Clear E5–A5 confirmation for successful system operations.',
  }),
  'notifications.error': def('notifications.error', 'notifications/feedback-error', 'notifications', {
    priority: 1,
    baseGain: 0.92,
    cooldownMs: 120,
    preload: true,
    reducedSoundAllowed: true,
    description: 'Muted soft-mallet E4–C4 error tone (never a harsh buzzer).',
  }),
  'notifications.warning': def('notifications.warning', 'notifications/feedback-warning', 'notifications', {
    priority: 1,
    baseGain: 0.86,
    cooldownMs: 120,
    preload: true,
    reducedSoundAllowed: true,
    description: 'Warm amber-toned A4–A4 double pulse for caution or no-show status.',
  }),
  'notifications.info': def('notifications.info', 'notifications/feedback-info', 'notifications', {
    priority: 3,
    baseGain: 0.78,
    cooldownMs: 90,
    reducedSoundAllowed: false,
    description: 'Light single G5 informational bell.',
  }),
  'notifications.saveComplete': def('notifications.saveComplete', 'notifications/save-complete', 'notifications', {
    priority: 2,
    baseGain: 0.86,
    cooldownMs: 100,
    preload: true,
    reducedSoundAllowed: true,
    description: 'Clean A5 confirmation when saving form changes.',
  }),
  'notifications.deleteComplete': def('notifications.deleteComplete', 'notifications/delete-complete', 'notifications', {
    priority: 2,
    baseGain: 0.82,
    cooldownMs: 100,
    preload: true,
    reducedSoundAllowed: true,
    description: 'Clean low release tone confirming record deletion or revocation.',
  }),
  'notifications.actionUnavailable': def('notifications.actionUnavailable', 'notifications/action-unavailable', 'notifications', {
    priority: 1,
    baseGain: 0.84,
    cooldownMs: 100,
    preload: true,
    reducedSoundAllowed: true,
    description: 'Muted gentle low block cue for missing required fields or empty exports.',
  }),

  // ─── M. Settings ───
  'settings.saved': def('settings.saved', 'settings/settings-saved', 'notifications', {
    priority: 2,
    baseGain: 0.88,
    cooldownMs: 100,
    preload: true,
    reducedSoundAllowed: true,
    description: 'Crisp D5–A5 confirmation when workspace preferences are saved.',
  }),
  'settings.soundEnabled': def('settings.soundEnabled', 'settings/sound-enabled', 'notifications', {
    priority: 2,
    baseGain: 0.88,
    cooldownMs: 100,
    preload: true,
    reducedSoundAllowed: true,
    description: 'Welcoming G5–B5 interval played when unmuting sound effects.',
  }),
  'settings.apiKeyCreated': def('settings.apiKeyCreated', 'settings/api-key-created', 'automation', {
    priority: 2,
    baseGain: 0.9,
    cooldownMs: 120,
    reducedSoundAllowed: true,
    description: 'Crisp F#5–C#6 confirmation when generating a new automation API key.',
  }),
};
