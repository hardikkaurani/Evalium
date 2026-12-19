import { useState, type FormEvent } from 'react';
import { Link, Navigate, useLocation, useSearchParams } from 'react-router-dom';
import { ArrowLeft, KeyRound, Loader2 } from 'lucide-react';
import { useConnection } from '../context/ConnectionContext';
import { ThemeControl } from '../layouts/WorkspaceShell';
import { EvaliumLogo } from '../components/EvaliumLogo';
import { ErrorNotice } from '../components/ui';
import { client } from '../services/client';

function safeReturnTo(candidate: unknown): string {
  if (typeof candidate === 'string' && candidate.startsWith('/') && !candidate.startsWith('//')) {
    return candidate;
  }
  return '/overview';
}

export default function Connect() {
  const { connected, connect } = useConnection();
  const location = useLocation();
  const [searchParams] = useSearchParams();
  const initialMode =
    location.pathname === '/register'
      ? 'register'
      : location.pathname === '/forgot-password'
        ? 'forgot'
        : 'login';
  const [authMethod, setAuthMethod] = useState<'credentials' | 'apikey'>('credentials');
  const [mode, setMode] = useState<'login' | 'register' | 'forgot'>(initialMode);
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [resetToken, setResetToken] = useState('');
  const [resetRequested, setResetRequested] = useState(false);
  const [resetMessage, setResetMessage] = useState<string | null>(null);
  const [showPassword, setShowPassword] = useState(false);
  const [name, setName] = useState('');
  const [key, setKey] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<unknown>(null);

  const redirectTarget = safeReturnTo((location.state as { from?: string } | null)?.from);

  const oauthError = searchParams.get('error');
  const getOAuthErrorMessage = (err: string | null): string | null => {
    if (!err) return null;
    switch (err) {
      case 'oauth_cancelled':
        return 'Google sign-in was cancelled.';
      case 'account_conflict':
        return 'Identity conflict: this email is already registered to a different Google account.';
      case 'invalid_state':
        return 'Authentication session expired or invalid state. Please try again.';
      case 'missing_parameters':
        return 'OAuth callback missing required parameters.';
      case 'exchange_failed':
        return 'Failed to exchange authorization code with Google.';
      case 'verification_failed':
        return 'Google identity verification failed.';
      default:
        return 'Google authentication failed. Please try again.';
    }
  };

  if (connected) return <Navigate to={redirectTarget} replace />;

  const startGoogleLogin = () => {
    const backendUrl = (import.meta.env.VITE_API_URL || '/api/v1').replace(/\/$/, '');
    const query =
      redirectTarget !== '/overview' ? `?return_to=${encodeURIComponent(redirectTarget)}` : '';
    window.location.href = `${backendUrl}/auth/google/start${query}`;
  };

  const submitApiKey = async (event: FormEvent) => {
    event.preventDefault();
    if (busy) return;
    setBusy(true);
    setError(null);
    try {
      await connect(key);
      setKey('');
    } catch (e) {
      setError(e);
    } finally {
      setBusy(false);
    }
  };

  const submitCredentials = async (event: FormEvent) => {
    event.preventDefault();
    if (busy) return;
    setBusy(true);
    setError(null);
    setResetMessage(null);
    try {
      if (mode === 'forgot') {
        if (!resetRequested) {
          const resp = await client.post('/auth/forgot-password', { email: email.trim() });
          setResetRequested(true);
          setResetMessage(
            resp.data?.message ||
              'If an account with that email exists, password reset instructions have been issued.'
          );
        } else {
          await client.post('/auth/reset-password', {
            token: resetToken.trim(),
            new_password: password,
          });
          setMode('login');
          setResetRequested(false);
          setResetToken('');
          setPassword('');
          setResetMessage('Password updated. Sign in with your new password.');
        }
      } else if (mode === 'register') {
        const resp = await client.post('/auth/register', {
          email: email.trim(),
          password,
          name: name.trim() || undefined,
        });
        const apiKey = resp.data?.data?.api_key;
        if (!apiKey) throw new Error('Registration failed: no session key returned.');
        await connect(apiKey);
      } else {
        const resp = await client.post('/auth/login', {
          email: email.trim(),
          password,
        });
        const apiKey = resp.data?.data?.api_key;
        if (!apiKey) throw new Error('Login failed: no session key returned.');
        await connect(apiKey);
      }
    } catch (e) {
      setError(e);
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="min-h-screen grid grid-cols-1 lg:grid-cols-2 bg-white dark:bg-[#0B1A2F]">
      {/* Left Institutional Video Panel */}
      <section className="relative hidden lg:flex flex-col justify-between p-12 xl:p-16 bg-[#0B1A2F] text-white overflow-hidden">
        <video
          autoPlay
          loop
          muted
          playsInline
          preload="auto"
          className="absolute inset-0 w-full h-full object-cover opacity-50 pointer-events-none"
          src="/hero-video.mp4"
        />
        <div
          className="absolute inset-0 pointer-events-none"
          style={{
            background:
              'linear-gradient(180deg, rgba(11, 26, 47, 0.72) 0%, rgba(11, 26, 47, 0.65) 50%, rgba(11, 26, 47, 0.88) 100%)',
          }}
        />

        {/* Top Brand Row */}
        <div className="relative z-10 flex items-center justify-between">
          <Link to="/" className="inline-flex items-center gap-3.5 group">
            <EvaliumLogo size={36} variant="tile" />
            <div className="flex flex-col">
              <div className="flex items-center gap-2.5">
                <span className="text-[17px] font-medium tracking-[0.06em] text-white">
                  EVALIUM
                </span>
                <span className="px-2 py-0.5 text-[11px] font-mono font-medium bg-white/10 border border-white/20 rounded-[4px] text-slate-200">
                  V1.0
                </span>
              </div>
              <span className="text-[11px] tracking-[0.14em] text-slate-300 uppercase mt-0.5">
                AI Evaluation Infrastructure
              </span>
            </div>
          </Link>

          <Link
            to="/"
            className="inline-flex items-center gap-2 text-xs font-medium text-slate-300 hover:text-white transition-colors"
          >
            <ArrowLeft size={14} />
            <span>Back to overview</span>
          </Link>
        </div>

        {/* Center Editorial Statement */}
        <div className="relative z-10 max-w-[500px] my-auto py-12">
          <div className="inline-flex items-center px-3 py-1 mb-6 text-[11px] font-medium tracking-[0.08em] uppercase text-[#93C5FD] bg-[#2075CC]/25 border border-[#2075CC]/45 rounded-[4px]">
            Institutional Evaluation System
          </div>
          <h1 className="text-[44px] xl:text-[52px] font-normal leading-[1.08] tracking-normal text-white mb-6">
            AI evaluated with precision.
          </h1>
          <p className="text-[17px] font-normal leading-[1.55] text-slate-200/90 max-w-[44ch]">
            A secure, institutional workspace engineered for deterministic G-Eval scoring, RAG
            faithfulness audits, and production model governance.
          </p>
        </div>

        {/* Bottom Trust Strip */}
        <div className="relative z-10 pt-6 border-t border-white/15 flex flex-wrap items-center justify-between gap-4 text-[13px] text-slate-300">
          <span>Enterprise End-to-End Isolation</span>
          <span>Single-Tenant Isolated Data Store</span>
        </div>
      </section>

      {/* Right Clean Institutional Form Panel */}
      <section className="relative flex flex-col justify-between px-6 py-8 sm:px-12 lg:px-16 bg-white dark:bg-[#0B1A2F]">
        <div className="flex items-center justify-between lg:justify-end">
          <Link to="/" className="inline-flex lg:hidden items-center gap-2.5">
            <EvaliumLogo size={30} variant="tile" />
            <span className="text-base font-medium tracking-[0.04em] text-black dark:text-white">
              EVALIUM
            </span>
          </Link>
          <ThemeControl />
        </div>

        <div className="w-full max-w-[400px] mx-auto my-auto py-10">
          <div className="mb-8">
            <h1 className="text-[28px] font-normal leading-[1.2] text-black dark:text-white">
              {authMethod === 'apikey'
                ? 'Connect workspace key'
                : mode === 'login'
                  ? 'Sign in to Evalium'
                  : mode === 'register'
                    ? 'Create your account'
                    : 'Reset your password'}
            </h1>
            <p className="mt-2 text-[15px] leading-[1.5] text-[#5B6472] dark:text-slate-400">
              {authMethod === 'apikey'
                ? 'Enter a provisioned workspace API key to access your projects.'
                : mode === 'forgot'
                  ? 'Enter your email address to request a reset token or apply a new password.'
                  : 'Access your datasets, evaluation runs, and LLM judge metrics.'}
            </p>
          </div>

          {oauthError && (
            <div className="mb-5">
              <ErrorNotice error={getOAuthErrorMessage(oauthError)} />
            </div>
          )}

          {authMethod === 'credentials' ? (
            <>
              <form className="space-y-5" onSubmit={submitCredentials}>
                {error !== null && <ErrorNotice error={error} />}
                {resetMessage && (
                  <div
                    role="status"
                    className="p-3.5 text-[13px] text-[#0F766E] dark:text-[#2DD4BF] bg-[#F0FDFA] dark:bg-[#0F766E]/15 border border-[#99F6E4] dark:border-[#0F766E]/40 rounded-[4px]"
                  >
                    {resetMessage}
                  </div>
                )}

                {mode === 'register' && (
                  <div>
                    <label
                      htmlFor="auth-name"
                      className="block text-[12px] font-medium uppercase tracking-[0.06em] text-[#5B6472] dark:text-slate-300 mb-2"
                    >
                      Full Name (optional)
                    </label>
                    <input
                      id="auth-name"
                      type="text"
                      autoComplete="name"
                      value={name}
                      onChange={(e) => setName(e.target.value)}
                      className="w-full h-12 px-4 text-[15px] bg-white dark:bg-[#11223A] text-black dark:text-white border border-[#E5E7EB] dark:border-[#1E3554] rounded-[4px] focus:outline-none focus:border-[#2075CC] transition-colors"
                    />
                  </div>
                )}

                {(mode !== 'forgot' || !resetRequested) && (
                  <div>
                    <label
                      htmlFor="auth-email"
                      className="block text-[12px] font-medium uppercase tracking-[0.06em] text-[#5B6472] dark:text-slate-300 mb-2"
                    >
                      Email Address
                    </label>
                    <input
                      id="auth-email"
                      type="email"
                      autoComplete="email"
                      required
                      value={email}
                      onChange={(e) => setEmail(e.target.value)}
                      className="w-full h-12 px-4 text-[15px] bg-white dark:bg-[#11223A] text-black dark:text-white border border-[#E5E7EB] dark:border-[#1E3554] rounded-[4px] focus:outline-none focus:border-[#2075CC] transition-colors"
                    />
                  </div>
                )}

                {mode === 'forgot' && resetRequested && (
                  <div>
                    <label
                      htmlFor="auth-reset-token"
                      className="block text-[12px] font-medium uppercase tracking-[0.06em] text-[#5B6472] dark:text-slate-300 mb-2"
                    >
                      Reset Token
                    </label>
                    <input
                      id="auth-reset-token"
                      type="text"
                      autoComplete="one-time-code"
                      required
                      value={resetToken}
                      onChange={(e) => setResetToken(e.target.value)}
                      className="w-full h-12 px-4 font-mono text-[14px] bg-white dark:bg-[#11223A] text-black dark:text-white border border-[#E5E7EB] dark:border-[#1E3554] rounded-[4px] focus:outline-none focus:border-[#2075CC] transition-colors"
                    />
                  </div>
                )}

                {(mode !== 'forgot' || resetRequested) && (
                  <div>
                    <div className="flex items-center justify-between mb-2">
                      <label
                        htmlFor="auth-password"
                        className="block text-[12px] font-medium uppercase tracking-[0.06em] text-[#5B6472] dark:text-slate-300"
                      >
                        {mode === 'forgot' ? 'New Password' : 'Password'}
                      </label>
                      <button
                        type="button"
                        onClick={() => setShowPassword((prev) => !prev)}
                        className="text-[12px] font-medium text-[#115AA4] dark:text-[#60A5FA] hover:underline"
                      >
                        {showPassword ? 'Hide' : 'Show'}
                      </button>
                    </div>
                    <input
                      id="auth-password"
                      type={showPassword ? 'text' : 'password'}
                      autoComplete={mode === 'login' ? 'current-password' : 'new-password'}
                      required
                      minLength={mode === 'login' ? undefined : 8}
                      value={password}
                      onChange={(e) => setPassword(e.target.value)}
                      className="w-full h-12 px-4 text-[15px] bg-white dark:bg-[#11223A] text-black dark:text-white border border-[#E5E7EB] dark:border-[#1E3554] rounded-[4px] focus:outline-none focus:border-[#2075CC] transition-colors"
                    />
                    {mode === 'login' && (
                      <div className="mt-2 text-right">
                        <button
                          type="button"
                          onClick={() => {
                            setMode('forgot');
                            setResetRequested(false);
                            setError(null);
                            setResetMessage(null);
                          }}
                          className="text-[12px] font-medium text-[#115AA4] dark:text-[#60A5FA] hover:underline"
                        >
                          Forgot password?
                        </button>
                      </div>
                    )}
                  </div>
                )}

                <button
                  type="submit"
                  disabled={
                    busy ||
                    (mode === 'forgot'
                      ? resetRequested
                        ? !resetToken.trim() || password.length < 8
                        : !email.trim()
                      : !email.trim() || !password)
                  }
                  className="w-full h-12 px-6 bg-[#2075CC] hover:bg-[#115AA4] disabled:opacity-55 text-white text-[14px] font-medium rounded-[4px] inline-flex items-center justify-center gap-2 transition-colors"
                >
                  {busy && <Loader2 size={16} className="spin" />}
                  <span>
                    {mode === 'login'
                      ? 'Sign in'
                      : mode === 'register'
                        ? 'Create account'
                        : resetRequested
                          ? 'Update password'
                          : 'Request reset token'}
                  </span>
                </button>
              </form>

              <div className="relative flex items-center my-6">
                <div className="flex-grow border-t border-[#E5E7EB] dark:border-[#1E3554]" />
                <span className="px-3 text-[12px] text-[#5B6472] dark:text-slate-400">or</span>
                <div className="flex-grow border-t border-[#E5E7EB] dark:border-[#1E3554]" />
              </div>

              <button
                type="button"
                id="google-login-btn"
                onClick={startGoogleLogin}
                className="w-full h-12 px-6 bg-white dark:bg-[#11223A] hover:bg-[#F8FAFC] dark:hover:bg-[#162B47] text-black dark:text-white border border-[#E5E7EB] dark:border-[#1E3554] rounded-[4px] text-[14px] font-medium inline-flex items-center justify-center gap-3 transition-colors"
              >
                <svg className="w-4 h-4 shrink-0" viewBox="0 0 24 24" aria-hidden="true">
                  <path
                    fill="#4285F4"
                    d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09z"
                  />
                  <path
                    fill="#34A853"
                    d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z"
                  />
                  <path
                    fill="#FBBC05"
                    d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.06H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.94l2.85-2.22.81-.63z"
                  />
                  <path
                    fill="#EA4335"
                    d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.06l3.66 2.84c.87-2.6 3.3-4.52 6.16-4.52z"
                  />
                </svg>
                <span>Continue with Google</span>
              </button>

              <div className="mt-8 pt-6 border-t border-[#E5E7EB] dark:border-[#1E3554] text-center space-y-3">
                <p className="text-[14px] text-[#5B6472] dark:text-slate-400">
                  {mode === 'login'
                    ? "Don't have an account? "
                    : mode === 'register'
                      ? 'Already have an account? '
                      : 'Remembered your password? '}
                  <button
                    type="button"
                    onClick={() => {
                      setMode(mode === 'login' ? 'register' : 'login');
                      setResetRequested(false);
                      setError(null);
                      setResetMessage(null);
                    }}
                    className="font-medium text-black dark:text-white hover:text-[#2075CC] underline underline-offset-4"
                  >
                    {mode === 'login' ? 'Create an account' : 'Sign in'}
                  </button>
                </p>
                <button
                  type="button"
                  onClick={() => {
                    setAuthMethod('apikey');
                    setError(null);
                  }}
                  className="text-[13px] font-medium text-[#115AA4] dark:text-[#60A5FA] hover:underline"
                >
                  Connect with workspace API key
                </button>
              </div>
            </>
          ) : (
            <form className="space-y-5" onSubmit={submitApiKey}>
              {error !== null && <ErrorNotice error={error} />}

              <div>
                <label
                  htmlFor="auth-apikey"
                  className="block text-[12px] font-medium uppercase tracking-[0.06em] text-[#5B6472] dark:text-slate-300 mb-2"
                >
                  Workspace API Key
                </label>
                <input
                  id="auth-apikey"
                  type="password"
                  autoComplete="off"
                  spellCheck={false}
                  required
                  value={key}
                  onChange={(e) => setKey(e.target.value)}
                  className="w-full h-12 px-4 font-mono text-[14px] bg-white dark:bg-[#11223A] text-black dark:text-white border border-[#E5E7EB] dark:border-[#1E3554] rounded-[4px] focus:outline-none focus:border-[#2075CC] transition-colors"
                />
                <p className="mt-2 text-[12px] text-[#5B6472] dark:text-slate-400">
                  Stored for this browser session only. Disconnect to remove it.
                </p>
              </div>

              <button
                type="submit"
                disabled={busy || !key.trim()}
                className="w-full h-12 px-6 bg-[#2075CC] hover:bg-[#115AA4] disabled:opacity-55 text-white text-[14px] font-medium rounded-[4px] inline-flex items-center justify-center gap-2 transition-colors"
              >
                {busy ? <Loader2 size={16} className="spin" /> : <KeyRound size={16} />}
                <span>Connect workspace</span>
              </button>

              <div className="pt-6 border-t border-[#E5E7EB] dark:border-[#1E3554] text-center">
                <button
                  type="button"
                  onClick={() => {
                    setAuthMethod('credentials');
                    setError(null);
                  }}
                  className="text-[13px] font-medium text-[#115AA4] dark:text-[#60A5FA] hover:underline"
                >
                  ← Back to email &amp; password sign in
                </button>
              </div>
            </form>
          )}
        </div>

        <div className="text-center lg:text-left text-[12px] text-[#5B6472] dark:text-slate-400">
          Evalium Enterprise Infrastructure · Self-hosted &amp; API-first
        </div>
      </section>
    </div>
  );
}
