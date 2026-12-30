import { useEffect, useState, type ChangeEvent } from 'react';
import { Save, Trash2, Upload } from 'lucide-react';
import { apiRequest, uploadImageFile } from '../../lib/api';
import type { Category } from '../../types';

interface Props {
  onNotify: (msg: string) => void;
  onError: (msg: string) => void;
}

const ICONS = ['BookOpen', 'Laptop', 'FileText', 'Headphones', 'Home', 'Trophy', 'Package'];

const EMPTY_CAT = {
  id: '',
  name: '',
  description: '',
  iconName: 'Package',
  imageUrl: '',
  sortOrder: 0,
  isActive: true,
};

export function AdminCategoriesPanel({ onNotify, onError }: Props) {
  const [categories, setCategories] = useState<Category[]>([]);
  const [draft, setDraft] = useState(EMPTY_CAT);
  const [saving, setSaving] = useState(false);

  const load = async () => {
    try {
      const res = await apiRequest<{ categories: Category[] }>('/api/admin/categories');
      setCategories(res.categories);
    } catch (err) {
      onError(err instanceof Error ? err.message : 'Could not load categories.');
    }
  };

  useEffect(() => {
    void load();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const handleUpload = async (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const url = await uploadImageFile(file, '/api/uploads', 2 * 1024 * 1024);
      setDraft((d) => ({ ...d, imageUrl: url }));
      onNotify('Category image uploaded.');
    } catch (err) {
      onError(err instanceof Error ? err.message : 'Upload failed.');
    } finally {
      e.target.value = '';
    }
  };

  const handleSave = async () => {
    if (!draft.name.trim()) {
      onError('Category name is required.');
      return;
    }
    setSaving(true);
    try {
      const payload = {
        name: draft.name.trim(),
        description: draft.description.trim(),
        iconName: draft.iconName,
        imageUrl: draft.imageUrl,
        sortOrder: Number(draft.sortOrder) || 0,
        isActive: draft.isActive,
      };
      if (draft.id) {
        await apiRequest(`/api/admin/categories/${draft.id}`, {
          method: 'PATCH',
          body: JSON.stringify(payload),
        });
        onNotify('Category updated.');
      } else {
        await apiRequest('/api/admin/categories', {
          method: 'POST',
          body: JSON.stringify(payload),
        });
        onNotify('Category created.');
      }
      setDraft(EMPTY_CAT);
      await load();
    } catch (err) {
      onError(err instanceof Error ? err.message : 'Failed to save category.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="space-y-6">
      <div className="rounded-2xl glass-surface p-6 space-y-4">
        <h2 className="font-display text-lg font-semibold text-slate-900 dark:text-white">
          {draft.id ? 'Edit Category' : 'Add New Category'}
        </h2>
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
          <input
            type="text"
            placeholder="Category Name"
            value={draft.name}
            onChange={(e) => setDraft((d) => ({ ...d, name: e.target.value }))}
            className="rounded-xl bg-slate-100 dark:bg-[#0C1220] border border-slate-300 dark:border-slate-700 px-3.5 py-2 text-sm text-slate-900 dark:text-white"
          />
          <input
            type="text"
            placeholder="Short description"
            value={draft.description}
            onChange={(e) => setDraft((d) => ({ ...d, description: e.target.value }))}
            className="rounded-xl bg-slate-100 dark:bg-[#0C1220] border border-slate-300 dark:border-slate-700 px-3.5 py-2 text-sm text-slate-900 dark:text-white"
          />
          <select
            value={draft.iconName}
            onChange={(e) => setDraft((d) => ({ ...d, iconName: e.target.value }))}
            className="rounded-xl bg-slate-100 dark:bg-[#0C1220] border border-slate-300 dark:border-slate-700 px-3.5 py-2 text-sm text-slate-900 dark:text-white"
          >
            {ICONS.map((icon) => (
              <option key={icon} value={icon}>
                Icon: {icon}
              </option>
            ))}
          </select>
          <input
            type="number"
            placeholder="Order"
            value={draft.sortOrder}
            onChange={(e) => setDraft((d) => ({ ...d, sortOrder: Number(e.target.value) }))}
            className="rounded-xl bg-slate-100 dark:bg-[#0C1220] border border-slate-300 dark:border-slate-700 px-3.5 py-2 text-sm text-slate-900 dark:text-white"
          />
        </div>
        <div className="flex flex-wrap items-center gap-4">
          <label className="px-3 py-2 rounded-lg text-xs bg-slate-200 dark:bg-slate-800 text-slate-200 hover:bg-slate-300 dark:hover:bg-slate-700 inline-flex items-center gap-1.5 cursor-pointer">
            <Upload className="w-3.5 h-3.5" /> {draft.imageUrl ? 'Replace Image' : 'Upload Cover'}
            <input
              type="file"
              accept="image/jpeg,image/png,image/webp"
              onChange={handleUpload}
              className="sr-only"
            />
          </label>
          <label className="flex items-center gap-2 text-xs text-slate-700 dark:text-slate-300 cursor-pointer">
            <input
              type="checkbox"
              checked={draft.isActive}
              onChange={(e) => setDraft((d) => ({ ...d, isActive: e.target.checked }))}
              className="accent-[#0D9488]"
            />
            Active
          </label>
          <button
            type="button"
            disabled={saving}
            onClick={handleSave}
            className="px-4 py-2 rounded-xl text-xs font-semibold bg-accent inline-flex items-center gap-1.5 cursor-pointer"
          >
            <Save className="w-3.5 h-3.5" /> {draft.id ? 'Update' : 'Create Category'}
          </button>
          {draft.id && (
            <button
              type="button"
              onClick={() => setDraft(EMPTY_CAT)}
              className="text-xs text-slate-600 dark:text-slate-400 cursor-pointer"
            >
              Cancel
            </button>
          )}
        </div>
      </div>

      <div className="rounded-2xl glass-surface overflow-x-auto">
        <table className="w-full text-sm text-left">
          <thead className="border-b border-slate-200 dark:border-slate-800 text-xs text-slate-600 dark:text-slate-400">
            <tr>
              <th className="px-5 py-3.5 font-medium">Category</th>
              <th className="px-5 py-3.5 font-medium">Order</th>
              <th className="px-5 py-3.5 font-medium">Products</th>
              <th className="px-5 py-3.5 font-medium">Status</th>
              <th className="px-5 py-3.5 font-medium text-right">Action</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-200/70 dark:divide-slate-800/70">
            {categories.map((cat) => (
              <tr key={cat.id}>
                <td className="px-5 py-3.5 text-slate-900 dark:text-white font-medium">
                  <div className="flex items-center gap-3">
                    {cat.imageUrl ? (
                      <img src={cat.imageUrl} alt="" className="w-9 h-9 rounded-lg object-cover" />
                    ) : null}
                    <div>
                      <p>{cat.name}</p>
                      <p className="text-xs text-slate-600 dark:text-slate-400">{cat.slug}</p>
                    </div>
                  </div>
                </td>
                <td className="px-5 py-3.5 font-mono text-slate-700 dark:text-slate-300 tabular-nums">{cat.sortOrder}</td>
                <td className="px-5 py-3.5 font-mono text-slate-700 dark:text-slate-300 tabular-nums">{cat.productCount}</td>
                <td className="px-5 py-3.5 text-xs text-slate-700 dark:text-slate-300">
                  {cat.isActive ? 'Active' : 'Hidden'}
                </td>
                <td className="px-5 py-3.5 text-right flex justify-end gap-2">
                  <button
                    type="button"
                    onClick={() =>
                      setDraft({
                        id: cat.id,
                        name: cat.name,
                        description: cat.description,
                        iconName: cat.iconName || 'Package',
                        imageUrl: cat.imageUrl || '',
                        sortOrder: cat.sortOrder,
                        isActive: cat.isActive,
                      })
                    }
                    className="px-3 py-1.5 rounded-lg text-xs border border-slate-300 dark:border-slate-700 text-slate-200 cursor-pointer"
                  >
                    Edit
                  </button>
                  <button
                    type="button"
                    onClick={async () => {
                      try {
                        await apiRequest(`/api/admin/categories/${cat.id}`, { method: 'DELETE' });
                        onNotify('Category deleted.');
                        await load();
                      } catch (err) {
                        onError(err instanceof Error ? err.message : 'Cannot delete category.');
                      }
                    }}
                    className="p-1.5 rounded-lg border border-rose-500/40 text-rose-700 dark:text-rose-300 cursor-pointer"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}
