import React, { useState, useMemo, useRef, useEffect } from 'react';
import { Link, Navigate, useParams } from 'react-router-dom';
import { useCRM } from '@/context/CRMContext';
import { CALLS_TABS, resolveTabWithFallback } from '@/utils/tabRouting';
import {
  StatusBadge,
  Modal,
  SearchInput,
  Toast,
  EmptyState,
} from '@/components/ui';
import { Spinner, IndeterminateBar, SkeletonLines } from '@/components/ui/xevrion-loader-set';
import { AnimatedNumber, staggerStyle, rowStaggerStyle } from '@/components/AnimatedNumber';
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
  ExternalLink,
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

function formatPlaybackTime(seconds: number): string {
  if (!Number.isFinite(seconds) || seconds < 0) return '0:00';
  const total = Math.floor(seconds);
  const mins = Math.floor(total / 60);
  const secs = total % 60;
  return `${mins}:${secs.toString().padStart(2, '0')}`;
}

function getSafeAudioUrl(url?: string): string | null {
  if (!url || typeof url !== 'string') return null;
  const trimmed = url.trim();
  if (!trimmed) return null;
  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol === 'http:' || parsed.protocol === 'https:') {
      return parsed.toString();
    }
    return null;
  } catch {
    return null;
  }
}

