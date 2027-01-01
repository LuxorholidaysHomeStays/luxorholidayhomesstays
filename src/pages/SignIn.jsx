import React, { useState, useEffect, useRef, useMemo } from 'react';
import { Link, useNavigate, useLocation, useSearchParams } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import { toast } from '../utils/toast';
import AOS from 'aos';
import 'aos/dist/aos.css';
import { Mail, ArrowRight, ArrowLeft, ShieldCheck, RefreshCw, Star, Lock } from 'lucide-react';

const hasControlChar = (value) => {
  for (let i = 0; i < value.length; i++) {
    const code = value.charCodeAt(i);
    if (code < 0x20 || code === 0x7f) return true;
  }
  return false;
};

// Only same-origin paths may be used as a post-login destination. Absolute
// URLs, scheme-relative ("//evil.com"), "javascript:" payloads and backslash
// tricks would otherwise turn ?redirect= into an open redirect.
const safeInternalPath = (value) => {
  if (typeof value !== 'string') return '';
  const raw = value.trim();
  if (!raw) return '';
  // Control characters are used to smuggle past naive scheme checks.
  if (hasControlChar(raw)) return '';
  // http:, https:, javascript:, data:, mailto:, ...
  if (/^[a-z][a-z0-9+.-]*:/i.test(raw)) return '';
  // "//host", "/\host" and "\\host" are treated as protocol/host by browsers.
  if (raw.startsWith('//') || raw.startsWith('/\\') || raw.startsWith('\\')) return '';
  if (!raw.startsWith('/')) return '';
  return raw;
};

const isSignInPath = (path) => path === '/sign-in' || path.startsWith('/sign-in?');

const normalizeEmail = (value) => String(value || '').trim().toLowerCase();

const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;

