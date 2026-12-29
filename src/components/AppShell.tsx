import { useState, useEffect, useRef } from 'react';
import { NavLink, Outlet, useLocation } from 'react-router-dom';
import { useCRM } from '../context/CRMContext';
import {
  LayoutDashboard, Users, Calendar, Handshake, Kanban,
  Phone, Megaphone, Zap, BarChart3, DollarSign, Settings,
  Menu, X, LogOut, ChevronLeft, ShieldCheck, FileText,
} from 'lucide-react';
import BusinessLogo from './BusinessLogo';
import NotificationCenter from './NotificationCenter';
import {
  preloadSoundEffects,
  playDashboardEntranceSound,
  playNavigationClickSound,
  stopSoundEffect,
  unlockAudioContext,
} from '../utils/soundEffects';
import { playSound } from '@/services/audio/AudioManager';
import { IndeterminateBar } from '@/components/ui/xevrion-loader-set';
import { Toast } from '@/components/ui';
import { getSubPageLabel } from '@/utils/tabRouting';

const navItems = [
  { path: '/', icon: LayoutDashboard, label: 'Dashboard' },
  { path: '/leads', icon: Users, label: 'Leads' },
  { path: '/meetings', icon: Calendar, label: 'Meetings' },
  { path: '/deals', icon: Handshake, label: 'Deals' },
  { path: '/invoices', icon: FileText, label: 'Invoices' },
  { path: '/pipeline', icon: Kanban, label: 'Pipeline' },
  { path: '/calls', icon: Phone, label: 'Calls' },
  { path: '/campaigns', icon: Megaphone, label: 'Campaigns' },
  { path: '/automation', icon: Zap, label: 'Automation' },
  { path: '/analytics', icon: BarChart3, label: 'Analytics' },
  { path: '/costs', icon: DollarSign, label: 'Costs & Usage' },
  { path: '/settings', icon: Settings, label: 'Settings' },
];

