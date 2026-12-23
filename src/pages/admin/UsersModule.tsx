import React, { useCallback, useEffect, useState } from 'react';
import { Image as ImageIcon, Loader2, Pencil, Plus, Trash2, Upload, X } from 'lucide-react';
import { useAuth } from '../../lib/authContext.tsx';
import type { AdminUserItem } from '../../types/cms.ts';
import { MediaPickerModal } from './MediaModule.tsx';

export function UsersModule() {
  const { authFetch, user: currentUser, refreshUser } = useAuth();
  const [users, setUsers] = useState<AdminUserItem[]>([]);
  const [loading, setLoading] = useState(true);

  // Create form state
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [role, setRole] = useState<'admin' | 'editor'>('editor');
  const [password, setPassword] = useState('');
  const [avatarUrl, setAvatarUrl] = useState('');
  const [uploadingCreateAvatar, setUploadingCreateAvatar] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // Edit modal state
  const [editingUser, setEditingUser] = useState<AdminUserItem | null>(null);
  const [editName, setEditName] = useState('');
  const [editEmail, setEditEmail] = useState('');
  const [editRole, setEditRole] = useState<'admin' | 'editor'>('editor');
  const [editPassword, setEditPassword] = useState('');
  const [editAvatarUrl, setEditAvatarUrl] = useState('');
  const [uploadingEditAvatar, setUploadingEditAvatar] = useState(false);
  const [savingEdit, setSavingEdit] = useState(false);
  const [editError, setEditError] = useState<string | null>(null);

  // Media picker target ('create' | 'edit' | null)
  const [pickerTarget, setPickerTarget] = useState<'create' | 'edit' | null>(null);
  const [confirmDeleteId, setConfirmDeleteId] = useState<number | null>(null);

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

  useEffect(() => {
    if (confirmDeleteId === null) return;
    const t = window.setTimeout(() => setConfirmDeleteId(null), 4000);
    return () => window.clearTimeout(t);
  }, [confirmDeleteId]);

  const uploadAvatarFile = async (
    file: File,
    labelName: string,
    onSuccess: (url: string) => void,
    onLoading: (val: boolean) => void,
    onErr: (msg: string) => void,
  ) => {
    onLoading(true);
    try {
      const reader = new FileReader();
      const base64: string = await new Promise((resolve, reject) => {
        reader.onload = () => resolve(String(reader.result));
        reader.onerror = () => reject(new Error('Failed to read image file'));
        reader.readAsDataURL(file);
      });
      const res = await authFetch('/api/admin/media', {
        method: 'POST',
        body: JSON.stringify({
          filename: file.name,
          mimeType: file.type,
          dataBase64: base64,
          altText: `${labelName.trim() || 'Author'} icon`,
        }),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || 'Author icon upload failed');
      onSuccess(String(json.url || ''));
    } catch (err) {
      onErr(err instanceof Error ? err.message : 'Author icon upload failed');
    } finally {
      onLoading(false);
    }
  };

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
          avatarUrl: avatarUrl.trim() || null,
        }),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || 'Failed to add user');
      setName('');
      setEmail('');
      setPassword('');
      setAvatarUrl('');
      setRole('editor');
      await loadUsers();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to create user');
    } finally {
      setSaving(false);
    }
  };

  const openEditModal = (u: AdminUserItem) => {
    setEditingUser(u);
    setEditName(u.name);
    setEditEmail(u.email);
    setEditRole(u.role);
    setEditPassword('');
    setEditAvatarUrl(u.avatarUrl || '');
    setEditError(null);
  };

  const handleSaveEdit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingUser) return;
    setEditError(null);
    setSavingEdit(true);
    try {
      const res = await authFetch(`/api/admin/users/${editingUser.id}`, {
        method: 'PUT',
        body: JSON.stringify({
          name: editName,
          email: editEmail,
          role: editRole,
          password: editPassword.trim() || undefined,
          avatarUrl: editAvatarUrl.trim() || null,
        }),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || 'Failed to update team member');
      const editedId = editingUser.id;
      setEditingUser(null);
      await loadUsers();
      if (currentUser?.id === editedId) {
        await refreshUser();
      }
    } catch (err) {
      setEditError(err instanceof Error ? err.message : 'Failed to update team member');
    } finally {
      setSavingEdit(false);
    }
  };

  const handleRoleChange = async (u: AdminUserItem, nextRole: 'admin' | 'editor') => {
    setError(null);
    try {
      const res = await authFetch(`/api/admin/users/${u.id}`, {
        method: 'PUT',
        body: JSON.stringify({
          name: u.name,
          email: u.email,
          role: nextRole,
          avatarUrl: u.avatarUrl || null,
        }),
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
    if (confirmDeleteId !== id) {
      setConfirmDeleteId(id);
      return;
    }
    setConfirmDeleteId(null);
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
          Admins control all site settings, apps, pricing, and users. Editors manage blog posts and media. Each member&apos;s name &amp; optional author icon is used on posts when &quot;Show Author&quot; is enabled.
        </p>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          <input
            type="text"
            required
            placeholder="Full / Author name"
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

        <div>
          <label className="block text-xs font-semibold text-neutral-700 mb-1.5">
            Author Icon / Image (Optional — leave blank to hide icon on posts)
          </label>
          <div className="flex flex-wrap items-center gap-2">
            {avatarUrl.trim() ? (
              <img
                src={avatarUrl.trim()}
                alt={name || 'Author'}
                width={36}
                height={36}
                decoding="async"
                referrerPolicy="no-referrer"
                className="w-9 h-9 rounded-full object-cover border border-neutral-200 shrink-0"
              />
            ) : null}
            <input
              type="text"
              value={avatarUrl}
              onChange={(e) => setAvatarUrl(e.target.value)}
              placeholder="Paste image URL (https://... or /uploads/...) or upload"
              className="flex-1 min-w-[200px] px-3.5 py-2 rounded-xl border border-neutral-200 text-sm font-mono focus:border-[#7c3aed] outline-none"
            />
            <label className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border border-neutral-200 text-xs font-semibold hover:bg-neutral-50 cursor-pointer shrink-0">
              {uploadingCreateAvatar ? (
                <Loader2 className="w-3.5 h-3.5 animate-spin" />
              ) : (
                <Upload className="w-3.5 h-3.5" />
              )}
              <span>{uploadingCreateAvatar ? 'Uploading...' : 'Upload'}</span>
              <input
                type="file"
                accept="image/png,image/jpeg,image/webp,image/gif"
                disabled={uploadingCreateAvatar}
                onChange={async (e) => {
                  const file = e.target.files?.[0];
                  if (!file) return;
                  setError(null);
                  await uploadAvatarFile(
                    file,
                    name,
                    (url) => setAvatarUrl(url),
                    setUploadingCreateAvatar,
                    (msg) => setError(msg),
                  );
                  e.target.value = '';
                }}
                className="sr-only"
              />
            </label>
            <button
              type="button"
              onClick={() => setPickerTarget('create')}
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border border-neutral-200 text-xs font-semibold hover:bg-neutral-50 cursor-pointer shrink-0"
            >
              <ImageIcon className="w-3.5 h-3.5" />
              <span>Library</span>
            </button>
            {avatarUrl.trim() ? (
              <button
                type="button"
                onClick={() => setAvatarUrl('')}
                title="Clear author icon"
                className="inline-flex items-center gap-1 px-2.5 py-2 rounded-xl border border-neutral-200 text-xs font-semibold text-neutral-600 hover:text-red-600 hover:bg-red-50 cursor-pointer shrink-0"
              >
                <X className="w-3.5 h-3.5" />
                <span>Clear</span>
              </button>
            ) : null}
          </div>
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
                <th className="px-5 py-3 font-semibold">Author / Member</th>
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
                    <td className="px-5 py-3.5 font-medium text-neutral-950">
                      <div className="flex items-center gap-2.5">
                        {u.avatarUrl?.trim() ? (
                          <img
                            src={u.avatarUrl.trim()}
                            alt={u.name}
                            width={32}
                            height={32}
                            decoding="async"
                            referrerPolicy="no-referrer"
                            className="w-8 h-8 rounded-full object-cover border border-neutral-200 shrink-0"
                          />
                        ) : null}
                        <div className="min-w-0">
                          <div className="flex items-center gap-1.5">
                            <span>{u.name}</span>
                            {currentUser?.id === u.id && (
                              <span className="text-[11px] font-semibold text-[#7c3aed]">(You)</span>
                            )}
                          </div>
                          {!u.avatarUrl?.trim() && (
                            <div className="text-[11px] text-neutral-400">No author icon (hidden)</div>
                          )}
                        </div>
                      </div>
                    </td>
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
                      <div className="inline-flex items-center justify-end gap-1">
                        <button
                          type="button"
                          onClick={() => openEditModal(u)}
                          aria-label={`Edit ${u.name}`}
                          title="Edit name, icon & details"
                          className="p-1.5 rounded-lg text-neutral-500 hover:text-[#7c3aed] hover:bg-violet-50 cursor-pointer"
                        >
                          <Pencil className="w-4 h-4" />
                        </button>
                        {currentUser?.id !== u.id &&
                          (confirmDeleteId === u.id ? (
                            <div className="inline-flex items-center gap-1">
                              <button
                                type="button"
                                onClick={() => handleDelete(u.id)}
                                className="px-2 py-1 rounded-lg bg-red-600 text-white text-[11px] font-semibold hover:bg-red-700 cursor-pointer"
                              >
                                Confirm
                              </button>
                              <button
                                type="button"
                                onClick={() => setConfirmDeleteId(null)}
                                className="px-2 py-1 rounded-lg border border-neutral-200 bg-white text-neutral-600 text-[11px] font-semibold hover:bg-neutral-50 cursor-pointer"
                              >
                                Cancel
                              </button>
                            </div>
                          ) : (
                            <button
                              type="button"
                              onClick={() => handleDelete(u.id)}
                              aria-label={`Remove ${u.email}`}
                              title="Delete user"
                              className="p-1.5 rounded-lg text-neutral-400 hover:text-red-600 hover:bg-red-50 cursor-pointer"
                            >
                              <Trash2 className="w-4 h-4" />
                            </button>
                          ))}
                      </div>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>

      {editingUser && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="edit-user-modal-title"
          className="fixed inset-0 z-50 bg-black/50 backdrop-blur-[2px] flex items-center justify-center p-3 sm:p-4"
          onClick={() => setEditingUser(null)}
        >
          <form
            onSubmit={handleSaveEdit}
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-lg rounded-2xl bg-white border border-neutral-200 shadow-2xl overflow-hidden"
          >
            <div className="px-5 py-4 border-b border-neutral-200 flex items-center justify-between gap-3 bg-neutral-50/70">
              <div>
                <h3
                  id="edit-user-modal-title"
                  className="font-display text-base font-bold text-neutral-950"
                >
                  Edit Team Member &amp; Author Profile
                </h3>
                <p className="text-xs text-neutral-500">
                  Changes to author name and icon sync to matching blog posts.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setEditingUser(null)}
                aria-label="Close edit dialog"
                className="p-1.5 rounded-lg text-neutral-500 hover:text-neutral-950 hover:bg-neutral-100 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="p-5 space-y-4">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                <div>
                  <label className="block text-xs font-semibold text-neutral-700 mb-1">
                    Author / Full Name
                  </label>
                  <input
                    type="text"
                    required
                    value={editName}
                    onChange={(e) => setEditName(e.target.value)}
                    className="w-full px-3.5 py-2 rounded-xl border border-neutral-200 text-sm focus:border-[#7c3aed] outline-none"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-neutral-700 mb-1">
                    Email Address
                  </label>
                  <input
                    type="email"
                    required
                    value={editEmail}
                    onChange={(e) => setEditEmail(e.target.value)}
                    className="w-full px-3.5 py-2 rounded-xl border border-neutral-200 text-sm focus:border-[#7c3aed] outline-none"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-neutral-700 mb-1">
                    Role
                  </label>
                  <select
                    value={editRole}
                    disabled={currentUser?.id === editingUser.id}
                    onChange={(e) =>
                      setEditRole(e.target.value === 'admin' ? 'admin' : 'editor')
                    }
                    className="w-full px-3.5 py-2 rounded-xl border border-neutral-200 text-sm bg-white disabled:opacity-60"
                  >
                    <option value="admin">Admin (Full access)</option>
                    <option value="editor">Editor (Blog only)</option>
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-semibold text-neutral-700 mb-1">
                    New Password (optional)
                  </label>
                  <input
                    type="password"
                    minLength={8}
                    placeholder="Leave blank to keep"
                    value={editPassword}
                    onChange={(e) => setEditPassword(e.target.value)}
                    className="w-full px-3.5 py-2 rounded-xl border border-neutral-200 text-sm focus:border-[#7c3aed] outline-none"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-neutral-700 mb-1.5">
                  Author Icon / Image (Optional — leave blank to hide icon)
                </label>
                <div className="flex flex-wrap items-center gap-2">
                  {editAvatarUrl.trim() ? (
                    <img
                      src={editAvatarUrl.trim()}
                      alt={editName || 'Author'}
                      width={40}
                      height={40}
                      decoding="async"
                      referrerPolicy="no-referrer"
                      className="w-10 h-10 rounded-full object-cover border border-neutral-200 shrink-0"
                    />
                  ) : null}
                  <input
                    type="text"
                    value={editAvatarUrl}
                    onChange={(e) => setEditAvatarUrl(e.target.value)}
                    placeholder="Paste image URL or upload"
                    className="flex-1 min-w-[180px] px-3.5 py-2 rounded-xl border border-neutral-200 text-sm font-mono focus:border-[#7c3aed] outline-none"
                  />
                  <label className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border border-neutral-200 text-xs font-semibold hover:bg-neutral-50 cursor-pointer shrink-0">
                    {uploadingEditAvatar ? (
                      <Loader2 className="w-3.5 h-3.5 animate-spin" />
                    ) : (
                      <Upload className="w-3.5 h-3.5" />
                    )}
                    <span>{uploadingEditAvatar ? 'Uploading...' : 'Upload'}</span>
                    <input
                      type="file"
                      accept="image/png,image/jpeg,image/webp,image/gif"
                      disabled={uploadingEditAvatar}
                      onChange={async (e) => {
                        const file = e.target.files?.[0];
                        if (!file) return;
                        setEditError(null);
                        await uploadAvatarFile(
                          file,
                          editName,
                          (url) => setEditAvatarUrl(url),
                          setUploadingEditAvatar,
                          (msg) => setEditError(msg),
                        );
                        e.target.value = '';
                      }}
                      className="sr-only"
                    />
                  </label>
                  <button
                    type="button"
                    onClick={() => setPickerTarget('edit')}
                    className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border border-neutral-200 text-xs font-semibold hover:bg-neutral-50 cursor-pointer shrink-0"
                  >
                    <ImageIcon className="w-3.5 h-3.5" />
                    <span>Library</span>
                  </button>
                  {editAvatarUrl.trim() ? (
                    <button
                      type="button"
                      onClick={() => setEditAvatarUrl('')}
                      title="Hide author icon"
                      className="inline-flex items-center gap-1 px-2.5 py-2 rounded-xl border border-neutral-200 text-xs font-semibold text-neutral-600 hover:text-red-600 hover:bg-red-50 cursor-pointer shrink-0"
                    >
                      <X className="w-3.5 h-3.5" />
                      <span>Hide</span>
                    </button>
                  ) : null}
                </div>
              </div>

              {editError && (
                <div className="rounded-xl bg-red-50 border border-red-200 px-4 py-2.5 text-xs text-red-700">
                  {editError}
                </div>
              )}
            </div>

            <div className="px-5 py-3.5 border-t border-neutral-200 bg-neutral-50/70 flex items-center justify-end gap-2">
              <button
                type="button"
                onClick={() => setEditingUser(null)}
                className="px-4 py-2 rounded-xl border border-neutral-200 bg-white text-xs font-semibold text-neutral-700 hover:bg-neutral-50 cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={savingEdit}
                className="inline-flex items-center gap-2 px-5 py-2 rounded-xl bg-neutral-950 text-white text-xs font-semibold hover:bg-neutral-800 disabled:opacity-50 cursor-pointer"
              >
                {savingEdit && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                <span>Save Member</span>
              </button>
            </div>
          </form>
        </div>
      )}

      <MediaPickerModal
        open={pickerTarget !== null}
        onClose={() => setPickerTarget(null)}
        onSelect={(url) => {
          if (pickerTarget === 'create') {
            setAvatarUrl(url);
          } else if (pickerTarget === 'edit') {
            setEditAvatarUrl(url);
          }
        }}
      />
    </div>
  );
}
