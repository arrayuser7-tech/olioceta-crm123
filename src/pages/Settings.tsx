import React, { useState, useEffect, useRef } from 'react';
import { useCRM } from '@/context/CRMContext';
import {
  Building2,
  Clock,
  Calendar,
  Lock,
  Bell,
  Save,
  ShieldCheck,
  Check,
  AlertCircle,
  Palette,
  Trash2,
  Eye,
  Sparkles,
  ChevronLeft,
  Key,
  Copy,
  Plus,
  RefreshCw,
  Terminal,
  Upload,
  Volume2,
  VolumeX,
  Play,
  RotateCcw,
} from 'lucide-react';
import { Toast } from '@/components/ui';
import { Spinner, PulseDots, SkeletonLines } from '@/components/ui/xevrion-loader-set';
import { staggerStyle } from '@/components/AnimatedNumber';
import BusinessLogo from '@/components/BusinessLogo';
import { sanitizeProviderText } from '@/utils/providerLabels';
import { api, type ApiKeyItem, type ApiKeyLogItem } from '@/api/client';
import {
  playSound,
  getAudioSettings,
  subscribeAudioSettings,
  setMuted,
  setMasterVolume,
  setCategoryEnabled,
  setCategoryVolume,
  setSoundEnabled,
  setReducedSoundMode,
  resetToDefaults,
  previewCategory,
  previewSound,
} from '@/services/audio/AudioManager';
import {
  AUDIO_CATEGORY_META,
  type AudioSettings,
} from '@/services/audio/audioSettings';
import { SOUND_REGISTRY, type SoundName } from '@/services/audio/soundRegistry';

const OPTIONAL_SUBTLE_CUES: Array<{ name: SoundName; label: string; description: string }> = [
  {
    name: 'charts.hover',
    label: 'Chart Datapoint Hover Tick',
    description: 'Ultra-light hover tick when scanning analytics datapoints (off by default).',
  },
  {
    name: 'interface.tooltipCue',
    label: 'Tooltip Micro-Cue',
    description: 'Whisper-soft cue for tooltip appearances (off by default).',
  },
  {
    name: 'dashboard.logoArrive',
    label: 'Dashboard Logo Arrival Accent',
    description: 'Extra chime layered over dashboard entrance logo docking (off by default to preserve original soundtrack).',
  },
  {
    name: 'dashboard.navTick',
    label: 'Dashboard Sidebar Entrance Tick',
    description: 'Extra micro-tick layered over dashboard entrance sidebar reveal (off by default to preserve original soundtrack).',
  },
];