const SignIn = () => {
  useEffect(() => {
    AOS.init({
      duration: 800,
      easing: 'ease-out',
      once: true,
    });
  }, []);

  const [email, setEmail] = useState('');
  const [otp, setOtp] = useState(['', '', '', '', '', '']);
  const [step, setStep] = useState(1); // 1: Email input, 2: OTP input
  const [loading, setLoading] = useState(false);
  const [resendCooldown, setResendCooldown] = useState(0);
  const [error, setError] = useState('');

  const { sendOTP, verifyOTP, isAuthenticated, isAdmin } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  const [searchParams] = useSearchParams();

  const mobileOtpRefs = useRef([]);
  const desktopOtpRefs = useRef([]);
  const focusOtpInput = (idx) => {
    const mobileEl = mobileOtpRefs.current[idx];
    const desktopEl = desktopOtpRefs.current[idx];
    if (mobileEl && mobileEl.offsetParent !== null) {
      mobileEl.focus();
      return;
    }
    if (desktopEl && desktopEl.offsetParent !== null) {
      desktopEl.focus();
      return;
    }
    (mobileEl || desktopEl)?.focus();
  };
  const activeOtpIndex = () => {
    const mIdx = mobileOtpRefs.current.findIndex((el) => el === document.activeElement);
    if (mIdx >= 0) return mIdx;
    return desktopOtpRefs.current.findIndex((el) => el === document.activeElement);
  };
  // Guards against a second submit slipping through before React re-renders
  // the button as disabled (double Enter / double click on a slow network).
  const sendInFlight = useRef(false);
  const verifyInFlight = useRef(false);
  const stepRef = useRef(step);

  useEffect(() => {
    stepRef.current = step;
  }, [step]);

  // Where to land after a successful sign-in. The `?redirect=` parameter is
  // used by villa/search/booking CTAs, so ignoring it (or trusting it blindly)
  // both break the journey; sanitise it and treat only internal paths as valid.
  const redirectTarget = useMemo(() => {
    if (isAdmin) return '/dashboard';

    const fromState = safeInternalPath(location.state?.from);
    if (fromState && !isSignInPath(fromState)) return fromState;

    const raw = searchParams.get('redirect');
    if (raw === 'booking') return '/booking-review';

    const fromParam = safeInternalPath(raw);
    if (fromParam && !isSignInPath(fromParam)) return fromParam;

    return '/';
  }, [isAdmin, location.state, searchParams]);

  // Single navigation point: verifyOTP flips isAuthenticated and the redirect
  // happens here, so the handler and this effect can no longer race and land
  // the user on "/" instead of the page they came from.
  useEffect(() => {
    if (isAuthenticated) navigate(redirectTarget, { replace: true });
  }, [isAuthenticated, navigate, redirectTarget]);

  // Resend countdown timer
  useEffect(() => {
    let timer;
    if (resendCooldown > 0) {
      timer = setInterval(() => {
        setResendCooldown((prev) => (prev > 0 ? prev - 1 : 0));
      }, 1000);
    }
    return () => clearInterval(timer);
  }, [resendCooldown]);

  // Focus the first code box as soon as the OTP step appears — the field the
  // user was typing in has just been unmounted, so focus used to fall to body.
  useEffect(() => {
    if (step !== 2) return;
    const id = window.setTimeout(() => focusOtpInput(0), 0);
    return () => window.clearTimeout(id);
  }, [step]);

  // Browser Back on the OTP step returns to the email step instead of leaving
  // the page (and losing the email the user just typed).
  useEffect(() => {
    const onPopState = () => {
      if (stepRef.current !== 2) return;
      setStep(1);
      setOtp(['', '', '', '', '', '']);
      setError('');
    };
    window.addEventListener('popstate', onPopState);
    return () => window.removeEventListener('popstate', onPopState);
  }, []);

  const showOtpStep = () => {
    const wasEmailStep = stepRef.current !== 2;
    setStep(2);
    if (!wasEmailStep || window.history.state?.luxorSignInStep === 2) return;
    try {
      window.history.pushState({ ...(window.history.state || {}), luxorSignInStep: 2 }, '');
    } catch {
      /* history unavailable — the Change Email button still works */
    }
  };

  const handleSendOTP = async (e) => {
    if (e) e.preventDefault();
    if (sendInFlight.current) return;

    const cleanEmail = normalizeEmail(email);
    if (!cleanEmail) {
      setError('Please enter your email address.');
      return;
    }
    if (cleanEmail.length > 254 || !EMAIL_PATTERN.test(cleanEmail)) {
      setError('Please enter a valid email address, like name@example.com.');
      return;
    }

    setEmail(cleanEmail);
    setLoading(true);
    setError('');
    sendInFlight.current = true;

    let res;
    try {
      res = await sendOTP(cleanEmail);
    } finally {
      sendInFlight.current = false;
      setLoading(false);
    }

    if (res.success) {
      if (step === 2) setOtp(['', '', '', '', '', '']);
      showOtpStep();
      setResendCooldown(60);
      toast.success(`Verification code sent to ${cleanEmail}`);
    } else {
      setError(res.message || 'We could not send the verification code. Please try again.');
      // A rate-limited resend must show the server's wait time, not "Resend OTP"
      // inviting an attempt that is guaranteed to fail.
      if (res.retryAfterSeconds > 0) setResendCooldown(res.retryAfterSeconds);
    }
  };

  // Writes `raw`'s digits into the boxes starting at `startIndex`.
  const applyDigits = (startIndex, raw) => {
    const digits = String(raw || '').replace(/\D/g, '');
    if (!digits) return;

    const next = [...otp];
    let cursor = startIndex;
    for (const digit of digits.slice(0, 6 - startIndex)) {
      next[cursor] = digit;
      cursor += 1;
    }
    setOtp(next);
    if (error) setError('');
    focusOtpInput(Math.min(cursor, 5));
  };

  const handleOtpChange = (index, value) => {
    const digits = value.replace(/\D/g, '');

    // Mobile/desktop OTP autofill delivers all six digits in one input event.
    if (digits.length > 1) {
      // Typing over a filled box can produce "<old><new>"; drop the copy of
      // the existing digit so the new one lands in this box and advances.
      const overwritten = otp[index] && digits.startsWith(otp[index]) && digits.length === 2
        ? digits.slice(1)
        : digits;
      applyDigits(index, overwritten);
      return;
    }

    const digit = digits.slice(-1);
    const newOtp = [...otp];
    newOtp[index] = digit;
    setOtp(newOtp);
    if (error) setError('');

    if (digit && index < 5) focusOtpInput(index + 1);
  };

  const handleOtpKeyDown = (index, e) => {
    if (e.key === 'Backspace' && !otp[index] && index > 0) {
      focusOtpInput(index - 1);
    } else if (e.key === 'ArrowLeft' && index > 0) {
      e.preventDefault();
      focusOtpInput(index - 1);
    } else if (e.key === 'ArrowRight' && index < 5) {
      e.preventDefault();
      focusOtpInput(index + 1);
    }
  };

  const handleOtpPaste = (e) => {
    e.preventDefault();
    const pasted = e.clipboardData?.getData('text') || '';
    if (!/\d/.test(pasted)) return;
    // Find the box the paste started in so a partial code can be completed.
    const index = activeOtpIndex();
    applyDigits(index >= 0 ? index : 0, pasted);
  };

  const handleVerifyOTP = async (e) => {
    if (e) e.preventDefault();
    if (verifyInFlight.current) return;

    const fullOtp = otp.join('');
    if (!/^\d{6}$/.test(fullOtp)) {
      setError('Please enter all 6 digits of the verification code.');
      return;
    }

    setLoading(true);
    setError('');
    verifyInFlight.current = true;

    let res;
    try {
      res = await verifyOTP(email, fullOtp);
    } finally {
      verifyInFlight.current = false;
      setLoading(false);
    }

    if (res.success) {
      // Navigation is handled by the isAuthenticated effect above.
      toast.success('Signed in successfully!');
    } else {
      setError(res.message || 'That code is not valid or has expired. Please try again.');
      setOtp(['', '', '', '', '', '']);
      focusOtpInput(0);
      if (res.retryAfterSeconds > 0) setResendCooldown(res.retryAfterSeconds);
    }
  };

  const backToEmailStep = () => {
    if (loading) return;
    setStep(1);
    setOtp(['', '', '', '', '', '']);
    setError('');
    // Return the user to the field they came to change, not the page top.
    window.setTimeout(() => document.getElementById('email')?.focus(), 0);
  };

  return (
    <>
      {/* Mobile-Only Frosted Glass Sign-In View */}
      <div
        className="md:hidden min-h-screen bg-[#FAF8F5] text-[#1A1A1A] px-5 pt-5 pb-28 flex flex-col justify-between relative overflow-x-clip"
        style={{ fontFamily: "'Outfit', sans-serif" }}
      >
        <div
          aria-hidden="true"
          className="pointer-events-none fixed top-0 left-0 right-0 h-80 bg-gradient-to-b from-[#F5E7C1]/60 via-[#FAF4E6]/30 to-transparent"
        />

        <div className="relative z-10">
          <div className="flex items-center justify-between mb-6">
            <button
              type="button"
              onClick={() => navigate(-1)}
              aria-label="Go back"
              className="w-10 h-10 rounded-full luxor-glass flex items-center justify-center active:scale-95 transition-transform"
            >
              <ArrowLeft className="w-4 h-4 text-[#1A1A1A]" />
            </button>
            <Link to="/home" className="text-[12.5px] font-semibold text-[#9F7514]">
              Luxor Stays
            </Link>
          </div>

          {redirectTarget === '/booking-review' && (
            <div className="mb-4 rounded-2xl bg-[#D4AF37]/15 border border-[#D4AF37]/40 px-4 py-2.5 text-[12.5px] font-semibold text-[#8A6510] text-center">
              Sign in with your email to continue your booking
            </div>
          )}

          <div className="luxor-glass-strong rounded-[28px] p-5 border border-white/90">
            <div className="w-12 h-12 rounded-2xl bg-gradient-to-br from-[#F7E8BF] to-[#D4AF37]/35 border border-[#D4AF37]/40 flex items-center justify-center mb-4">
              {step === 1 ? (
                <Mail className="w-5 h-5 text-[#9A7113]" />
              ) : (
                <Lock className="w-5 h-5 text-[#9A7113]" />
              )}
            </div>

            <h1 className="text-[24px] font-bold tracking-[-0.025em] text-[#1A1A1A]">
              {step === 1 ? 'Welcome back' : 'Verify your email'}
            </h1>
            <p className="text-[13px] text-[#70685A] mt-1 mb-5 break-words">
              {step === 1
                ? 'Enter your email to receive a quick 6-digit sign-in code.'
                : <>Enter the 6-digit code sent to <span className="font-semibold text-[#1A1A1A]">{email}</span></>}
            </p>

            {error && (
              <div className="mb-4 rounded-2xl bg-red-50 border border-red-200 px-3.5 py-2.5 text-[12.5px] text-red-600" role="alert">
                {error}
              </div>
            )}

            {step === 1 ? (
              <form onSubmit={handleSendOTP} className="space-y-4" noValidate>
                <div>
                  <label htmlFor="m-email" className="block text-[11.5px] font-semibold text-[#6F685B] mb-1.5">
                    Email address
                  </label>
                  <div className="relative">
                    <Mail className="w-4 h-4 text-[#9B9386] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                    <input
                      id="m-email"
                      type="email"
                      value={email}
                      onChange={(e) => {
                        setEmail(e.target.value);
                        if (error) setError('');
                      }}
                      placeholder="name@example.com"
                      autoComplete="email"
                      inputMode="email"
                      autoCapitalize="none"
                      autoCorrect="off"
                      spellCheck={false}
                      maxLength={254}
                      required
                      className="w-full h-12 rounded-2xl bg-white/90 border border-[#E5DEC9] pl-10 pr-4 text-[14px] text-[#1A1A1A] outline-none focus:border-[#D4AF37]"
                    />
                  </div>
                </div>

                <button
                  type="submit"
                  disabled={loading}
                  aria-busy={loading}
                  className="w-full h-12 rounded-full bg-gradient-to-r from-[#D4AF37] to-[#A67C16] text-white text-[14px] font-bold shadow-[0_8px_20px_rgba(184,138,30,0.32)] flex items-center justify-center gap-2 disabled:opacity-60 active:scale-[0.98] transition-transform"
                >
                  {loading ? (
                    <>
                      <RefreshCw className="w-4 h-4 animate-spin" />
                      <span>Sending code…</span>
                    </>
                  ) : (
                    <>
                      <span>Send OTP Code</span>
                      <ArrowRight className="w-4 h-4" />
                    </>
                  )}
                </button>
              </form>
            ) : (
              <form onSubmit={handleVerifyOTP} className="space-y-5" noValidate>
                <div className="flex justify-between gap-2" onPaste={handleOtpPaste}>
                  {otp.map((digit, idx) => (
                    <input
                      key={`m-otp-${idx}`}
                      ref={(el) => { mobileOtpRefs.current[idx] = el; }}
                      type="text"
                      inputMode="numeric"
                      pattern="[0-9]*"
                      maxLength={6}
                      aria-label={`Verification digit ${idx + 1} of 6`}
                      autoComplete={idx === 0 ? 'one-time-code' : 'off'}
                      value={digit}
                      onChange={(e) => handleOtpChange(idx, e.target.value)}
                      onKeyDown={(e) => handleOtpKeyDown(idx, e)}
                      onFocus={(e) => e.target.select()}
                      className="flex-1 min-w-0 h-12 rounded-2xl bg-white/90 border border-[#E5DEC9] text-center text-[18px] font-bold text-[#9F7514] outline-none focus:border-[#D4AF37] focus:ring-2 focus:ring-[#D4AF37]/25"
                    />
                  ))}
                </div>

                <button
                  type="submit"
                  disabled={loading || otp.join('').length !== 6}
                  aria-busy={loading}
                  className="w-full h-12 rounded-full bg-gradient-to-r from-[#D4AF37] to-[#A67C16] text-white text-[14px] font-bold shadow-[0_8px_20px_rgba(184,138,30,0.32)] flex items-center justify-center gap-2 disabled:opacity-60 active:scale-[0.98] transition-transform"
                >
                  {loading ? (
                    <>
                      <RefreshCw className="w-4 h-4 animate-spin" />
                      <span>Verifying…</span>
                    </>
                  ) : (
                    <>
                      <ShieldCheck className="w-4 h-4" />
                      <span>Verify &amp; Continue</span>
                    </>
                  )}
                </button>

                <div className="flex items-center justify-between text-[12px] pt-1">
                  <button
                    type="button"
                    onClick={backToEmailStep}
                    disabled={loading}
                    className="font-semibold text-[#70685A]"
                  >
                    ← Change email
                  </button>
                  <button
                    type="button"
                    disabled={resendCooldown > 0 || loading}
                    onClick={handleSendOTP}
                    className="font-semibold text-[#9F7514] disabled:text-[#A39B8D]"
                  >
                    {resendCooldown > 0 ? `Resend in ${resendCooldown}s` : 'Resend OTP'}
                  </button>
                </div>
              </form>
            )}
          </div>
        </div>

        <p className="relative z-10 text-center text-[11.5px] text-[#7A746A] leading-relaxed mt-6 px-2">
          By continuing, you agree to Luxor&apos;s{' '}
          <Link to="/terms" className="text-[#9F7514] underline">Terms</Link>{' '}
          &amp;{' '}
          <Link to="/privacy" className="text-[#9F7514] underline">Privacy Policy</Link>.
        </p>
      </div>

      {/* Desktop View (unchanged) */}
      <div className="hidden md:flex min-h-screen items-center justify-center bg-gradient-to-br from-gray-50 via-white to-yellow-50 px-4 pt-24 pb-16 sm:py-20 relative overflow-hidden">
      {/* Background ambient lighting */}
      <div className="absolute inset-0 -z-10 overflow-hidden pointer-events-none">
        <div className="absolute top-10 left-10 w-72 h-72 bg-yellow-200 rounded-full mix-blend-multiply filter blur-xl opacity-30 animate-pulse"></div>
        <div className="absolute top-40 right-10 w-72 h-72 bg-blue-200 rounded-full mix-blend-multiply filter blur-xl opacity-30 animate-pulse" style={{ animationDelay: '2s' }}></div>
        <div className="absolute -bottom-8 left-40 w-72 h-72 bg-purple-200 rounded-full mix-blend-multiply filter blur-xl opacity-30 animate-pulse" style={{ animationDelay: '4s' }}></div>
      </div>

      <div className="w-full max-w-4xl">
        {/* Indicator if redirected from booking — in normal flow so it never
            overlaps the card on narrow screens. */}
        {redirectTarget === '/booking-review' && (
          <div className="mb-4 mx-auto max-w-md text-center bg-yellow-100 text-yellow-900 border border-yellow-300 px-4 py-2 rounded-full text-sm font-semibold shadow-sm">
            🔑 Sign in with your email to continue your booking
          </div>
        )}

        {/* Main Split Auth Container */}
        <div className="w-full flex rounded-2xl shadow-2xl overflow-hidden bg-white border border-gray-100">

          {/* Left Side: Auth Form */}
          <div className="bg-white w-full md:w-1/2 p-5 sm:p-8 lg:p-12 flex flex-col justify-between" data-aos="fade-right">
            <div>
              <div className="mb-6">
                <Link to="/" className="inline-flex items-center text-sm font-medium text-gray-500 hover:text-yellow-600 transition-colors">
                  <svg className="w-5 h-5 mr-1 text-yellow-600" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M15 19l-7-7 7-7" />
                  </svg>
                  Back to Home
                </Link>
              </div>

              <h2 className="text-2xl sm:text-3xl font-bold text-gray-800 mb-2">
                Welcome Back!
              </h2>
              <p className="text-gray-500 text-sm mb-8 break-words">
                {step === 1
                  ? 'Sign in with your email to access your account'
                  : <>Enter the 6-digit code sent to <span className="font-medium text-gray-700">{email}</span></>}
              </p>

              {error && (
                <div className="mb-4 p-3 bg-red-50 border-l-4 border-red-500 text-red-700 rounded text-sm" data-aos="fade-up" role="alert">
                  <p className="font-semibold">Error</p>
                  <p>{error}</p>
                </div>
              )}

              {step === 1 ? (
                <form onSubmit={handleSendOTP} className="space-y-5" noValidate>
                  <div data-aos="fade-up">
                    <label htmlFor="email" className="block text-sm font-medium text-gray-700 mb-1">
                      Email Address
                    </label>
                    <div className="relative">
                      <div className="absolute inset-y-0 left-0 pl-3.5 flex items-center pointer-events-none text-gray-400">
                        <Mail className="h-5 w-5" />
                      </div>
                      <input
                        id="email"
                        type="email"
                        value={email}
                        onChange={(e) => {
                          setEmail(e.target.value);
                          if (error) setError('');
                        }}
                        placeholder="name@example.com"
                        className="pl-11 pr-4 py-3 w-full border border-gray-300 rounded-lg focus:ring-2 focus:ring-yellow-500 focus:border-yellow-500 text-gray-900 text-sm transition-all"
                        autoComplete="email"
                        inputMode="email"
                        autoCapitalize="none"
                        autoCorrect="off"
                        spellCheck={false}
                        maxLength={254}
                        required
                      />
                    </div>
                  </div>

                  <button
                    type="submit"
                    disabled={loading}
                    aria-busy={loading}
                    className="w-full mt-2 py-3 px-4 bg-yellow-600 hover:bg-yellow-700 text-white rounded-lg text-sm font-semibold shadow-md transition-all flex items-center justify-center gap-2 disabled:opacity-50 disabled:cursor-not-allowed cursor-pointer"
                  >
                    {loading ? (
                      <>
                        <RefreshCw className="h-5 w-5 animate-spin" aria-hidden="true" />
                        <span>Sending code…</span>
                      </>
                    ) : (
                      <>
                        <span>Send OTP Code</span>
                        <ArrowRight className="h-4 w-4" aria-hidden="true" />
                      </>
                    )}
                  </button>
                </form>
              ) : (
                <form onSubmit={handleVerifyOTP} className="space-y-6" noValidate>
                  <div role="group" aria-labelledby="otp-label">
                    <span id="otp-label" className="block text-xs font-semibold uppercase tracking-wider text-gray-600 mb-3 text-center">
                      6-Digit Verification Code
                    </span>
                    <div className="flex justify-between gap-1 sm:gap-2" onPaste={handleOtpPaste}>
                      {otp.map((digit, idx) => (
                        <input
                          key={idx}
                          ref={(el) => (desktopOtpRefs.current[idx] = el)}
                          type="text"
                          inputMode="numeric"
                          pattern="[0-9]*"
                          maxLength={6}
                          aria-label={`Verification digit ${idx + 1} of 6`}
                          autoComplete={idx === 0 ? 'one-time-code' : 'off'}
                          value={digit}
                          onChange={(e) => handleOtpChange(idx, e.target.value)}
                          onKeyDown={(e) => handleOtpKeyDown(idx, e)}
                          onFocus={(e) => e.target.select()}
                          className="flex-1 min-w-0 max-w-[3rem] h-12 text-center text-lg font-bold bg-white border border-gray-300 rounded-lg text-yellow-700 focus:outline-none focus:ring-2 focus:ring-yellow-500 focus:border-yellow-500 shadow-sm"
                        />
                      ))}
                    </div>
                  </div>

                  <button
                    type="submit"
                    disabled={loading || otp.join('').length !== 6}
                    aria-busy={loading}
                    className="w-full py-3 px-4 bg-yellow-600 hover:bg-yellow-700 text-white rounded-lg text-sm font-semibold shadow-md transition-all flex items-center justify-center gap-2 disabled:opacity-50 disabled:cursor-not-allowed cursor-pointer"
                  >
                    {loading ? (
                      <>
                        <RefreshCw className="h-5 w-5 animate-spin" aria-hidden="true" />
                        <span>Verifying…</span>
                      </>
                    ) : (
                      <>
                        <ShieldCheck className="h-5 w-5" aria-hidden="true" />
                        <span>Verify &amp; Continue</span>
                      </>
                    )}
                  </button>

                  <div className="flex items-center justify-between gap-2 text-xs pt-1">
                    <button
                      type="button"
                      onClick={backToEmailStep}
                      disabled={loading}
                      className="text-gray-500 hover:text-yellow-600 disabled:text-gray-300 disabled:cursor-not-allowed cursor-pointer"
                    >
                      ← Change Email
                    </button>

                    <button
                      type="button"
                      disabled={resendCooldown > 0 || loading}
                      onClick={handleSendOTP}
                      className="text-yellow-600 hover:text-yellow-700 font-medium disabled:text-gray-400 disabled:cursor-not-allowed flex items-center gap-1 cursor-pointer"
                    >
                      {resendCooldown > 0 ? (
                        <>Resend in {resendCooldown}s</>
                      ) : (
                        <>
                          <RefreshCw className="h-3 w-3" aria-hidden="true" />
                          <span>Resend OTP</span>
                        </>
                      )}
                    </button>
                  </div>

                  <p className="text-center text-xs text-gray-400 leading-relaxed">
                    Didn&apos;t receive the code? Check your spam folder, or use Resend once the timer ends.
                  </p>
                </form>
              )}

              <div className="mt-8 pt-6 border-t border-gray-100 text-center">
                <p className="text-xs text-gray-400 leading-relaxed">
                  By continuing, you agree to Luxor&apos;s{' '}
                  <Link to="/terms" className="text-yellow-600 hover:underline">
                    Terms &amp; Conditions
                  </Link>{' '}
                  and{' '}
                  <Link to="/privacy" className="text-yellow-600 hover:underline">
                    Privacy Policy
                  </Link>
                  . Need help?{' '}
                  <Link to="/contact" className="text-yellow-600 hover:underline">
                    Contact us
                  </Link>
                  .
                </p>
              </div>
            </div>
          </div>

          {/* Right Side: Luxury Banner Image & Social Proof */}
          <div
            className="hidden md:block md:w-1/2 bg-cover bg-center relative"
            style={{
              backgroundImage: "url('/eastcoastvilla/EC1.jpg')",
            }}
            data-aos="fade-left"
          >
            <div className="w-full h-full bg-gradient-to-t from-black/80 via-black/40 to-transparent flex flex-col justify-end p-8 lg:p-12">
              <div className="text-white" data-aos="fade-up" data-aos-delay="300">
                <h3 className="text-xl sm:text-2xl font-bold mb-2">Luxurious Villa Experiences</h3>
                <p className="text-gray-200 text-xs mb-6 leading-relaxed">
                  Experience the finest luxury villas and exceptional service with Luxor Holiday Home Stays.
                </p>
                <div className="flex items-center space-x-3">
                  <div className="w-8 h-8 rounded-full bg-[#D4AF37] flex items-center justify-center shadow-sm">
                    <Star className="w-4 h-4 text-white fill-white" aria-hidden="true" />
                  </div>
                  <p className="text-xs font-semibold text-gray-100">Joined by 10,000+ customers</p>
                </div>
              </div>
            </div>
          </div>

        </div>
      </div>
    </div>
    </>
  );
};

export default SignIn;
