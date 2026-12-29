import { useRef, useEffect, type ReactNode, type CSSProperties } from 'react';
import { Link } from 'react-router-dom';
import { X } from 'lucide-react';
import { playSound } from '@/services/audio/AudioManager';

interface ModalProps {
  open: boolean;
  onClose: () => void;
  title: string;
  children: ReactNode;
  size?: 'sm' | 'md' | 'lg' | 'xl';
}

export function Modal({ open, onClose, title, children, size = 'md' }: ModalProps) {
  const overlayRef = useRef<HTMLDivElement>(null);
  const prevOpenRef = useRef(false);
  const closeSoundPlayedRef = useRef(false);
  const unmountCloseTimerRef = useRef<number | null>(null);

  useEffect(() => {
    if (unmountCloseTimerRef.current !== null) {
      window.clearTimeout(unmountCloseTimerRef.current);
      unmountCloseTimerRef.current = null;
    }

    if (open && !prevOpenRef.current) {
      closeSoundPlayedRef.current = false;
      playSound('interface.modalOpen');
    } else if (!open && prevOpenRef.current && !closeSoundPlayedRef.current) {
      closeSoundPlayedRef.current = true;
      playSound('interface.modalClose');
    }

    prevOpenRef.current = open;
  }, [open]);

  useEffect(() => {
    if (open) {
      document.body.style.overflow = 'hidden';
    } else {
      document.body.style.overflow = '';
    }
    return () => {
      document.body.style.overflow = '';
    };
  }, [open]);

  useEffect(() => {
    return () => {
      if (prevOpenRef.current && !closeSoundPlayedRef.current) {
        unmountCloseTimerRef.current = window.setTimeout(() => {
          if (!closeSoundPlayedRef.current) {
            closeSoundPlayedRef.current = true;
            playSound('interface.modalClose');
          }
        }, 35);
      }
    };
  }, []);

  const handleRequestClose = () => {
    if (!closeSoundPlayedRef.current) {
      closeSoundPlayedRef.current = true;
      playSound('interface.modalClose');
    }
    onClose();
  };

  if (!open) return null;

  const sizeClass = {
    sm: 'max-w-md',
    md: 'max-w-lg',
    lg: 'max-w-2xl',
    xl: 'max-w-4xl',
  }[size];

  return (
    <div
      ref={overlayRef}
      className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-4 bg-black/35"
      onClick={(e) => {
        if (e.target === overlayRef.current) handleRequestClose();
      }}
    >
      <div className={`bg-white rounded-xl shadow-[0_14px_40px_rgba(23,28,25,0.16)] border border-[#E8ECE8] w-full ${sizeClass} max-h-[94vh] flex flex-col`}>
        <div className="flex items-center justify-between px-4 sm:px-5 py-2.5 sm:py-3 border-b border-[#EDF0ED]">
          <h3 className="text-base font-semibold text-[#171C19] tracking-tight">{title}</h3>
          <button
            onClick={handleRequestClose}
            className="p-1 rounded-md hover:bg-[#F5F6F4] text-[#737B75] hover:text-[#171C19] transition-colors cursor-pointer"
          >
            <X size={18} />
          </button>
        </div>
        <div className="px-4 sm:px-5 py-3 overflow-y-auto flex-1">
          {children}
        </div>
      </div>
    </div>
  );
}

// ─── Status Badge ───
interface StatusBadgeProps {
  status: string;
  variant?: 'default' | 'temperature' | 'deal' | 'appointment' | 'call';
}

