import { useEffect, useState, type ChangeEvent } from 'react';
import { Eye, EyeOff, Plus, Save, Trash2, Upload, User as UserIcon } from 'lucide-react';
import { apiRequest, uploadImageFile } from '../../lib/api';
import { useSiteConfig } from '../../lib/siteConfig';
import type { DeveloperProfile } from '../../types';

interface Props {
  onNotify: (msg: string) => void;
  onError: (msg: string) => void;
}

const EMPTY_DRAFT = {
  id: '',
  fullName: '',
  designation: 'Full-Stack Developer & Creator',
  photoUrl: '',
  shortIntro: '',
  biography: '',
  skillsCsv: '',
  projects: [] as Array<{ title: string; description: string; url: string }>,
  githubUrl: '',
  linkedinUrl: '',
  portfolioUrl: '',
  email: '',
  isVisible: true,
  sortOrder: 0,
};

export function AdminDevelopersPanel({ onNotify, onError }: Props) {
  const { refreshConfig } = useSiteConfig();
  const [developers, setDevelopers] = useState<DeveloperProfile[]>([]);
  const [draft, setDraft] = useState(EMPTY_DRAFT);
  const [uploading, setUploading] = useState(false);
  const [saving, setSaving] = useState(false);

  const load = async () => {
    try {
      const res = await apiRequest<{ developers: DeveloperProfile[] }>('/api/admin/developers');
      setDevelopers(res.developers);
    } catch (err) {
      onError(err instanceof Error ? err.message : 'Could not load developer profiles.');
    }
  };

  useEffect(() => {
    void load();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const handlePhotoUpload = async (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setUploading(true);
    try {
      const url = await uploadImageFile(file, '/api/uploads', 2 * 1024 * 1024);
      setDraft((d) => ({ ...d, photoUrl: url }));
      onNotify('Developer photo uploaded.');
    } catch (err) {
      onError(err instanceof Error ? err.message : 'Photo upload failed.');
    } finally {
      setUploading(false);
      e.target.value = '';
    }
  };

  const handleSave = async () => {
    if (draft.fullName.trim().length < 2) {
      onError('Full name is required.');
      return;
    }
    setSaving(true);
    try {
      const payload = {
        fullName: draft.fullName.trim(),
        designation: draft.designation.trim(),
        photoUrl: draft.photoUrl,
        shortIntro: draft.shortIntro.trim(),
        biography: draft.biography.trim(),
        skills: draft.skillsCsv
          .split(',')
          .map((s) => s.trim())
          .filter(Boolean),
        projects: draft.projects.filter((p) => p.title.trim().length > 0),
        githubUrl: draft.githubUrl.trim(),
        linkedinUrl: draft.linkedinUrl.trim(),
        portfolioUrl: draft.portfolioUrl.trim(),
        email: draft.email.trim(),
        isVisible: draft.isVisible,
        sortOrder: Number(draft.sortOrder) || 0,
      };
      if (draft.id) {
        await apiRequest(`/api/admin/developers/${draft.id}`, {
          method: 'PATCH',
          body: JSON.stringify(payload),
        });
        onNotify('Developer profile updated.');
      } else {
        await apiRequest('/api/admin/developers', {
          method: 'POST',
          body: JSON.stringify(payload),
        });
        onNotify('Developer profile added.');
      }
      setDraft(EMPTY_DRAFT);
      await load();
      await refreshConfig();
    } catch (err) {
      onError(err instanceof Error ? err.message : 'Failed to save developer profile.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="space-y-6">
      <div className="rounded-2xl glass-surface p-6 space-y-5">
        <div>
          <h2 className="font-display text-lg font-semibold text-slate-900 dark:text-white">
            {draft.id ? 'Edit Developer Profile' : 'Add Developer Profile'}
          </h2>
          <p className="text-xs text-slate-600 dark:text-slate-400 mt-1">
            Upload your own photo and details. Profiles stay completely empty until you add one
            yourself.
          </p>
        </div>

        <div className="flex items-center gap-4">
          <div className="w-20 h-20 rounded-2xl overflow-hidden bg-slate-200 dark:bg-slate-800 border border-slate-300 dark:border-slate-700 flex items-center justify-center shrink-0">
            {draft.photoUrl ? (
              <img src={draft.photoUrl} alt="Developer preview" className="w-full h-full object-cover" />
            ) : (
              <UserIcon className="w-7 h-7 text-slate-500" />
            )}
          </div>
          <div className="space-y-1.5">
            <div className="flex gap-2">
              <label className="px-3.5 py-2 rounded-lg text-xs font-medium bg-slate-200 dark:bg-slate-800 hover:bg-slate-300 dark:hover:bg-slate-700 text-slate-800 dark:text-slate-200 inline-flex items-center gap-1.5 cursor-pointer">
                <Upload className="w-3.5 h-3.5" />
                <span>{uploading ? 'Uploading...' : draft.photoUrl ? 'Replace Photo' : 'Upload Photo'}</span>
                <input
                  type="file"
                  accept="image/jpeg,image/png,image/webp"
                  disabled={uploading}
                  onChange={handlePhotoUpload}
                  className="sr-only"
                />
              </label>
              {draft.photoUrl && (
                <button
                  type="button"
                  onClick={() => setDraft((d) => ({ ...d, photoUrl: '' }))}
                  className="px-3 py-2 rounded-lg text-xs text-rose-700 dark:text-rose-300 border border-rose-500/35 cursor-pointer"
                >
                  Remove
                </button>
              )}
            </div>
            <p className="text-[11px] text-slate-500">JPEG, PNG, or WebP · Max 2 MB</p>
          </div>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <input
            type="text"
            placeholder="Full Name"
            value={draft.fullName}
            onChange={(e) => setDraft((d) => ({ ...d, fullName: e.target.value }))}
            className="rounded-xl bg-slate-100 dark:bg-[#0C1220] border border-slate-300 dark:border-slate-700 px-3.5 py-2.5 text-sm text-slate-900 dark:text-white"
          />
          <input
            type="text"
            placeholder="Role / Designation"
            value={draft.designation}
            onChange={(e) => setDraft((d) => ({ ...d, designation: e.target.value }))}
            className="rounded-xl bg-slate-100 dark:bg-[#0C1220] border border-slate-300 dark:border-slate-700 px-3.5 py-2.5 text-sm text-slate-900 dark:text-white"
          />
          <input
            type="text"
            placeholder="Short introduction (one line)"
            value={draft.shortIntro}
            onChange={(e) => setDraft((d) => ({ ...d, shortIntro: e.target.value }))}
            className="rounded-xl bg-slate-100 dark:bg-[#0C1220] border border-slate-300 dark:border-slate-700 px-3.5 py-2.5 text-sm text-slate-900 dark:text-white md:col-span-2"
          />
          <textarea
            rows={3}
            placeholder="Full biography"
            value={draft.biography}
            onChange={(e) => setDraft((d) => ({ ...d, biography: e.target.value }))}
            className="rounded-xl bg-slate-100 dark:bg-[#0C1220] border border-slate-300 dark:border-slate-700 px-3.5 py-2.5 text-sm text-slate-900 dark:text-white md:col-span-2"
          />
          <input
            type="text"
            placeholder="Skills (comma-separated, e.g. React, TypeScript, Node.js)"
            value={draft.skillsCsv}
            onChange={(e) => setDraft((d) => ({ ...d, skillsCsv: e.target.value }))}
            className="rounded-xl bg-slate-100 dark:bg-[#0C1220] border border-slate-300 dark:border-slate-700 px-3.5 py-2.5 text-sm text-slate-900 dark:text-white md:col-span-2"
          />
          <input
            type="url"
            placeholder="GitHub URL"
            value={draft.githubUrl}
            onChange={(e) => setDraft((d) => ({ ...d, githubUrl: e.target.value }))}
            className="rounded-xl bg-slate-100 dark:bg-[#0C1220] border border-slate-300 dark:border-slate-700 px-3.5 py-2 text-sm text-slate-900 dark:text-white"
          />
          <input
            type="url"
            placeholder="LinkedIn URL"
            value={draft.linkedinUrl}
            onChange={(e) => setDraft((d) => ({ ...d, linkedinUrl: e.target.value }))}
            className="rounded-xl bg-slate-100 dark:bg-[#0C1220] border border-slate-300 dark:border-slate-700 px-3.5 py-2 text-sm text-slate-900 dark:text-white"
          />
          <input
            type="url"
            placeholder="Portfolio URL"
            value={draft.portfolioUrl}
            onChange={(e) => setDraft((d) => ({ ...d, portfolioUrl: e.target.value }))}
            className="rounded-xl bg-slate-100 dark:bg-[#0C1220] border border-slate-300 dark:border-slate-700 px-3.5 py-2 text-sm text-slate-900 dark:text-white"
          />
          <input
            type="email"
            placeholder="Public Contact Email"
            value={draft.email}
            onChange={(e) => setDraft((d) => ({ ...d, email: e.target.value }))}
            className="rounded-xl bg-slate-100 dark:bg-[#0C1220] border border-slate-300 dark:border-slate-700 px-3.5 py-2 text-sm text-slate-900 dark:text-white"
          />
        </div>

        <div className="space-y-2 pt-2 border-t border-slate-200/70 dark:border-slate-800/70">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold text-slate-700 dark:text-slate-300">Featured Projects</span>
            <button
              type="button"
              onClick={() =>
                setDraft((d) => ({
                  ...d,
                  projects: [...d.projects, { title: '', description: '', url: '' }],
                }))
              }
              className="text-xs text-accent inline-flex items-center gap-1 cursor-pointer"
            >
              <Plus className="w-3.5 h-3.5" /> Add Project
            </button>
          </div>
          {draft.projects.map((proj, idx) => (
            <div key={idx} className="grid grid-cols-1 sm:grid-cols-12 gap-2">
              <input
                type="text"
                placeholder="Project title"
                value={proj.title}
                onChange={(e) => {
                  const next = [...draft.projects];
                  next[idx] = { ...next[idx], title: e.target.value };
                  setDraft((d) => ({ ...d, projects: next }));
                }}
                className="sm:col-span-3 rounded-lg bg-slate-100 dark:bg-[#0C1220] border border-slate-300 dark:border-slate-700 px-3 py-2 text-xs text-slate-900 dark:text-white"
              />
              <input
                type="text"
                placeholder="Short description"
                value={proj.description}
                onChange={(e) => {
                  const next = [...draft.projects];
                  next[idx] = { ...next[idx], description: e.target.value };
                  setDraft((d) => ({ ...d, projects: next }));
                }}
                className="sm:col-span-4 rounded-lg bg-slate-100 dark:bg-[#0C1220] border border-slate-300 dark:border-slate-700 px-3 py-2 text-xs text-slate-900 dark:text-white"
              />
              <input
                type="url"
                placeholder="https://..."
                value={proj.url}
                onChange={(e) => {
                  const next = [...draft.projects];
                  next[idx] = { ...next[idx], url: e.target.value };
                  setDraft((d) => ({ ...d, projects: next }));
                }}
                className="sm:col-span-4 rounded-lg bg-slate-100 dark:bg-[#0C1220] border border-slate-300 dark:border-slate-700 px-3 py-2 text-xs text-slate-900 dark:text-white"
              />
              <button
                type="button"
                onClick={() =>
                  setDraft((d) => ({
                    ...d,
                    projects: d.projects.filter((_, i) => i !== idx),
                  }))
                }
                className="sm:col-span-1 p-2 text-rose-700 dark:text-rose-300 hover:bg-rose-500/15 rounded-lg cursor-pointer justify-self-end"
              >
                <Trash2 className="w-3.5 h-3.5" />
              </button>
            </div>
          ))}
        </div>

        <div className="flex flex-wrap items-center gap-4">
          <label className="flex items-center gap-2 text-xs text-slate-700 dark:text-slate-300 cursor-pointer">
            <input
              type="checkbox"
              checked={draft.isVisible}
              onChange={(e) => setDraft((d) => ({ ...d, isVisible: e.target.checked }))}
              className="accent-[#B8FF2C]"
            />
            Visible on Homepage &amp; About page
          </label>
          <button
            type="button"
            disabled={saving}
            onClick={handleSave}
            className="px-5 py-2.5 rounded-xl text-xs font-semibold bg-accent inline-flex items-center gap-2 disabled:opacity-50 cursor-pointer"
          >
            <Save className="w-4 h-4" /> {draft.id ? 'Update Profile' : 'Save Developer Profile'}
          </button>
          {draft.id && (
            <button
              type="button"
              onClick={() => setDraft(EMPTY_DRAFT)}
              className="text-xs text-slate-600 dark:text-slate-400 cursor-pointer"
            >
              Cancel Edit
            </button>
          )}
        </div>
      </div>

      <div className="space-y-3">
        {developers.length === 0 ? (
          <div className="rounded-2xl glass-surface p-8 text-center text-sm text-slate-600 dark:text-slate-400">
            No developer profiles added yet. The Meet the Developer section stays hidden until you
            add a visible profile above.
          </div>
        ) : (
          developers.map((dev) => (
            <div
              key={dev.id}
              className="rounded-2xl glass-surface p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-4"
            >
              <div className="flex items-center gap-3 min-w-0">
                <div className="w-14 h-14 rounded-xl overflow-hidden bg-slate-200 dark:bg-slate-800 border border-slate-300 dark:border-slate-700 flex items-center justify-center shrink-0">
                  {dev.photoUrl ? (
                    <img src={dev.photoUrl} alt={dev.fullName} className="w-full h-full object-cover" />
                  ) : (
                    <UserIcon className="w-5 h-5 text-slate-500" />
                  )}
                </div>
                <div className="min-w-0">
                  <p className="text-sm font-semibold text-slate-900 dark:text-white truncate">{dev.fullName}</p>
                  <p className="text-xs text-slate-600 dark:text-slate-400 truncate">
                    {dev.designation} · {dev.isVisible ? 'Visible' : 'Hidden'}
                  </p>
                </div>
              </div>
              <div className="flex items-center gap-2 shrink-0">
                <button
                  type="button"
                  onClick={async () => {
                    await apiRequest(`/api/admin/developers/${dev.id}`, {
                      method: 'PATCH',
                      body: JSON.stringify({ isVisible: !dev.isVisible }),
                    });
                    await load();
                    await refreshConfig();
                  }}
                  title={dev.isVisible ? 'Hide profile' : 'Show profile'}
                  className="p-2 rounded-lg border border-slate-300 dark:border-slate-700 text-slate-700 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white cursor-pointer"
                >
                  {dev.isVisible ? <Eye className="w-4 h-4" /> : <EyeOff className="w-4 h-4" />}
                </button>
                <button
                  type="button"
                  onClick={() =>
                    setDraft({
                      id: dev.id,
                      fullName: dev.fullName,
                      designation: dev.designation,
                      photoUrl: dev.photoUrl,
                      shortIntro: dev.shortIntro,
                      biography: dev.biography,
                      skillsCsv: dev.skills.join(', '),
                      projects: dev.projects,
                      githubUrl: dev.githubUrl,
                      linkedinUrl: dev.linkedinUrl,
                      portfolioUrl: dev.portfolioUrl,
                      email: dev.email,
                      isVisible: dev.isVisible,
                      sortOrder: dev.sortOrder,
                    })
                  }
                  className="px-3 py-1.5 rounded-lg text-xs border border-slate-300 dark:border-slate-700 text-slate-800 dark:text-slate-200 cursor-pointer"
                >
                  Edit
                </button>
                <button
                  type="button"
                  onClick={async () => {
                    await apiRequest(`/api/admin/developers/${dev.id}`, { method: 'DELETE' });
                    await load();
                    await refreshConfig();
                    onNotify('Developer profile deleted.');
                  }}
                  className="p-2 rounded-lg border border-rose-500/40 text-rose-700 dark:text-rose-300 cursor-pointer"
                >
                  <Trash2 className="w-4 h-4" />
                </button>
              </div>
            </div>
          ))
        )}
      </div>
    </div>
  );
}
