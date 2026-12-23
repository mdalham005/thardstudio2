import { useCallback, useEffect, useRef, useState } from 'react';
import { CheckCircle2, Download, Mail, Trash2 } from 'lucide-react';
import { AdminModuleSkeleton } from '../../components/LoadingSkeleton.tsx';
import { useAuth } from '../../lib/authContext.tsx';
import type { ContactMessage } from '../../types/cms.ts';

export function MessagesModule() {
  const { authFetch } = useAuth();
  const [messages, setMessages] = useState<ContactMessage[]>([]);
  const [filter, setFilter] = useState<'all' | 'unread' | 'read'>('all');
  const [confirmDeleteId, setConfirmDeleteId] = useState<number | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const hasLoadedRef = useRef(false);

  const emitUnreadCount = useCallback((list: ContactMessage[]) => {
    const unreadCount = list.filter((m) => !m.isRead).length;
    window.dispatchEvent(new CustomEvent('thard-messages-updated', { detail: { unreadCount } }));
  }, []);

  const loadMessages = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await authFetch('/api/admin/messages');
      if (!res.ok) throw new Error('Failed to load contact messages');
      const data = await res.json();
      const list: ContactMessage[] = Array.isArray(data) ? data : [];
      hasLoadedRef.current = true;
      setMessages(list);
    } catch {
      setError('Failed to load contact messages');
    } finally {
      setLoading(false);
    }
  }, [authFetch]);

  useEffect(() => {
    loadMessages();
  }, [loadMessages]);

  useEffect(() => {
    if (!hasLoadedRef.current) return;
    emitUnreadCount(messages);
  }, [messages, emitUnreadCount]);

  const toggleRead = async (msg: ContactMessage) => {
    setError(null);
    try {
      const res = await authFetch(`/api/admin/messages/${msg.id}`, {
        method: 'PATCH',
        body: JSON.stringify({ isRead: !msg.isRead }),
      });
      if (!res.ok) {
        const json = await res.json().catch(() => ({}));
        throw new Error(json.error || 'Failed to update message status');
      }
      setMessages((prev) =>
        prev.map((m) => (m.id === msg.id ? { ...m, isRead: !m.isRead } : m)),
      );
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to update message status');
    }
  };

  const handleDelete = async (id: number) => {
    setError(null);
    try {
      const res = await authFetch(`/api/admin/messages/${id}`, { method: 'DELETE' });
      if (!res.ok) {
        const json = await res.json().catch(() => ({}));
        throw new Error(json.error || 'Failed to delete message');
      }
      setConfirmDeleteId(null);
      setMessages((prev) => prev.filter((m) => m.id !== id));
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to delete message');
    }
  };

  const exportCsv = async () => {
    try {
      const res = await authFetch('/api/admin/messages/export');
      if (!res.ok) throw new Error('Export failed');
      const blob = await res.blob();
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = 'thard-studio-messages.csv';
      document.body.appendChild(a);
      a.click();
      a.remove();
      URL.revokeObjectURL(url);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Export failed');
    }
  };

  const unreadCount = messages.filter((m) => !m.isRead).length;
  const readCount = messages.length - unreadCount;
  const filteredMessages = messages.filter((m) => {
    if (filter === 'unread') return !m.isRead;
    if (filter === 'read') return m.isRead;
    return true;
  });

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div className="flex flex-wrap items-center gap-3">
          <div
            role="tablist"
            aria-label="Filter messages"
            className="inline-flex items-center p-1 rounded-xl bg-neutral-100 border border-neutral-200/80"
          >
            {(
              [
                { id: 'all', label: `All (${messages.length})` },
                { id: 'unread', label: `Unread (${unreadCount})` },
                { id: 'read', label: `Read (${readCount})` },
              ] as const
            ).map((tab) => {
              const active = filter === tab.id;
              return (
                <button
                  key={tab.id}
                  type="button"
                  role="tab"
                  aria-selected={active}
                  onClick={() => setFilter(tab.id)}
                  className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap ${
                    active
                      ? 'bg-white text-neutral-950 shadow-xs'
                      : 'text-neutral-600 hover:text-neutral-950'
                  }`}
                >
                  {tab.label}
                </button>
              );
            })}
          </div>
        </div>
        <button
          type="button"
          onClick={exportCsv}
          className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl border border-neutral-200 bg-white text-xs font-semibold text-neutral-900 hover:bg-neutral-50 cursor-pointer"
        >
          <Download className="w-4 h-4" />
          <span>Export CSV</span>
        </button>
      </div>

      {error && (
        <div className="rounded-xl bg-red-50 border border-red-200 px-4 py-3 text-xs text-red-700">
          {error}
        </div>
      )}

      <div className="space-y-3">
        {loading ? (
          <AdminModuleSkeleton variant="list" />
        ) : filteredMessages.length === 0 ? (
          <div className="rounded-2xl border border-dashed border-neutral-200 bg-white p-12 text-center text-sm text-neutral-500">
            {messages.length === 0
              ? 'No contact messages yet.'
              : filter === 'unread'
                ? 'You are all caught up — no unread messages.'
                : 'No read messages yet.'}
          </div>
        ) : (
          filteredMessages.map((msg) => (
            <div
              key={msg.id}
              className={`rounded-2xl border p-5 transition-colors ${
                msg.isRead
                  ? 'border-neutral-200 bg-white'
                  : 'border-[#7c3aed]/30 bg-[#faf7ff]'
              }`}
            >
              <div className="flex flex-wrap items-start justify-between gap-4 mb-2">
                <div className="min-w-0">
                  <div className="flex items-center gap-2">
                    <h3 className="font-display text-sm font-bold text-neutral-950">
                      {msg.subject}
                    </h3>
                    <span
                      className={`text-xs font-medium ${
                        msg.isRead ? 'text-neutral-500' : 'text-[#7c3aed]'
                      }`}
                    >
                      · {msg.isRead ? 'Read' : 'Unread'}
                    </span>
                  </div>
                  <div className="text-xs text-neutral-600 mt-0.5 break-words">
                    {msg.name} ({msg.email}) ·{' '}
                    <span className="font-mono">
                      {new Date(msg.createdAt).toLocaleString()}
                    </span>
                  </div>
                </div>

                <div className="flex items-center gap-2 shrink-0">
                  <button
                    type="button"
                    onClick={() => toggleRead(msg)}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-neutral-200 bg-white text-xs font-medium text-neutral-700 hover:bg-neutral-50 cursor-pointer"
                  >
                    {msg.isRead ? (
                      <>
                        <Mail className="w-3.5 h-3.5" />
                        <span>Mark unread</span>
                      </>
                    ) : (
                      <>
                        <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600" />
                        <span>Mark read</span>
                      </>
                    )}
                  </button>
                  {confirmDeleteId === msg.id ? (
                    <div className="inline-flex items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() => handleDelete(msg.id)}
                        className="px-2.5 py-1.5 rounded-lg bg-red-600 text-white text-xs font-semibold hover:bg-red-700 cursor-pointer"
                      >
                        Confirm
                      </button>
                      <button
                        type="button"
                        onClick={() => setConfirmDeleteId(null)}
                        className="px-2.5 py-1.5 rounded-lg border border-neutral-200 bg-white text-xs font-medium text-neutral-700 hover:bg-neutral-50 cursor-pointer"
                      >
                        Cancel
                      </button>
                    </div>
                  ) : (
                    <button
                      type="button"
                      onClick={() => setConfirmDeleteId(msg.id)}
                      aria-label="Delete message"
                      className="p-2 rounded-lg text-neutral-400 hover:text-red-600 hover:bg-red-50 cursor-pointer"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  )}
                </div>
              </div>
              <p className="text-sm text-neutral-700 leading-relaxed whitespace-pre-wrap">
                {msg.message}
              </p>
            </div>
          ))
        )}
      </div>
    </div>
  );
}
