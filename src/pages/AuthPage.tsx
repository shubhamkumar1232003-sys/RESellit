import { useEffect, useRef, useState, type ChangeEvent, type FormEvent } from 'react';
import { MailCheck, RefreshCw, Trash2, Upload, User as UserIcon } from 'lucide-react';
import { ApiError, apiRequest, uploadImageFile } from '../lib/api';
import { useAuth } from '../lib/auth';
import { useRouter } from '../lib/router';
import { getSupabaseClient, isGoogleOAuthEnabled, isSupabaseConfigured } from '../lib/supabase';
import type { SelfUser } from '../types';

type AuthMode = 'login' | 'register' | 'verify' | 'forgot' | 'reset';

function GoogleIcon() {
  return (
    <svg viewBox="0 0 24 24" className="w-4 h-4 shrink-0" aria-hidden="true">
      <path
        fill="#4285F4"
        d="M23.49 12.27c0-.79-.07-1.54-.19-2.27H12v4.51h6.47a5.54 5.54 0 0 1-2.4 3.63v3h3.86c2.26-2.08 3.56-5.15 3.56-8.87Z"
      />
      <path
        fill="#34A853"
        d="M12 24c3.24 0 5.95-1.07 7.93-2.9l-3.86-3c-1.07.72-2.44 1.15-4.07 1.15-3.13 0-5.78-2.11-6.73-4.96H1.28v3.09A12 12 0 0 0 12 24Z"
      />
      <path
        fill="#FBBC05"
        d="M5.27 14.29A7.2 7.2 0 0 1 4.9 12c0-.8.14-1.57.37-2.29V6.62H1.28A12 12 0 0 0 0 12c0 1.94.46 3.77 1.28 5.38l3.99-3.09Z"
      />
      <path
        fill="#EA4335"
        d="M12 4.75c1.76 0 3.34.61 4.58 1.8l3.44-3.44C17.95 1.19 15.24 0 12 0A12 12 0 0 0 1.28 6.62l3.99 3.09c.95-2.85 3.6-4.96 6.73-4.96Z"
      />
    </svg>
  );
}

function sanitizeNextPath(raw: string | null): string {
  if (!raw) return '/dashboard';
  const trimmed = raw.trim();
  if (!trimmed.startsWith('/') || trimmed.startsWith('//') || trimmed.startsWith('/\\')) {
    return '/dashboard';
  }
  return trimmed;
}

