import React from 'react';
import { BrowserRouter, HashRouter, Routes, Route, Navigate } from 'react-router-dom';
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
import Settings from './pages/Settings';

function AuthenticatedApp() {
  const { state } = useCRM();

  if (!state.isAuthenticated) {
    return <PinScreen />;
  }

  return (
    <Routes>
      <Route path="/" element={<AppShell />}>
        <Route index element={<Overview />} />
        <Route path="leads" element={<Leads />} />
        <Route path="meetings" element={<Meetings />} />
        <Route path="deals" element={<Deals />} />
        <Route path="pipeline" element={<Pipeline />} />
        <Route path="calls" element={<Calls />} />
        <Route path="campaigns" element={<Campaigns />} />
        <Route path="automation" element={<Automation />} />
        <Route path="analytics" element={<Analytics />} />
        <Route path="costs" element={<Costs />} />
        <Route path="settings" element={<Settings />} />
        <Route path="*" element={<Navigate to="/" replace />} />
      </Route>
    </Routes>
  );
}

export default function App() {
  return (
    <CRMProvider>
      <HashRouter>
        <AuthenticatedApp />
      </HashRouter>
    </CRMProvider>
  );
}
