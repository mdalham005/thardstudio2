import React, { useCallback, useEffect, useState } from 'react';
import { Loader2, Plus, Trash2 } from 'lucide-react';
import { useAuth } from '../../lib/authContext.tsx';
import type { AdminUserItem } from '../../types/cms.ts';

export function UsersModule() {
  const { authFetch, user: currentUser } = useAuth();
  const [users, setUsers] = useState<AdminUserItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [role, setRole] = useState<'admin' | 'editor'>('editor');
  const [password, setPassword] = useState('');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const loadUsers = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await authFetch('/api/admin/users');
      if (!res.ok) throw new Error('Failed to load users');
      const data = await res.json();
      setUsers(Array.isArray(data) ? data : []);
    } catch {
      setError('Failed to load users');
    } finally {
      setLoading(false);
    }
  }, [authFetch]);

  useEffect(() => {
    loadUsers();
  }, [loadUsers]);

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setSaving(true);
    try {
      const res = await authFetch('/api/admin/users', {
        method: 'POST',
        body: JSON.stringify({
          name,
          email,
          role,
          password: password.trim() || undefined,
        }),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || 'Failed to add user');
      setName('');
      setEmail('');
      setPassword('');
      setRole('editor');
      await loadUsers();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to create user');
    } finally {
      setSaving(false);
    }
  };

  const handleRoleChange = async (u: AdminUserItem, nextRole: 'admin' | 'editor') => {
    setError(null);
    try {
      const res = await authFetch(`/api/admin/users/${u.id}`, {
        method: 'PUT',
        body: JSON.stringify({ name: u.name, email: u.email, role: nextRole }),
      });
      if (!res.ok) {
        const json = await res.json().catch(() => ({}));
        throw new Error(json.error || 'Update failed');
      }
      await loadUsers();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not update role');
    }
  };

  const handleDelete = async (id: number) => {
    setError(null);
    try {
      const res = await authFetch(`/api/admin/users/${id}`, { method: 'DELETE' });
      if (!res.ok) {
        const json = await res.json();
        throw new Error(json.error || 'Delete failed');
      }
      setUsers((prev) => prev.filter((u) => u.id !== id));
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not delete user');
    }
  };

  return (
    <div className="space-y-6">
      <form
        onSubmit={handleCreate}
        className="rounded-2xl border border-neutral-200 bg-white p-6 space-y-4"
      >
        <h2 className="font-display text-base font-bold text-neutral-950">
          Add Team Member
        </h2>
        <p className="text-xs text-neutral-500">
          Admins control all site settings, apps, pricing, and users. Editors can only manage blog posts and media.
        </p>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          <input
            type="text"
            required
            placeholder="Full name"
            value={name}
            onChange={(e) => setName(e.target.value)}
            className="px-3.5 py-2 rounded-xl border border-neutral-200 text-sm focus:border-[#7c3aed] outline-none"
          />
          <input
            type="email"
            required
            placeholder="Email address"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            className="px-3.5 py-2 rounded-xl border border-neutral-200 text-sm focus:border-[#7c3aed] outline-none"
          />
          <select
            value={role}
            onChange={(e) => setRole(e.target.value === 'admin' ? 'admin' : 'editor')}
            className="px-3.5 py-2 rounded-xl border border-neutral-200 text-sm bg-white focus:border-[#7c3aed] outline-none"
          >
            <option value="editor">Editor (Blog only)</option>
            <option value="admin">Admin (Full access)</option>
          </select>
          <input
            type="password"
            minLength={8}
            placeholder="Password (min 8 chars)"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            className="px-3.5 py-2 rounded-xl border border-neutral-200 text-sm focus:border-[#7c3aed] outline-none"
          />
        </div>

        {error && (
          <div className="rounded-xl bg-red-50 border border-red-200 px-4 py-2.5 text-xs text-red-700">
            {error}
          </div>
        )}

        <button
          type="submit"
          disabled={saving}
          className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-neutral-950 text-white text-xs font-semibold hover:bg-neutral-800 cursor-pointer"
        >
          {saving ? <Loader2 className="w-4 h-4 animate-spin" /> : <Plus className="w-4 h-4" />}
          <span>Create User</span>
        </button>
      </form>

      <div className="rounded-2xl border border-neutral-200 bg-white overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead className="bg-neutral-50 border-b border-neutral-200 text-xs text-neutral-500">
              <tr>
                <th className="px-5 py-3 font-semibold">Name</th>
                <th className="px-5 py-3 font-semibold">Email</th>
                <th className="px-5 py-3 font-semibold">Role</th>
                <th className="px-5 py-3 font-semibold">Added</th>
                <th className="px-5 py-3 font-semibold text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-neutral-100">
              {loading ? (
                <tr>
                  <td colSpan={5} className="px-5 py-8 text-center text-xs text-neutral-500">
                    Loading users...
                  </td>
                </tr>
              ) : (
                users.map((u) => (
                  <tr key={u.id} className="hover:bg-neutral-50/60">
                    <td className="px-5 py-3.5 font-medium text-neutral-950">{u.name}</td>
                    <td className="px-5 py-3.5 text-neutral-600">{u.email}</td>
                    <td className="px-5 py-3.5">
                      <select
                        value={u.role}
                        disabled={currentUser?.id === u.id}
                        onChange={(e) =>
                          handleRoleChange(u, e.target.value === 'admin' ? 'admin' : 'editor')
                        }
                        className="px-2.5 py-1 rounded-lg border border-neutral-200 text-xs bg-white disabled:opacity-60"
                      >
                        <option value="admin">Admin</option>
                        <option value="editor">Editor</option>
                      </select>
                    </td>
                    <td className="px-5 py-3.5 font-mono text-xs text-neutral-500 tabular-nums">
                      {new Date(u.createdAt).toLocaleDateString()}
                    </td>
                    <td className="px-5 py-3.5 text-right">
                      {currentUser?.id !== u.id && (
                        <button
                          type="button"
                          onClick={() => handleDelete(u.id)}
                          aria-label={`Remove ${u.email}`}
                          className="p-1.5 rounded-lg text-neutral-400 hover:text-red-600 hover:bg-red-50 cursor-pointer"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      )}
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
