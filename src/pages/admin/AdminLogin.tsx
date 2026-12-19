import React, { useState } from 'react';
import { Link } from 'react-router-dom';
import { ArrowLeft, KeyRound, Loader2, Lock } from 'lucide-react';
import { ThardLogoMark } from '../../components/Icons.tsx';
import { useAuth } from '../../lib/authContext.tsx';

export function AdminLogin({
  brandName = 'Thard Studio',
  logoUrl = null,
}: {
  brandName?: string;
  logoUrl?: string | null;
}) {
  const { loginWithPassword } = useAuth();
  const [name, setName] = useState('');
  const [password, setPassword] = useState('');
  const [securityKey, setSecurityKey] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setSubmitting(true);
    try {
      await loginWithPassword(name, password, securityKey);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Authentication failed');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="min-h-screen bg-gradient-to-br from-[#7c3aed] via-[#c026d3] to-[#f58a4f] flex items-center justify-center p-4 sm:p-8">
      <div className="w-full max-w-md bg-white rounded-[28px] shadow-[0_32px_80px_-20px_rgba(20,10,45,0.45)] p-7 sm:p-9">
        <div className="flex items-center justify-between mb-7">
          <div className="flex items-center gap-3">
            <ThardLogoMark logoUrl={logoUrl} brandName={brandName} size="sm" />
            <div>
              <h1 className="font-display text-lg font-bold tracking-tight text-neutral-950">
                {brandName} Admin
              </h1>
              <p className="text-xs text-neutral-500">Protected Console Login</p>
            </div>
          </div>
          <Link
            to="/"
            className="inline-flex items-center gap-1 text-xs font-medium text-neutral-500 hover:text-neutral-950"
          >
            <ArrowLeft className="w-3.5 h-3.5" />
            <span>Site</span>
          </Link>
        </div>

        <form onSubmit={handleSubmit} className="space-y-4">
          <div>
            <label htmlFor="admin-name" className="block text-xs font-semibold text-neutral-800 mb-1.5">
              Admin name
            </label>
            <input
              id="admin-name"
              type="text"
              required
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="Enter admin name"
              autoComplete="username"
              className="w-full px-3.5 py-2.5 rounded-xl border border-neutral-200 text-sm focus:border-[#7c3aed] outline-none"
            />
          </div>

          <div>
            <label htmlFor="admin-password" className="block text-xs font-semibold text-neutral-800 mb-1.5">
              Password
            </label>
            <input
              id="admin-password"
              type="password"
              required
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder="••••••••"
              autoComplete="current-password"
              className="w-full px-3.5 py-2.5 rounded-xl border border-neutral-200 text-sm focus:border-[#7c3aed] outline-none"
            />
          </div>

          <div>
            <label htmlFor="admin-security-key" className="block text-xs font-semibold text-neutral-800 mb-1.5">
              Security key
            </label>
            <div className="relative">
              <input
                id="admin-security-key"
                type="password"
                required
                value={securityKey}
                onChange={(e) => setSecurityKey(e.target.value)}
                placeholder="Enter server security key"
                autoComplete="off"
                className="w-full pl-3.5 pr-10 py-2.5 rounded-xl border border-neutral-200 text-sm font-mono focus:border-[#7c3aed] outline-none"
              />
              <KeyRound className="w-4 h-4 text-neutral-400 absolute right-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
            </div>
          </div>

          {error && (
            <div className="rounded-xl bg-red-50 border border-red-200 px-3.5 py-2.5 text-xs text-red-700">
              {error}
            </div>
          )}

          <button
            type="submit"
            disabled={submitting}
            className="w-full inline-flex items-center justify-center gap-2 px-5 py-3 rounded-xl font-display text-sm font-semibold text-white bg-gradient-to-r from-[#7c3aed] via-[#c026d3] to-[#f58a4f] hover:opacity-95 disabled:opacity-60 transition-opacity cursor-pointer"
          >
            {submitting ? (
              <Loader2 className="w-4 h-4 animate-spin" />
            ) : (
              <Lock className="w-4 h-4" />
            )}
            <span>Sign in</span>
          </button>
        </form>
      </div>
    </div>
  );
}
