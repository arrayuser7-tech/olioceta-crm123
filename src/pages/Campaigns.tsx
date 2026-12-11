import React, { useState, useMemo } from 'react';
import { useCRM } from '@/context/CRMContext';
import {
  StatusBadge,
  TabGroup,
  Modal,
  SearchInput,
  EmptyState,
} from '@/components/ui';
import { SkeletonLines } from '@/components/ui/xevrion-loader-set';
import { staggerStyle, rowStaggerStyle } from '@/components/AnimatedNumber';
import {
  Megaphone,
  Users,
  CheckCircle2,
  Calendar,
  Layers,
  Sparkles,
  ArrowRight,
  TrendingUp,
  Percent,
  Search,
  ExternalLink,
  ShieldCheck,
  Eye,
} from 'lucide-react';
import type { Campaign, CampaignCustomer } from '@/types';
import { playSound } from '@/services/audio/AudioManager';

export default function Campaigns() {
  const { state } = useCRM();

  const [selectedCampaignId, setSelectedCampaignId] = useState<string>(
    state.campaigns[0]?.id || ''
  );
  const [customerSearchQuery, setCustomerSearchQuery] = useState('');
  const [selectedCampaignCustomer, setSelectedCampaignCustomer] = useState<CampaignCustomer | null>(null);

  const activeCampaign = useMemo(() => {
    return state.campaigns.find(c => c.id === selectedCampaignId) || state.campaigns[0];
  }, [state.campaigns, selectedCampaignId]);

  const filteredCustomers = useMemo(() => {
    if (!activeCampaign) return [];
    const q = (customerSearchQuery || '').trim().toLowerCase();
    if (!q) return activeCampaign.customers;
    return activeCampaign.customers.filter(cust => {
      const matchName = (cust.name || '').toLowerCase().includes(q);
      const matchPhone = (cust.phone || '').toLowerCase().includes(q);
      const matchStatus = (cust.status || '').toLowerCase().includes(q);
      return matchName || matchPhone || matchStatus;
    });
  }, [activeCampaign, customerSearchQuery]);

  return (
    <div className="space-y-6">
      {/* Header with Status Indicator */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4" style={staggerStyle(0, 260)}>
        <div>
          <h2 className="text-xl font-semibold text-surface-900 tracking-tight">Campaigns & Outreach</h2>
          <p className="text-sm text-surface-500 mt-0.5">
            Real-time monitoring of marketing campaigns and audience acquisition
          </p>
        </div>
        <div className="inline-flex items-center gap-2 px-3 py-1.5 rounded-full bg-surface-100 border border-surface-200 text-xs text-surface-600 font-medium">
          <span className={`w-2 h-2 rounded-full ${state.campaigns.length > 0 ? 'bg-emerald-500 animate-pulse' : 'bg-surface-400'}`} />
          <span>{state.campaigns.length > 0 ? `${state.campaigns.length} Active Campaigns` : '0 Campaigns Running'}</span>
        </div>
      </div>

      {state.isLoading && state.campaigns.length === 0 ? (
        <div className="card p-6 rounded-2xl shadow-xs">
          <SkeletonLines label="Loading campaigns" lines={4} widths={["w-1/3", "w-full", "w-5/6", "w-2/3"]} />
        </div>
      ) : state.campaigns.length === 0 ? (
        <div
          className="card p-10 sm:p-14 text-center border border-dashed border-surface-300 bg-gradient-to-b from-white to-surface-50/60 rounded-2xl shadow-xs"
          style={staggerStyle(90, 280)}
        >
          <div className="w-16 h-16 rounded-2xl bg-primary-50 border border-primary-100 text-primary-600 mx-auto flex items-center justify-center mb-4 shadow-2xs">
            <Megaphone size={28} />
          </div>
          <h3 className="text-lg font-bold text-surface-900 tracking-tight mb-2">
            No campaign is running at this moment
          </h3>
          <p className="text-sm text-surface-500 max-w-md mx-auto leading-relaxed">
            Targeted marketing campaigns, ad drives, or automated customer reactivation sequences configured through Olioceta will appear here automatically once deployed.
          </p>
          <div className="mt-6 flex flex-wrap items-center justify-center gap-3 text-xs text-surface-600">
            <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-surface-100 border border-surface-200">
              <Sparkles size={13} className="text-primary-600" /> Meta & Google Ads Sync Ready
            </span>
            <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-surface-100 border border-surface-200">
              <CheckCircle2 size={13} className="text-emerald-600" /> Automated Lead Tracking
            </span>
          </div>
        </div>
      ) : (
        <>
          {/* Campaign Selector Pills */}
          <div
            className="flex gap-2 p-1.5 bg-white rounded-2xl border border-surface-200/60 shadow-xs overflow-x-auto"
            style={staggerStyle(65, 250)}
          >
            {state.campaigns.map(camp => {
              const isSelected = camp.id === activeCampaign?.id;
              return (
                <button
                  key={camp.id}
                  onClick={() => {
                    if (!isSelected) playSound('interface.tabSelect');
                    setSelectedCampaignId(camp.id);
                    setCustomerSearchQuery('');
                  }}
                  className={`flex items-center gap-2.5 px-4 py-2.5 rounded-xl text-xs font-semibold whitespace-nowrap transition-all cursor-pointer ${
                    isSelected
                      ? 'bg-primary-600 text-white shadow-xs'
                      : 'bg-surface-50 text-surface-600 hover:bg-surface-100 hover:text-surface-900'
                  }`}
                >
                  <Megaphone size={14} />
                  <span>{camp.name}</span>
                  <span className={`text-[10px] px-2 py-0.5 rounded-full ${
                    isSelected ? 'bg-white/20 text-white' : 'bg-surface-200 text-surface-700'
                  }`}>
                    {camp.status}
                  </span>
                </button>
              );
            })}
          </div>

          {activeCampaign && (
            <div key={activeCampaign.id} className="space-y-6">
          {/* Campaign Overview Card */}
          <div className="card space-y-5 shadow-xs" style={staggerStyle(115, 260)}>
            <div className="flex flex-col md:flex-row md:items-center justify-between gap-3 pb-4 border-b border-surface-100">
              <div>
                <div className="flex items-center gap-2">
                  <h3 className="text-lg font-semibold text-surface-900">{activeCampaign.name}</h3>
                  <StatusBadge status={activeCampaign.status} />
                </div>
                <p className="text-xs text-surface-500 mt-1 max-w-2xl leading-relaxed">
                  {activeCampaign.description}
                </p>
              </div>
              <div className="text-xs text-surface-400">
                Launched: <strong className="text-surface-700">{activeCampaign.startDate}</strong>
              </div>
            </div>

            {/* Campaign-Specific Dynamic Metrics */}
            <div>
              <span className="text-xs font-semibold uppercase tracking-wider text-surface-400 block mb-3">
                Campaign-Specific Performance Metrics
              </span>
              <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-3">
                {activeCampaign.metrics.map((m, idx) => (
                  <div
                    key={idx}
                    style={staggerStyle(160 + idx * 45, 240)}
                    className="p-3.5 rounded-xl bg-surface-50 border border-surface-200/60"
                  >
                    <span className="text-xs text-surface-500 block mb-1">{m.label}</span>
                    <span className="text-xl font-bold text-surface-900 tracking-tight font-mono tabular-nums">{m.value}</span>
                  </div>
                ))}
              </div>
            </div>
          </div>

          {/* Dynamic Customer List Table */}
          <div className="card !p-0 overflow-hidden shadow-xs" style={staggerStyle(240, 260)}>
            <div className="p-4 border-b border-surface-100 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div>
                <h4 className="text-sm font-semibold text-surface-900">Campaign Prospects & Outcomes</h4>
                <p className="text-xs text-surface-500 mt-0.5">
                  Dynamic customer schema configured specifically for "{activeCampaign.name}"
                </p>
              </div>
              <div className="w-full sm:w-64">
                <SearchInput
                  value={customerSearchQuery}
                  onChange={setCustomerSearchQuery}
                  placeholder="Filter campaign customers..."
                />
              </div>
            </div>

            {filteredCustomers.length === 0 ? (
              <EmptyState
                icon={<Users size={36} />}
                title="No prospects found"
                description="No campaign recipients match your search query."
              />
            ) : (
              <div className="table-container">
                <table>
                  <thead>
                    <tr>
                      <th>Prospect Name</th>
                      <th>Phone</th>
                      <th>Campaign Status</th>
                      {/* Dynamic Custom Headers */}
                      {activeCampaign.fields.map(f => (
                        <th key={f.key}>{f.label}</th>
                      ))}
                      <th>Outcome</th>
                      <th className="text-right">Action</th>
                    </tr>
                  </thead>
                  <tbody>
                    {filteredCustomers.map((cust, idx) => (
                      <tr
                        key={cust.id}
                        onClick={() => setSelectedCampaignCustomer(cust)}
                        style={rowStaggerStyle(idx, 280, 22, 12, 220)}
                        className="hover:bg-primary-50/20"
                      >
                        <td>
                          <span className="font-semibold text-surface-900 text-sm block">
                            {cust.name}
                          </span>
                        </td>
                        <td>
                          <span className="text-xs font-mono text-surface-600">{cust.phone}</span>
                        </td>
                        <td>
                          <span className="badge bg-primary-50 text-primary-700 font-medium">
                            {cust.status}
                          </span>
                        </td>
                        {/* Dynamic Custom Column Values */}
                        {activeCampaign.fields.map(f => (
                          <td key={f.key}>
                            <span className="text-xs text-surface-700">
                              {(cust[f.key] as string) || '—'}
                            </span>
                          </td>
                        ))}
                        <td>
                          <span className="text-xs font-semibold text-surface-800">
                            {cust.outcome || 'Pending'}
                          </span>
                        </td>
                        <td className="text-right" onClick={e => e.stopPropagation()}>
                          <button
                            onClick={() => setSelectedCampaignCustomer(cust)}
                            className="btn-secondary text-xs py-1 px-2.5"
                          >
                            <Eye size={13} /> View
                          </button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </div>
      )}

      {/* Dynamic Campaign Customer Detail Modal */}
      {selectedCampaignCustomer && activeCampaign && (
        <Modal
          open={!!selectedCampaignCustomer}
          onClose={() => setSelectedCampaignCustomer(null)}
          title={`Campaign Lead: ${selectedCampaignCustomer.name}`}
          size="lg"
        >
          <div className="space-y-5">
            <div className="p-4 rounded-xl bg-surface-50 border border-surface-200 flex justify-between items-center">
              <div>
                <span className="text-xs text-surface-400 block">Phone Number</span>
                <span className="text-sm font-semibold text-surface-900">
                  {selectedCampaignCustomer.phone}
                </span>
              </div>
              <span className="badge bg-primary-50 text-primary-700 font-semibold px-3 py-1">
                {selectedCampaignCustomer.status}
              </span>
            </div>

            {/* Campaign-Specific Custom Fields Grid */}
            <div className="border border-surface-200/70 rounded-xl p-4">
              <h5 className="text-xs font-semibold uppercase tracking-wider text-surface-500 mb-3">
                Campaign Custom Attributes ({activeCampaign.name})
              </h5>
              <div className="grid grid-cols-2 gap-3 text-xs">
                {activeCampaign.fields.map(f => (
                  <div key={f.key} className="p-2.5 rounded-lg bg-surface-50 border border-surface-100">
                    <span className="text-surface-400 block text-[11px]">{f.label}</span>
                    <span className="font-semibold text-surface-800 mt-0.5 block">
                      {(selectedCampaignCustomer[f.key] as string) || 'N/A'}
                    </span>
                  </div>
                ))}
              </div>
            </div>

            {/* Recorded Outcome */}
            {selectedCampaignCustomer.outcome && (
              <div className="p-3.5 rounded-xl bg-success-50/70 border border-success-200">
                <span className="text-xs font-semibold text-success-800 block mb-0.5">
                  Campaign Outcome Recorded
                </span>
                <p className="text-xs text-success-900">{selectedCampaignCustomer.outcome}</p>
              </div>
            )}

            <div className="flex justify-end pt-3 border-t border-surface-100">
              <button
                onClick={() => setSelectedCampaignCustomer(null)}
                className="btn-secondary text-xs py-2"
              >
                Close
              </button>
            </div>
          </div>
        </Modal>
      )}
        </>
      )}
    </div>
  );
}