export default function Calls() {
  const { state, dispatch } = useCRM();
  const { tab: routeTab } = useParams<{ tab?: string }>();
  const { activeTab: directionFilter, isInvalidRouteTab } = resolveTabWithFallback(
    CALLS_TABS,
    'all',
    routeTab,
  );

  const [searchQuery, setSearchQuery] = useState('');
  const [outcomeFilter, setOutcomeFilter] = useState<string>('all');
  const [selectedCall, setSelectedCall] = useState<Call | null>(null);
  const [isPlayingRecording, setIsPlayingRecording] = useState(false);
  const [currentTime, setCurrentTime] = useState(0);
  const [audioDuration, setAudioDuration] = useState(0);
  const [audioLoading, setAudioLoading] = useState(false);
  const [audioError, setAudioError] = useState<string | null>(null);
  const [toastMessage, setToastMessage] = useState<string | null>(null);
  const audioRef = useRef<HTMLAudioElement | null>(null);

  const safeRecordingUrl = useMemo(
    () => getSafeAudioUrl(selectedCall?.recordingUrl),
    [selectedCall?.recordingUrl]
  );

  useEffect(() => {
    const audio = audioRef.current;
    if (audio) {
      audio.pause();
      audio.currentTime = 0;
    }
    setIsPlayingRecording(false);
    setCurrentTime(0);
    setAudioDuration(0);
    setAudioLoading(false);
    setAudioError(null);
  }, [selectedCall?.id]);

  const handleTogglePlayback = async () => {
    const audio = audioRef.current;
    if (!audio || !safeRecordingUrl) return;

    if (isPlayingRecording) {
      audio.pause();
      setIsPlayingRecording(false);
      return;
    }

    setAudioError(null);
    setAudioLoading(true);
    try {
      await audio.play();
      setIsPlayingRecording(true);
    } catch (err) {
      setIsPlayingRecording(false);
      setAudioError(
        err instanceof Error && err.message
          ? `Could not play recording (${err.message}). Try opening the audio link directly.`
          : 'Could not load or play this audio recording.'
      );
    } finally {
      setAudioLoading(false);
    }
  };

  const handleSeekAudio = (e: React.ChangeEvent<HTMLInputElement>) => {
    const nextTime = Number(e.target.value);
    setCurrentTime(nextTime);
    if (audioRef.current && Number.isFinite(nextTime)) {
      audioRef.current.currentTime = nextTime;
    }
  };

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
        const query = searchQuery.trim().toLowerCase();
        const matchCustomer = (call.customerName || '').toLowerCase().includes(query);
        const matchPhone = (call.phoneNumber || '').toLowerCase().includes(query);
        const matchAgent = (call.aiAgent || '').toLowerCase().includes(query);
        const matchSummary = (call.aiSummary || '').toLowerCase().includes(query);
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

  if (isInvalidRouteTab) {
    return <Navigate to="/calls/all" replace />;
  }

  return (
    <div className="space-y-6">
      {/* Header */}
      <div style={staggerStyle(0, 260)}>
        <h2 className="text-xl font-semibold text-surface-900 tracking-tight">Calls</h2>
        <p className="text-sm text-surface-500 mt-0.5">
          AI telephony operations: inspect recordings, real-time transcripts, duration, and qualification outcomes
        </p>
      </div>

      {/* Telephony KPI Metrics Bar */}
      <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-3.5">
        <div className="bg-white p-3.5 rounded-2xl border border-surface-200/70 shadow-xs" style={staggerStyle(70, 250)}>
          <div className="flex items-center justify-between text-surface-500 text-xs font-medium">
            <span>Total Calls</span>
            <Phone size={14} className="text-surface-400" />
          </div>
          <div className="mt-2 flex items-baseline gap-2">
            <span className="text-2xl font-bold tracking-tight text-surface-900 font-mono">
              <AnimatedNumber value={stats.total} delay={85} duration={400} />
            </span>
            <span className="text-[11px] text-surface-500 font-mono">
              ({stats.inboundCount} in / {stats.outboundCount} out)
            </span>
          </div>
        </div>

        <div className="bg-white p-3.5 rounded-2xl border border-surface-200/70 shadow-xs" style={staggerStyle(115, 250)}>
          <div className="flex items-center justify-between text-surface-500 text-xs font-medium">
            <span>Answered Rate</span>
            <CheckCircle2 size={14} className="text-[#087F5B]" />
          </div>
          <div className="mt-2 flex items-baseline gap-2">
            <span className="text-2xl font-bold tracking-tight text-surface-900 font-mono">
              <AnimatedNumber
                value={stats.answeredRate}
                delay={130}
                duration={420}
                formatter={(v) => `${Math.round(v)}%`}
              />
            </span>
            <span className="text-[11px] text-[#087F5B] font-medium">High reach</span>
          </div>
        </div>

        <div className="bg-white p-3.5 rounded-2xl border border-surface-200/70 shadow-xs" style={staggerStyle(160, 250)}>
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

        <div className="bg-white p-3.5 rounded-2xl border border-surface-200/70 shadow-xs" style={staggerStyle(205, 250)}>
          <div className="flex items-center justify-between text-surface-500 text-xs font-medium">
            <span>Telephony Cost</span>
            <DollarSign size={14} className="text-surface-400" />
          </div>
          <div className="mt-2 flex items-baseline gap-2">
            <span className="text-2xl font-bold tracking-tight text-surface-900 font-mono">
              <AnimatedNumber
                value={stats.totalCost}
                delay={220}
                duration={460}
                formatter={(v) => `$${v.toFixed(2)}`}
              />
            </span>
            <span className="text-[11px] text-surface-500 font-mono">
              ~${(stats.totalCost / (stats.total || 1)).toFixed(2)}/call
            </span>
          </div>
        </div>

        <div className="col-span-2 sm:col-span-1 bg-white p-3.5 rounded-2xl border border-surface-200/70 shadow-xs" style={staggerStyle(250, 250)}>
          <div className="flex items-center justify-between text-surface-500 text-xs font-medium">
            <span>AI Voice Engine</span>
            <Sparkles size={14} className="text-[#087F5B]" />
          </div>
          <div className="mt-2 flex items-baseline gap-2">
            <span className="text-sm font-semibold text-surface-800">
              Voice + Number Provider
            </span>
            <span className="text-[10px] bg-[#EAF5EF] text-[#087F5B] font-medium px-1.5 py-0.5 rounded">
              Active
            </span>
          </div>
        </div>
      </div>

      {/* Filter and Search Bar */}
      <div
        className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 bg-white p-3 rounded-2xl border border-surface-200/70 shadow-xs"
        style={staggerStyle(270, 250)}
      >
        <div className="flex flex-wrap items-center gap-2">
          {/* Direction Pill Selector */}
          <div className="inline-flex bg-surface-100 p-0.5 rounded-xl border border-surface-200/60 text-xs font-medium">
            <Link
              to="/calls/all"
              onClick={() => {
                if (directionFilter !== 'all') playSound('interface.tabSelect');
              }}
              className={`px-3 py-1.5 rounded-lg transition-all cursor-pointer ${
                directionFilter === 'all'
                  ? 'bg-white text-surface-900 shadow-xs font-semibold'
                  : 'text-surface-600 hover:text-surface-900'
              }`}
            >
              All Calls ({state.calls.length})
            </Link>
            <Link
              to="/calls/inbound"
              onClick={() => {
                if (directionFilter !== 'inbound') playSound('interface.tabSelect');
              }}
              className={`px-3 py-1.5 rounded-lg transition-all cursor-pointer flex items-center gap-1.5 ${
                directionFilter === 'inbound'
                  ? 'bg-white text-surface-900 shadow-xs font-semibold'
                  : 'text-surface-600 hover:text-surface-900'
              }`}
            >
              <PhoneIncoming size={12} className="text-[#087F5B]" />
              Inbound
            </Link>
            <Link
              to="/calls/outbound"
              onClick={() => {
                if (directionFilter !== 'outbound') playSound('interface.tabSelect');
              }}
              className={`px-3 py-1.5 rounded-lg transition-all cursor-pointer flex items-center gap-1.5 ${
                directionFilter === 'outbound'
                  ? 'bg-white text-surface-900 shadow-xs font-semibold'
                  : 'text-surface-600 hover:text-surface-900'
              }`}
            >
              <PhoneOutgoing size={12} className="text-surface-600" />
              Outbound
            </Link>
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
      <div
        className="card !p-0 overflow-hidden shadow-xs border border-surface-200/70"
        style={staggerStyle(315, 260)}
      >
        {state.isLoading && filteredCalls.length === 0 ? (
          <div className="p-6">
            <SkeletonLines label="Loading call logs" lines={4} widths={["w-1/2", "w-full", "w-5/6", "w-3/4"]} />
          </div>
        ) : filteredCalls.length === 0 ? (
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
                {filteredCalls.map((call, idx) => {
                  const isAnswered = call.outcome === 'answered';
                  return (
                    <tr
                      key={call.id}
                      onClick={() => setSelectedCall(call)}
                      style={rowStaggerStyle(idx, 355, 24, 12, 220)}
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

            {/* Call Audio Recording Player */}
            {safeRecordingUrl ? (
              <div className="p-4 rounded-xl bg-surface-900 text-white space-y-3">
                <audio
                  ref={audioRef}
                  src={safeRecordingUrl}
                  preload="metadata"
                  onLoadedMetadata={e => {
                    const dur = e.currentTarget.duration;
                    if (Number.isFinite(dur) && dur > 0) {
                      setAudioDuration(dur);
                    }
                  }}
                  onTimeUpdate={e => {
                    setCurrentTime(e.currentTarget.currentTime);
                  }}
                  onWaiting={() => setAudioLoading(true)}
                  onCanPlay={() => setAudioLoading(false)}
                  onPlay={() => {
                    setIsPlayingRecording(true);
                    setAudioLoading(false);
                  }}
                  onPause={() => setIsPlayingRecording(false)}
                  onEnded={() => {
                    setIsPlayingRecording(false);
                    setCurrentTime(0);
                  }}
                  onError={() => {
                    setIsPlayingRecording(false);
                    setAudioLoading(false);
                    setAudioError('Failed to load audio stream (unsupported format, expired link, or CORS blocked).');
                  }}
                  className="hidden"
                />

                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                  <div className="flex items-center gap-3 min-w-0">
                    <button
                      type="button"
                      onClick={handleTogglePlayback}
                      className="w-10 h-10 shrink-0 rounded-full bg-[#087F5B] hover:bg-[#099268] flex items-center justify-center transition-transform active:scale-95 cursor-pointer text-white"
                      aria-label={isPlayingRecording ? 'Pause recording' : 'Play recording'}
                    >
                      {audioLoading ? (
                        <Spinner sizeClassName="size-[18px]" className="text-white" label="Loading audio recording" doneLabel="Audio ready" />
                      ) : isPlayingRecording ? (
                        <Pause size={18} />
                      ) : (
                        <Play size={18} className="ml-0.5" />
                      )}
                    </button>
                    <div className="min-w-0">
                      <span className="text-xs font-medium block">
                        {audioLoading
                          ? 'Loading Audio...'
                          : isPlayingRecording
                            ? 'Playing Call Audio...'
                            : 'Listen to Call Recording'}
                      </span>
                      <span className="text-[10px] text-surface-400 block truncate">
                        {safeRecordingUrl}
                      </span>
                    </div>
                  </div>

                  {/* Seek Slider & Time */}
                  <div className="flex-1 flex items-center gap-2.5 sm:max-w-sm">
                    <Volume2 size={14} className="text-surface-400 shrink-0" />
                    <span className="text-[11px] font-mono text-surface-300 w-10 text-right shrink-0">
                      {formatPlaybackTime(currentTime)}
                    </span>
                    <input
                      type="range"
                      min={0}
                      max={Math.max(audioDuration || selectedCall.duration || 1, 1)}
                      step={0.1}
                      value={Math.min(currentTime, Math.max(audioDuration || selectedCall.duration || 1, 1))}
                      onChange={handleSeekAudio}
                      className="w-full accent-[#12B886] cursor-pointer h-1.5 bg-surface-700 rounded-lg"
                      aria-label="Seek call audio"
                    />
                    <span className="text-[11px] font-mono text-surface-400 w-10 shrink-0">
                      {formatPlaybackTime(audioDuration || selectedCall.duration)}
                    </span>
                    <a
                      href={safeRecordingUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="p-1.5 rounded-lg bg-surface-800 hover:bg-surface-700 text-surface-300 hover:text-white transition-colors shrink-0"
                      title="Open recording in new tab"
                    >
                      <ExternalLink size={13} />
                    </a>
                  </div>
                </div>

                {audioLoading && (
                  <IndeterminateBar
                    label="Buffering call recording"
                    className="max-w-none h-1 bg-white/15 text-[#12B886]"
                  />
                )}

                {audioError && (
                  <div className="flex items-center gap-2 text-[11px] text-amber-300 bg-amber-950/50 border border-amber-700/40 rounded-lg px-3 py-2">
                    <AlertCircle size={13} className="shrink-0" />
                    <span>{audioError}</span>
                  </div>
                )}
              </div>
            ) : (
              <div className="p-3.5 rounded-xl bg-surface-50 border border-surface-200 text-xs text-surface-500 flex items-center gap-2.5">
                <Volume2 size={15} className="text-surface-400 shrink-0" />
                <span>
                  {selectedCall.recordingUrl === '#demo-recording'
                    ? 'Sample demo call record — no live audio URL attached. Send a valid recordingUrl (http/https) in POST /api/calls/ingest to play audio here.'
                    : 'No audio recording URL attached to this call. Include recordingUrl (or audioUrl) when calling POST /api/calls/ingest.'}
                </span>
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
