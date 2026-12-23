import React, { useEffect, useState } from 'react';
import {
  ExternalLink,
  Eye,
  Image as ImageIcon,
  Loader2,
  Pencil,
  Plus,
  RotateCcw,
  Save,
  Trash2,
} from 'lucide-react';
import { RichContent } from '../../components/RichContent.tsx';
import { AdminModuleSkeleton } from '../../components/LoadingSkeleton.tsx';
import { useAuth } from '../../lib/authContext.tsx';
import { DEFAULT_ABOUT_US, normalizeAboutUs } from '../../lib/siteDefaults.ts';
import type { AboutUsConfig, SiteSettings } from '../../types/cms.ts';
import { MediaPickerModal } from './MediaModule.tsx';

export function AboutUsModule() {
  const { authFetch } = useAuth();
  const [about, setAbout] = useState<AboutUsConfig>(DEFAULT_ABOUT_US);
  const [previewMode, setPreviewMode] = useState(false);
  const [pickerTarget, setPickerTarget] = useState<'hero' | number | null>(null);
  const [loading, setLoading] = useState(true);
  const [loadFailed, setLoadFailed] = useState(false);
  const [saving, setSaving] = useState(false);
  const [status, setStatus] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    setLoading(true);
    setError(null);
    setLoadFailed(false);
    authFetch('/api/admin/site')
      .then(async (r) => {
        if (!r.ok) {
          const json = await r.json().catch(() => ({}));
          throw new Error(json.error || 'Failed to load About Us settings');
        }
        return r.json();
      })
      .then((data: SiteSettings) => {
        setAbout(normalizeAboutUs(data.aboutUsJson));
      })
      .catch((err) => {
        setLoadFailed(true);
        setError(err instanceof Error ? err.message : 'Failed to load About Us settings');
      })
      .finally(() => setLoading(false));
  }, [authFetch]);

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    setStatus(null);
    setError(null);

    try {
      const res = await authFetch('/api/admin/site/about', {
        method: 'PATCH',
        body: JSON.stringify(about),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || 'Failed to save About Us page');
      setAbout(normalizeAboutUs(json.aboutUsJson));
      setStatus('About Us page updated successfully.');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Save failed');
    } finally {
      setSaving(false);
    }
  };

  if (loading) {
    return <AdminModuleSkeleton variant="form" />;
  }

  if (loadFailed) {
    return (
      <div className="rounded-xl bg-red-50 border border-red-200 px-4 py-3 text-xs text-red-700">
        {error || 'Failed to load About Us settings.'}
      </div>
    );
  }

  return (
    <>
      <form onSubmit={handleSave} className="space-y-6">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <p className="text-sm text-neutral-600">
            Customize your studio About Us page at{' '}
            <span className="font-mono text-[#7c3aed]">/about</span>, including team profiles, story
            prose, principles, and live catalog sections.
          </p>

          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => setAbout(DEFAULT_ABOUT_US)}
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border border-neutral-200 bg-white text-xs font-semibold text-neutral-700 hover:bg-neutral-50 cursor-pointer"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              <span>Reset template</span>
            </button>
            <a
              href="/about"
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl border border-neutral-200 bg-white text-xs font-semibold text-neutral-800 hover:bg-neutral-50"
            >
              <span>Open page</span>
              <ExternalLink className="w-3.5 h-3.5" />
            </a>
          </div>
        </div>

        {/* Hero & Studio Header */}
        <div className="rounded-2xl border border-neutral-200 bg-white p-6 space-y-5">
          <div className="flex flex-wrap items-center justify-between gap-4">
            <label className="inline-flex items-center gap-2.5 cursor-pointer">
              <input
                type="checkbox"
                checked={about.enabled}
                onChange={(e) => setAbout({ ...about, enabled: e.target.checked })}
                className="w-4 h-4 accent-[#7c3aed]"
              />
              <span className="text-sm font-semibold text-neutral-900">
                Enable public About Us page &amp; navigation links
              </span>
            </label>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            <div>
              <label className="block text-xs font-semibold text-neutral-700 mb-1.5">
                Section Kicker
              </label>
              <input
                type="text"
                value={about.kicker}
                onChange={(e) => setAbout({ ...about, kicker: e.target.value })}
                className="w-full px-3.5 py-2 rounded-xl border border-neutral-200 text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-neutral-700 mb-1.5">
                Founded Label
              </label>
              <input
                type="text"
                value={about.foundedLabel}
                onChange={(e) => setAbout({ ...about, foundedLabel: e.target.value })}
                placeholder="Est. 2024"
                className="w-full px-3.5 py-2 rounded-xl border border-neutral-200 text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-neutral-700 mb-1.5">
                Studio Location Label
              </label>
              <input
                type="text"
                value={about.locationLabel}
                onChange={(e) => setAbout({ ...about, locationLabel: e.target.value })}
                placeholder="Remote-First Studio"
                className="w-full px-3.5 py-2 rounded-xl border border-neutral-200 text-sm"
              />
            </div>
          </div>

          <div>
            <label className="block text-xs font-semibold text-neutral-700 mb-1.5">
              Hero Headline
            </label>
            <input
              type="text"
              required
              value={about.title}
              onChange={(e) => setAbout({ ...about, title: e.target.value })}
              className="w-full px-3.5 py-2 rounded-xl border border-neutral-200 text-sm"
            />
          </div>

          <div>
            <label className="block text-xs font-semibold text-neutral-700 mb-1.5">
              Hero Subtitle
            </label>
            <textarea
              rows={2}
              value={about.subtitle}
              onChange={(e) => setAbout({ ...about, subtitle: e.target.value })}
              className="w-full px-3.5 py-2 rounded-xl border border-neutral-200 text-sm"
            />
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-semibold text-neutral-700 mb-1.5">
                Hero Studio Image URL
              </label>
              <div className="flex gap-2">
                <input
                  type="text"
                  value={about.heroImageUrl}
                  onChange={(e) => setAbout({ ...about, heroImageUrl: e.target.value })}
                  className="flex-1 min-w-0 px-3.5 py-2 rounded-xl border border-neutral-200 text-sm"
                />
                <button
                  type="button"
                  onClick={() => setPickerTarget('hero')}
                  className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border border-neutral-200 text-xs font-semibold text-neutral-700 hover:bg-neutral-50 cursor-pointer shrink-0"
                >
                  <ImageIcon className="w-3.5 h-3.5" />
                  <span>Media</span>
                </button>
              </div>
            </div>
            <div>
              <label className="block text-xs font-semibold text-neutral-700 mb-1.5">
                Hero Image Alt Text
              </label>
              <input
                type="text"
                value={about.heroImageAlt}
                onChange={(e) => setAbout({ ...about, heroImageAlt: e.target.value })}
                className="w-full px-3.5 py-2 rounded-xl border border-neutral-200 text-sm"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 pt-2 border-t border-neutral-100">
            <label className="inline-flex items-center gap-2 text-xs font-semibold text-neutral-800 cursor-pointer">
              <input
                type="checkbox"
                checked={about.showAppStats}
                onChange={(e) => setAbout({ ...about, showAppStats: e.target.checked })}
                className="w-4 h-4 accent-[#7c3aed]"
              />
              <span>Show live app stats strip</span>
            </label>
            <label className="inline-flex items-center gap-2 text-xs font-semibold text-neutral-800 cursor-pointer">
              <input
                type="checkbox"
                checked={about.showWorkflowSection}
                onChange={(e) => setAbout({ ...about, showWorkflowSection: e.target.checked })}
                className="w-4 h-4 accent-[#7c3aed]"
              />
              <span>Show product process section</span>
            </label>
            <label className="inline-flex items-center gap-2 text-xs font-semibold text-neutral-800 cursor-pointer">
              <input
                type="checkbox"
                checked={about.showServicesSection}
                onChange={(e) => setAbout({ ...about, showServicesSection: e.target.checked })}
                className="w-4 h-4 accent-[#7c3aed]"
              />
              <span>Show studio capabilities</span>
            </label>
          </div>
        </div>

        {/* Studio Story */}
        <div className="rounded-2xl border border-neutral-200 bg-white p-6 space-y-4">
          <div>
            <label className="block text-xs font-semibold text-neutral-700 mb-1.5">
              Story Section Heading
            </label>
            <input
              type="text"
              required
              value={about.storyHeading}
              onChange={(e) => setAbout({ ...about, storyHeading: e.target.value })}
              className="w-full px-3.5 py-2 rounded-xl border border-neutral-200 text-sm"
            />
          </div>

          <div>
            <div className="flex items-center justify-between mb-2">
              <label className="block text-xs font-semibold text-neutral-700">
                Studio Story (Markdown)
              </label>
              <div className="inline-flex rounded-lg border border-neutral-200 p-0.5 bg-neutral-50">
                <button
                  type="button"
                  onClick={() => setPreviewMode(false)}
                  className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-md text-xs font-semibold cursor-pointer ${
                    !previewMode ? 'bg-white text-neutral-950 shadow-xs' : 'text-neutral-600'
                  }`}
                >
                  <Pencil className="w-3 h-3" />
                  <span>Write</span>
                </button>
                <button
                  type="button"
                  onClick={() => setPreviewMode(true)}
                  className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-md text-xs font-semibold cursor-pointer ${
                    previewMode ? 'bg-white text-neutral-950 shadow-xs' : 'text-neutral-600'
                  }`}
                >
                  <Eye className="w-3 h-3" />
                  <span>Preview</span>
                </button>
              </div>
            </div>

            {previewMode ? (
              <div className="rounded-xl border border-neutral-200 bg-white p-6 min-h-[220px]">
                <RichContent content={about.storyContent} />
              </div>
            ) : (
              <textarea
                rows={9}
                required
                value={about.storyContent}
                onChange={(e) => setAbout({ ...about, storyContent: e.target.value })}
                className="w-full px-4 py-3 rounded-xl border border-neutral-200 text-sm font-mono leading-relaxed outline-none focus:border-[#7c3aed]"
              />
            )}
          </div>
        </div>

        {/* Core Principles */}
        <div className="rounded-2xl border border-neutral-200 bg-white p-6 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex-1 min-w-[240px]">
              <label className="block text-xs font-semibold text-neutral-700 mb-1.5">
                Principles Heading
              </label>
              <input
                type="text"
                value={about.principlesHeading}
                onChange={(e) => setAbout({ ...about, principlesHeading: e.target.value })}
                className="w-full px-3.5 py-2 rounded-xl border border-neutral-200 text-sm"
              />
            </div>
            <button
              type="button"
              onClick={() =>
                setAbout({
                  ...about,
                  principles: [
                    ...about.principles,
                    { title: 'New studio principle', description: '' },
                  ],
                })
              }
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border border-neutral-200 text-xs font-semibold hover:bg-neutral-50 cursor-pointer mt-5"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>Add principle</span>
            </button>
          </div>

          <div className="space-y-3">
            {about.principles.map((item, idx) => (
              <div
                key={idx}
                className="rounded-xl border border-neutral-200/80 bg-neutral-50/50 p-4 space-y-2.5"
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="font-mono text-xs font-semibold text-[#7c3aed]">
                    Principle #{idx + 1}
                  </span>
                  <button
                    type="button"
                    onClick={() =>
                      setAbout({
                        ...about,
                        principles: about.principles.filter((_, i) => i !== idx),
                      })
                    }
                    className="p-1.5 rounded-lg text-neutral-400 hover:text-red-600 hover:bg-red-50 cursor-pointer"
                    aria-label="Remove principle"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
                <input
                  type="text"
                  required
                  value={item.title}
                  onChange={(e) => {
                    const next = [...about.principles];
                    next[idx] = { ...next[idx], title: e.target.value };
                    setAbout({ ...about, principles: next });
                  }}
                  placeholder="Principle title"
                  className="w-full px-3.5 py-2 rounded-xl border border-neutral-200 bg-white text-sm"
                />
                <textarea
                  rows={2}
                  value={item.description}
                  onChange={(e) => {
                    const next = [...about.principles];
                    next[idx] = { ...next[idx], description: e.target.value };
                    setAbout({ ...about, principles: next });
                  }}
                  placeholder="Concise explanation"
                  className="w-full px-3.5 py-2 rounded-xl border border-neutral-200 bg-white text-sm"
                />
              </div>
            ))}
          </div>
        </div>

        {/* Team Members */}
        <div className="rounded-2xl border border-neutral-200 bg-white p-6 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h3 className="font-display text-sm font-bold text-neutral-950">Team Profiles</h3>
              <p className="text-xs text-neutral-500 mt-0.5">
                Introduce the designers, engineers, and product team behind your apps.
              </p>
            </div>
            <button
              type="button"
              onClick={() =>
                setAbout({
                  ...about,
                  teamMembers: [
                    ...about.teamMembers,
                    { name: '', role: '', bio: '', avatarUrl: '' },
                  ],
                })
              }
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border border-neutral-200 text-xs font-semibold hover:bg-neutral-50 cursor-pointer"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>Add team member</span>
            </button>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-semibold text-neutral-700 mb-1.5">
                Team Heading
              </label>
              <input
                type="text"
                value={about.teamHeading}
                onChange={(e) => setAbout({ ...about, teamHeading: e.target.value })}
                className="w-full px-3.5 py-2 rounded-xl border border-neutral-200 text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-neutral-700 mb-1.5">
                Team Subtitle
              </label>
              <input
                type="text"
                value={about.teamSubtitle}
                onChange={(e) => setAbout({ ...about, teamSubtitle: e.target.value })}
                className="w-full px-3.5 py-2 rounded-xl border border-neutral-200 text-sm"
              />
            </div>
          </div>

          <div className="space-y-3">
            {about.teamMembers.map((member, idx) => (
              <div
                key={idx}
                className="rounded-xl border border-neutral-200/80 bg-neutral-50/50 p-4 space-y-3"
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="font-mono text-xs font-semibold text-[#7c3aed]">
                    Member #{idx + 1}
                  </span>
                  <button
                    type="button"
                    onClick={() =>
                      setAbout({
                        ...about,
                        teamMembers: about.teamMembers.filter((_, i) => i !== idx),
                      })
                    }
                    className="p-1.5 rounded-lg text-neutral-400 hover:text-red-600 hover:bg-red-50 cursor-pointer"
                    aria-label="Remove team member"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
                  <input
                    type="text"
                    required
                    value={member.name}
                    onChange={(e) => {
                      const next = [...about.teamMembers];
                      next[idx] = { ...next[idx], name: e.target.value };
                      setAbout({ ...about, teamMembers: next });
                    }}
                    placeholder="Full name"
                    className="px-3.5 py-2 rounded-xl border border-neutral-200 bg-white text-sm"
                  />
                  <input
                    type="text"
                    value={member.role}
                    onChange={(e) => {
                      const next = [...about.teamMembers];
                      next[idx] = { ...next[idx], role: e.target.value };
                      setAbout({ ...about, teamMembers: next });
                    }}
                    placeholder="Role / Title"
                    className="px-3.5 py-2 rounded-xl border border-neutral-200 bg-white text-sm"
                  />
                  <div className="flex gap-2">
                    <input
                      type="text"
                      value={member.avatarUrl || ''}
                      onChange={(e) => {
                        const next = [...about.teamMembers];
                        next[idx] = { ...next[idx], avatarUrl: e.target.value };
                        setAbout({ ...about, teamMembers: next });
                      }}
                      placeholder="Photo URL"
                      className="flex-1 min-w-0 px-3.5 py-2 rounded-xl border border-neutral-200 bg-white text-sm"
                    />
                    <button
                      type="button"
                      onClick={() => setPickerTarget(idx)}
                      className="inline-flex items-center gap-1 px-2.5 py-2 rounded-xl border border-neutral-200 bg-white text-xs font-semibold text-neutral-700 hover:bg-neutral-50 cursor-pointer shrink-0"
                    >
                      <ImageIcon className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>
                <textarea
                  rows={2}
                  value={member.bio}
                  onChange={(e) => {
                    const next = [...about.teamMembers];
                    next[idx] = { ...next[idx], bio: e.target.value };
                    setAbout({ ...about, teamMembers: next });
                  }}
                  placeholder="Short role bio"
                  className="w-full px-3.5 py-2 rounded-xl border border-neutral-200 bg-white text-sm"
                />
              </div>
            ))}
          </div>
        </div>

        {/* Bottom CTA & SEO */}
        <div className="rounded-2xl border border-neutral-200 bg-white p-6 space-y-4">
          <h3 className="font-display text-sm font-bold text-neutral-950">Call to Action &amp; SEO</h3>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-semibold text-neutral-700 mb-1.5">
                CTA Heading
              </label>
              <input
                type="text"
                value={about.ctaHeading}
                onChange={(e) => setAbout({ ...about, ctaHeading: e.target.value })}
                className="w-full px-3.5 py-2 rounded-xl border border-neutral-200 text-sm"
              />
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-semibold text-neutral-700 mb-1.5">
                  CTA Button Label
                </label>
                <input
                  type="text"
                  value={about.ctaButtonLabel}
                  onChange={(e) => setAbout({ ...about, ctaButtonLabel: e.target.value })}
                  className="w-full px-3.5 py-2 rounded-xl border border-neutral-200 text-sm"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-neutral-700 mb-1.5">
                  CTA Link
                </label>
                <input
                  type="text"
                  value={about.ctaButtonHref}
                  onChange={(e) => setAbout({ ...about, ctaButtonHref: e.target.value })}
                  className="w-full px-3.5 py-2 rounded-xl border border-neutral-200 text-sm"
                />
              </div>
            </div>
          </div>

          <div>
            <label className="block text-xs font-semibold text-neutral-700 mb-1.5">
              CTA Description
            </label>
            <input
              type="text"
              value={about.ctaDescription}
              onChange={(e) => setAbout({ ...about, ctaDescription: e.target.value })}
              className="w-full px-3.5 py-2 rounded-xl border border-neutral-200 text-sm"
            />
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4 pt-2 border-t border-neutral-100">
            <div>
              <label className="block text-xs font-semibold text-neutral-700 mb-1.5">
                SEO Title
              </label>
              <input
                type="text"
                value={about.seoTitle}
                onChange={(e) => setAbout({ ...about, seoTitle: e.target.value })}
                className="w-full px-3.5 py-2 rounded-xl border border-neutral-200 text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-neutral-700 mb-1.5">
                SEO Description
              </label>
              <input
                type="text"
                value={about.seoDescription}
                onChange={(e) => setAbout({ ...about, seoDescription: e.target.value })}
                className="w-full px-3.5 py-2 rounded-xl border border-neutral-200 text-sm"
              />
            </div>
          </div>
        </div>

        {status && (
          <div className="rounded-xl bg-emerald-50 border border-emerald-200 px-4 py-2.5 text-xs text-emerald-700">
            {status}
          </div>
        )}
        {error && (
          <div className="rounded-xl bg-red-50 border border-red-200 px-4 py-2.5 text-xs text-red-700">
            {error}
          </div>
        )}

        <button
          type="submit"
          disabled={saving}
          className="inline-flex items-center gap-2 px-6 py-3 rounded-xl bg-neutral-950 text-white text-sm font-semibold hover:bg-neutral-800 cursor-pointer"
        >
          {saving ? <Loader2 className="w-4 h-4 animate-spin" /> : <Save className="w-4 h-4" />}
          <span>Save About Us Page</span>
        </button>
      </form>

      <MediaPickerModal
        open={pickerTarget !== null}
        onClose={() => setPickerTarget(null)}
        onSelect={(url, altText) => {
          if (pickerTarget === 'hero') {
            setAbout((prev) => ({
              ...prev,
              heroImageUrl: url,
              heroImageAlt: prev.heroImageAlt || altText || '',
            }));
          } else if (typeof pickerTarget === 'number') {
            setAbout((prev) => {
              const next = [...prev.teamMembers];
              if (next[pickerTarget]) {
                next[pickerTarget] = { ...next[pickerTarget], avatarUrl: url };
              }
              return { ...prev, teamMembers: next };
            });
          }
          setPickerTarget(null);
        }}
      />
    </>
  );
}
