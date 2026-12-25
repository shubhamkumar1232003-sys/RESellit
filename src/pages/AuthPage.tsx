import { useState, type ChangeEvent, type FormEvent } from 'react';
import { Trash2, Upload, User as UserIcon } from 'lucide-react';
import { apiRequest, uploadImageFile } from '../lib/api';
import { useAuth } from '../lib/auth';
import { useRouter } from '../lib/router';
import type { SelfUser } from '../types';

type AuthMode = 'login' | 'register' | 'forgot' | 'reset';

export function AuthPage() {
  const { setSession } = useAuth();
  const { search, navigate } = useRouter();
  const nextPath = new URLSearchParams(search).get('next') || '/dashboard';

  const [mode, setMode] = useState<AuthMode>('login');
  const [fullName, setFullName] = useState('');
  const [college, setCollege] = useState('');
  const [phone, setPhone] = useState('');
  const [avatarUrl, setAvatarUrl] = useState('');
  const [avatarUploading, setAvatarUploading] = useState(false);
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [resetToken, setResetToken] = useState('');
  const [newPassword, setNewPassword] = useState('');

  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [info, setInfo] = useState<string | null>(null);
  const [previewResetCode, setPreviewResetCode] = useState<string | null>(null);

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
          token: string;
          user: SelfUser;
          verificationCode: string;
        }>('/api/auth/register', {
          method: 'POST',
          body: JSON.stringify({ fullName, email, password, college, phone, avatarUrl }),
        });
        setSession(res.token, res.user, res.verificationCode);
        navigate('/dashboard?tab=profile');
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
      setError(err instanceof Error ? err.message : 'Something went wrong.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="max-w-md mx-auto px-4 py-14">
      <div className="rounded-2xl glass-surface-elevated p-6 sm:p-8 space-y-6">
        <div className="space-y-1.5">
          <h1 className="font-display text-2xl font-bold text-white">
            {mode === 'login' && 'Welcome back'}
            {mode === 'register' && 'Create student account'}
            {mode === 'forgot' && 'Reset your password'}
            {mode === 'reset' && 'Set a new password'}
          </h1>
          <p className="text-sm text-slate-400">
            {mode === 'login' && 'Sign in to manage listings, wishlist items, and message sellers.'}
            {mode === 'register' && 'Join your campus community on RESellit — free for students.'}
            {mode === 'forgot' && 'Enter your account email to generate a password reset code.'}
            {mode === 'reset' && 'Enter the reset code and choose a new password (min 8 chars).'}
          </p>
        </div>

        {(mode === 'login' || mode === 'register') && (
          <div className="grid grid-cols-2 gap-1 p-1 rounded-xl bg-[#0C1220] border border-slate-800">
            <button
              type="button"
              onClick={() => {
                setMode('login');
                setError(null);
              }}
              className={`py-2 rounded-lg text-xs font-semibold transition-colors cursor-pointer ${
                mode === 'login' ? 'bg-[#B8FF2C] text-[#090D16]' : 'text-slate-400 hover:text-white'
              }`}
            >
              Sign In
            </button>
            <button
              type="button"
              onClick={() => {
                setMode('register');
                setError(null);
              }}
              className={`py-2 rounded-lg text-xs font-semibold transition-colors cursor-pointer ${
                mode === 'register' ? 'bg-[#B8FF2C] text-[#090D16]' : 'text-slate-400 hover:text-white'
              }`}
            >
              Sign Up
            </button>
          </div>
        )}

        {error && (
          <div className="rounded-xl border border-rose-500/40 bg-rose-500/10 p-3 text-xs text-rose-200">
            {error}
          </div>
        )}

        {info && (
          <div className="rounded-xl border border-[#B8FF2C]/40 bg-[#B8FF2C]/10 p-3 text-xs text-[#E5FFB0]">
            {info}
          </div>
        )}

        {previewResetCode && mode === 'reset' && (
          <div className="rounded-xl border border-indigo-400/35 bg-indigo-500/10 p-3 text-xs text-indigo-200 space-y-1">
            <p className="font-medium">Local preview reset code (no email server connected):</p>
            <p className="font-mono break-all select-all">{previewResetCode}</p>
          </div>
        )}

        <form onSubmit={handleSubmit} className="space-y-4">
          {mode === 'register' && (
            <>
              <div className="space-y-1.5">
                <label className="text-xs font-medium text-slate-300 block">Full Name</label>
                <input
                  required
                  type="text"
                  value={fullName}
                  onChange={(e) => setFullName(e.target.value)}
                  placeholder="Riya Sharma"
                  className="w-full rounded-xl bg-[#0C1220] border border-slate-700 px-3.5 py-2.5 text-sm text-white focus:border-[#B8FF2C] focus:outline-none"
                />
              </div>
              <div className="space-y-1.5">
                <label className="text-xs font-medium text-slate-300 block">College Name</label>
                <input
                  required
                  type="text"
                  value={college}
                  onChange={(e) => setCollege(e.target.value)}
                  placeholder="IIT Bombay"
                  className="w-full rounded-xl bg-[#0C1220] border border-slate-700 px-3.5 py-2.5 text-sm text-white focus:border-[#B8FF2C] focus:outline-none"
                />
              </div>
              <div className="space-y-1.5">
                <label className="text-xs font-medium text-slate-300 block">
                  Phone Number (optional)
                </label>
                <input
                  type="tel"
                  value={phone}
                  onChange={(e) => setPhone(e.target.value)}
                  placeholder="+91 98765 43210"
                  className="w-full rounded-xl bg-[#0C1220] border border-slate-700 px-3.5 py-2.5 text-sm text-white focus:border-[#B8FF2C] focus:outline-none"
                />
              </div>
              <div className="space-y-1.5">
                <label className="text-xs font-medium text-slate-300 block">
                  Profile Photo (optional)
                </label>
                <div className="flex items-center gap-3 rounded-xl bg-[#0C1220] border border-slate-700 p-3">
                  <div className="w-12 h-12 rounded-xl overflow-hidden bg-slate-800 border border-slate-700 flex items-center justify-center shrink-0">
                    {avatarUrl ? (
                      <img src={avatarUrl} alt="Profile preview" className="w-full h-full object-cover" />
                    ) : (
                      <UserIcon className="w-5 h-5 text-slate-500" />
                    )}
                  </div>
                  <div className="flex-1 min-w-0">
                    <div className="flex items-center gap-2">
                      <label className="px-3 py-1.5 rounded-lg text-xs font-medium bg-slate-800 hover:bg-slate-700 text-slate-200 inline-flex items-center gap-1.5 cursor-pointer">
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
                          className="p-1.5 rounded-lg text-rose-300 hover:bg-rose-500/15 cursor-pointer"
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

          {mode !== 'reset' && (
            <div className="space-y-1.5">
              <label className="text-xs font-medium text-slate-300 block">Email Address</label>
              <input
                required
                type="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="you@college.edu"
                className="w-full rounded-xl bg-[#0C1220] border border-slate-700 px-3.5 py-2.5 text-sm text-white focus:border-[#B8FF2C] focus:outline-none"
              />
            </div>
          )}

          {(mode === 'login' || mode === 'register') && (
            <div className="space-y-1.5">
              <label className="text-xs font-medium text-slate-300 block">Password</label>
              <input
                required
                type="password"
                minLength={mode === 'register' ? 8 : 1}
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder={mode === 'register' ? 'Minimum 8 characters' : 'Enter your password'}
                className="w-full rounded-xl bg-[#0C1220] border border-slate-700 px-3.5 py-2.5 text-sm text-white focus:border-[#B8FF2C] focus:outline-none"
              />
            </div>
          )}

          {mode === 'reset' && (
            <>
              <div className="space-y-1.5">
                <label className="text-xs font-medium text-slate-300 block">Reset Code</label>
                <input
                  required
                  type="text"
                  value={resetToken}
                  onChange={(e) => setResetToken(e.target.value)}
                  className="w-full rounded-xl bg-[#0C1220] border border-slate-700 px-3.5 py-2.5 text-sm text-white font-mono focus:border-[#B8FF2C] focus:outline-none"
                />
              </div>
              <div className="space-y-1.5">
                <label className="text-xs font-medium text-slate-300 block">New Password</label>
                <input
                  required
                  type="password"
                  minLength={8}
                  value={newPassword}
                  onChange={(e) => setNewPassword(e.target.value)}
                  placeholder="Minimum 8 characters"
                  className="w-full rounded-xl bg-[#0C1220] border border-slate-700 px-3.5 py-2.5 text-sm text-white focus:border-[#B8FF2C] focus:outline-none"
                />
              </div>
            </>
          )}

          <button
            type="submit"
            disabled={loading}
            className="w-full py-3 rounded-xl text-sm font-semibold bg-[#B8FF2C] text-[#090D16] hover:bg-[#C8FF59] disabled:opacity-50 transition-colors cursor-pointer"
          >
            {loading
              ? 'Please wait...'
              : mode === 'login'
                ? 'Sign In'
                : mode === 'register'
                  ? 'Create Account'
                  : mode === 'forgot'
                    ? 'Generate Reset Code'
                    : 'Update Password'}
          </button>
        </form>

        <div className="text-center text-xs text-slate-400 space-y-2 pt-2 border-t border-slate-800/80">
          {mode === 'login' && (
            <button
              type="button"
              onClick={() => {
                setMode('forgot');
                setError(null);
                setInfo(null);
              }}
              className="hover:text-[#B8FF2C] cursor-pointer"
            >
              Forgot your password?
            </button>
          )}
          {(mode === 'forgot' || mode === 'reset') && (
            <button
              type="button"
              onClick={() => {
                setMode('login');
                setError(null);
                setInfo(null);
              }}
              className="hover:text-[#B8FF2C] cursor-pointer"
            >
              Back to Sign In
            </button>
          )}
        </div>
      </div>
    </div>
  );
}
