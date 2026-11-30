import React, { useState, useMemo } from 'react';
import { useCRM } from '@/context/CRMContext';
import {
  StatusBadge,
  Modal,
  SearchInput,
  Toast,
  EmptyState,
} from '@/components/ui';
import {
  Phone,
  PhoneIncoming,
  PhoneOutgoing,
  Play,
  Pause,
  FileText,
  Sparkles,
  DollarSign,
  AlertCircle,
  HelpCircle,
  Clock,
  Filter,
  CheckCircle2,
  TrendingUp,
  Volume2,
} from 'lucide-react';
import type { Call, CallOutcome } from '@/types';
import { playSound } from '@/services/audio/AudioManager';

function formatDuration(seconds: number): string {
  if (seconds === 0) return '0s';
  const mins = Math.floor(seconds / 60);
  const secs = seconds % 60;
  if (mins === 0) return `${secs}s`;
  return `${mins}m ${secs.toString().padStart(2, '0')}s`;
}

export default function Calls() {
  const { state, dispatch } = useCRM();

  const [searchQuery, setSearchQuery] = useState('');
  const [directionFilter, setDirectionFilter] = useState<'all' | 'inbound' | 'outbound'>('all');
  const [outcomeFilter, setOutcomeFilter] = useState<string>('all');
  const [selectedCall, setSelectedCall] = useState<Call | null>(null);
  const [isPlayingRecording, setIsPlayingRecording] = useState(false);
  const [toastMessage, setToastMessage] = useState<string | null>(null);

  // Telephony KPI metrics calculations
  const stats = useMemo(() => {
    const total = state.calls.length;
    if (total === 0) {
      return { total: 0, answeredRate: 0, avgDuration: '0s', totalCost: 0, inboundCount: 0, outboundCount: 0 };
    }
    const answered = state.calls.filter(c => c.outcome === 'answered').length;
    const answeredRate = Math.round((answered / total) * 100);
    const totalDuration = state.calls.reduce((acc, c) => acc + c.duration, 0);
    const avgDuration = formatDuration(Math.round(totalDuration / total));
    const totalCost = state.calls.reduce((acc, c) => acc + c.cost, 0);
    const inboundCount = state.calls.filter(c => c.direction === 'inbound').length;
    const outboundCount = state.calls.filter(c => c.direction === 'outbound').length;

    return {
      total,
      answeredRate,
      avgDuration,
      totalCost,
      inboundCount,
      outboundCount,
    };
  }, [state.calls]);

  const filteredCalls = useMemo(() => {
    return state.calls.filter(call => {
      // Direction filter
      if (directionFilter !== 'all' && call.direction !== directionFilter) {
        return false;
      }
      // Outcome filter
      if (outcomeFilter !== 'all' && call.outcome !== outcomeFilter) {
        return false;
      }
      // Search filter
      if (searchQuery.trim()) {
        const query = searchQuery.toLowerCase();
        const matchCustomer = call.customerName.toLowerCase().includes(query);
        const matchPhone = call.phoneNumber.includes(query);
        const matchAgent = call.aiAgent.toLowerCase().includes(query);
        const matchSummary = call.aiSummary?.toLowerCase().includes(query) ?? false;
        if (!matchCustomer && !matchPhone && !matchAgent && !matchSummary) {
          return false;
        }
      }
      return true;
    });
  }, [state.calls, directionFilter, outcomeFilter, searchQuery]);

  const handleUpdateOutcome = (call: Call, newOutcome: CallOutcome) => {
    // Allows owner to adjust AI classification
    call.outcome = newOutcome;
    setSelectedCall({ ...call });
    playSound('calls.logSaved');
    setToastMessage(`Call outcome updated to ${newOutcome}`);
  };

  return (
    <div className="space-y-6">
      {/* Header */}
      <div>
        <h2 className="text-xl font-semibold text-surface-900 tracking-tight">Calls</h2>
        <p className="text-sm text-surface-500 mt-0.5">
          AI telephony operations: inspect recordings, real-time transcripts, duration, and qualification outcomes
        </p>
      </div>

      {/* Telephony KPI Metrics Bar */}
      <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-3.5">
        <div className="bg-white p-3.5 rounded-2xl border border-surface-200/70 shadow-xs">
          <div className="flex items-center justify-between text-surface-500 text-xs font-medium">
            <span>Total Calls</span>
            <Phone size={14} className="text-surface-400" />
          </div>
          <div className="mt-2 flex items-baseline gap-2">
            <span className="text-2xl font-bold tracking-tight text-surface-900 font-mono">
              {stats.total}
            </span>
            <span className="text-[11px] text-surface-500 font-mono">
              ({stats.inboundCount} in / {stats.outboundCount} out)
            </span>
          </div>
        </div>

        <div className="bg-white p-3.5 rounded-2xl border border-surface-200/70 shadow-xs">
          <div className="flex items-center justify-between text-surface-500 text-xs font-medium">
            <span>Answered Rate</span>
            <CheckCircle2 size={14} className="text-[#087F5B]" />
          </div>
          <div className="mt-2 flex items-baseline gap-2">
            <span className="text-2xl font-bold tracking-tight text-surface-900 font-mono">
              {stats.answeredRate}%
            </span>
            <span className="text-[11px] text-[#087F5B] font-medium">High reach</span>
          </div>
        </div>

        <div className="bg-white p-3.5 rounded-2xl border border-surface-200/70 shadow-xs">
          <div className="flex items-center justify-between text-surface-500 text-xs font-medium">
            <span>Avg Call Duration</span>
            <Clock size={14} className="text-surface-400" />
          </div>
          <div className="mt-2 flex items-baseline gap-2">
            <span className="text-2xl font-bold tracking-tight text-surface-900 font-mono">
              {stats.avgDuration}
            </span>
            <span className="text-[11px] text-surface-500">Per call</span>
          </div>
        </div>

        <div className="bg-white p-3.5 rounded-2xl border border-surface-200/70 shadow-xs">
          <div className="flex items-center justify-between text-surface-500 text-xs font-medium">
            <span>Telephony Cost</span>
            <DollarSign size={14} className="text-surface-400" />
          </div>
          <div className="mt-2 flex items-baseline gap-2">
            <span className="text-2xl font-bold tracking-tight text-surface-900 font-mono">
              ${stats.totalCost.toFixed(2)}
            </span>
            <span className="text-[11px] text-surface-500 font-mono">
              ~${(stats.totalCost / (stats.total || 1)).toFixed(2)}/call
            </span>
          </div>
        </div>

        <div className="col-span-2 sm:col-span-1 bg-white p-3.5 rounded-2xl border border-surface-200/70 shadow-xs">
          <div className="flex items-center justify-between text-surface-500 text-xs font-medium">
            <span>AI Voice Engine</span>
            <Sparkles size={14} className="text-[#087F5B]" />
          </div>
          <div className="mt-2 flex items-baseline gap-2">
            <span className="text-sm font-semibold text-surface-800">
              Vapi + Telnyx
            </span>
            <span className="text-[10px] bg-[#EAF5EF] text-[#087F5B] font-medium px-1.5 py-0.5 rounded">
              Active
            </span>
          </div>
        </div>
      </div>

      {/* Filter and Search Bar */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 bg-white p-3 rounded-2xl border border-surface-200/70 shadow-xs">
        <div className="flex flex-wrap items-center gap-2">
          {/* Direction Pill Selector */}
          <div className="inline-flex bg-surface-100 p-0.5 rounded-xl border border-surface-200/60 text-xs font-medium">
            <button
              onClick={() => {
                if (directionFilter !== 'all') playSound('interface.tabSelect');
                setDirectionFilter('all');
              }}
              className={`px-3 py-1.5 rounded-lg transition-all cursor-pointer ${
                directionFilter === 'all'
                  ? 'bg-white text-surface-900 shadow-xs font-semibold'
                  : 'text-surface-600 hover:text-surface-900'
              }`}
            >
              All Calls ({state.calls.length})
            </button>
            <button
              onClick={() => {
                if (directionFilter !== 'inbound') playSound('interface.tabSelect');
                setDirectionFilter('inbound');
              }}
              className={`px-3 py-1.5 rounded-lg transition-all cursor-pointer flex items-center gap-1.5 ${
                directionFilter === 'inbound'
                  ? 'bg-white text-surface-900 shadow-xs font-semibold'
                  : 'text-surface-600 hover:text-surface-900'
              }`}
            >
              <PhoneIncoming size={12} className="text-[#087F5B]" />
              Inbound
            </button>
            <button
              onClick={() => {
                if (directionFilter !== 'outbound') playSound('interface.tabSelect');
                setDirectionFilter('outbound');
              }}
              className={`px-3 py-1.5 rounded-lg transition-all cursor-pointer flex items-center gap-1.5 ${
                directionFilter === 'outbound'
                  ? 'bg-white text-surface-900 shadow-xs font-semibold'
                  : 'text-surface-600 hover:text-surface-900'
              }`}
            >
              <PhoneOutgoing size={12} className="text-surface-600" />
              Outbound
            </button>
          </div>

          {/* Outcome Filter Dropdown */}
          <div className="flex items-center gap-1.5 text-xs text-surface-600 pl-1">
            <Filter size={13} className="text-surface-400" />
            <select
              value={outcomeFilter}
              onChange={e => {
                setOutcomeFilter(e.target.value);
                playSound('charts.filter');
              }}
              className="bg-surface-50 border border-surface-200 text-surface-800 text-xs rounded-xl px-2.5 py-1.5 focus:outline-none focus:ring-1 focus:ring-[#087F5B] cursor-pointer"
            >
              <option value="all">All Outcomes</option>
              <option value="answered">Answered</option>
              <option value="no_answer">No Answer</option>
              <option value="busy">Busy</option>
              <option value="failed">Failed</option>
              <option value="voicemail">Voicemail</option>
              <option value="rejected">Rejected</option>
              <option value="transferred">Transferred</option>
            </select>
          </div>
        </div>

        <div className="w-full sm:w-72">
          <SearchInput
            value={searchQuery}
            onChange={setSearchQuery}
            placeholder="Search customer, phone, agent..."
          />
        </div>
      </div>

      {/* Voice Calls Table */}
      <div className="card !p-0 overflow-hidden shadow-xs border border-surface-200/70">
        {filteredCalls.length === 0 ? (
          <EmptyState
            icon={<Phone size={36} className="text-surface-400" />}
            title="No call logs match filter"
            description="Try clearing search query or adjusting direction and outcome filters."
          />
        ) : (
          <div className="table-container">
            <table>
              <thead>
                <tr>
                  <th>Direction</th>
                  <th>Customer</th>
                  <th>AI Voice Agent</th>
                  <th>Date & Time</th>
                  <th>Duration</th>
                  <th>Telephony Cost</th>
                  <th>Outcome</th>
                  <th className="text-right">Action</th>
                </tr>
              </thead>
              <tbody>
                {filteredCalls.map(call => {
                  const isAnswered = call.outcome === 'answered';
                  return (
                    <tr
                      key={call.id}
                      onClick={() => setSelectedCall(call)}
                      className={`hover:bg-[#EAF5EF]/30 transition-colors cursor-pointer ${
                        !isAnswered ? 'opacity-85' : ''
                      }`}
                    >
                      <td>
                        <div className="flex items-center gap-2">
                          {call.direction === 'inbound' ? (
                            <div className="p-1.5 rounded-lg bg-[#EAF5EF] text-[#087F5B]" title="Inbound Call">
                              <PhoneIncoming size={14} />
                            </div>
                          ) : (
                            <div className="p-1.5 rounded-lg bg-surface-100 text-surface-600" title="Outbound Call">
                              <PhoneOutgoing size={14} />
                            </div>
                          )}
                          <span className="text-xs font-medium capitalize text-surface-700">
                            {call.direction}
                          </span>
                        </div>
                      </td>
                      <td>
                        <div>
                          <span className="font-semibold text-surface-900 text-sm block">
                            {call.customerName}
                          </span>
                          <span className="text-xs text-surface-400 font-mono">{call.phoneNumber}</span>
                        </div>
                      </td>
                      <td>
                        <span className="text-xs text-surface-700 font-medium bg-surface-100 px-2 py-0.5 rounded-md">
                          {call.aiAgent}
                        </span>
                      </td>
                      <td>
                        <span className="text-xs text-surface-500 whitespace-nowrap">
                          {new Date(call.date).toLocaleString('en-US', {
                            month: 'short',
                            day: 'numeric',
                            hour: 'numeric',
                            minute: '2-digit',
                          })}
                        </span>
                      </td>
                      <td>
                        <span className="text-xs font-mono font-medium text-surface-700">
                          {formatDuration(call.duration)}
                        </span>
                      </td>
                      <td>
                        <span className="text-xs text-surface-600 font-mono">
                          ${call.cost.toFixed(2)}
                        </span>
                      </td>
                      <td>
                        <StatusBadge status={call.outcome} />
                      </td>
                      <td className="text-right" onClick={e => e.stopPropagation()}>
                        <button
                          onClick={() => setSelectedCall(call)}
                          className="btn-secondary text-xs py-1 px-3 inline-flex items-center gap-1.5"
                        >
                          <Play size={11} className="text-[#087F5B]" />
                          Review Call
                        </button>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Call Detail Modal */}
      {selectedCall && (
        <Modal
          open={!!selectedCall}
          onClose={() => {
            setSelectedCall(null);
            setIsPlayingRecording(false);
          }}
          title={`Call Details: ${selectedCall.customerName}`}
          size="xl"
        >
          <div className="space-y-6">
            {/* Metadata Bar */}
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 p-3.5 rounded-xl bg-surface-50 border border-surface-200">
              <div>
                <span className="text-[11px] text-surface-400 block">Agent</span>
                <span className="text-xs font-semibold text-surface-800">{selectedCall.aiAgent}</span>
              </div>
              <div>
                <span className="text-[11px] text-surface-400 block">Duration</span>
                <span className="text-xs font-semibold font-mono text-surface-800">
                  {formatDuration(selectedCall.duration)}
                </span>
              </div>
              <div>
                <span className="text-[11px] text-surface-400 block">Telephony Cost</span>
                <span className="text-xs font-semibold text-surface-800 font-mono">
                  ${selectedCall.cost.toFixed(2)}
                </span>
              </div>
              <div>
                <span className="text-[11px] text-surface-400 block mb-0.5">Outcome (Override)</span>
                <select
                  value={selectedCall.outcome}
                  onChange={e => handleUpdateOutcome(selectedCall, e.target.value as CallOutcome)}
                  className="input !w-auto text-[11px] py-1 bg-white font-medium"
                >
                  <option value="answered">Answered</option>
                  <option value="no_answer">No Answer</option>
                  <option value="busy">Busy</option>
                  <option value="failed">Failed</option>
                  <option value="voicemail">Voicemail</option>
                  <option value="rejected">Rejected</option>
                  <option value="transferred">Transferred</option>
                </select>
              </div>
            </div>

            {/* Audio Recording Player Simulation */}
            {selectedCall.recordingUrl && (
              <div className="p-4 rounded-xl bg-surface-900 text-white flex items-center justify-between gap-4">
                <div className="flex items-center gap-3">
                  <button
                    onClick={() => {
                      const nextPlaying = !isPlayingRecording;
                      setIsPlayingRecording(nextPlaying);
                      playSound(nextPlaying ? 'calls.play' : 'calls.ended');
                    }}
                    className="w-10 h-10 rounded-full bg-[#087F5B] hover:bg-[#099268] flex items-center justify-center transition-transform active:scale-95 cursor-pointer text-white"
                  >
                    {isPlayingRecording ? <Pause size={18} /> : <Play size={18} className="ml-0.5" />}
                  </button>
                  <div>
                    <span className="text-xs font-medium block">
                      {isPlayingRecording ? 'Playing Call Audio...' : 'Listen to Call Recording'}
                    </span>
                    <span className="text-[10px] text-surface-400">
                      Vapi / Telnyx Telephony Audio Stream (16-bit PCM)
                    </span>
                  </div>
                </div>

                {/* Progress bar wave simulation */}
                <div className="flex-1 max-w-xs flex items-center gap-1">
                  {[40, 70, 30, 85, 95, 60, 45, 80, 50, 75, 90, 65, 40, 60, 85].map((h, i) => (
                    <div
                      key={i}
                      style={{ height: `${h}%` }}
                      className={`w-1 rounded-full transition-all ${
                        isPlayingRecording ? 'bg-[#12B886] animate-pulse' : 'bg-surface-700'
                      }`}
                    />
                  ))}
                </div>
              </div>
            )}

            {/* AI Summary & Intent */}
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div className="p-4 rounded-xl bg-[#EAF5EF]/60 border border-[#C3E6CD] space-y-2">
                <div className="flex items-center gap-1.5 text-[#087F5B] font-semibold text-xs uppercase tracking-wider">
                  <Sparkles size={14} />
                  <span>AI Conversation Summary</span>
                </div>
                <p className="text-xs text-surface-700 leading-relaxed">
                  {selectedCall.aiSummary || 'No summary available.'}
                </p>
                {selectedCall.customerIntent && (
                  <p className="text-xs text-surface-600 pt-2 border-t border-[#C3E6CD]">
                    <strong>Intent:</strong> {selectedCall.customerIntent}
                  </p>
                )}
              </div>

              {/* Questions and Objections */}
              <div className="p-4 rounded-xl border border-surface-200/70 space-y-2 bg-white">
                <span className="text-xs font-semibold text-surface-600 uppercase tracking-wider block">
                  Questions & Objections Raised
                </span>
                {selectedCall.questionsAndObjections && selectedCall.questionsAndObjections.length > 0 ? (
                  <ul className="space-y-1.5 text-xs text-surface-700 list-disc list-inside">
                    {selectedCall.questionsAndObjections.map((q, i) => (
                      <li key={i}>{q}</li>
                    ))}
                  </ul>
                ) : (
                  <p className="text-xs text-surface-400 italic">No specific objections logged.</p>
                )}
              </div>
            </div>

            {/* Transcript */}
            <div className="border border-surface-200/70 rounded-xl p-4 bg-white">
              <div className="flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wider text-surface-700 mb-2">
                <FileText size={14} className="text-[#087F5B]" />
                Full Call Transcript
              </div>
              <div className="p-3 bg-surface-50 rounded-lg text-xs text-surface-800 font-mono whitespace-pre-line leading-relaxed max-h-56 overflow-y-auto border border-surface-100">
                {selectedCall.transcript || 'Transcript is still processing or was not recorded for this call.'}
              </div>
            </div>

            <div className="flex justify-end pt-3 border-t border-surface-100">
              <button
                onClick={() => {
                  setSelectedCall(null);
                  setIsPlayingRecording(false);
                }}
                className="btn-secondary text-xs py-2"
              >
                Close
              </button>
            </div>
          </div>
        </Modal>
      )}

      {/* Toast */}
      {toastMessage && (
        <Toast message={toastMessage} onClose={() => setToastMessage(null)} />
      )}
    </div>
  );
}