const statusColors: Record<string, string> = {
  // Lead status
  new: 'bg-[#EEF3F8] text-[#4778A8] border border-[#4778A8]/20',
  regular: 'bg-[#F5F6F4] text-[#5B635D] border border-[#DDE2DD]',
  booked: 'bg-[#EAF5EF] text-[#087F5B] border border-[#087F5B]/20',
  cancelled: 'bg-[#F5F6F4] text-[#737B75] border border-[#E8ECE8]',
  dealed: 'bg-[#FBF4E8] text-[#B7791F] border border-[#B7791F]/20',
  won: 'bg-[#EAF5EF] text-[#087F5B] border border-[#087F5B]/20',
  lost: 'bg-[#FAEEEE] text-[#C44D4D] border border-[#C44D4D]/20',
  // Temperature
  hot: 'bg-[#FAEEEE] text-[#C44D4D] border border-[#C44D4D]/20',
  warm: 'bg-[#FBF4E8] text-[#B7791F] border border-[#B7791F]/20',
  cold: 'bg-[#EEF3F8] text-[#4778A8] border border-[#4778A8]/20',
  // Deal
  pending: 'bg-[#FBF4E8] text-[#B7791F] border border-[#B7791F]/20',
  // Appointment
  upcoming: 'bg-[#EEF3F8] text-[#4778A8] border border-[#4778A8]/20',
  in_progress: 'bg-[#FBF4E8] text-[#B7791F] border border-[#B7791F]/25',
  rescheduled: 'bg-[#EEF3F8] text-[#2C6291] border border-[#2C6291]/25',
  completed: 'bg-[#EAF5EF] text-[#087F5B] border border-[#087F5B]/20',
  no_show: 'bg-[#FAEEEE] text-[#C44D4D] border border-[#C44D4D]/20',
  // Call
  answered: 'bg-[#EAF5EF] text-[#087F5B] border border-[#087F5B]/20',
  no_answer: 'bg-[#FBF4E8] text-[#B7791F] border border-[#B7791F]/20',
  busy: 'bg-[#FBF4E8] text-[#B7791F] border border-[#B7791F]/20',
  failed: 'bg-[#FAEEEE] text-[#C44D4D] border border-[#C44D4D]/20',
  voicemail: 'bg-[#EEF3F8] text-[#4778A8] border border-[#4778A8]/20',
  rejected: 'bg-[#FAEEEE] text-[#C44D4D] border border-[#C44D4D]/20',
  transferred: 'bg-[#EEF3F8] text-[#4778A8] border border-[#4778A8]/20',
  // General
  active: 'bg-[#EAF5EF] text-[#087F5B] border border-[#087F5B]/20',
  paused: 'bg-[#FBF4E8] text-[#B7791F] border border-[#B7791F]/20',
  draft: 'bg-[#F5F6F4] text-[#737B75] border border-[#E8ECE8]',
  issued: 'bg-[#EEF3F8] text-[#2C6291] border border-[#2C6291]/20',
  paid: 'bg-[#EAF5EF] text-[#087F5B] border border-[#087F5B]/20',
  overdue: 'bg-[#FAEEEE] text-[#C44D4D] border border-[#C44D4D]/25',
  error: 'bg-[#FAEEEE] text-[#C44D4D] border border-[#C44D4D]/20',
  success: 'bg-[#EAF5EF] text-[#087F5B] border border-[#087F5B]/20',
};

export function StatusBadge({ status }: StatusBadgeProps) {
  const safeStatus = String(status || 'unknown');
  const colorClass = statusColors[safeStatus.toLowerCase()] || 'bg-[#F5F6F4] text-[#737B75] border border-[#E8ECE8]';
  const label = safeStatus.replace(/_/g, ' ').replace(/\b\w/g, c => c.toUpperCase());
  return <span className={`badge ${colorClass}`}>{label}</span>;
}

// ─── KPI Card ───
interface KPICardProps {
  title: string;
  value: ReactNode;
  subtitle?: string;
  icon: ReactNode;
  trend?: { value: number; label: string };
  className?: string;
  style?: CSSProperties;
}

export function KPICard({ title, value, subtitle, icon, trend, className = '', style }: KPICardProps) {
  return (
    <div className={`card ${className}`} style={style}>
      <div className="flex items-start justify-between mb-2">
        <div className="p-2 rounded-lg bg-[#EAF5EF] text-[#087F5B]">{icon}</div>
        {trend && (
          <span className={`text-[11px] font-medium font-mono ${trend.value >= 0 ? 'text-[#16865D]' : 'text-[#C44D4D]'}`}>
            {trend.value >= 0 ? '↑' : '↓'} {Math.abs(trend.value)}% {trend.label}
          </span>
        )}
      </div>
      <p className="text-2xl font-semibold text-[#171C19] tracking-tight font-mono tabular-nums">{value}</p>
      <p className="text-xs text-[#737B75] mt-0.5 font-medium">{title}</p>
      {subtitle && <p className="text-[11px] text-[#9AA19B] mt-0.5">{subtitle}</p>}
    </div>
  );
}

// ─── Empty State ───
interface EmptyStateProps {
  icon: ReactNode;
  title: string;
  description: string;
  action?: ReactNode;
}

export function EmptyState({ icon, title, description, action }: EmptyStateProps) {
  return (
    <div className="flex flex-col items-center justify-center py-12 px-4 text-center">
      <div className="p-3.5 rounded-xl bg-[#F5F6F4] border border-[#E8ECE8] text-[#737B75] mb-3">{icon}</div>
      <h3 className="text-sm font-semibold text-[#171C19] mb-1">{title}</h3>
      <p className="text-xs text-[#737B75] max-w-sm mb-3 leading-relaxed">{description}</p>
      {action}
    </div>
  );
}

