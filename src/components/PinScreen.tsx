import { useState, useRef, useEffect, useCallback } from 'react';
import { useCRM } from '../context/CRMContext';
import BusinessLogo from './BusinessLogo';
import {
  preloadSoundEffects,
  playSignupAnimationSound,
  stopSoundEffect,
  unlockAudioContext,
} from '../utils/soundEffects';
import { api } from '../api/client';
import { playSound } from '@/services/audio/AudioManager';
import { PulseDots } from '@/components/ui/xevrion-loader-set';

export default function PinScreen() {
  const { state, loginWithBackend } = useCRM();
  const [pin, setPin] = useState(['', '', '', '', '', '']);
  const [error, setError] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [lockedUntil, setLockedUntil] = useState<number | null>(null);
  const [remainingSeconds, setRemainingSeconds] = useState(0);
  const [shaking, setShaking] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [focusedIndex, setFocusedIndex] = useState<number | null>(null);
  const [timedOut, setTimedOut] = useState(false);
  const [logoDecoded, setLogoDecoded] = useState(false);
  const [introComplete, setIntroComplete] = useState(false);
  const [introFocusReady, setIntroFocusReady] = useState(false);
  const inputRefs = useRef<(HTMLInputElement | null)[]>([]);
  const userInteractedRef = useRef(false);
  const signupAudioStartedRef = useRef(false);
  const signupStopTimerRef = useRef<number | null>(null);

  const isLocked = lockedUntil !== null && remainingSeconds > 0;

  const logoUrl = state.settings.logoUrl;
  const businessName = state.settings.businessName || 'Olioceta';
  const animReady = timedOut || (state.brandingLoaded && (!logoUrl || logoDecoded));

  // Preload audio buffers on mount and stop signup audio only on real unmount (StrictMode-safe)
  useEffect(() => {
    if (signupStopTimerRef.current !== null) {
      window.clearTimeout(signupStopTimerRef.current);
      signupStopTimerRef.current = null;
    }
    preloadSoundEffects();

    return () => {
      signupStopTimerRef.current = window.setTimeout(() => {
        stopSoundEffect('signup', 80);
      }, 45);
    };
  }, []);

  // Sync existing server-side rate-limit status on mount (survives page reload)
  useEffect(() => {
    let active = true;
    api
      .getLoginStatus()
      .then((status) => {
        if (!active) return;
        if (status.locked && status.remainingSeconds > 0) {
          setLockedUntil(Date.now() + status.remainingSeconds * 1000);
          setRemainingSeconds(status.remainingSeconds);
          setError(true);
          setErrorMessage('Too many failed login attempts.');
        } else if (status.attemptsRemaining < status.maxAttempts) {
          setErrorMessage(
            `${status.attemptsRemaining} ${status.attemptsRemaining === 1 ? 'attempt' : 'attempts'} remaining before a 3-minute lockout.`,
          );
        }
      })
      .catch(() => {});

    return () => {
      active = false;
    };
  }, []);

  // Tick live 3-minute lockout countdown and automatically re-enable inputs on expiry
  useEffect(() => {
    if (lockedUntil === null) return;

    const tick = () => {
      const secs = Math.max(0, Math.ceil((lockedUntil - Date.now()) / 1000));
      setRemainingSeconds(secs);
      if (secs <= 0) {
        setLockedUntil(null);
        setError(false);
        setErrorMessage(null);
        window.requestAnimationFrame(() => {
          inputRefs.current[0]?.focus({ preventScroll: true });
        });
      }
    };

    tick();
    const interval = window.setInterval(tick, 500);
    return () => window.clearInterval(interval);
  }, [lockedUntil]);

  // Wait briefly for branding/logo decode so animation never starts with fallback flicker
  useEffect(() => {
    if (animReady) return;

    const safetyTimer = window.setTimeout(() => {
      setTimedOut(true);
    }, 450);

    if (state.brandingLoaded && logoUrl) {
      let cancelled = false;
      const img = new Image();
      img.onload = () => {
        if (!cancelled) {
          window.clearTimeout(safetyTimer);
          setLogoDecoded(true);
        }
      };
      img.onerror = () => {
        if (!cancelled) {
          window.clearTimeout(safetyTimer);
          setLogoDecoded(true);
        }
      };
      img.src = logoUrl;

      return () => {
        cancelled = true;
        window.clearTimeout(safetyTimer);
      };
    }

    return () => window.clearTimeout(safetyTimer);
  }, [state.brandingLoaded, logoUrl, animReady]);

  // Start Audio 1 once when the authentication entrance animation begins
  useEffect(() => {
    if (!animReady || introComplete || signupAudioStartedRef.current) return;
    signupAudioStartedRef.current = true;
    void playSignupAnimationSound();
  }, [animReady, introComplete]);

  // Trigger first-box green focus highlight & keyboard focus right after 6th box settles
  useEffect(() => {
    if (!animReady || introComplete) return;

    const focusTimer = window.setTimeout(() => {
      setIntroFocusReady(true);
      if (!userInteractedRef.current) {
        inputRefs.current[0]?.focus({ preventScroll: true });
      }
    }, 5100);

    const finishTimer = window.setTimeout(() => {
      setIntroComplete(true);
    }, 5650);

    const handleEarlyDigit = (e: KeyboardEvent) => {
      if (isLocked) return;
      if (e.metaKey || e.ctrlKey || e.altKey) return;
      if (/^\d$/.test(e.key) && document.activeElement?.tagName !== 'INPUT') {
        e.preventDefault();
        userInteractedRef.current = true;
        void unlockAudioContext();
        stopSoundEffect('signup', 140);
        playSound('auth.pinKey');
        setIntroFocusReady(true);
        setIntroComplete(true);
        setPin([e.key, '', '', '', '', '']);
        setError(false);
        window.requestAnimationFrame(() => {
          inputRefs.current[1]?.focus({ preventScroll: true });
        });
      }
    };

    window.addEventListener('keydown', handleEarlyDigit);

    return () => {
      window.clearTimeout(focusTimer);
      window.clearTimeout(finishTimer);
      window.removeEventListener('keydown', handleEarlyDigit);
    };
  }, [animReady, introComplete, isLocked]);

  const skipIntroIfNeeded = useCallback(() => {
    userInteractedRef.current = true;
    void unlockAudioContext();
    if (!introComplete) {
      stopSoundEffect('signup', 140);
      setIntroFocusReady(true);
      setIntroComplete(true);
    }
  }, [introComplete]);

  const submitPin = useCallback(
    async (fullPin: string) => {
      if (isSubmitting || isLocked) return;
      void unlockAudioContext();
      setIsSubmitting(true);
      const result = await loginWithBackend(fullPin);
      setIsSubmitting(false);

      if (result.ok) {
        setLockedUntil(null);
        setRemainingSeconds(0);
        setError(false);
        setErrorMessage(null);
        playSound('auth.pinAccepted');
      } else {
        playSound('auth.pinRejected');
        setError(true);
        if (result.locked) {
          const secs = result.remainingSeconds ?? 180;
          setLockedUntil(Date.now() + secs * 1000);
          setRemainingSeconds(secs);
          setErrorMessage('Too many failed login attempts.');
        } else if (typeof result.attemptsRemaining === 'number') {
          setErrorMessage(
            `Incorrect PIN. ${result.attemptsRemaining} ${result.attemptsRemaining === 1 ? 'attempt' : 'attempts'} remaining before a 3-minute lockout.`,
          );
        } else {
          setErrorMessage(result.error || 'Incorrect PIN. Please try again.');
        }

        setShaking(true);
        window.setTimeout(() => {
          setShaking(false);
          setPin(['', '', '', '', '', '']);
          if (!result.locked) {
            inputRefs.current[0]?.focus({ preventScroll: true });
          }
        }, 500);
      }
    },
    [isSubmitting, isLocked, loginWithBackend],
  );

  const handleChange = (index: number, value: string) => {
    if (isLocked) return;
    if (!/^\d*$/.test(value)) return;
    skipIntroIfNeeded();

    const digit = value.slice(-1);
    const newPin = [...pin];
    newPin[index] = digit;
    setPin(newPin);
    setError(false);
    if (digit !== pin[index]) {
      playSound('auth.pinKey');
    }

    if (value && index < 5) {
      inputRefs.current[index + 1]?.focus();
    }

    // Auto-submit when all 6 digits entered
    if (newPin.every(d => d !== '')) {
      const fullPin = newPin.join('');
      window.setTimeout(() => {
        submitPin(fullPin);
      }, 100);
    }
  };

  const handleKeyDown = (index: number, e: React.KeyboardEvent) => {
    if (isLocked) return;
    if (e.key === 'Backspace' && !pin[index] && index > 0) {
      playSound('auth.pinKey');
      inputRefs.current[index - 1]?.focus();
    }
  };

  const handlePaste = async (e: React.ClipboardEvent) => {
    e.preventDefault();
    if (isLocked) return;
    skipIntroIfNeeded();
    const pasted = e.clipboardData.getData('text').replace(/\D/g, '').slice(0, 6);
    if (pasted.length === 6) {
      const newPin = pasted.split('');
      setPin(newPin);
      setError(false);
      await submitPin(pasted);
    }
  };

  const formattedCountdown = `${Math.floor(remainingSeconds / 60)}:${String(remainingSeconds % 60).padStart(2, '0')}`;

  const shouldAnimate = animReady && !introComplete;

  return (
    <div className="pin-screen-root relative min-h-screen overflow-hidden bg-[radial-gradient(circle_at_50%_42%,#F8F8F5_0%,#F2F3EE_56%,#EAECE6_100%)] flex items-center justify-center p-4">
      {/* Ambient soft mint glow matching reference entrance */}
      <div
        aria-hidden="true"
        className="pointer-events-none fixed top-1/2 left-1/2 w-[380px] h-[380px] sm:w-[500px] sm:h-[500px] rounded-full will-change-transform"
        style={{
          background:
            'radial-gradient(circle, rgba(168,216,192,0.44) 0%, rgba(210,235,221,0.22) 38%, rgba(210,235,221,0) 72%)',
          animation: shouldAnimate ? 'pin-glow-enter 5.6s forwards' : 'none',
          opacity: animReady ? (introComplete ? 0.12 : undefined) : 0,
          transform: introComplete ? 'translate3d(-50%, -64%, 0) scale(0.85)' : undefined,
        }}
      />

      <div className="relative z-10 w-full max-w-sm text-center">
        {/* Logo & Brand Header */}
        <div className="mb-7 sm:mb-8 flex flex-col items-center">
          <div className="mb-3 relative w-16 h-16 flex items-center justify-center overflow-visible">
            <div
              className="w-40 h-40 flex-shrink-0 relative flex items-center justify-center will-change-transform"
              style={{
                animation: shouldAnimate ? 'pin-logo-journey 5.6s forwards' : 'none',
                opacity: animReady ? (introComplete ? 1 : undefined) : 0,
                transform: introComplete ? 'translate3d(0, 0px, 0) scale(0.4) rotate(0deg)' : undefined,
              }}
            >
              {logoUrl ? (
                <>
                  <img
                    src={logoUrl}
                    alt={businessName}
                    draggable={false}
                    className="w-full h-full object-contain select-none pointer-events-none drop-shadow-[0_10px_24px_rgba(8,127,91,0.14)]"
                  />
                  {/* Specular light sheen masked strictly to logo silhouette */}
                  <div
                    aria-hidden="true"
                    className="absolute inset-0 pointer-events-none overflow-hidden"
                    style={{
                      WebkitMaskImage: `url("${logoUrl}")`,
                      maskImage: `url("${logoUrl}")`,
                      WebkitMaskSize: 'contain',
                      maskSize: 'contain',
                      WebkitMaskRepeat: 'no-repeat',
                      maskRepeat: 'no-repeat',
                      WebkitMaskPosition: 'center',
                      maskPosition: 'center',
                    }}
                  >
                    <div
                      className="absolute -inset-6 bg-gradient-to-r from-transparent via-white/80 to-transparent"
                      style={{
                        animation: shouldAnimate ? 'pin-logo-sheen 5.6s forwards' : 'none',
                        opacity: shouldAnimate ? undefined : 0,
                      }}
                    />
                  </div>
                </>
              ) : (
                <BusinessLogo
                  logoUrl={logoUrl}
                  businessName={businessName}
                  size="2xl"
                  className="!w-32 !h-32 !rounded-3xl"
                />
              )}
            </div>
          </div>

          <h1
            className="text-2xl font-bold text-[#171C19] tracking-tight will-change-transform"
            style={{
              animation: shouldAnimate ? 'pin-title-journey 5.6s forwards' : 'none',
              opacity: animReady ? (introComplete ? 1 : undefined) : 0,
              transform: introComplete ? 'translate3d(0, 0, 0) scale(1)' : undefined,
            }}
          >
            {businessName}
          </h1>

          <p
            className="text-xs text-[#737B75] mt-1 font-medium will-change-transform"
            style={{
              animation: shouldAnimate ? 'pin-subtitle-journey 5.6s forwards' : 'none',
              opacity: animReady ? (introComplete ? 1 : undefined) : 0,
              transform: introComplete ? 'translate3d(0, 0, 0)' : undefined,
            }}
          >
            Business Operations &amp; Lead Portal
          </p>
        </div>

        {/* PIN entry card */}
        <div
          className="bg-white rounded-2xl border border-[#E8ECE8]/90 p-6 sm:p-8 shadow-[0_14px_36px_-10px_rgba(23,28,25,0.08),0_2px_8px_rgba(23,28,25,0.03)] will-change-transform"
          style={{
            animation: shouldAnimate ? 'pin-card-enter 5.6s forwards' : 'none',
            opacity: animReady ? (introComplete ? 1 : undefined) : 0,
            transform: introComplete ? 'translate3d(0, 0, 0) scale(1)' : undefined,
          }}
        >
          <p className="text-sm font-medium text-[#383E3A] mb-6">Enter your 6-digit PIN</p>

          <div
            className={`flex justify-center gap-2 sm:gap-3 mb-6 ${shaking ? 'animate-shake' : ''}`}
            onPaste={handlePaste}
          >
            {pin.map((digit, i) => {
              const isFirstRestingCue =
                i === 0 && introFocusReady && focusedIndex === null && !error && !digit;
              const isFocused = focusedIndex === i;

              return (
                <div
                  key={i}
                  className="will-change-transform"
                  style={{
                    animation: shouldAnimate
                      ? `pin-box-pop 0.42s cubic-bezier(0.22, 1, 0.36, 1) ${3.9 + i * 0.13}s both`
                      : 'none',
                    opacity: animReady ? undefined : 0,
                  }}
                >
                  <input
                    ref={el => {
                      inputRefs.current[i] = el;
                    }}
                    type="text"
                    inputMode="numeric"
                    autoComplete="one-time-code"
                    maxLength={1}
                    value={digit}
                    disabled={isSubmitting || isLocked}
                    onFocus={() => setFocusedIndex(i)}
                    onBlur={() => setFocusedIndex(prev => (prev === i ? null : prev))}
                    onClick={() => skipIntroIfNeeded()}
                    onChange={e => handleChange(i, e.target.value)}
                    onKeyDown={e => handleKeyDown(i, e)}
                    className={`w-10 h-12 sm:w-12 sm:h-14 text-center text-lg sm:text-xl font-semibold rounded-xl transition-all duration-200 outline-none ${
                      isLocked
                        ? 'border border-[#E3E7E3] bg-[#F5F6F4] text-[#9AA19B] cursor-not-allowed opacity-70'
                        : error
                          ? 'border-2 border-danger-500 bg-danger-50 text-danger-600'
                          : isFocused || isFirstRestingCue
                            ? 'border-2 border-[#087F5B] bg-[#EAF5EF]/45 text-[#171C19]'
                            : digit
                              ? 'border-2 border-[#087F5B]/70 bg-[#EAF5EF]/25 text-[#171C19]'
                              : 'border border-[#E3E7E3] bg-[#F3F4F1] text-[#171C19] hover:border-[#D0D7D0]'
                    }`}
                    aria-label={`PIN digit ${i + 1}`}
                  />
                </div>
              );
            })}
          </div>

          {isSubmitting ? (
            <div className="mb-4 flex items-center justify-center gap-2.5 text-xs font-medium text-[#087F5B]">
              <PulseDots label="Verifying PIN" doneLabel="PIN verified" className="text-[#087F5B]" />
              <span>Verifying access...</span>
            </div>
          ) : isLocked ? (
            <div
              role="alert"
              className="mb-4 rounded-xl border border-danger-500/30 bg-danger-50 px-3.5 py-2.5 text-xs font-medium text-danger-600"
            >
              Too many failed login attempts. Try again in{' '}
              <span className="font-mono font-bold tabular-nums">{formattedCountdown}</span>.
            </div>
          ) : (error || errorMessage) && (
            <p className="text-xs sm:text-sm text-danger-600 mb-4 font-medium">
              {errorMessage || 'Incorrect PIN. Please try again.'}
            </p>
          )}

          <p
            className="text-xs text-[#9AA19B] will-change-transform"
            style={{
              animation: shouldAnimate ? 'pin-caption-enter 5.6s forwards' : 'none',
              opacity: animReady ? (introComplete ? 1 : undefined) : 0,
              transform: introComplete ? 'translate3d(0, 0, 0)' : undefined,
            }}
          >
            Secure Business Management Access
          </p>
        </div>
      </div>

      <style>{`
        @keyframes shake {
          0%, 100% { transform: translateX(0); }
          20% { transform: translateX(-8px); }
          40% { transform: translateX(8px); }
          60% { transform: translateX(-4px); }
          80% { transform: translateX(4px); }
        }
        .animate-shake { animation: shake 0.4s ease-in-out; }
      `}</style>
    </div>
  );
}
