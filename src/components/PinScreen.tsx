import { useState, useRef, useEffect } from 'react';
import { useCRM } from '../context/CRMContext';

export default function PinScreen() {
  const { state, dispatch } = useCRM();
  const [pin, setPin] = useState(['', '', '', '', '', '']);
  const [error, setError] = useState(false);
  const [shaking, setShaking] = useState(false);
  const inputRefs = useRef<(HTMLInputElement | null)[]>([]);

  useEffect(() => {
    inputRefs.current[0]?.focus();
  }, []);

  const handleChange = (index: number, value: string) => {
    if (!/^\d*$/.test(value)) return;
    const newPin = [...pin];
    newPin[index] = value.slice(-1);
    setPin(newPin);
    setError(false);

    if (value && index < 5) {
      inputRefs.current[index + 1]?.focus();
    }

    // Auto-submit when all 6 digits entered
    if (newPin.every(d => d !== '')) {
      const fullPin = newPin.join('');
      setTimeout(() => {
        dispatch({ type: 'LOGIN', pin: fullPin });
        if (fullPin !== state.settings.pin) {
          setError(true);
          setShaking(true);
          setTimeout(() => {
            setShaking(false);
            setPin(['', '', '', '', '', '']);
            inputRefs.current[0]?.focus();
          }, 500);
        }
      }, 100);
    }
  };

  const handleKeyDown = (index: number, e: React.KeyboardEvent) => {
    if (e.key === 'Backspace' && !pin[index] && index > 0) {
      inputRefs.current[index - 1]?.focus();
    }
  };

  const handlePaste = (e: React.ClipboardEvent) => {
    e.preventDefault();
    const pasted = e.clipboardData.getData('text').replace(/\D/g, '').slice(0, 6);
    if (pasted.length === 6) {
      const newPin = pasted.split('');
      setPin(newPin);
      dispatch({ type: 'LOGIN', pin: pasted });
      if (pasted !== state.settings.pin) {
        setError(true);
        setShaking(true);
        setTimeout(() => {
          setShaking(false);
          setPin(['', '', '', '', '', '']);
          inputRefs.current[0]?.focus();
        }, 500);
      }
    }
  };

  return (
    <div className="min-h-screen bg-gradient-to-b from-surface-50 to-white flex items-center justify-center p-4">
      <div className="w-full max-w-sm text-center">
        {/* Logo area */}
        <div className="mb-8">
          <div className="w-16 h-16 mx-auto mb-4 rounded-2xl bg-primary-600 flex items-center justify-center shadow-lg">
            <span className="text-2xl font-bold text-white">O</span>
          </div>
          <h1 className="text-2xl font-semibold text-surface-900 tracking-tight">Olioceta CRM</h1>
          <p className="text-sm text-surface-500 mt-1">{state.settings.businessName}</p>
        </div>

        {/* PIN entry */}
        <div className="card p-8">
          <p className="text-sm font-medium text-surface-700 mb-6">Enter your 6-digit PIN</p>
          
          <div
            className={`flex justify-center gap-3 mb-6 ${shaking ? 'animate-shake' : ''}`}
            onPaste={handlePaste}
          >
            {pin.map((digit, i) => (
              <input
                key={i}
                ref={el => { inputRefs.current[i] = el; }}
                type="text"
                inputMode="numeric"
                maxLength={1}
                value={digit}
                onChange={e => handleChange(i, e.target.value)}
                onKeyDown={e => handleKeyDown(i, e)}
                className={`w-12 h-14 text-center text-xl font-semibold rounded-xl border-2 transition-all duration-150 outline-none ${
                  error
                    ? 'border-danger-500 bg-danger-50'
                    : digit
                    ? 'border-primary-500 bg-primary-50/30'
                    : 'border-surface-200 bg-surface-50 focus:border-primary-500 focus:bg-white'
                }`}
                aria-label={`PIN digit ${i + 1}`}
              />
            ))}
          </div>

          {error && (
            <p className="text-sm text-danger-600 mb-4">Incorrect PIN. Please try again.</p>
          )}

          <p className="text-xs text-surface-400">
            Demo PIN: <span className="font-mono font-medium text-surface-600">123456</span>
          </p>
        </div>

        <p className="text-xs text-surface-400 mt-6">
          Sample data for demonstration purposes only
        </p>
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