// ─── Search Input ───
interface SearchInputProps {
  value: string;
  onChange: (v: string) => void;
  placeholder?: string;
}

export function SearchInput({ value, onChange, placeholder = 'Search...' }: SearchInputProps) {
  return (
    <div className="relative">
      <svg className="absolute left-3 top-1/2 -translate-y-1/2 w-3.5 h-3.5 text-[#9AA19B]" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
        <circle cx="11" cy="11" r="8" /><path d="m21 21-4.35-4.35" />
      </svg>
      <input
        type="text"
        value={value}
        onChange={e => onChange(e.target.value)}
        placeholder={placeholder}
        className="input pl-9"
      />
    </div>
  );
}

// ─── Tab Group ───
interface TabGroupProps {
  tabs: { key: string; label: string; count?: number }[];
  activeTab: string;
  onChange: (key: string) => void;
  getTabHref?: (key: string) => string;
}

export function TabGroup({ tabs, activeTab, onChange, getTabHref }: TabGroupProps) {
  return (
    <div className="flex gap-1 p-1 bg-[#F5F6F4] border border-[#E8ECE8] rounded-xl overflow-x-auto">
      {tabs.map(tab => {
        const isActive = activeTab === tab.key;
        const className = `inline-flex items-center px-3 py-1.5 rounded-lg text-xs font-medium whitespace-nowrap transition-all duration-150 cursor-pointer ${
          isActive
            ? 'bg-white text-[#171C19] shadow-[0_1px_2px_rgba(23,28,25,0.04)] border border-[#E8ECE8]'
            : 'text-[#737B75] hover:text-[#171C19]'
        }`;
        const content = (
          <>
            {tab.label}
            {tab.count !== undefined && (
              <span className={`ml-1.5 text-[10px] font-mono px-1.5 py-0.2 rounded-full ${isActive ? 'bg-[#F5F6F4] text-[#171C19]' : 'text-[#9AA19B]'}`}>
                {tab.count}
              </span>
            )}
          </>
        );

        if (getTabHref) {
          return (
            <Link
              key={tab.key}
              to={getTabHref(tab.key)}
              onClick={() => {
                if (!isActive) {
                  playSound('interface.tabSelect');
                }
                onChange(tab.key);
              }}
              className={className}
            >
              {content}
            </Link>
          );
        }

        return (
          <button
            key={tab.key}
            type="button"
            onClick={() => {
              if (!isActive) {
                playSound('interface.tabSelect');
              }
              onChange(tab.key);
            }}
            className={className}
          >
            {content}
          </button>
        );
      })}
    </div>
  );
}

// ─── Confirm Dialog ───
interface ConfirmDialogProps {
  open: boolean;
  onClose: () => void;
  onConfirm: () => void;
  title: string;
  message: string;
  confirmLabel?: string;
  variant?: 'danger' | 'primary';
}

export function ConfirmDialog({ open, onClose, onConfirm, title, message, confirmLabel = 'Confirm', variant = 'primary' }: ConfirmDialogProps) {
  if (!open) return null;
  return (
    <Modal open={open} onClose={onClose} title={title} size="sm">
      <p className="text-xs sm:text-sm text-[#737B75] mb-5 leading-relaxed">{message}</p>
      <div className="flex gap-2 justify-end">
        <button onClick={onClose} className="btn-secondary">Cancel</button>
        <button onClick={() => { onConfirm(); onClose(); }} className={variant === 'danger' ? 'btn-danger' : 'btn-primary'}>
          {confirmLabel}
        </button>
      </div>
    </Modal>
  );
}

// ─── Toast notification ───
interface ToastProps {
  message: string;
  type?: 'success' | 'error' | 'info';
  onClose: () => void;
}

export function Toast({ message, type = 'success', onClose }: ToastProps) {
  useEffect(() => {
    const t = setTimeout(onClose, 3000);
    return () => clearTimeout(t);
  }, [onClose]);

  const styles = {
    success: 'bg-[#075C46] border border-[#087F5B]',
    error: 'bg-[#A83838] border border-[#C44D4D]',
    info: 'bg-[#171C19] border border-[#383E3A]',
  };

  return (
    <div className={`fixed bottom-6 right-6 z-[100] ${styles[type]} text-white px-4 py-2.5 rounded-xl shadow-[0_8px_24px_rgba(23,28,25,0.16)] text-xs font-medium flex items-center gap-2.5 animate-in fade-in slide-in-from-bottom-2 duration-150`}>
      <span>{message}</span>
      <button onClick={onClose} className="ml-1 opacity-70 hover:opacity-100 cursor-pointer">
        <X size={14} />
      </button>
    </div>
  );
}