export default function Settings() {
  const { state, dispatch } = useCRM();

  // Active section tab
  const [activeSection, setActiveSection] = useState<
    'branding' | 'hours' | 'profile' | 'appointments' | 'security' | 'notifications' | 'sound' | 'apikeys'
  >('branding');

  const [audioSettings, setAudioSettings] = useState<AudioSettings>(() => getAudioSettings());

  useEffect(() => {
    return subscribeAudioSettings(setAudioSettings);
  }, []);

  const handleSelectSection = (
    next: 'branding' | 'hours' | 'profile' | 'appointments' | 'security' | 'notifications' | 'sound' | 'apikeys',
  ) => {
    if (activeSection !== next) {
      playSound('interface.tabSelect');
    }
    setActiveSection(next);
  };

  // API Keys state
  const [apiKeys, setApiKeys] = useState<ApiKeyItem[]>([]);
  const [apiKeyLogs, setApiKeyLogs] = useState<ApiKeyLogItem[]>([]);
  const [loadingKeys, setLoadingKeys] = useState(false);
  const [creatingKey, setCreatingKey] = useState(false);
  const [showNewKeyModal, setShowNewKeyModal] = useState(false);
  const [newKeyName, setNewKeyName] = useState('');
  const [newKeyScopes, setNewKeyScopes] = useState<string[]>(['all']);
  const [createdKeyData, setCreatedKeyData] = useState<{ rawKey: string; name: string } | null>(null);
  const [copiedKey, setCopiedKey] = useState(false);
  const [selectedCheatSheet, setSelectedCheatSheet] = useState<'voice' | 'lead' | 'appointment' | 'stage' | 'workflow' | 'cost'>('voice');

  const loadApiKeys = async () => {
    try {
      setLoadingKeys(true);
      const [keys, logs] = await Promise.all([
        api.getApiKeys().catch(() => []),
        api.getApiKeyLogs().catch(() => []),
      ]);
      setApiKeys(keys);
      setApiKeyLogs(logs);
    } catch {
      // ignore
    } finally {
      setLoadingKeys(false);
    }
  };

  useEffect(() => {
    if (activeSection === 'apikeys') {
      loadApiKeys();
    }
  }, [activeSection]);

  const handleCreateApiKey = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newKeyName.trim()) {
      playSound('notifications.actionUnavailable');
      return;
    }
    try {
      setCreatingKey(true);
      const res = await api.createApiKey(newKeyName.trim(), newKeyScopes);
      if (res.success && res.apiKey) {
        setCreatedKeyData({ rawKey: res.apiKey.rawKey, name: res.apiKey.name });
        setShowNewKeyModal(false);
        setNewKeyName('');
        setNewKeyScopes(['all']);
        loadApiKeys();
        playSound('settings.apiKeyCreated');
        setToastMessage('API key created successfully.');
      }
    } catch (err: any) {
      playSound('notifications.error');
      setToastMessage(err.message || 'Failed to generate API key');
    } finally {
      setCreatingKey(false);
    }
  };

  const handleToggleKey = async (id: string, current: boolean) => {
    try {
      await api.toggleApiKey(id, !current);
      setApiKeys(keys => keys.map(k => k.id === id ? { ...k, isActive: !current } : k));
      playSound(!current ? 'automation.active' : 'automation.paused');
      setToastMessage(`API key ${!current ? 'enabled' : 'disabled'}.`);
    } catch (err: any) {
      playSound('notifications.error');
      setToastMessage(err.message || 'Failed to toggle key');
    }
  };

  const handleDeleteKey = async (id: string) => {
    if (!confirm('Are you sure you want to revoke this API key? External automations using this key will immediately fail.')) return;
    try {
      await api.deleteApiKey(id);
      setApiKeys(keys => keys.filter(k => k.id !== id));
      playSound('notifications.deleteComplete');
      setToastMessage('API key revoked.');
    } catch (err: any) {
      playSound('notifications.error');
      setToastMessage(err.message || 'Failed to revoke key');
    }
  };

  // Business Hours Option Mode: 'standard' or 'custom'
  const [hoursMode, setHoursMode] = useState<'standard' | 'custom'>('standard');

  // Local state for standard hours form
  const [standardHours, setStandardHours] = useState({
    open: '08:00',
    close: '17:00',
    workDays: ['monday', 'tuesday', 'wednesday', 'thursday', 'friday'],
  });

  // Local state for custom daily hours
  const [customHours, setCustomHours] = useState(state.settings.businessHours);

  // Business profile state
  const [profile, setProfile] = useState({
    businessName: state.settings.businessName,
    industry: state.settings.industry,
    phone: state.settings.phone,
    address: state.settings.address,
    timezone: state.settings.timezone,
    currency: state.settings.currency,
  });

  // Appointment preferences state
  const [aptPreferences, setAptPreferences] = useState({
    appointmentDuration: state.settings.appointmentDuration,
    bufferTime: state.settings.bufferTime,
  });

  // Notifications state
  const [notifications, setNotifications] = useState(state.settings.notifications);

  // Security / PIN state
  const [currentPinInput, setCurrentPinInput] = useState('');
  const [newPinInput, setNewPinInput] = useState('');
  const [confirmPinInput, setConfirmPinInput] = useState('');
  const [pinError, setPinError] = useState('');

  const [toastMessage, setToastMessage] = useState<string | null>(null);

  const daysOfWeek = [
    { key: 'monday', label: 'Monday' },
    { key: 'tuesday', label: 'Tuesday' },
    { key: 'wednesday', label: 'Wednesday' },
    { key: 'thursday', label: 'Thursday' },
    { key: 'friday', label: 'Friday' },
    { key: 'saturday', label: 'Saturday' },
    { key: 'sunday', label: 'Sunday' },
  ];

  // Business Branding state
  const [brandingName, setBrandingName] = useState(state.settings.businessName);
  const [brandingLogoUrl, setBrandingLogoUrl] = useState(state.settings.logoUrl || '');
  const [logoTestStatus, setLogoTestStatus] = useState<'idle' | 'loading' | 'valid' | 'error'>('idle');
  const [logoErrorMsg, setLogoErrorMsg] = useState('');
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const handleFileUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    if (!file.type.startsWith('image/')) {
      setLogoTestStatus('error');
      setLogoErrorMsg('File must be an image (PNG, JPG, SVG, WebP).');
      return;
    }

    if (file.size > 5 * 1024 * 1024) {
      setLogoTestStatus('error');
      setLogoErrorMsg('Image size exceeds 5MB limit.');
      return;
    }

    const reader = new FileReader();
    setLogoTestStatus('loading');
    reader.onload = (event) => {
      const dataUrl = event.target?.result as string;
      if (dataUrl) {
        setBrandingLogoUrl(dataUrl);
        setLogoTestStatus('valid');
        setLogoErrorMsg('');
      }
    };
    reader.onerror = () => {
      setLogoTestStatus('error');
      setLogoErrorMsg('Failed to read image file.');
    };
    reader.readAsDataURL(file);
  };

  // Preset sample brands for instant testing
  const samplePresets = [
    {
      name: 'Apex Roofing',
      logoUrl: 'data:image/svg+xml;utf8,<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100" fill="none"><rect width="100" height="100" rx="20" fill="%231E293B"/><path d="M50 22L18 52H32V78H68V52H82L50 22Z" fill="%2338BDF8"/><path d="M42 78V58H58V78H42Z" fill="%230F172A"/></svg>',
      desc: 'Roofing Contractor',
    },
    {
      name: 'Elite Insurance Group',
      logoUrl: 'data:image/svg+xml;utf8,<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100" fill="none"><rect width="100" height="100" rx="20" fill="%230F172A"/><path d="M50 18L78 30V54C78 70 66 84 50 88C34 84 22 70 22 54V30L50 18Z" fill="%23F59E0B"/><path d="M44 58L34 48L38 44L44 50L60 34L64 38L44 58Z" fill="%230F172A"/></svg>',
      desc: 'Commercial & Life Underwriters',
    },
    {
      name: 'Sunshine Dental Care',
      logoUrl: 'data:image/svg+xml;utf8,<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100" fill="none"><rect width="100" height="100" rx="20" fill="%23087F5B"/><circle cx="50" cy="50" r="26" fill="%23FEF08A"/><path d="M50 32C42 32 36 38 36 46C36 55 42 68 45 74C46 76 49 76 50 74C51 76 54 76 55 74C58 68 64 55 64 46C64 38 58 32 50 32Z" fill="%23087F5B"/></svg>',
      desc: 'Cosmetic Dentistry',
    },
  ];

  const handleLogoUrlChange = (value: string) => {
    setBrandingLogoUrl(value);
    const trimmed = value.trim();
    if (!trimmed) {
      setLogoTestStatus('idle');
      setLogoErrorMsg('');
    } else {
      setLogoTestStatus('loading');
      setLogoErrorMsg('');
    }
  };

  // Test logo URL validity asynchronously when input changes
  useEffect(() => {
    const trimmed = brandingLogoUrl.trim();
    if (!trimmed) return;

    let cancelled = false;
    const testImg = new Image();

    testImg.onload = () => {
      if (!cancelled) {
        setLogoTestStatus('valid');
        setLogoErrorMsg('');
      }
    };

    testImg.onerror = () => {
      if (!cancelled) {
        setLogoTestStatus('error');
        setLogoErrorMsg('Image failed to load. Please check the URL (must be PNG, JPG, SVG, or WebP).');
      }
    };

    testImg.src = trimmed;

    return () => {
      cancelled = true;
    };
  }, [brandingLogoUrl]);

  const handleSaveBranding = (e: React.FormEvent) => {
    e.preventDefault();
    const cleanUrl = brandingLogoUrl.trim();
    const cleanName = brandingName.trim() || 'My Business';

    if (cleanUrl && logoTestStatus === 'error') {
      playSound('notifications.error');
      setToastMessage('Cannot save branding: Image is invalid. Current branding preserved.');
      return;
    }

    const finalLogoUrl = cleanUrl || undefined;

    dispatch({
      type: 'UPDATE_SETTINGS',
      settings: {
        businessName: cleanName,
        logoUrl: finalLogoUrl,
      },
    });

    api.updateSettings({
      businessName: cleanName,
      logoUrl: finalLogoUrl,
    }).catch(err => console.error('Failed to save branding to backend:', err));

    setProfile(prev => ({ ...prev, businessName: cleanName }));
    playSound('settings.saved');
    setToastMessage('Business branding applied across the entire CRM!');
  };

  const handleRemoveLogo = () => {
    setBrandingLogoUrl('');
    setLogoTestStatus('idle');
    setLogoErrorMsg('');
    dispatch({
      type: 'UPDATE_SETTINGS',
      settings: {
        logoUrl: undefined,
      },
    });
    api.updateSettings({
      logoUrl: '' as any,
    }).catch(err => console.error('Failed to remove logo from backend:', err));
    playSound('notifications.deleteComplete');
    setToastMessage('Logo removed. Monogram badge fallback is now active.');
  };

  const handleApplyPreset = (preset: typeof samplePresets[0]) => {
    setBrandingName(preset.name);
    setBrandingLogoUrl(preset.logoUrl);
    dispatch({
      type: 'UPDATE_SETTINGS',
      settings: {
        businessName: preset.name,
        logoUrl: preset.logoUrl,
      },
    });
    setProfile(prev => ({ ...prev, businessName: preset.name }));
    playSound('settings.saved');
    setToastMessage(`Switched branding to "${preset.name}"`);
  };

  const handleSaveProfile = (e: React.FormEvent) => {
    e.preventDefault();
    dispatch({ type: 'UPDATE_SETTINGS', settings: profile });
    setBrandingName(profile.businessName);
    playSound('settings.saved');
    setToastMessage('Business profile details updated successfully');
  };

  const handleSaveStandardHours = (e: React.FormEvent) => {
    e.preventDefault();
    const newWeeklySchedule: typeof state.settings.businessHours = { ...state.settings.businessHours };
    daysOfWeek.forEach(({ key }) => {
      const isWorking = standardHours.workDays.includes(key);
      newWeeklySchedule[key] = {
        open: standardHours.open,
        close: standardHours.close,
        closed: !isWorking,
      };
    });
    dispatch({ type: 'UPDATE_SETTINGS', settings: { businessHours: newWeeklySchedule } });
    setCustomHours(newWeeklySchedule);
    playSound('settings.saved');
    setToastMessage('Standard business hours saved across selected days');
  };

  const handleSaveCustomHours = (e: React.FormEvent) => {
    e.preventDefault();
    dispatch({ type: 'UPDATE_SETTINGS', settings: { businessHours: customHours } });
    playSound('settings.saved');
    setToastMessage('Day-by-day customized schedule saved');
  };

  const handleSaveAptPreferences = (e: React.FormEvent) => {
    e.preventDefault();
    dispatch({ type: 'UPDATE_SETTINGS', settings: aptPreferences });
    playSound('settings.saved');
    setToastMessage('Appointment scheduling preferences updated');
  };

  const handleToggleNotification = (key: keyof typeof notifications) => {
    const nextEnabled = !notifications[key];
    const updated = { ...notifications, [key]: nextEnabled };
    setNotifications(updated);
    dispatch({ type: 'UPDATE_SETTINGS', settings: { notifications: updated } });
    playSound(nextEnabled ? 'interface.toggleOn' : 'interface.toggleOff');
    setToastMessage('Notification settings updated');
  };

  const handleChangePin = async (e: React.FormEvent) => {
    e.preventDefault();
    setPinError('');

    if (newPinInput.length !== 6 || !/^\d+$/.test(newPinInput)) {
      playSound('auth.pinRejected');
      setPinError('New PIN must be exactly 6 numerical digits.');
      return;
    }
    if (newPinInput !== confirmPinInput) {
      playSound('auth.pinRejected');
      setPinError('New PIN and confirmation do not match.');
      return;
    }

    try {
      const res = await api.changePin(currentPinInput, newPinInput);
      if (res.success) {
        dispatch({ type: 'CHANGE_PIN', newPin: newPinInput });
        setCurrentPinInput('');
        setNewPinInput('');
        setConfirmPinInput('');
        playSound('auth.complete');
        setToastMessage('6-digit Access PIN changed successfully');
      } else {
        playSound('auth.pinRejected');
        setPinError(res.message || 'Failed to update PIN');
      }
    } catch (err: any) {
      playSound('auth.pinRejected');
      setPinError(err.message || 'Current PIN is incorrect.');
    }
  };

  return (
    <div className="space-y-6">
      {/* Header */}
      <div style={staggerStyle(0, 260)}>
        <h2 className="text-xl font-semibold text-surface-900 tracking-tight">Business Settings & Preferences</h2>
        <p className="text-sm text-surface-500 mt-0.5">
          Manage business operating hours, appointment availability, and secure PIN access
        </p>
      </div>

      {/* Main Settings Navigation Tabs */}
      <div className="flex border-b border-surface-200 gap-6 overflow-x-auto" style={staggerStyle(65, 250)}>
        <button
          onClick={() => handleSelectSection('branding')}
          className={`pb-3 text-sm font-semibold flex items-center gap-2 transition-all cursor-pointer whitespace-nowrap border-b-2 ${
            activeSection === 'branding'
              ? 'border-primary-600 text-primary-600'
              : 'border-transparent text-surface-500 hover:text-surface-800'
          }`}
        >
          <Palette size={16} /> Business Branding
        </button>
        <button
          onClick={() => handleSelectSection('hours')}
          className={`pb-3 text-sm font-semibold flex items-center gap-2 transition-all cursor-pointer whitespace-nowrap border-b-2 ${
            activeSection === 'hours'
              ? 'border-primary-600 text-primary-600'
              : 'border-transparent text-surface-500 hover:text-surface-800'
          }`}
        >
          <Clock size={16} /> Business Hours
        </button>
        <button
          onClick={() => handleSelectSection('profile')}
          className={`pb-3 text-sm font-semibold flex items-center gap-2 transition-all cursor-pointer whitespace-nowrap border-b-2 ${
            activeSection === 'profile'
              ? 'border-primary-600 text-primary-600'
              : 'border-transparent text-surface-500 hover:text-surface-800'
          }`}
        >
          <Building2 size={16} /> Business Profile
        </button>
        <button
          onClick={() => handleSelectSection('appointments')}
          className={`pb-3 text-sm font-semibold flex items-center gap-2 transition-all cursor-pointer whitespace-nowrap border-b-2 ${
            activeSection === 'appointments'
              ? 'border-primary-600 text-primary-600'
              : 'border-transparent text-surface-500 hover:text-surface-800'
          }`}
        >
          <Calendar size={16} /> Booking & Availability
        </button>
        <button
          onClick={() => handleSelectSection('security')}
          className={`pb-3 text-sm font-semibold flex items-center gap-2 transition-all cursor-pointer whitespace-nowrap border-b-2 ${
            activeSection === 'security'
              ? 'border-primary-600 text-primary-600'
              : 'border-transparent text-surface-500 hover:text-surface-800'
          }`}
        >
          <Lock size={16} /> PIN & Security
        </button>
        <button
          onClick={() => handleSelectSection('notifications')}
          className={`pb-3 text-sm font-semibold flex items-center gap-2 transition-all cursor-pointer whitespace-nowrap border-b-2 ${
            activeSection === 'notifications'
              ? 'border-primary-600 text-primary-600'
              : 'border-transparent text-surface-500 hover:text-surface-800'
          }`}
        >
          <Bell size={16} /> Alerts & Notifications
        </button>
        <button
          onClick={() => handleSelectSection('sound')}
          className={`pb-3 text-sm font-semibold flex items-center gap-2 transition-all cursor-pointer whitespace-nowrap border-b-2 ${
            activeSection === 'sound'
              ? 'border-primary-600 text-primary-600'
              : 'border-transparent text-surface-500 hover:text-surface-800'
          }`}
        >
          <Volume2 size={16} /> Sound & Audio
        </button>
        <button
          onClick={() => handleSelectSection('apikeys')}
          className={`pb-3 text-sm font-semibold flex items-center gap-2 transition-all cursor-pointer whitespace-nowrap border-b-2 ${
            activeSection === 'apikeys'
              ? 'border-primary-600 text-primary-600'
              : 'border-transparent text-surface-500 hover:text-surface-800'
          }`}
        >
          <Key size={16} /> API Keys & Webhooks
        </button>
      </div>

      {/* SECTION: Business Branding */}
      {activeSection === 'branding' && (
        <div key="section-branding" className="space-y-6" style={staggerStyle(110, 260)}>
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
            {/* Branding Form */}
            <div className="lg:col-span-7 space-y-6">
              <form onSubmit={handleSaveBranding} className="card space-y-6 shadow-xs">
                <div>
                  <h3 className="text-base font-semibold text-surface-900 flex items-center gap-2">
                    <Palette size={18} className="text-primary-600" />
                    White-Label Business Branding
                  </h3>
                  <p className="text-xs text-surface-500 mt-1 leading-relaxed">
                    Configure your business name and logo. This branding displays across the entire CRM, sidebar navigation, dashboard, login portal, and browser title.
                  </p>
                </div>

                {/* Business Name Field */}
                <div>
                  <label className="block text-xs font-semibold text-surface-700 uppercase tracking-wider mb-1.5">
                    Business Name
                  </label>
                  <input
                    type="text"
                    value={brandingName}
                    onChange={e => setBrandingName(e.target.value)}
                    placeholder="e.g. Apex Roofing"
                    className="w-full px-3.5 py-2.5 bg-surface-50 border border-surface-200 rounded-xl text-sm font-medium text-surface-900 focus:bg-white focus:border-primary-500 transition-all outline-none"
                    required
                  />
                  <p className="text-[11px] text-surface-500 mt-1">
                    This name is the primary visible identity of your CRM application.
                  </p>
                </div>

                {/* Business Logo URL Field */}
                <div>
                  <div className="flex items-center justify-between mb-1.5">
                    <label className="block text-xs font-semibold text-surface-700 uppercase tracking-wider">
                      Business Logo URL
                    </label>
                    {logoTestStatus === 'valid' && (
                      <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-emerald-700 bg-emerald-50 px-2 py-0.5 rounded-full border border-emerald-200">
                        <Check size={12} /> Image verified
                      </span>
                    )}
                    {logoTestStatus === 'loading' && (
                      <span className="inline-flex items-center gap-1.5 text-[11px] font-medium text-surface-600 bg-surface-100 px-2 py-0.5 rounded-full">
                        <Spinner sizeClassName="size-3.5" className="text-primary-600" label="Checking URL" />
                        Checking URL...
                      </span>
                    )}
                    {logoTestStatus === 'error' && (
                      <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-red-700 bg-red-50 px-2 py-0.5 rounded-full border border-red-200">
                        <AlertCircle size={12} /> Invalid image
                      </span>
                    )}
                  </div>
                  <div className="flex flex-col sm:flex-row gap-2">
                    <input
                      type="text"
                      value={brandingLogoUrl}
                      onChange={e => handleLogoUrlChange(e.target.value)}
                      placeholder="https://example.com/logo.png or upload image below"
                      className={`flex-1 px-3.5 py-2.5 bg-surface-50 border rounded-xl text-sm text-surface-900 focus:bg-white transition-all outline-none ${
                        logoTestStatus === 'error'
                          ? 'border-red-400 bg-red-50/20 focus:border-red-500'
                          : 'border-surface-200 focus:border-primary-500'
                      }`}
                    />
                    <input
                      type="file"
                      ref={fileInputRef}
                      accept="image/png,image/jpeg,image/svg+xml,image/webp"
                      onChange={handleFileUpload}
                      className="hidden"
                    />
                    <button
                      type="button"
                      onClick={() => fileInputRef.current?.click()}
                      className="btn-secondary flex items-center justify-center gap-1.5 text-xs py-2.5 px-3.5 shrink-0 cursor-pointer"
                      title="Upload business branding photo from your device"
                    >
                      <Upload size={14} /> Upload Photo
                    </button>
                  </div>
                  <p className="text-[11px] text-surface-500 mt-1">
                    Provide a direct image URL or upload an image file (PNG, JPG, SVG, WebP up to 5MB).
                  </p>
                  {logoErrorMsg && (
                    <div className="mt-2 text-xs text-red-600 flex items-start gap-1.5 p-2.5 bg-red-50 rounded-lg border border-red-200">
                      <AlertCircle size={14} className="flex-shrink-0 mt-0.5" />
                      <span>{logoErrorMsg}</span>
                    </div>
                  )}
                </div>

                {/* Instant Logo Canvas Preview */}
                <div className="p-4 bg-surface-50 border border-surface-200 rounded-xl">
                  <span className="block text-xs font-semibold text-surface-700 mb-2">
                    Current Configured Logo
                  </span>
                  <div className="flex items-center gap-4">
                    <div className="w-20 h-20 bg-white border border-surface-200 rounded-xl p-2 flex items-center justify-center shadow-xs overflow-hidden relative" style={{ backgroundImage: 'radial-gradient(#e5e7eb 1px, transparent 1px)', backgroundSize: '8px 8px' }}>
                      <BusinessLogo
                        logoUrl={brandingLogoUrl.trim() || undefined}
                        businessName={brandingName}
                        size="xl"
                      />
                    </div>
                    <div className="space-y-1">
                      <span className="text-xs font-semibold text-surface-900 block">
                        {brandingLogoUrl.trim() ? (logoTestStatus === 'error' ? 'Image error' : 'Custom Image Logo') : 'Monogram Badge (Default)'}
                      </span>
                      <p className="text-[11px] text-surface-500 max-w-xs">
                        {brandingLogoUrl.trim()
                          ? 'Rendered using object-contain with transparent canvas support.'
                          : 'When no logo URL is provided, an initials monogram badge in emerald green is generated automatically.'}
                      </p>
                      {brandingLogoUrl.trim() && (
                        <button
                          type="button"
                          onClick={handleRemoveLogo}
                          className="inline-flex items-center gap-1 text-xs text-red-600 hover:text-red-700 font-semibold cursor-pointer pt-1"
                        >
                          <Trash2 size={13} /> Remove Custom Logo
                        </button>
                      )}
                    </div>
                  </div>
                </div>

                {/* Actions */}
                <div className="flex items-center gap-3 pt-2">
                  <button
                    type="submit"
                    disabled={logoTestStatus === 'loading' || logoTestStatus === 'error'}
                    className={`btn-primary flex items-center gap-2 cursor-pointer ${
                      logoTestStatus === 'error' ? 'opacity-60 cursor-not-allowed' : ''
                    }`}
                  >
                    <Save size={16} /> Save & Apply Branding
                  </button>
                  {brandingLogoUrl && (
                    <button
                      type="button"
                      onClick={handleRemoveLogo}
                      className="btn-secondary flex items-center gap-2 text-red-600 hover:text-red-700 hover:border-red-300 cursor-pointer"
                    >
                      <Trash2 size={15} /> Remove Logo
                    </button>
                  )}
                </div>
              </form>

              {/* Sample Business Presets */}
              <div className="card space-y-3 shadow-xs">
                <div>
                  <h4 className="text-xs font-semibold text-surface-900 uppercase tracking-wider flex items-center gap-1.5">
                    <Sparkles size={14} className="text-amber-500" />
                    Quick One-Click Demo Presets
                  </h4>
                  <p className="text-xs text-surface-500 mt-0.5">
                    Click any preset to test white-label client branding instantly with valid SVG logos:
                  </p>
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                  {samplePresets.map(preset => (
                    <button
                      key={preset.name}
                      type="button"
                      onClick={() => handleApplyPreset(preset)}
                      className={`p-3 rounded-xl border text-left transition-all cursor-pointer flex flex-col gap-2 ${
                        state.settings.businessName === preset.name
                          ? 'border-primary-500 bg-primary-50/20 ring-1 ring-primary-500'
                          : 'border-surface-200 hover:border-surface-300 hover:bg-surface-50'
                      }`}
                    >
                      <div className="w-9 h-9 bg-white border border-surface-200 rounded-lg p-1 flex items-center justify-center shadow-2xs">
                        <img src={preset.logoUrl} alt={preset.name} className="w-full h-full object-contain" />
                      </div>
                      <div>
                        <span className="text-xs font-bold text-surface-900 block truncate">
                          {preset.name}
                        </span>
                        <span className="text-[10px] text-surface-500 block">
                          {preset.desc}
                        </span>
                      </div>
                    </button>
                  ))}
                </div>
              </div>
            </div>

            {/* Live Branding Preview */}
            <div className="lg:col-span-5 space-y-4">
              <div className="card space-y-4 shadow-xs sticky top-20">
                <div className="flex items-center justify-between border-b border-surface-200 pb-3">
                  <div>
                    <h3 className="text-sm font-semibold text-surface-900 flex items-center gap-1.5">
                      <Eye size={16} className="text-primary-600" />
                      Live Branding Preview
                    </h3>
                    <p className="text-[11px] text-surface-500 mt-0.5">
                      Real-time view of your client-facing identity
                    </p>
                  </div>
                  <span className="text-[10px] bg-primary-50 text-primary-700 font-semibold px-2 py-0.5 rounded-full border border-primary-100">
                    Client View
                  </span>
                </div>

                {/* 1. Expanded Sidebar Preview */}
                <div className="space-y-1.5">
                  <span className="text-[11px] font-semibold text-surface-600 uppercase tracking-wider block">
                    1. Expanded Sidebar Placement
                  </span>
                  <div className="border border-surface-200 rounded-xl bg-white overflow-hidden shadow-xs">
                    <div className="flex items-center justify-between h-14 px-3.5 border-b border-surface-100 bg-white">
                      <div className="flex items-center gap-2.5 min-w-0 pr-2">
                        <BusinessLogo
                          logoUrl={brandingLogoUrl.trim() || undefined}
                          businessName={brandingName}
                          size="sm"
                        />
                        <div className="min-w-0">
                          <span className="text-xs font-semibold text-surface-900 tracking-tight block truncate">
                            {brandingName || 'Business Name'}
                          </span>
                          <span className="text-[9px] text-surface-500 uppercase tracking-wider block font-medium">
                            Operations
                          </span>
                        </div>
                      </div>
                      <div className="p-1 rounded text-surface-400 border border-surface-100">
                        <ChevronLeft size={14} />
                      </div>
                    </div>
                    <div className="p-3 bg-surface-50/50 space-y-1">
                      <div className="h-6 w-3/4 bg-primary-50 rounded-md border border-primary-100 flex items-center px-2 text-[10px] font-medium text-primary-800">
                        Dashboard
                      </div>
                      <div className="h-6 w-1/2 bg-white rounded-md border border-surface-200 flex items-center px-2 text-[10px] text-surface-500">
                        Leads
                      </div>
                    </div>
                  </div>
                </div>

                {/* 2. Collapsed Sidebar Preview */}
                <div className="space-y-1.5">
                  <span className="text-[11px] font-semibold text-surface-600 uppercase tracking-wider block">
                    2. Collapsed Sidebar Placement (72px)
                  </span>
                  <div className="flex items-center gap-3">
                    <div className="w-[72px] h-14 border border-surface-200 rounded-xl bg-white flex items-center justify-center shadow-xs">
                      <BusinessLogo
                        logoUrl={brandingLogoUrl.trim() || undefined}
                        businessName={brandingName}
                        size="sm"
                      />
                    </div>
                    <span className="text-xs text-surface-500">
                      Iconic monogram or logo badge when sidebar is collapsed
                    </span>
                  </div>
                </div>

                {/* 3. Login / PIN Screen Preview */}
                <div className="space-y-1.5">
                  <span className="text-[11px] font-semibold text-surface-600 uppercase tracking-wider block">
                    3. Sign-In / PIN Screen Branding
                  </span>
                  <div className="border border-surface-200 rounded-xl bg-gradient-to-b from-surface-50 to-white p-5 text-center shadow-xs">
                    <div className="flex justify-center mb-2.5">
                      <BusinessLogo
                        logoUrl={brandingLogoUrl.trim() || undefined}
                        businessName={brandingName}
                        size="lg"
                      />
                    </div>
                    <h4 className="text-sm font-bold text-surface-900 tracking-tight">
                      {brandingName || 'Business Name'}
                    </h4>
                    <p className="text-[10px] text-surface-500 mt-0.5">
                      Business Operations & Lead Portal
                    </p>
                    <div className="mt-3.5 flex justify-center gap-1.5">
                      {[1, 2, 3, 4, 5, 6].map(i => (
                        <div
                          key={i}
                          className="w-4 h-4 rounded-full border border-surface-300 bg-surface-100"
                        />
                      ))}
                    </div>
                  </div>
                </div>

                {/* White-Label Guarantee Callout */}
                <div className="p-3 bg-emerald-50/60 border border-emerald-100 rounded-xl flex items-start gap-2 text-xs text-emerald-900">
                  <ShieldCheck size={16} className="text-emerald-700 flex-shrink-0 mt-0.5" />
                  <p className="text-[11px] leading-relaxed">
                    <strong>100% White-Label:</strong> External agency branding is completely hidden. The CRM presents strictly under your client's custom business name, logo, and identity.
                  </p>
                </div>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* SECTION: Business Hours */}
      {activeSection === 'hours' && (
        <div key="section-hours" className="card space-y-6 shadow-xs max-w-3xl" style={staggerStyle(110, 260)}>
          <div>
            <h3 className="text-base font-semibold text-surface-900">Configure Business Hours</h3>
            <p className="text-xs text-surface-500 mt-0.5">
              Choose how you prefer to set your weekly working schedule.
            </p>
          </div>

          {/* TWO PRIMARY PROFESSIONAL OPTIONS */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <button
              type="button"
              onClick={() => {
                if (hoursMode !== 'standard') playSound('interface.tabSelect');
                setHoursMode('standard');
              }}
              className={`p-4 rounded-2xl border-2 text-left transition-all cursor-pointer ${
                hoursMode === 'standard'
                  ? 'border-primary-500 bg-primary-50/20'
                  : 'border-surface-200 hover:border-surface-300'
              }`}
            >
              <div className="flex items-center justify-between mb-2">
                <span className="font-semibold text-sm text-surface-900">
                  Option 1: Set Standard Hours
                </span>
                {hoursMode === 'standard' && (
                  <span className="w-5 h-5 rounded-full bg-primary-600 text-white flex items-center justify-center">
                    <Check size={12} />
                  </span>
                )}
              </div>
              <p className="text-xs text-surface-500 leading-relaxed">
                Apply consistent opening and closing times across your primary business days with one click.
              </p>
            </button>

            <button
              type="button"
              onClick={() => {
                if (hoursMode !== 'custom') playSound('interface.tabSelect');
                setHoursMode('custom');
              }}
              className={`p-4 rounded-2xl border-2 text-left transition-all cursor-pointer ${
                hoursMode === 'custom'
                  ? 'border-primary-500 bg-primary-50/20'
                  : 'border-surface-200 hover:border-surface-300'
              }`}
            >
              <div className="flex items-center justify-between mb-2">
                <span className="font-semibold text-sm text-surface-900">
                  Option 2: Customize by Day
                </span>
                {hoursMode === 'custom' && (
                  <span className="w-5 h-5 rounded-full bg-primary-600 text-white flex items-center justify-center">
                    <Check size={12} />
                  </span>
                )}
              </div>
              <p className="text-xs text-surface-500 leading-relaxed">
                Define distinct schedules for each day of the week (e.g. half-day Friday or Saturday morning).
              </p>
            </button>
          </div>

          {/* OPTION 1 CONTENT */}
          {hoursMode === 'standard' ? (
            <form onSubmit={handleSaveStandardHours} className="space-y-5 pt-3 border-t border-surface-100">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="text-xs font-semibold text-surface-700 block mb-1">Standard Opening Time</label>
                  <input
                    type="time"
                    value={standardHours.open}
                    onChange={e => setStandardHours({ ...standardHours, open: e.target.value })}
                    className="input text-xs"
                  />
                </div>
                <div>
                  <label className="text-xs font-semibold text-surface-700 block mb-1">Standard Closing Time</label>
                  <input
                    type="time"
                    value={standardHours.close}
                    onChange={e => setStandardHours({ ...standardHours, close: e.target.value })}
                    className="input text-xs"
                  />
                </div>
              </div>

              <div>
                <label className="text-xs font-semibold text-surface-700 block mb-2">Active Working Days</label>
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                  {daysOfWeek.map(({ key, label }) => {
                    const isChecked = standardHours.workDays.includes(key);
                    return (
                      <label
                        key={key}
                        className={`flex items-center gap-2 p-3 rounded-xl border text-xs cursor-pointer select-none transition-colors ${
                          isChecked
                            ? 'bg-primary-50/40 border-primary-300 text-primary-900 font-medium'
                            : 'border-surface-200 text-surface-500'
                        }`}
                      >
                        <input
                          type="checkbox"
                          checked={isChecked}
                          onChange={() => {
                            if (isChecked) {
                              playSound('interface.checkboxOff');
                              setStandardHours({
                                ...standardHours,
                                workDays: standardHours.workDays.filter(d => d !== key),
                              });
                            } else {
                              playSound('interface.checkboxOn');
                              setStandardHours({
                                ...standardHours,
                                workDays: [...standardHours.workDays, key],
                              });
                            }
                          }}
                          className="rounded text-primary-600"
                        />
                        <span>{label}</span>
                      </label>
                    );
                  })}
                </div>
              </div>

              <div className="flex justify-end pt-3">
                <button type="submit" className="btn-primary text-xs py-2 px-4">
                  <Save size={14} /> Save Standard Schedule
                </button>
              </div>
            </form>
          ) : (
            /* OPTION 2 CONTENT */
            <form onSubmit={handleSaveCustomHours} className="space-y-3 pt-3 border-t border-surface-100">
              {daysOfWeek.map(({ key, label }) => {
                const dayConfig = customHours[key] || { open: '09:00', close: '17:00', closed: false };
                return (
                  <div
                    key={key}
                    className="flex flex-col sm:flex-row sm:items-center justify-between p-3 rounded-xl border border-surface-200/80 gap-3"
                  >
                    <div className="w-28">
                      <span className="text-xs font-semibold text-surface-900 block">{label}</span>
                    </div>

                    <div className="flex items-center gap-2">
                      <input
                        type="time"
                        disabled={dayConfig.closed}
                        value={dayConfig.open}
                        onChange={e => {
                          setCustomHours({
                            ...customHours,
                            [key]: { ...dayConfig, open: e.target.value },
                          });
                        }}
                        className="input !w-auto text-xs py-1"
                      />
                      <span className="text-xs text-surface-400">to</span>
                      <input
                        type="time"
                        disabled={dayConfig.closed}
                        value={dayConfig.close}
                        onChange={e => {
                          setCustomHours({
                            ...customHours,
                            [key]: { ...dayConfig, close: e.target.value },
                          });
                        }}
                        className="input !w-auto text-xs py-1"
                      />
                    </div>

                    <label className="flex items-center gap-2 text-xs text-surface-600 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={dayConfig.closed}
                        onChange={e => {
                          playSound(e.target.checked ? 'interface.checkboxOn' : 'interface.checkboxOff');
                          setCustomHours({
                            ...customHours,
                            [key]: { ...dayConfig, closed: e.target.checked },
                          });
                        }}
                        className="rounded text-primary-600"
                      />
                      <span>Mark Closed</span>
                    </label>
                  </div>
                );
              })}

              <div className="flex justify-end pt-3">
                <button type="submit" className="btn-primary text-xs py-2 px-4">
                  <Save size={14} /> Save Custom Hours
                </button>
              </div>
            </form>
          )}
        </div>
      )}

      {/* SECTION: Business Profile */}
      {activeSection === 'profile' && (
        <div key="section-profile" className="card space-y-5 shadow-xs max-w-2xl" style={staggerStyle(110, 260)}>
          <h3 className="text-base font-semibold text-surface-900">Business Profile Details</h3>
          <form onSubmit={handleSaveProfile} className="space-y-4">
            <div>
              <label className="text-xs font-semibold text-surface-700 block mb-1">Company / Practice Name</label>
              <input
                type="text"
                required
                value={profile.businessName}
                onChange={e => setProfile({ ...profile, businessName: e.target.value })}
                className="input"
              />
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="text-xs font-semibold text-surface-700 block mb-1">Industry</label>
                <input
                  type="text"
                  value={profile.industry}
                  onChange={e => setProfile({ ...profile, industry: e.target.value })}
                  className="input"
                />
              </div>
              <div>
                <label className="text-xs font-semibold text-surface-700 block mb-1">Main Phone Number</label>
                <input
                  type="tel"
                  value={profile.phone}
                  onChange={e => setProfile({ ...profile, phone: e.target.value })}
                  className="input"
                />
              </div>
            </div>

            <div>
              <label className="text-xs font-semibold text-surface-700 block mb-1">Physical Business Address</label>
              <input
                type="text"
                value={profile.address}
                onChange={e => setProfile({ ...profile, address: e.target.value })}
                className="input"
              />
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="text-xs font-semibold text-surface-700 block mb-1">Operating Timezone</label>
                <select
                  value={profile.timezone}
                  onChange={e => setProfile({ ...profile, timezone: e.target.value })}
                  className="input text-xs"
                >
                  <option value="America/Chicago">Central Time (US & Canada)</option>
                  <option value="America/New_York">Eastern Time (US & Canada)</option>
                  <option value="America/Denver">Mountain Time (US & Canada)</option>
                  <option value="America/Los_Angeles">Pacific Time (US & Canada)</option>
                  <option value="Europe/London">London (GMT)</option>
                </select>
              </div>
              <div>
                <label className="text-xs font-semibold text-surface-700 block mb-1">Preferred Currency</label>
                <select
                  value={profile.currency}
                  onChange={e => setProfile({ ...profile, currency: e.target.value })}
                  className="input text-xs"
                >
                  <option value="USD">USD ($)</option>
                  <option value="EUR">EUR (€)</option>
                  <option value="GBP">GBP (£)</option>
                </select>
              </div>
            </div>

            <div className="flex justify-end pt-3">
              <button type="submit" className="btn-primary text-xs py-2 px-4">
                <Save size={14} /> Save Profile
              </button>
            </div>
          </form>
        </div>
      )}

      {/* SECTION: Booking & Availability */}
      {activeSection === 'appointments' && (
        <div key="section-appointments" className="card space-y-5 shadow-xs max-w-2xl" style={staggerStyle(110, 260)}>
          <h3 className="text-base font-semibold text-surface-900">Appointment Scheduling Preferences</h3>
          <form onSubmit={handleSaveAptPreferences} className="space-y-4">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label className="text-xs font-semibold text-surface-700 block mb-1">
                  Default Consultation Duration
                </label>
                <select
                  value={aptPreferences.appointmentDuration}
                  onChange={e => setAptPreferences({ ...aptPreferences, appointmentDuration: Number(e.target.value) })}
                  className="input text-xs"
                >
                  <option value={15}>15 Minutes</option>
                  <option value={30}>30 Minutes</option>
                  <option value={45}>45 Minutes</option>
                  <option value={60}>60 Minutes</option>
                </select>
              </div>
              <div>
                <label className="text-xs font-semibold text-surface-700 block mb-1">
                  Buffer Time Between Meetings
                </label>
                <select
                  value={aptPreferences.bufferTime}
                  onChange={e => setAptPreferences({ ...aptPreferences, bufferTime: Number(e.target.value) })}
                  className="input text-xs"
                >
                  <option value={0}>No Buffer (Back-to-back)</option>
                  <option value={10}>10 Minutes</option>
                  <option value={15}>15 Minutes</option>
                  <option value={30}>30 Minutes</option>
                </select>
              </div>
            </div>

            <div className="p-3.5 rounded-xl bg-surface-50 border border-surface-200 text-xs text-surface-600">
              <strong>Automated Booking Rules:</strong> AI agents respect these buffer times when offering appointment slots over phone and WhatsApp.
            </div>

            <div className="flex justify-end pt-2">
              <button type="submit" className="btn-primary text-xs py-2 px-4">
                <Save size={14} /> Save Booking Rules
              </button>
            </div>
          </form>
        </div>
      )}

      {/* SECTION: PIN & Security */}
      {activeSection === 'security' && (
        <div key="section-security" className="card space-y-5 shadow-xs max-w-lg" style={staggerStyle(110, 260)}>
          <div>
            <h3 className="text-base font-semibold text-surface-900">Private Access 6-Digit PIN</h3>
            <p className="text-xs text-surface-500 mt-0.5">
              Change the PIN used to enter the owner dashboard from private links.
            </p>
          </div>

          <form onSubmit={handleChangePin} className="space-y-4">
            <div>
              <label className="text-xs font-semibold text-surface-700 block mb-1">Current PIN *</label>
              <input
                type="password"
                maxLength={6}
                required
                value={currentPinInput}
                onChange={e => setCurrentPinInput(e.target.value)}
                placeholder="Current 6-digit PIN"
                className="input font-mono tracking-widest text-center text-lg"
              />
            </div>

            <div>
              <label className="text-xs font-semibold text-surface-700 block mb-1">New 6-Digit PIN *</label>
              <input
                type="password"
                maxLength={6}
                required
                value={newPinInput}
                onChange={e => setNewPinInput(e.target.value)}
                placeholder="New 6 digits"
                className="input font-mono tracking-widest text-center text-lg"
              />
            </div>

            <div>
              <label className="text-xs font-semibold text-surface-700 block mb-1">Confirm New PIN *</label>
              <input
                type="password"
                maxLength={6}
                required
                value={confirmPinInput}
                onChange={e => setConfirmPinInput(e.target.value)}
                placeholder="Repeat new 6 digits"
                className="input font-mono tracking-widest text-center text-lg"
              />
            </div>

            {pinError && (
              <p className="text-xs text-danger-600 font-medium">{pinError}</p>
            )}

            <div className="flex justify-end pt-2">
              <button type="submit" className="btn-primary text-xs py-2 px-4">
                Update Security PIN
              </button>
            </div>
          </form>
        </div>
      )}

      {/* SECTION: Alerts & Notifications */}
      {activeSection === 'notifications' && (
        <div key="section-notifications" className="card space-y-4 shadow-xs max-w-2xl" style={staggerStyle(110, 260)}>
          <h3 className="text-base font-semibold text-surface-900">Owner Alert Preferences</h3>
          <div className="space-y-3">
            {[
              { key: 'newLeads', title: 'New Incoming Leads', desc: 'Notify immediately when an ad form or website inquiry is captured.' },
              { key: 'appointments', title: 'Appointment Bookings & Reschedules', desc: 'Instant alert when a patient confirms or modifies a consultation.' },
              { key: 'deals', title: 'Pending Deal Sales Decisions', desc: 'Alert when an appointment concludes and awaits contract confirmation.' },
              { key: 'failedAutomations', title: 'Automation Delivery Exceptions', desc: 'Receive prompt alerts if a WhatsApp or SMS delivery encounters an error.' },
              { key: 'dailySummary', title: 'Daily Evening Business Digest', desc: 'Summary of daily revenues, booked appointments, and recovered calls.' },
            ].map(item => {
              const k = item.key as keyof typeof notifications;
              const isEnabled = notifications[k];
              return (
                <div
                  key={item.key}
                  onClick={() => handleToggleNotification(k)}
                  className="flex items-start justify-between p-3.5 rounded-xl border border-surface-200/80 hover:bg-surface-50 transition-colors cursor-pointer"
                >
                  <div>
                    <h5 className="text-xs font-semibold text-surface-900">{item.title}</h5>
                    <p className="text-xs text-surface-500 mt-0.5">{item.desc}</p>
                  </div>
                  <input
                    type="checkbox"
                    checked={isEnabled}
                    onChange={() => {}}
                    className="rounded text-primary-600 mt-1 cursor-pointer"
                  />
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* SECTION: Sound & Audio */}
      {activeSection === 'sound' && (
        <div key="section-sound" className="space-y-6 max-w-4xl" style={staggerStyle(110, 260)}>
          {/* Global Controls Card */}
          <div className="card space-y-5 shadow-xs">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-4 border-b border-surface-100">
              <div>
                <h3 className="text-base font-semibold text-surface-900 flex items-center gap-2">
                  <Volume2 size={18} className="text-primary-600" />
                  Global Sound & Audio Preferences
                </h3>
                <p className="text-xs text-surface-500 mt-0.5">
                  Restrained acoustic feedback engineered for business focus. Changes apply immediately and persist across sessions.
                </p>
              </div>
              <button
                type="button"
                onClick={() => {
                  resetToDefaults();
                  playSound('settings.saved');
                  setToastMessage('Audio preferences restored to defaults (22% volume).');
                }}
                className="btn-secondary text-xs py-1.5 px-3 flex items-center gap-1.5 self-start sm:self-center cursor-pointer"
              >
                <RotateCcw size={13} /> Reset to Defaults
              </button>
            </div>

            {/* Master Toggle + Reduced-Sound Toggle */}
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div className="flex items-center justify-between p-4 rounded-xl border border-surface-200/80 bg-surface-50/50">
                <div className="flex items-start gap-3 pr-3">
                  <div className={`p-2 rounded-lg ${!audioSettings.muted ? 'bg-primary-50 text-primary-600' : 'bg-surface-200 text-surface-500'}`}>
                    {audioSettings.muted ? <VolumeX size={16} /> : <Volume2 size={16} />}
                  </div>
                  <div>
                    <h4 className="text-xs font-semibold text-surface-900">Master Sound Effects</h4>
                    <p className="text-[11px] text-surface-500 mt-0.5">
                      {audioSettings.muted
                        ? 'All CRM sound effects are currently muted.'
                        : 'Interface, workflow, and notification audio is enabled.'}
                    </p>
                  </div>
                </div>
                <button
                  type="button"
                  role="switch"
                  aria-checked={!audioSettings.muted}
                  aria-label="Toggle Master Sound Effects"
                  onClick={() => setMuted(!audioSettings.muted)}
                  className={`relative inline-flex h-6 w-11 shrink-0 items-center rounded-full transition-colors cursor-pointer ${
                    !audioSettings.muted ? 'bg-primary-600' : 'bg-surface-300'
                  }`}
                >
                  <span
                    className={`inline-block h-4 w-4 transform rounded-full bg-white shadow-xs transition-transform ${
                      !audioSettings.muted ? 'translate-x-6' : 'translate-x-1'
                    }`}
                  />
                </button>
              </div>

              <div className="flex items-center justify-between p-4 rounded-xl border border-surface-200/80 bg-surface-50/50">
                <div className="pr-3">
                  <h4 className="text-xs font-semibold text-surface-900">Reduced-Sound Mode</h4>
                  <p className="text-[11px] text-surface-500 mt-0.5">
                    Limits audio strictly to critical confirmations, errors, and sidebar navigation clicks.
                  </p>
                </div>
                <button
                  type="button"
                  role="switch"
                  aria-checked={audioSettings.reducedSoundMode}
                  aria-label="Toggle Reduced-Sound Mode"
                  onClick={() => {
                    const next = !audioSettings.reducedSoundMode;
                    setReducedSoundMode(next);
                    playSound(next ? 'interface.toggleOn' : 'interface.toggleOff');
                  }}
                  className={`relative inline-flex h-6 w-11 shrink-0 items-center rounded-full transition-colors cursor-pointer ${
                    audioSettings.reducedSoundMode ? 'bg-primary-600' : 'bg-surface-300'
                  }`}
                >
                  <span
                    className={`inline-block h-4 w-4 transform rounded-full bg-white shadow-xs transition-transform ${
                      audioSettings.reducedSoundMode ? 'translate-x-6' : 'translate-x-1'
                    }`}
                  />
                </button>
              </div>
            </div>

            {/* Master Volume Slider */}
            <div className="p-4 rounded-xl border border-surface-200/80 bg-white space-y-3">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                <div>
                  <label htmlFor="master-volume-slider" className="text-xs font-semibold text-surface-900 block">
                    Master Volume Level
                  </label>
                  <p className="text-[11px] text-surface-500">
                    Recommended subtle level is 18%–28% for extended daily CRM operation.
                  </p>
                </div>
                <div className="flex items-center gap-2.5">
                  <span className="font-mono text-xs font-bold text-primary-700 bg-primary-50 border border-primary-200/60 px-2.5 py-1 rounded-lg">
                    {Math.round(audioSettings.masterVolume * 100)}%
                  </span>
                  <button
                    type="button"
                    disabled={audioSettings.muted || audioSettings.masterVolume <= 0}
                    onClick={() => previewSound('notifications.info')}
                    className="btn-secondary text-xs py-1 px-2.5 flex items-center gap-1 cursor-pointer disabled:opacity-50"
                  >
                    <Play size={12} /> Test Level
                  </button>
                </div>
              </div>
              <input
                id="master-volume-slider"
                type="range"
                min={0}
                max={100}
                step={1}
                value={Math.round(audioSettings.masterVolume * 100)}
                onChange={e => setMasterVolume(Number(e.target.value) / 100)}
                className="w-full accent-[#087F5B] cursor-pointer"
              />
              <div className="flex justify-between text-[10px] font-mono text-surface-400">
                <span>0% (Silent)</span>
                <span>22% (Default Subtle)</span>
                <span>50%</span>
                <span>100%</span>
              </div>
            </div>
          </div>

          {/* Sound Categories Card */}
          <div className="card space-y-4 shadow-xs">
            <div className="pb-3 border-b border-surface-100">
              <h3 className="text-base font-semibold text-surface-900">Sound Categories</h3>
              <p className="text-xs text-surface-500 mt-0.5">
                Enable, adjust balance, or preview individual workflow audio categories.
              </p>
            </div>

            <div className="divide-y divide-surface-100">
              {AUDIO_CATEGORY_META.map(cat => {
                const isEnabled = audioSettings.categories[cat.id];
                const catVolPct = Math.round((audioSettings.categoryVolumes[cat.id] ?? 1) * 100);
                return (
                  <div
                    key={cat.id}
                    className="py-3.5 first:pt-1 last:pb-1 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                  >
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center gap-2">
                        <span className="text-xs font-semibold text-surface-900">{cat.label}</span>
                        <span className={`text-[10px] px-2 py-0.5 rounded-full font-medium ${
                          isEnabled ? 'bg-emerald-50 text-emerald-700' : 'bg-surface-100 text-surface-500'
                        }`}>
                          {isEnabled ? 'Active' : 'Muted'}
                        </span>
                      </div>
                      <p className="text-[11px] text-surface-500 mt-0.5">{cat.description}</p>
                    </div>

                    <div className="flex items-center gap-3 shrink-0">
                      <div className="flex items-center gap-2 w-28">
                        <input
                          type="range"
                          min={0}
                          max={100}
                          step={5}
                          aria-label={`${cat.label} volume`}
                          value={catVolPct}
                          disabled={!isEnabled}
                          onChange={e => setCategoryVolume(cat.id, Number(e.target.value) / 100)}
                          className="w-full accent-[#087F5B] cursor-pointer disabled:opacity-40"
                        />
                        <span className="text-[10px] font-mono text-surface-500 w-7 text-right">
                          {catVolPct}%
                        </span>
                      </div>

                      <button
                        type="button"
                        disabled={audioSettings.muted}
                        onClick={() => previewCategory(cat.id)}
                        className="btn-secondary text-[11px] py-1 px-2.5 flex items-center gap-1 cursor-pointer disabled:opacity-50"
                        title={`Preview ${cat.label} sound`}
                      >
                        <Play size={11} /> Preview
                      </button>

                      <button
                        type="button"
                        role="switch"
                        aria-checked={isEnabled}
                        aria-label={`Toggle ${cat.label}`}
                        onClick={() => {
                          const next = !isEnabled;
                          setCategoryEnabled(cat.id, next);
                          playSound(next ? 'interface.toggleOn' : 'interface.toggleOff');
                        }}
                        className={`relative inline-flex h-5 w-9 shrink-0 items-center rounded-full transition-colors cursor-pointer ${
                          isEnabled ? 'bg-primary-600' : 'bg-surface-300'
                        }`}
                      >
                        <span
                          className={`inline-block h-3.5 w-3.5 transform rounded-full bg-white shadow-xs transition-transform ${
                            isEnabled ? 'translate-x-4.5' : 'translate-x-1'
                          }`}
                        />
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>

          {/* Optional Subtle Cues Card */}
          <div className="card space-y-4 shadow-xs">
            <div className="pb-3 border-b border-surface-100">
              <h3 className="text-base font-semibold text-surface-900">Optional Subtle Cues</h3>
              <p className="text-xs text-surface-500 mt-0.5">
                Ultra-quiet ambient cues disabled by default to avoid noise fatigue and preserve original entrance tracks.
              </p>
            </div>

            <div className="space-y-2.5">
              {OPTIONAL_SUBTLE_CUES.map(cue => {
                const def = SOUND_REGISTRY[cue.name];
                const explicitDisabled = audioSettings.disabledSounds[cue.name];
                const isCueEnabled =
                  explicitDisabled === undefined ? def.defaultEnabled : !explicitDisabled;

                return (
                  <div
                    key={cue.name}
                    className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 p-3 rounded-xl border border-surface-200/80 bg-surface-50/40"
                  >
                    <div>
                      <div className="flex items-center gap-2">
                        <span className="text-xs font-semibold text-surface-900">{cue.label}</span>
                        <span className="text-[10px] px-2 py-0.5 rounded-full bg-surface-100 text-surface-500 font-medium">
                          Off by default
                        </span>
                      </div>
                      <p className="text-[11px] text-surface-500 mt-0.5">{cue.description}</p>
                    </div>

                    <div className="flex items-center gap-2.5 shrink-0">
                      <button
                        type="button"
                        disabled={audioSettings.muted}
                        onClick={() => previewSound(cue.name)}
                        className="btn-secondary text-[11px] py-1 px-2.5 flex items-center gap-1 cursor-pointer disabled:opacity-50"
                      >
                        <Play size={11} /> Preview
                      </button>
                      <button
                        type="button"
                        role="switch"
                        aria-checked={isCueEnabled}
                        aria-label={`Toggle ${cue.label}`}
                        onClick={() => {
                          const next = !isCueEnabled;
                          setSoundEnabled(cue.name, next);
                          playSound(next ? 'interface.toggleOn' : 'interface.toggleOff');
                        }}
                        className={`relative inline-flex h-5 w-9 shrink-0 items-center rounded-full transition-colors cursor-pointer ${
                          isCueEnabled ? 'bg-primary-600' : 'bg-surface-300'
                        }`}
                      >
                        <span
                          className={`inline-block h-3.5 w-3.5 transform rounded-full bg-white shadow-xs transition-transform ${
                            isCueEnabled ? 'translate-x-4.5' : 'translate-x-1'
                          }`}
                        />
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        </div>
      )}

      {/* SECTION: API Keys & Automations */}
      {activeSection === 'apikeys' && (
        <div key="section-apikeys" className="space-y-6" style={staggerStyle(110, 260)}>
          {/* Header Card */}
          <div className="card p-6">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-5 border-b border-surface-200">
              <div>
                <h4 className="text-base font-bold text-surface-900 flex items-center gap-2">
                  <Key size={18} className="text-primary-600" /> External Automation API Keys
                </h4>
                <p className="text-xs text-surface-500 mt-0.5">
                  Secure access keys for Voice Provider agents, ad lead forms, Workflow Automation scenarios, and custom webhooks.
                </p>
              </div>
              <div className="flex items-center gap-2">
                <button
                  onClick={() => {
                    playSound('analytics.dataRefreshed');
                    void loadApiKeys();
                  }}
                  disabled={loadingKeys}
                  className="btn btn-secondary text-xs flex items-center gap-1.5 cursor-pointer"
                  title="Refresh keys"
                >
                  {loadingKeys ? (
                    <Spinner sizeClassName="size-3.5" className="text-primary-600" label="Refreshing API keys" />
                  ) : (
                    <RefreshCw size={14} />
                  )} Refresh
                </button>
                <button
                  onClick={() => {
                    playSound('interface.modalOpen');
                    setShowNewKeyModal(true);
                  }}
                  className="btn btn-primary text-xs flex items-center gap-1.5 cursor-pointer"
                >
                  <Plus size={14} /> Generate New Key
                </button>
              </div>
            </div>

            {/* Newly Created Key Alert Banner */}
            {createdKeyData && (
              <div className="mt-5 p-4 rounded-xl bg-amber-50 border border-amber-200">
                <div className="flex items-start justify-between">
                  <div className="space-y-1">
                    <p className="text-xs font-bold text-amber-900 flex items-center gap-1.5">
                      <AlertCircle size={14} className="text-amber-600" />
                      New API Key Generated: {createdKeyData.name}
                    </p>
                    <p className="text-xs text-amber-700">
                      Copy this key now. For security, it will not be displayed again.
                    </p>
                    <div className="flex items-center gap-2 mt-2">
                      <code className="text-xs font-mono font-bold bg-white px-3 py-1.5 rounded-lg border border-amber-300 text-surface-900 select-all">
                        {createdKeyData.rawKey}
                      </code>
                      <button
                        onClick={() => {
                          navigator.clipboard.writeText(createdKeyData.rawKey);
                          playSound('interface.buttonSecondary');
                          setCopiedKey(true);
                          setTimeout(() => setCopiedKey(false), 2000);
                        }}
                        className="btn btn-secondary text-xs py-1 px-2.5 flex items-center gap-1 cursor-pointer"
                      >
                        {copiedKey ? <Check size={12} className="text-green-600" /> : <Copy size={12} />}
                        {copiedKey ? 'Copied!' : 'Copy'}
                      </button>
                    </div>
                  </div>
                  <button
                    onClick={() => setCreatedKeyData(null)}
                    className="text-amber-500 hover:text-amber-700 text-xs font-semibold cursor-pointer"
                  >
                    Dismiss
                  </button>
                </div>
              </div>
            )}

            {/* List of Active Keys */}
            <div className="mt-5 space-y-3">
              {loadingKeys && apiKeys.length === 0 ? (
                <div className="py-4 px-2">
                  <SkeletonLines label="Loading API keys" lines={3} widths={["w-1/2", "w-5/6", "w-2/3"]} />
                </div>
              ) : apiKeys.length === 0 ? (
                <div className="text-center py-8 text-surface-400 text-xs">
                  No API keys generated yet. Click "Generate New Key" above.
                </div>
              ) : (
                apiKeys.map(key => (
                  <div
                    key={key.id}
                    className="flex flex-col sm:flex-row sm:items-center justify-between p-4 rounded-xl border border-surface-200 bg-surface-50/50 hover:bg-surface-50 transition-colors gap-3"
                  >
                    <div className="space-y-1">
                      <div className="flex items-center gap-2">
                        <span className="font-semibold text-sm text-surface-900">{sanitizeProviderText(key.name)}</span>
                        <span className={`px-2 py-0.5 rounded-full text-[10px] font-bold ${
                          key.isActive ? 'bg-green-100 text-green-700' : 'bg-surface-200 text-surface-600'
                        }`}>
                          {key.isActive ? 'Active' : 'Disabled'}
                        </span>
                      </div>
                      <div className="flex items-center gap-3 text-xs text-surface-500">
                        <span className="font-mono bg-surface-200/60 px-1.5 py-0.5 rounded text-[11px] text-surface-700">
                          {key.keyPrefix}
                        </span>
                        <span>•</span>
                        <span>
                          Last used: {key.lastUsedAt ? new Date(key.lastUsedAt).toLocaleDateString() + ' ' + new Date(key.lastUsedAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }) : 'Never'}
                        </span>
                      </div>
                      <div className="flex flex-wrap gap-1 mt-1.5">
                        {key.scopes.map(s => (
                          <span key={s} className="px-2 py-0.5 rounded text-[10px] font-medium bg-primary-50 text-primary-700 border border-primary-200/60">
                            {s}
                          </span>
                        ))}
                      </div>
                    </div>

                    <div className="flex items-center gap-2 self-end sm:self-center">
                      <button
                        onClick={() => handleToggleKey(key.id, key.isActive)}
                        className="btn btn-secondary text-xs py-1.5 px-3 cursor-pointer"
                      >
                        {key.isActive ? 'Disable' : 'Enable'}
                      </button>
                      <button
                        onClick={() => handleDeleteKey(key.id)}
                        className="btn btn-secondary text-xs py-1.5 px-2.5 text-danger-600 hover:bg-danger-50 hover:border-danger-200 cursor-pointer"
                        title="Revoke key"
                      >
                        <Trash2 size={13} />
                      </button>
                    </div>
                  </div>
                ))
              )}
            </div>
          </div>

          {/* New Key Modal */}
          {showNewKeyModal && (
            <div className="fixed inset-0 z-50 bg-black/40 backdrop-blur-sm flex items-center justify-center p-4">
              <div className="card p-6 w-full max-w-md bg-white shadow-2xl">
                <h4 className="text-base font-bold text-surface-900 mb-1">Generate Automation API Key</h4>
                <p className="text-xs text-surface-500 mb-4">
                  External agents and webhooks must send this key in the <code className="bg-surface-100 px-1 py-0.5 rounded font-mono">X-API-Key</code> header.
                </p>

                <form onSubmit={handleCreateApiKey} className="space-y-4">
                  <div>
                    <label className="block text-xs font-semibold text-surface-700 mb-1">
                      Integration Name <span className="text-danger-500">*</span>
                    </label>
                    <input
                      type="text"
                      required
                      placeholder="e.g. Voice Provider Receptionist, Lead Form Webhook"
                      value={newKeyName}
                      onChange={e => setNewKeyName(e.target.value)}
                      className="input text-xs w-full"
                    />
                  </div>

                  <div>
                    <label className="block text-xs font-semibold text-surface-700 mb-1.5">
                      Allowed Scopes (Permissions)
                    </label>
                    <div className="space-y-2 border border-surface-200 rounded-xl p-3 bg-surface-50 max-h-48 overflow-y-auto">
                      {[
                        { scope: 'all', label: 'Full Access (all endpoints)' },
                        { scope: 'calls:ingest', label: 'calls:ingest (Voice & Number Provider transcripts & audio)' },
                        { scope: 'leads:write', label: 'leads:write (Ad campaign & website lead forms)' },
                        { scope: 'appointments:write', label: 'appointments:write (Booking via voice/SMS)' },
                        { scope: 'automations:report', label: 'automations:report (Workflow Automation logs)' },
                        { scope: 'costs:ingest', label: 'costs:ingest (Token & number billing)' },
                      ].map(item => (
                        <label key={item.scope} className="flex items-center gap-2 text-xs text-surface-700 cursor-pointer">
                          <input
                            type="checkbox"
                            checked={newKeyScopes.includes(item.scope)}
                            onChange={e => {
                              playSound(e.target.checked ? 'interface.checkboxOn' : 'interface.checkboxOff');
                              if (item.scope === 'all') {
                                setNewKeyScopes(e.target.checked ? ['all'] : []);
                              } else {
                                const withoutAll = newKeyScopes.filter(s => s !== 'all');
                                if (e.target.checked) {
                                  setNewKeyScopes([...withoutAll, item.scope]);
                                } else {
                                  setNewKeyScopes(withoutAll.filter(s => s !== item.scope));
                                }
                              }
                            }}
                            className="rounded text-primary-600 cursor-pointer"
                          />
                          <span className="font-mono text-[11px] text-primary-700 font-semibold">{item.scope}</span>
                          <span className="text-surface-500 text-[11px]">- {item.label.split('(')[1]?.replace(')', '') || item.label}</span>
                        </label>
                      ))}
                    </div>
                  </div>

                  <div className="flex justify-end gap-2 pt-3 border-t border-surface-200">
                    <button
                      type="button"
                      onClick={() => {
                        playSound('interface.modalClose');
                        setShowNewKeyModal(false);
                      }}
                      className="btn btn-secondary text-xs cursor-pointer"
                    >
                      Cancel
                    </button>
                    <button
                      type="submit"
                      disabled={creatingKey}
                      className="btn btn-primary text-xs cursor-pointer flex items-center gap-2 disabled:opacity-70"
                    >
                      {creatingKey ? (
                        <>
                          <PulseDots label="Generating API key" className="text-white" />
                          <span>Generating...</span>
                        </>
                      ) : (
                        'Generate Key'
                      )}
                    </button>
                  </div>
                </form>
              </div>
            </div>
          )}

          {/* Webhook Endpoints & Cheat Sheet */}
          <div className="card p-6">
            <h4 className="text-base font-bold text-surface-900 flex items-center gap-2 mb-1">
              <Terminal size={18} className="text-primary-600" /> Automation Endpoints & Webhooks
            </h4>
            <p className="text-xs text-surface-500 mb-4">
              Configure your external AI voice agents, forms, and automation platforms with these ready-to-use payloads.
            </p>

            {/* Tabs for cheat sheets */}
            <div className="flex gap-2 border-b border-surface-200 pb-2 mb-4 overflow-x-auto">
              {[
                { id: 'voice', label: 'Voice & Number Calls' },
                { id: 'lead', label: 'Lead Capture Webhooks' },
                { id: 'appointment', label: 'Appointment Booking' },
                { id: 'stage', label: 'Pipeline Stage Move' },
                { id: 'workflow', label: 'Workflow Automation Logs' },
                { id: 'cost', label: 'Cost / Token Usage' },
              ].map(tab => (
                <button
                  key={tab.id}
                  onClick={() => {
                    if (selectedCheatSheet !== tab.id) playSound('interface.tabSelect');
                    setSelectedCheatSheet(tab.id as any);
                  }}
                  className={`px-3 py-1.5 rounded-lg text-xs font-semibold cursor-pointer whitespace-nowrap transition-colors ${
                    selectedCheatSheet === tab.id
                      ? 'bg-primary-600 text-white'
                      : 'bg-surface-100 text-surface-600 hover:bg-surface-200'
                  }`}
                >
                  {tab.label}
                </button>
              ))}
            </div>

            {/* Cheat Sheet Code Blocks */}
            <div className="bg-[#1e1e2e] text-[#cdd6f4] p-4 rounded-xl text-xs font-mono overflow-x-auto space-y-2">
              {selectedCheatSheet === 'voice' && (
                <>
                  <div className="text-emerald-400 font-bold"># Ingest Call Audio, Transcript & Objections from Voice / Number Provider</div>
                  <div>POST /api/calls/ingest</div>
                  <div className="text-surface-400">Headers: X-API-Key: oli_live_voice_agent_...</div>
                  <div className="text-surface-400"># Optional audio field: "recordingUrl" (also accepts "audioUrl" or "recording_url", http/https)</div>
                  <div className="text-surface-300">
{`{
  "callId": "voice-call-98765",
  "customerName": "Robert Vance",
  "phoneNumber": "+15552349988",
  "direction": "inbound",
  "aiAgent": "Sara - AI Receptionist",
  "duration": 142,
  "cost": 0.08,
  "outcome": "answered",
  "recordingUrl": "https://cdn.example.com/recordings/call-98765.wav",
  "transcript": "Caller inquired about dental implant consultation fees...",
  "customerIntent": "Inquiry regarding implant cost",
  "questionsAndObjections": ["Is sedation available?", "Insurance coverage?"],
  "nextAction": "Doctor to review x-rays before consultation",
  "bookedAppointment": {
    "type": "Implant Consultation",
    "date": "2026-11-25",
    "time": "11:00 AM"
  }
}`}
                  </div>
                </>
              )}

              {selectedCheatSheet === 'lead' && (
                <>
                  <div className="text-emerald-400 font-bold"># Inbound Lead Webhook (Ad Campaigns / Website / Workflow Automation)</div>
                  <div>POST /api/leads</div>
                  <div className="text-surface-400">Headers: X-API-Key: oli_live_lead_webhook_...</div>
                  <div className="text-surface-300">
{`{
  "name": "Jessica Taylor",
  "phone": "+1 (555) 777-1234",
  "email": "jessica.t@example.com",
  "source": "meta_ads",
  "urgency": "high",
  "customerIntent": "Teeth whitening promotion promo inquiry"
}`}
                  </div>
                </>
              )}

              {selectedCheatSheet === 'appointment' && (
                <>
                  <div className="text-emerald-400 font-bold"># Direct Booking (Auto-creates lead & advances pipeline to meeting_booked)</div>
                  <div>POST /api/appointments</div>
                  <div className="text-surface-400">Headers: X-API-Key: oli_live_voice_agent_...</div>
                  <div className="text-surface-300">
{`{
  "customerName": "Michael Scott",
  "phone": "+1 (555) 321-4567",
  "type": "Orthodontic Evaluation",
  "date": "2026-11-26",
  "time": "02:30 PM",
  "duration": 45
}`}
                  </div>
                </>
              )}

              {selectedCheatSheet === 'stage' && (
                <>
                  <div className="text-emerald-400 font-bold"># Advance Pipeline Stage (Triggers Won Deal & Activity Log automatically)</div>
                  <div>POST /api/leads/:leadId/stage</div>
                  <div className="text-surface-400">Headers: X-API-Key: oli_live_master_...</div>
                  <div className="text-surface-300">
{`{
  "stage": "deal_won"  // or "contacted", "responded", "follow_up", "meeting_booked"
}`}
                  </div>
                </>
              )}

              {selectedCheatSheet === 'workflow' && (
                <>
                  <div className="text-emerald-400 font-bold"># Workflow Automation Execution Log</div>
                  <div>POST /api/automations/auto-001/executions</div>
                  <div className="text-surface-400">Headers: X-API-Key: oli_live_workflow_...</div>
                  <div className="text-surface-300">
{`{
  "status": "success",
  "relatedCustomer": "David Kim",
  "message": "Automated SMS confirmation dispatched via Number Provider gateway."
}`}
                  </div>
                </>
              )}

              {selectedCheatSheet === 'cost' && (
                <>
                  <div className="text-emerald-400 font-bold"># Log Usage / Token Billing</div>
                  <div>POST /api/costs</div>
                  <div className="text-surface-400">Headers: X-API-Key: oli_live_master_...</div>
                  <div className="text-surface-300">
{`{
  "category": "AI Voice",
  "provider": "Voice Provider",
  "amount": 0.12,
  "description": "Voice conversation synth (2.4 min)",
  "usageQuantity": 144,
  "usageUnit": "seconds"
}`}
                  </div>
                </>
              )}
            </div>
          </div>

          {/* Recent API Key Activity Logs */}
          <div className="card p-6">
            <h4 className="text-base font-bold text-surface-900 flex items-center gap-2 mb-1">
              <ShieldCheck size={18} className="text-primary-600" /> Recent Automation Audit Logs
            </h4>
            <p className="text-xs text-surface-500 mb-4">
              Live audit trail of requests authenticated via external API keys.
            </p>

            <div className="overflow-x-auto border border-surface-200 rounded-xl">
              <table className="w-full text-xs text-left">
                <thead className="bg-surface-50 text-surface-600 border-b border-surface-200 uppercase text-[10px] tracking-wider">
                  <tr>
                    <th className="py-2.5 px-4 font-semibold">Status</th>
                    <th className="py-2.5 px-4 font-semibold">Endpoint</th>
                    <th className="py-2.5 px-4 font-semibold">Method</th>
                    <th className="py-2.5 px-4 font-semibold">Action / Note</th>
                    <th className="py-2.5 px-4 font-semibold">IP</th>
                    <th className="py-2.5 px-4 font-semibold">Time</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-surface-100">
                  {loadingKeys && apiKeyLogs.length === 0 ? (
                    <tr>
                      <td colSpan={6} className="p-5">
                        <SkeletonLines label="Loading API key audit logs" lines={3} widths={["w-2/3", "w-full", "w-4/5"]} />
                      </td>
                    </tr>
                  ) : apiKeyLogs.length === 0 ? (
                    <tr>
                      <td colSpan={6} className="py-6 text-center text-surface-400">
                        No external API requests logged yet.
                      </td>
                    </tr>
                  ) : (
                    apiKeyLogs.map(log => (
                      <tr key={log.id} className="hover:bg-surface-50/60">
                        <td className="py-2.5 px-4">
                          <span className={`px-2 py-0.5 rounded text-[10px] font-bold ${
                            log.statusCode >= 200 && log.statusCode < 300
                              ? 'bg-green-100 text-green-700'
                              : log.statusCode === 403
                              ? 'bg-amber-100 text-amber-700'
                              : 'bg-red-100 text-red-700'
                          }`}>
                            {log.statusCode}
                          </span>
                        </td>
                        <td className="py-2.5 px-4 font-mono font-medium text-surface-800">{log.endpoint}</td>
                        <td className="py-2.5 px-4 font-mono font-bold text-surface-600">{log.method}</td>
                        <td className="py-2.5 px-4 text-surface-600">{log.action || log.payloadSummary || '-'}</td>
                        <td className="py-2.5 px-4 font-mono text-[11px] text-surface-500">{log.ipAddress || '-'}</td>
                        <td className="py-2.5 px-4 text-surface-500 whitespace-nowrap">
                          {new Date(log.createdAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit' })}
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {/* Managed System Separation Footer Notice */}
      <div
        className="p-4 rounded-2xl bg-surface-50 border border-surface-200/70 flex items-start gap-3"
        style={staggerStyle(180, 250)}
      >
        <ShieldCheck size={18} className="text-primary-600 flex-shrink-0 mt-0.5" />
        <p className="text-xs text-surface-500 leading-relaxed">
          <strong>Security & Stability Architecture:</strong> Automated agent system prompts, orchestration hooks, API tokens, and telephony carrier gateways are managed and protected on isolated enterprise cloud infrastructure to ensure 24/7 uptime without risk of broken business logic.
        </p>
      </div>

      {toastMessage && <Toast message={toastMessage} onClose={() => setToastMessage(null)} />}
    </div>
  );
}
