import React from 'react';
import { HashRouter, Routes, Route, Navigate } from 'react-router-dom';
import { CRMProvider, useCRM } from './context/CRMContext';
import PinScreen from './components/PinScreen';
import AppShell from './components/AppShell';

// Page components
import Overview from './pages/Overview';
import Leads from './pages/Leads';
import Meetings from './pages/Meetings';
import Deals from './pages/Deals';
import Pipeline from './pages/Pipeline';
import Calls from './pages/Calls';
import Campaigns from './pages/Campaigns';
import Automation from './pages/Automation';
import Analytics from './pages/Analytics';
import Costs from './pages/Costs';
import Invoices from './pages/Invoices';
import Settings from './pages/Settings';

class AppErrorBoundary extends React.Component<
  { children: React.ReactNode },
  { hasError: boolean; message: string }
> {
  constructor(props: { children: React.ReactNode }) {
    super(props);
    this.state = { hasError: false, message: '' };
  }

  static getDerivedStateFromError(error: Error) {
    return { hasError: true, message: error?.message || 'Unexpected application error' };
  }

  render() {
    if (this.state.hasError) {
      return (
        <div className="min-h-screen bg-[#F5F6F4] flex items-center justify-center p-6">
          <div className="max-w-md w-full bg-white rounded-xl border border-[#E8ECE8] p-6 shadow-sm text-center space-y-3">
            <h2 className="text-base font-semibold text-[#171C19]">Unable to render view</h2>
            <p className="text-xs text-[#737B75]">{this.state.message}</p>
            <button
              type="button"
              onClick={() => window.location.reload()}
              className="btn-primary text-xs px-4 py-2"
            >
              Reload Application
            </button>
          </div>
        </div>
      );
    }
    return this.props.children;
  }
}

function AuthenticatedApp() {
  const { state } = useCRM();

  React.useEffect(() => {
    const businessName = state.settings.businessName || 'Business Portal';
    document.title = `${businessName} — Business Operations Dashboard`;

    const link: HTMLLinkElement | null = document.querySelector("link[rel*='icon']");
    if (link) {
      if (state.settings.logoUrl) {
        link.href = state.settings.logoUrl;
      } else {
        const initials = businessName.slice(0, 1).toUpperCase();
        link.href = `data:image/svg+xml,<svg xmlns=%22http://www.w3.org/2000/svg%22 viewBox=%220 0 100 100%22><rect width=%22100%22 height=%22100%22 rx=%2224%22 fill=%22%23087F5B%22/><text y=%2268%22 x=%2250%22 text-anchor=%22middle%22 font-family=%22system-ui,-apple-system,sans-serif%22 font-size=%2255%22 font-weight=%22bold%22 fill=%22white%22>${initials}</text></svg>`;
      }
    }
  }, [state.settings.businessName, state.settings.logoUrl]);

  if (!state.isAuthenticated) {
    return <PinScreen />;
  }

  return (
    <Routes>
      <Route path="/" element={<AppShell />}>
        <Route index element={<Overview />} />
        <Route path="leads" element={<Leads />} />
        <Route path="leads/:tab" element={<Leads />} />
        <Route path="meetings" element={<Meetings />} />
        <Route path="meetings/:tab" element={<Meetings />} />
        <Route path="deals" element={<Deals />} />
        <Route path="deals/:tab" element={<Deals />} />
        <Route path="pipeline" element={<Pipeline />} />
        <Route path="calls" element={<Calls />} />
        <Route path="calls/:tab" element={<Calls />} />
        <Route path="campaigns" element={<Campaigns />} />
        <Route path="automation" element={<Automation />} />
        <Route path="analytics" element={<Analytics />} />
        <Route path="costs" element={<Costs />} />
        <Route path="costs/:tab" element={<Costs />} />
        <Route path="invoices" element={<Invoices />} />
        <Route path="invoices/:tab" element={<Invoices />} />
        <Route path="settings" element={<Settings />} />
        <Route path="settings/:tab" element={<Settings />} />
        <Route path="*" element={<Navigate to="/" replace />} />
      </Route>
    </Routes>
  );
}

export default function App() {
  return (
    <AppErrorBoundary>
      <CRMProvider>
        <HashRouter>
          <AuthenticatedApp />
        </HashRouter>
      </CRMProvider>
    </AppErrorBoundary>
  );
}
