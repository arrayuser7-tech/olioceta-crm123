import React, { useState } from 'react';
import { useCRM } from '@/context/CRMContext';
import {
  Building2,
  Clock,
  Calendar,
  Lock,
  Bell,
  Globe,
  Save,
  ShieldCheck,
  Check,
  AlertCircle,
  HelpCircle,
} from 'lucide-react';
import { Toast, Modal } from '@/components/ui';

export default function Settings() {
  const { state, dispatch } = useCRM();

  // Active section tab
  const [activeSection, setActiveSection] = useState<
    'profile' | 'hours' | 'appointments' | 'security' | 'notifications'
  >('hours');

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

  const handleSaveProfile = (e: React.FormEvent) => {
    e.preventDefault();
    dispatch({ type: 'UPDATE_SETTINGS', settings: profile });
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
    setToastMessage('Standard business hours saved across selected days');
  };

  const handleSaveCustomHours = (e: React.FormEvent) => {
    e.preventDefault();
    dispatch({ type: 'UPDATE_SETTINGS', settings: { businessHours: customHours } });
    setToastMessage('Day-by-day customized schedule saved');
  };

  const handleSaveAptPreferences = (e: React.FormEvent) => {
    e.preventDefault();
    dispatch({ type: 'UPDATE_SETTINGS', settings: aptPreferences });
    setToastMessage('Appointment scheduling preferences updated');
  };

  const handleToggleNotification = (key: keyof typeof notifications) => {
    const updated = { ...notifications, [key]: !notifications[key] };
    setNotifications(updated);
    dispatch({ type: 'UPDATE_SETTINGS', settings: { notifications: updated } });
    setToastMessage('Notification settings updated');
  };

  const handleChangePin = (e: React.FormEvent) => {
    e.preventDefault();
    setPinError('');

    if (currentPinInput !== state.settings.pin) {
      setPinError('Current PIN does not match.');
      return;
    }
    if (newPinInput.length !== 6 || !/^\d+$/.test(newPinInput)) {
      setPinError('New PIN must be exactly 6 numerical digits.');
      return;
    }
    if (newPinInput !== confirmPinInput) {
      setPinError('New PIN and confirmation do not match.');
      return;
    }

    dispatch({ type: 'CHANGE_PIN', newPin: newPinInput });
    setCurrentPinInput('');
    setNewPinInput('');
    setConfirmPinInput('');
    setToastMessage('6-digit Access PIN changed successfully');
  };

  return (
    <div className="space-y-6">
      {/* Header */}
      <div>
        <h2 className="text-xl font-semibold text-surface-900 tracking-tight">Business Settings & Preferences</h2>
        <p className="text-sm text-surface-500 mt-0.5">
          Manage business operating hours, appointment availability, and secure PIN access
        </p>
      </div>

      {/* Main Settings Navigation Tabs */}
      <div className="flex border-b border-surface-200 gap-6 overflow-x-auto">
        <button
          onClick={() => setActiveSection('hours')}
          className={`pb-3 text-sm font-semibold flex items-center gap-2 transition-all cursor-pointer whitespace-nowrap border-b-2 ${
            activeSection === 'hours'
              ? 'border-primary-600 text-primary-600'
              : 'border-transparent text-surface-500 hover:text-surface-800'
          }`}
        >
          <Clock size={16} /> Business Hours
        </button>
        <button
          onClick={() => setActiveSection('profile')}
          className={`pb-3 text-sm font-semibold flex items-center gap-2 transition-all cursor-pointer whitespace-nowrap border-b-2 ${
            activeSection === 'profile'
              ? 'border-primary-600 text-primary-600'
              : 'border-transparent text-surface-500 hover:text-surface-800'
          }`}
        >
          <Building2 size={16} /> Business Profile
        </button>
        <button
          onClick={() => setActiveSection('appointments')}
          className={`pb-3 text-sm font-semibold flex items-center gap-2 transition-all cursor-pointer whitespace-nowrap border-b-2 ${
            activeSection === 'appointments'
              ? 'border-primary-600 text-primary-600'
              : 'border-transparent text-surface-500 hover:text-surface-800'
          }`}
        >
          <Calendar size={16} /> Booking & Availability
        </button>
        <button
          onClick={() => setActiveSection('security')}
          className={`pb-3 text-sm font-semibold flex items-center gap-2 transition-all cursor-pointer whitespace-nowrap border-b-2 ${
            activeSection === 'security'
              ? 'border-primary-600 text-primary-600'
              : 'border-transparent text-surface-500 hover:text-surface-800'
          }`}
        >
          <Lock size={16} /> PIN & Security
        </button>
        <button
          onClick={() => setActiveSection('notifications')}
          className={`pb-3 text-sm font-semibold flex items-center gap-2 transition-all cursor-pointer whitespace-nowrap border-b-2 ${
            activeSection === 'notifications'
              ? 'border-primary-600 text-primary-600'
              : 'border-transparent text-surface-500 hover:text-surface-800'
          }`}
        >
          <Bell size={16} /> Alerts & Notifications
        </button>
      </div>

      {/* SECTION: Business Hours */}
      {activeSection === 'hours' && (
        <div className="card space-y-6 shadow-xs max-w-3xl">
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
              onClick={() => setHoursMode('standard')}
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
              onClick={() => setHoursMode('custom')}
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
                              setStandardHours({
                                ...standardHours,
                                workDays: standardHours.workDays.filter(d => d !== key),
                              });
                            } else {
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
        <div className="card space-y-5 shadow-xs max-w-2xl">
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
        <div className="card space-y-5 shadow-xs max-w-2xl">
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
        <div className="card space-y-5 shadow-xs max-w-lg">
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
        <div className="card space-y-4 shadow-xs max-w-2xl">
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

      {/* Managed System Separation Footer Notice */}
      <div className="p-4 rounded-2xl bg-surface-50 border border-surface-200/70 flex items-start gap-3">
        <ShieldCheck size={18} className="text-primary-600 flex-shrink-0 mt-0.5" />
        <p className="text-xs text-surface-500 leading-relaxed">
          <strong>Security & Stability Architecture:</strong> Vapi agent system prompts, Make.com orchestration hooks, API tokens, and telephony carrier gateways are managed and protected by Olioceta to ensure 24/7 uptime without risk of broken business logic.
        </p>
      </div>

      {toastMessage && <Toast message={toastMessage} onClose={() => setToastMessage(null)} />}
    </div>
  );
}