export function AuthPage() {
  const { setSession } = useAuth();
  const { search, navigate } = useRouter();
  const nextPath = sanitizeNextPath(new URLSearchParams(search).get('next'));

  const [mode, setMode] = useState<AuthMode>('login');
  const [fullName, setFullName] = useState('');
  const [college, setCollege] = useState('');
  const [phone, setPhone] = useState('');
  const [avatarUrl, setAvatarUrl] = useState('');
  const [avatarUploading, setAvatarUploading] = useState(false);
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [pendingEmail, setPendingEmail] = useState('');
  const [otpCode, setOtpCode] = useState('');
  const [resendCooldown, setResendCooldown] = useState(0);
  const [resetToken, setResetToken] = useState('');
  const [newPassword, setNewPassword] = useState('');

  const [loading, setLoading] = useState(false);
  const [googleLoading, setGoogleLoading] = useState(false);
  const [resending, setResending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [info, setInfo] = useState<string | null>(null);
  const [previewResetCode, setPreviewResetCode] = useState<string | null>(null);
  const oauthHandledRef = useRef(false);

  // Cooldown timer for Resend OTP button
  useEffect(() => {
    if (resendCooldown <= 0) return;
    const timer = window.setTimeout(() => setResendCooldown((prev) => Math.max(0, prev - 1)), 1000);
    return () => window.clearTimeout(timer);
  }, [resendCooldown]);

  // Complete Google OAuth callback when Supabase redirects back with a session
  useEffect(() => {
    if (oauthHandledRef.current || !isSupabaseConfigured) return;
    const hash = window.location.hash || '';
    const params = new URLSearchParams(window.location.search);
    const hasOAuthParams =
      hash.includes('access_token=') ||
      params.has('code') ||
      params.has('error_description') ||
      params.has('error');
    if (!hasOAuthParams) return;

    const sb = getSupabaseClient();
    if (!sb) return;
    oauthHandledRef.current = true;

    const oauthError = params.get('error_description') || params.get('error');
    if (oauthError) {
      setError(decodeURIComponent(oauthError.replace(/\+/g, ' ')));
      window.history.replaceState({}, '', `${window.location.pathname}${window.location.search}`);
      return;
    }

    let cancelled = false;
    setGoogleLoading(true);
    setError(null);
    setInfo('Completing Google sign-in...');

    sb.auth
      .getSession()
      .then(async ({ data, error: sessionErr }) => {
        if (cancelled) return;
        if (sessionErr) throw sessionErr;
        const accessToken = data.session?.access_token;
        if (!accessToken) {
          throw new Error('Could not complete Google sign-in. Please try again.');
        }
        const exchanged = await apiRequest<{ token: string; user: SelfUser }>(
          '/api/auth/oauth/exchange',
          {
            method: 'POST',
            body: JSON.stringify({ accessToken }),
          },
        );
        if (cancelled) return;
        // Clean token fragments from the URL bar
        window.history.replaceState({}, '', `${window.location.pathname}?next=${encodeURIComponent(nextPath)}`);
        setSession(exchanged.token, exchanged.user);
        navigate(nextPath);
      })
      .catch((err) => {
        if (cancelled) return;
        setInfo(null);
        setError(err instanceof Error ? err.message : 'Google sign-in failed.');
      })
      .finally(() => {
        if (!cancelled) setGoogleLoading(false);
      });

    return () => {
      cancelled = true;
    };
  }, [navigate, nextPath, setSession]);

  const isEmbeddedFrame = (() => {
    try {
      return typeof window !== 'undefined' && window.self !== window.top;
    } catch {
      return true;
    }
  })();

  const handleGoogleSignIn = async () => {
    setError(null);
    setInfo(null);
    if (!isSupabaseConfigured) {
      setError('Google Sign-In requires Supabase browser keys to be configured.');
      return;
    }
    if (isEmbeddedFrame) {
      setInfo(
        'Google blocks Sign-In inside embedded preview frames (403 error). Click "Open Login in New Tab" below to sign in with Google normally.',
      );
      return;
    }
    const sb = getSupabaseClient();
    if (!sb) {
      setError('Google Sign-In is temporarily unavailable.');
      return;
    }
    setGoogleLoading(true);
    try {
      const enabled = await isGoogleOAuthEnabled();
      if (enabled === false) {
        throw new Error(
          'Google Sign-In is currently OFF in Supabase. Please turn it ON in Supabase Dashboard → Authentication → Providers → Google, then try again.',
        );
      }
      const { error: oauthErr } = await sb.auth.signInWithOAuth({
        provider: 'google',
        options: {
          redirectTo: `${window.location.origin}/auth?next=${encodeURIComponent(nextPath)}`,
        },
      });
      if (oauthErr) {
        if (/provider is not enabled|unsupported provider/i.test(oauthErr.message)) {
          throw new Error(
            'Google Sign-In is currently OFF in Supabase. Please turn it ON in Supabase Dashboard → Authentication → Providers → Google, then try again.',
          );
        }
        throw oauthErr;
      }
    } catch (err) {
      setGoogleLoading(false);
      setError(err instanceof Error ? err.message : 'Could not start Google Sign-In.');
    }
  };

  const handleAvatarChange = async (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setError(null);
    setAvatarUploading(true);
    try {
      const url = await uploadImageFile(file, '/api/uploads/signup-avatar', 1024 * 1024);
      setAvatarUrl(url);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Photo upload failed.');
    } finally {
      setAvatarUploading(false);
      e.target.value = '';
    }
  };

  const handleResendOtp = async () => {
    const targetEmail = (pendingEmail || email).trim();
    if (!targetEmail || resending || resendCooldown > 0) return;
    setError(null);
    setInfo(null);
    setResending(true);
    try {
      const res = await apiRequest<{ message: string }>('/api/auth/resend-otp', {
        method: 'POST',
        body: JSON.stringify({ email: targetEmail }),
      });
      setInfo(res.message || `A fresh 6-digit OTP has been sent to ${targetEmail}.`);
      setResendCooldown(30);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not resend OTP right now.');
    } finally {
      setResending(false);
    }
  };

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setError(null);
    setInfo(null);
    setLoading(true);

    try {
      if (mode === 'login') {
        const res = await apiRequest<{ token: string; user: SelfUser }>('/api/auth/login', {
          method: 'POST',
          body: JSON.stringify({ email, password }),
        });
        setSession(res.token, res.user);
        navigate(nextPath);
      } else if (mode === 'register') {
        const res = await apiRequest<{
          requiresVerification: boolean;
          email: string;
          emailSent: boolean;
          token?: string | null;
          user?: SelfUser;
          message: string;
        }>('/api/auth/register', {
          method: 'POST',
          body: JSON.stringify({ fullName, email, password, college, phone, avatarUrl }),
        });
        if (res.token && res.user) {
          setSession(res.token, res.user);
          navigate(nextPath);
          return;
        }
        if (!res.requiresVerification) {
          setInfo(res.message || 'Account created! Please sign in with your email and password.');
          setMode('login');
          return;
        }
        setPendingEmail(res.email || email.trim().toLowerCase());
        setOtpCode('');
        setResendCooldown(30);
        setInfo(res.message || `We sent a 6-digit OTP to ${res.email || email}.`);
        setMode('verify');
      } else if (mode === 'verify') {
        const cleanedOtp = otpCode.replace(/\D/g, '').slice(0, 6);
        if (cleanedOtp.length !== 6) {
          throw new Error('Please enter the 6-digit OTP sent to your email.');
        }
        const res = await apiRequest<{
          ok: boolean;
          verified: boolean;
          token: string | null;
          user: SelfUser;
        }>('/api/auth/verify-email', {
          method: 'POST',
          body: JSON.stringify({
            email: (pendingEmail || email).trim().toLowerCase(),
            code: cleanedOtp,
            password: password || undefined,
          }),
        });
        if (res.token && res.user) {
          setSession(res.token, res.user);
          navigate(nextPath);
        } else {
          setInfo('Email verified successfully! You can now sign in.');
          setMode('login');
        }
      } else if (mode === 'forgot') {
        const res = await apiRequest<{ message: string; resetTokenPreview: string | null }>(
          '/api/auth/forgot-password',
          {
            method: 'POST',
            body: JSON.stringify({ email }),
          },
        );
        setInfo(res.message);
        if (res.resetTokenPreview) {
          setPreviewResetCode(res.resetTokenPreview);
          setResetToken(res.resetTokenPreview);
        }
        setMode('reset');
      } else if (mode === 'reset') {
        const res = await apiRequest<{ message: string }>('/api/auth/reset-password', {
          method: 'POST',
          body: JSON.stringify({ token: resetToken, newPassword }),
        });
        setInfo(res.message);
        setPreviewResetCode(null);
        setMode('login');
      }
    } catch (err) {
      if (err instanceof ApiError && err.status === 403 && err.data?.requiresVerification) {
        const target = String(err.data.email || email).trim().toLowerCase();
        setPendingEmail(target);
        setEmail(target);
        setOtpCode('');
        setMode('verify');
        setInfo('Your account is not verified yet. Enter the 6-digit OTP or tap Resend OTP below.');
        setError(null);
      } else {
        setError(err instanceof Error ? err.message : 'Something went wrong.');
      }
    } finally {
      setLoading(false);
    }
  };

  const targetVerifyEmail = pendingEmail || email;

  return (
    <div className="max-w-md mx-auto px-4 py-12 sm:py-16">
      <div className="relative">
        <div
          aria-hidden="true"
          className="ambient-auth-halo pointer-events-none absolute -inset-6 sm:-inset-10 rounded-[2.5rem]"
        />
        <div className="relative rounded-3xl glass-surface-elevated p-6 sm:p-8 space-y-6">
        <div className="space-y-1.5">
          <h1 className="font-display text-2xl font-bold text-slate-900 dark:text-white">
            {mode === 'login' && 'Welcome back'}
            {mode === 'register' && 'Create student account'}
            {mode === 'verify' && 'Verify your email'}
            {mode === 'forgot' && 'Reset your password'}
            {mode === 'reset' && 'Set a new password'}
          </h1>
          <p className="text-sm text-slate-600 dark:text-slate-400">
            {mode === 'login' && 'Sign in to manage listings, wishlist items, and message sellers.'}
            {mode === 'register' && 'Join your campus community on RESellit — free for students.'}
            {mode === 'verify' &&
              `Enter the 6-digit OTP sent to ${targetVerifyEmail || 'your email address'} (expires in 10 min).`}
            {mode === 'forgot' && 'Enter your account email to generate a password reset code.'}
            {mode === 'reset' && 'Enter the reset code and choose a new password (min 8 chars).'}
          </p>
        </div>

        {(mode === 'login' || mode === 'register') && (
          <div className="space-y-4">
            <div className="grid grid-cols-2 gap-1 p-1 rounded-xl bg-slate-100 dark:bg-[#0C1220] border border-slate-200 dark:border-slate-800">
              <button
                type="button"
                aria-pressed={mode === 'login'}
                onClick={() => {
                  setMode('login');
                  setError(null);
                }}
                className={`py-2 rounded-lg text-xs font-semibold transition-colors cursor-pointer ${
                  mode === 'login'
                    ? 'bg-[#0B3B8C] dark:bg-teal-500 text-white dark:text-slate-950'
                    : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
                }`}
              >
                Sign In
              </button>
              <button
                type="button"
                aria-pressed={mode === 'register'}
                onClick={() => {
                  setMode('register');
                  setError(null);
                }}
                className={`py-2 rounded-lg text-xs font-semibold transition-colors cursor-pointer ${
                  mode === 'register'
                    ? 'bg-[#0B3B8C] dark:bg-teal-500 text-white dark:text-slate-950'
                    : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
                }`}
              >
                Sign Up
              </button>
            </div>

            <button
              type="button"
              disabled={googleLoading || loading}
              onClick={handleGoogleSignIn}
              className="w-full py-2.5 px-4 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#0F172A] hover:bg-slate-50 dark:hover:bg-slate-800/80 text-sm font-semibold text-slate-900 dark:text-slate-100 flex items-center justify-center gap-2.5 disabled:opacity-60 cursor-pointer"
            >
              <GoogleIcon />
              <span>{googleLoading ? 'Connecting to Google...' : 'Continue with Google'}</span>
            </button>

            {isEmbeddedFrame && (
              <a
                href={`${window.location.origin}/auth?next=${encodeURIComponent(nextPath)}`}
                target="_blank"
                rel="noopener noreferrer"
                className="block w-full text-center py-2 px-3 rounded-xl border border-teal-300 dark:border-teal-700/70 bg-teal-50/80 dark:bg-teal-950/40 text-xs font-semibold text-[#0B3B8C] dark:text-teal-200 hover:bg-teal-500/20"
              >
                Open Login in New Tab (recommended for Google Sign-In)
              </a>
            )}

            <div className="flex items-center gap-3 text-[11px] uppercase tracking-wider text-slate-500">
              <div className="h-px flex-1 bg-slate-200 dark:bg-slate-800" />
              <span>or use email</span>
              <div className="h-px flex-1 bg-slate-200 dark:bg-slate-800" />
            </div>
          </div>
        )}

        {error && (
          <div className="rounded-xl border border-rose-500/40 bg-rose-500/10 p-3 text-xs text-rose-800 dark:text-rose-200">
            {error}
          </div>
        )}

        {info && (
          <div className="rounded-xl border border-teal-300 dark:border-teal-700/70 bg-teal-50/80 dark:bg-teal-950/40 p-3 text-xs text-[#0B3B8C] dark:text-teal-200">
            {info}
          </div>
        )}

        {previewResetCode && mode === 'reset' && (
          <div className="rounded-xl border border-indigo-400/35 bg-indigo-500/10 p-3 text-xs text-indigo-900 dark:text-indigo-200 space-y-1">
            <p className="font-medium">Local preview reset code (no email server connected):</p>
            <p className="font-mono break-all select-all">{previewResetCode}</p>
          </div>
        )}

        <form onSubmit={handleSubmit} className="space-y-4">
          {mode === 'verify' && (
            <div className="space-y-4">
              <div className="rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-100/80 dark:bg-[#0C1220] p-3.5 flex items-center gap-3">
                <div className="w-10 h-10 rounded-xl bg-teal-50 dark:bg-teal-950/50 border border-teal-200 dark:border-teal-800/70 flex items-center justify-center shrink-0">
                  <MailCheck className="w-5 h-5 text-[#0B3B8C] dark:text-teal-300" />
                </div>
                <div className="min-w-0">
                  <p className="text-[11px] uppercase tracking-wider text-slate-500">Verification OTP sent to</p>
                  <p className="text-xs font-semibold text-slate-900 dark:text-white truncate">
                    {targetVerifyEmail}
                  </p>
                </div>
              </div>

              <div className="space-y-1.5">
                <label className="text-xs font-medium text-slate-700 dark:text-slate-300 block">
                  6-Digit OTP Code
                </label>
                <input
                  required
                  autoFocus
                  type="text"
                  inputMode="numeric"
                  autoComplete="one-time-code"
                  maxLength={6}
                  pattern="\d{6}"
                  value={otpCode}
                  onChange={(e) => setOtpCode(e.target.value.replace(/\D/g, '').slice(0, 6))}
                  placeholder="000000"
                  className="w-full rounded-xl bg-slate-100 dark:bg-[#0C1220] border border-slate-300 dark:border-slate-700 px-4 py-3 text-center text-2xl font-mono font-bold tracking-[0.5em] text-slate-900 dark:text-white focus:border-[#0D9488] focus:outline-none"
                />
                <p className="text-[11px] text-slate-500 text-center">
                  Check your inbox and Spam/Promotions folder if you don&apos;t see it.
                </p>
              </div>
            </div>
          )}

          {mode === 'register' && (
            <>
              <div className="space-y-1.5">
                <label className="text-xs font-medium text-slate-700 dark:text-slate-300 block">Full Name</label>
                <input
                  required
                  type="text"
                  value={fullName}
                  onChange={(e) => setFullName(e.target.value)}
                  placeholder="Riya Sharma"
                  className="w-full rounded-xl bg-slate-100 dark:bg-[#0C1220] border border-slate-300 dark:border-slate-700 px-3.5 py-2.5 text-sm text-slate-900 dark:text-white focus:border-[#0D9488] focus:outline-none"
                />
              </div>
              <div className="space-y-1.5">
                <label className="text-xs font-medium text-slate-700 dark:text-slate-300 block">College Name</label>
                <input
                  required
                  type="text"
                  value={college}
                  onChange={(e) => setCollege(e.target.value)}
                  placeholder="IIT Bombay"
                  className="w-full rounded-xl bg-slate-100 dark:bg-[#0C1220] border border-slate-300 dark:border-slate-700 px-3.5 py-2.5 text-sm text-slate-900 dark:text-white focus:border-[#0D9488] focus:outline-none"
                />
              </div>
              <div className="space-y-1.5">
                <label className="text-xs font-medium text-slate-700 dark:text-slate-300 block">
                  Phone Number (optional)
                </label>
                <input
                  type="tel"
                  value={phone}
                  onChange={(e) => setPhone(e.target.value)}
                  placeholder="+91 98765 43210"
                  className="w-full rounded-xl bg-slate-100 dark:bg-[#0C1220] border border-slate-300 dark:border-slate-700 px-3.5 py-2.5 text-sm text-slate-900 dark:text-white focus:border-[#0D9488] focus:outline-none"
                />
              </div>
              <div className="space-y-1.5">
                <label className="text-xs font-medium text-slate-700 dark:text-slate-300 block">
                  Profile Photo (optional)
                </label>
                <div className="flex items-center gap-3 rounded-xl bg-slate-100 dark:bg-[#0C1220] border border-slate-300 dark:border-slate-700 p-3">
                  <div className="w-12 h-12 rounded-xl overflow-hidden bg-slate-200 dark:bg-slate-800 border border-slate-300 dark:border-slate-700 flex items-center justify-center shrink-0">
                    {avatarUrl ? (
                      <img src={avatarUrl} alt="Profile preview" className="w-full h-full object-cover" />
                    ) : (
                      <UserIcon className="w-5 h-5 text-slate-500" />
                    )}
                  </div>
                  <div className="flex-1 min-w-0">
                    <div className="flex items-center gap-2">
                      <label className="px-3 py-1.5 rounded-lg text-xs font-medium bg-slate-200 dark:bg-slate-800 hover:bg-slate-300 dark:hover:bg-slate-700 text-slate-800 dark:text-slate-200 inline-flex items-center gap-1.5 cursor-pointer">
                        <Upload className="w-3.5 h-3.5" />
                        <span>{avatarUploading ? 'Uploading...' : avatarUrl ? 'Replace' : 'Upload Photo'}</span>
                        <input
                          type="file"
                          accept="image/jpeg,image/png,image/webp"
                          disabled={avatarUploading}
                          onChange={handleAvatarChange}
                          className="sr-only"
                        />
                      </label>
                      {avatarUrl && (
                        <button
                          type="button"
                          onClick={() => setAvatarUrl('')}
                          aria-label="Remove profile photo"
                          className="p-1.5 rounded-lg text-rose-700 dark:text-rose-300 hover:bg-rose-500/15 cursor-pointer"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      )}
                    </div>
                    <p className="text-[11px] text-slate-500 mt-1">JPEG, PNG, or WebP · Max 1 MB</p>
                  </div>
                </div>
              </div>
            </>
          )}

          {mode !== 'reset' && mode !== 'verify' && (
            <div className="space-y-1.5">
              <label className="text-xs font-medium text-slate-700 dark:text-slate-300 block">Email Address</label>
              <input
                required
                type="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="you@college.edu"
                className="w-full rounded-xl bg-slate-100 dark:bg-[#0C1220] border border-slate-300 dark:border-slate-700 px-3.5 py-2.5 text-sm text-slate-900 dark:text-white focus:border-[#0D9488] focus:outline-none"
              />
            </div>
          )}

          {(mode === 'login' || mode === 'register') && (
            <div className="space-y-1.5">
              <label className="text-xs font-medium text-slate-700 dark:text-slate-300 block">Password</label>
              <input
                required
                type="password"
                minLength={mode === 'register' ? 8 : 1}
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder={mode === 'register' ? 'Minimum 8 characters' : 'Enter your password'}
                className="w-full rounded-xl bg-slate-100 dark:bg-[#0C1220] border border-slate-300 dark:border-slate-700 px-3.5 py-2.5 text-sm text-slate-900 dark:text-white focus:border-[#0D9488] focus:outline-none"
              />
            </div>
          )}

          {mode === 'reset' && (
            <>
              <div className="space-y-1.5">
                <label className="text-xs font-medium text-slate-700 dark:text-slate-300 block">Reset Code</label>
                <input
                  required
                  type="text"
                  value={resetToken}
                  onChange={(e) => setResetToken(e.target.value)}
                  className="w-full rounded-xl bg-slate-100 dark:bg-[#0C1220] border border-slate-300 dark:border-slate-700 px-3.5 py-2.5 text-sm text-slate-900 dark:text-white font-mono focus:border-[#0D9488] focus:outline-none"
                />
              </div>
              <div className="space-y-1.5">
                <label className="text-xs font-medium text-slate-700 dark:text-slate-300 block">New Password</label>
                <input
                  required
                  type="password"
                  minLength={8}
                  value={newPassword}
                  onChange={(e) => setNewPassword(e.target.value)}
                  placeholder="Minimum 8 characters"
                  className="w-full rounded-xl bg-slate-100 dark:bg-[#0C1220] border border-slate-300 dark:border-slate-700 px-3.5 py-2.5 text-sm text-slate-900 dark:text-white focus:border-[#0D9488] focus:outline-none"
                />
              </div>
            </>
          )}

          <button
            type="submit"
            disabled={loading || googleLoading}
            className="w-full py-3 rounded-xl text-sm font-semibold bg-[#0B3B8C] hover:bg-[#082F70] dark:bg-teal-500 dark:hover:bg-teal-400 text-white dark:text-slate-950 disabled:opacity-50 transition-colors cursor-pointer"
          >
            {loading
              ? 'Please wait...'
              : mode === 'login'
                ? 'Sign In'
                : mode === 'register'
                  ? 'Create Account'
                  : mode === 'verify'
                    ? 'Verify & Activate Account'
                    : mode === 'forgot'
                      ? 'Generate Reset Code'
                      : 'Update Password'}
          </button>

          {mode === 'verify' && (
            <button
              type="button"
              disabled={resending || resendCooldown > 0}
              onClick={handleResendOtp}
              className="w-full py-2.5 rounded-xl border border-slate-300 dark:border-slate-700 text-xs font-semibold text-slate-800 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 disabled:opacity-55 inline-flex items-center justify-center gap-2 cursor-pointer"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${resending ? 'animate-spin' : ''}`} />
              <span>
                {resending
                  ? 'Sending OTP...'
                  : resendCooldown > 0
                    ? `Resend OTP in ${resendCooldown}s`
                    : 'Resend OTP'}
              </span>
            </button>
          )}
        </form>

        <div className="text-center text-xs text-slate-600 dark:text-slate-400 space-y-2 pt-2 border-t border-slate-200/80 dark:border-slate-800/80">
          {mode === 'login' && (
            <button
              type="button"
              onClick={() => {
                setMode('forgot');
                setError(null);
                setInfo(null);
              }}
              className="hover:text-[#0B3B8C] dark:hover:text-teal-300 cursor-pointer"
            >
              Forgot your password?
            </button>
          )}
          {(mode === 'forgot' || mode === 'reset' || mode === 'verify') && (
            <button
              type="button"
              onClick={() => {
                setMode('login');
                setError(null);
                setInfo(null);
                setOtpCode('');
              }}
              className="hover:text-[#0B3B8C] dark:hover:text-teal-300 cursor-pointer"
            >
              Back to Sign In
            </button>
          )}
        </div>
        </div>
      </div>
    </div>
  );
}