export default function AppShell() {
  const { dispatch, state, syncIfIdle } = useCRM();
  const location = useLocation();
  const [sidebarOpen, setSidebarOpen] = useState(true);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [showWorkspaceBar, setShowWorkspaceBar] = useState(() => state.isLoading);

  const playEntrance = state.playDashboardEntrance;
  const dashboardAudioTriggeredRef = useRef(false);
  const dashboardStopTimerRef = useRef<number | null>(null);
  const prevPathRef = useRef(location.pathname);

  useEffect(() => {
    if (prevPathRef.current !== location.pathname) {
      prevPathRef.current = location.pathname;
      syncIfIdle();
    }
  }, [location.pathname, syncIfIdle]);

  useEffect(() => {
    if (state.isLoading) {
      setShowWorkspaceBar(true);
      return;
    }
    const timer = window.setTimeout(() => {
      setShowWorkspaceBar(false);
    }, 340);
    return () => window.clearTimeout(timer);
  }, [state.isLoading]);

  // Preload audio buffers (handles page refresh while already authenticated) and clean up on real unmount
  useEffect(() => {
    if (dashboardStopTimerRef.current !== null) {
      window.clearTimeout(dashboardStopTimerRef.current);
      dashboardStopTimerRef.current = null;
    }
    preloadSoundEffects();

    return () => {
      dashboardStopTimerRef.current = window.setTimeout(() => {
        stopSoundEffect('dashboard', 100);
        stopSoundEffect('navigation', 0);
      }, 45);
    };
  }, []);

  // Trigger Audio 2 strictly once per post-login dashboard entrance cycle
  useEffect(() => {
    if (playEntrance) {
      if (!dashboardAudioTriggeredRef.current) {
        dashboardAudioTriggeredRef.current = true;
        void playDashboardEntranceSound();
      }
    } else {
      dashboardAudioTriggeredRef.current = false;
    }
  }, [playEntrance]);

  const handleNavClick = () => {
    playNavigationClickSound();
  };

  const handleNavKeyDown = (e: React.KeyboardEvent<HTMLAnchorElement>) => {
    if (e.key === ' ') {
      e.preventDefault();
      e.currentTarget.click();
    }
  };

  const currentPage = navItems.find(item => {
    if (item.path === '/') return location.pathname === '/';
    return location.pathname.startsWith(item.path);
  });
  const subPageLabel = getSubPageLabel(location.pathname, location.search);

  return (
    <div className={`flex h-screen bg-[#F5F6F4] overflow-hidden text-[#171C19] ${playEntrance ? 'dash-entrance-root' : ''}`}>
      {/* Desktop Sidebar */}
      <aside className={`hidden lg:flex flex-col relative transition-all duration-200 ease-out ${
        playEntrance ? '' : 'bg-white border-r border-[#E8ECE8]'
      } ${
        sidebarOpen ? 'w-64' : 'w-[72px]'
      }`}>
        {playEntrance && (
          <div
            aria-hidden="true"
            className="absolute inset-0 bg-white border-r border-[#E8ECE8] pointer-events-none"
            style={{ animation: 'dash-fade-in 280ms ease-out 740ms both' }}
          />
        )}

        {/* Logo */}
        <div className={`relative z-20 flex items-center h-16 px-4 ${playEntrance ? '' : 'border-b border-[#EDF0ED]'} ${sidebarOpen ? 'justify-between' : 'justify-center'}`}>
          {playEntrance && (
            <div
              aria-hidden="true"
              className="absolute bottom-0 left-0 right-0 h-px bg-[#EDF0ED] pointer-events-none"
              style={{ animation: 'dash-fade-in 260ms ease-out 760ms both' }}
            />
          )}
          {sidebarOpen ? (
            <>
              <div className="flex items-center gap-3 min-w-0 pr-2">
                <div
                  className="will-change-transform flex-shrink-0"
                  style={playEntrance ? { animation: 'dash-logo-fly 900ms forwards' } : undefined}
                >
                  <BusinessLogo
                    logoUrl={state.settings.logoUrl}
                    businessName={state.settings.businessName}
                    size="sm"
                  />
                </div>
                <div
                  className="min-w-0"
                  style={
                    playEntrance
                      ? { animation: 'dash-brand-reveal 260ms cubic-bezier(0.22, 1, 0.36, 1) 760ms both' }
                      : undefined
                  }
                >
                  <span className="text-sm font-semibold text-[#171C19] tracking-tight block truncate" title={state.settings.businessName}>
                    {state.settings.businessName}
                  </span>
                  <span className="text-[10px] text-[#737B75] block uppercase tracking-wider font-medium">Operations</span>
                </div>
              </div>
              <button
                onClick={() => {
                  playSound('navigation.collapse');
                  setSidebarOpen(false);
                }}
                className="p-1.5 rounded-lg hover:bg-[#F5F6F4] text-[#737B75] hover:text-[#171C19] transition-colors cursor-pointer flex-shrink-0"
                style={
                  playEntrance
                    ? { animation: 'dash-fade-in 220ms ease-out 860ms both' }
                    : undefined
                }
                title="Collapse Sidebar"
              >
                <ChevronLeft size={16} />
              </button>
            </>
          ) : (
            <button
              onClick={() => {
                playSound('navigation.collapse');
                setSidebarOpen(true);
              }}
              className="p-1 rounded-lg hover:bg-[#F5F6F4] text-[#737B75] hover:text-[#171C19] transition-colors cursor-pointer"
              title={`Expand Sidebar — ${state.settings.businessName}`}
            >
              <BusinessLogo
                logoUrl={state.settings.logoUrl}
                businessName={state.settings.businessName}
                size="sm"
              />
            </button>
          )}
        </div>

        {/* Nav list */}
        <nav className="relative z-10 flex-1 py-3 px-3 overflow-y-auto space-y-0.5">
          {navItems.map((item, idx) => (
            <NavLink
              key={item.path}
              to={item.path}
              end={item.path === '/'}
              onClick={handleNavClick}
              onKeyDown={handleNavKeyDown}
              style={
                playEntrance
                  ? {
                      animation: `dash-nav-item 240ms cubic-bezier(0.22, 1, 0.36, 1) ${940 + idx * 55}ms both`,
                    }
                  : undefined
              }
              className={({ isActive }) =>
                `flex items-center gap-3 rounded-lg transition-all duration-150 ${
                  sidebarOpen ? 'px-3 py-2' : 'px-0 py-2 justify-center'
                } ${
                  isActive
                    ? 'bg-[#EAF5EF] text-[#075C46] font-semibold shadow-xs'
                    : 'text-[#737B75] hover:bg-[#F5F6F4] hover:text-[#171C19]'
                }`
              }
              title={!sidebarOpen ? item.label : undefined}
            >
              <item.icon size={18} className="flex-shrink-0" />
              {sidebarOpen && <span className="text-xs truncate">{item.label}</span>}
            </NavLink>
          ))}
        </nav>

        {/* Logout */}
        <div
          className={`relative z-10 p-3 ${playEntrance ? '' : 'border-t border-[#EDF0ED]'}`}
          style={
            playEntrance
              ? { animation: 'dash-nav-item 240ms cubic-bezier(0.22, 1, 0.36, 1) 1555ms both' }
              : undefined
          }
        >
          {playEntrance && (
            <div
              aria-hidden="true"
              className="absolute top-0 left-0 right-0 h-px bg-[#EDF0ED] pointer-events-none"
            />
          )}
          <button
            onClick={() => {
              void unlockAudioContext();
              dispatch({ type: 'LOGOUT' });
            }}
            className={`flex items-center gap-3 w-full rounded-lg px-3 py-2 text-[#737B75] hover:bg-[#F5F6F4] hover:text-[#171C19] transition-colors cursor-pointer text-xs ${
              !sidebarOpen ? 'justify-center px-0' : ''
            }`}
            title="Sign Out"
          >
            <LogOut size={16} />
            {sidebarOpen && <span>Sign Out</span>}
          </button>
        </div>
      </aside>

      {/* Mobile Menu Drawer */}
      {mobileMenuOpen && (
        <div
          className="fixed inset-0 z-50 lg:hidden"
          onClick={() => {
            playSound('navigation.collapse');
            setMobileMenuOpen(false);
          }}
        >
          <div className="absolute inset-0 bg-black/30 backdrop-blur-xs" />
          <aside className="absolute left-0 top-0 bottom-0 w-72 bg-white shadow-xl border-r border-[#E8ECE8]" onClick={e => e.stopPropagation()}>
            <div className="flex items-center justify-between h-16 px-4 border-b border-[#EDF0ED]">
              <div className="flex items-center gap-3 min-w-0 pr-2">
                <BusinessLogo
                  logoUrl={state.settings.logoUrl}
                  businessName={state.settings.businessName}
                  size="sm"
                />
                <div className="min-w-0">
                  <span className="text-sm font-semibold text-[#171C19] truncate block" title={state.settings.businessName}>
                    {state.settings.businessName}
                  </span>
                  <span className="text-[10px] text-[#737B75] block uppercase tracking-wider font-medium">Operations</span>
                </div>
              </div>
              <button
                onClick={() => {
                  playSound('navigation.collapse');
                  setMobileMenuOpen(false);
                }}
                className="p-1.5 rounded-lg hover:bg-[#F5F6F4] text-[#737B75] cursor-pointer flex-shrink-0"
              >
                <X size={18} />
              </button>
            </div>
            <nav className="py-3 px-3 space-y-0.5">
              {navItems.map(item => (
                <NavLink
                  key={item.path}
                  to={item.path}
                  end={item.path === '/'}
                  onClick={() => {
                    handleNavClick();
                    setMobileMenuOpen(false);
                  }}
                  onKeyDown={handleNavKeyDown}
                  className={({ isActive }) =>
                    `flex items-center gap-3 px-3 py-2 rounded-lg text-xs transition-colors ${
                      isActive ? 'bg-[#EAF5EF] text-[#075C46] font-semibold' : 'text-[#737B75] hover:bg-[#F5F6F4]'
                    }`
                  }
                >
                  <item.icon size={18} />
                  <span>{item.label}</span>
                </NavLink>
              ))}
            </nav>
            <div className="p-3 border-t border-[#EDF0ED]">
              <button
                onClick={() => {
                  void unlockAudioContext();
                  dispatch({ type: 'LOGOUT' });
                  setMobileMenuOpen(false);
                }}
                className="flex items-center gap-3 w-full px-3 py-2 rounded-lg text-[#737B75] hover:bg-[#F5F6F4] text-xs cursor-pointer"
              >
                <LogOut size={16} />
                <span>Sign Out</span>
              </button>
            </div>
          </aside>
        </div>
      )}

      {/* Main Content Area */}
      <div className="flex-1 flex flex-col min-w-0">
        {/* Top bar */}
        <header
          className="h-14 bg-white/80 backdrop-blur-md border-b border-[#E8ECE8] flex items-center justify-between px-4 lg:px-6 flex-shrink-0 sticky top-0 z-30 will-change-transform"
          style={
            playEntrance
              ? {
                  animation:
                    'dash-topbar-enter 280ms cubic-bezier(0.22, 1, 0.36, 1) var(--dash-topbar-delay) both',
                }
              : undefined
          }
        >
          <div className="flex items-center gap-3">
            <button
              onClick={() => {
                playSound('navigation.collapse');
                setMobileMenuOpen(true);
              }}
              className="lg:hidden p-1.5 rounded-lg hover:bg-[#F5F6F4] text-[#737B75] cursor-pointer"
            >
              <Menu size={18} />
            </button>
            <h1 className="text-sm font-semibold text-[#171C19] tracking-tight flex items-center gap-2 min-w-0">
              <span className="truncate">{currentPage?.label || 'Dashboard'}</span>
              {subPageLabel && (
                <>
                  <span className="text-[#9AA19B] font-normal">/</span>
                  <span className="text-xs font-medium text-[#075C46] bg-[#EAF5EF] border border-[#087F5B]/15 px-2 py-0.5 rounded-md truncate">
                    {subPageLabel}
                  </span>
                </>
              )}
            </h1>
          </div>
          <div className="flex items-center gap-2.5">
            <span className="hidden sm:inline-flex items-center gap-1.5 text-[11px] text-[#737B75] bg-[#F5F6F4] border border-[#E8ECE8] px-2.5 py-1 rounded-full font-medium">
              <ShieldCheck size={12} className="text-[#087F5B]" />
              Live Workspace
            </span>
            <NotificationCenter />
          </div>
          {showWorkspaceBar && (
            <div className="absolute bottom-0 left-0 right-0 pointer-events-none">
              <IndeterminateBar
                done={!state.isLoading}
                label="Loading workspace data"
                doneLabel="Workspace ready"
                className="max-w-none h-[2px] rounded-none bg-transparent text-[#087F5B]"
              />
            </div>
          )}
        </header>

        {/* Page Container */}
        <main className={`flex-1 ${location.pathname.startsWith('/pipeline') ? 'overflow-hidden flex flex-col' : 'overflow-y-auto'}`}>
          <div className={`${location.pathname.startsWith('/pipeline') ? 'flex-1 flex flex-col min-h-0 p-4 lg:p-6 pb-2 lg:pb-3 w-full max-w-none' : 'p-4 lg:p-6 max-w-[1400px] mx-auto'}`}>
            <Outlet />
          </div>
        </main>
      </div>
      {state.error && (
        <Toast
          message={state.error}
          type="error"
          onClose={() => dispatch({ type: 'SET_SYNC_ERROR', error: null })}
        />
      )}
    </div>
  );
}
