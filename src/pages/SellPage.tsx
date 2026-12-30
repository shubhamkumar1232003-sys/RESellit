import { useEffect, useState, type ChangeEvent } from 'react';
import { ArrowLeft, ArrowRight, Check, Trash2, Upload } from 'lucide-react';
import { apiRequest, formatCurrency, uploadImageFile } from '../lib/api';
import { useAuth } from '../lib/auth';
import { useRouter } from '../lib/router';
import type { Category, ContactPreference, Product, ProductCondition } from '../types';

const SAMPLE_PRESETS = [
  { label: 'Laptop photo', url: '/src/assets/images/product_laptop_ultrabook_1798218292350.jpg' },
  { label: 'Books photo', url: '/src/assets/images/product_engineering_books_1798218293506.jpg' },
  { label: 'Notes photo', url: '/src/assets/images/product_study_notes_1798218291671.jpg' },
  { label: 'Headphones photo', url: '/src/assets/images/product_wireless_headphones_1798218293613.jpg' },
  { label: 'Lamp photo', url: '/src/assets/images/product_desk_lamp_1798218292979.jpg' },
  { label: 'Sports photo', url: '/src/assets/images/product_sports_racket_1798218294091.jpg' },
];

export function SellPage() {
  const { user, authLoading } = useAuth();
  const { search, navigate } = useRouter();
  const editId = new URLSearchParams(search).get('edit');

  const [step, setStep] = useState(1);
  const [categories, setCategories] = useState<Category[]>([]);

  const [title, setTitle] = useState('');
  const [categorySlug, setCategorySlug] = useState('books');
  const [description, setDescription] = useState('');
  const [price, setPrice] = useState('');
  const [originalPrice, setOriginalPrice] = useState('');
  const [condition, setCondition] = useState<ProductCondition>('Like New');
  const [images, setImages] = useState<string[]>([]);
  const [college, setCollege] = useState(user?.college || '');
  const [location, setLocation] = useState('');
  const [contactPreference, setContactPreference] = useState<ContactPreference>('message');

  const [uploading, setUploading] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [unauthorizedEdit, setUnauthorizedEdit] = useState(false);

  useEffect(() => {
    void apiRequest<{ categories: Category[] }>('/api/categories')
      .then((res) => setCategories(res.categories))
      .catch(() => {});
  }, []);

  useEffect(() => {
    if (user && !college) {
      setCollege(user.college);
    }
  }, [user, college]);

  useEffect(() => {
    if (!editId) {
      setUnauthorizedEdit(false);
      return;
    }
    let active = true;
    void apiRequest<{ product: Product }>(`/api/products/${editId}`)
      .then(({ product }) => {
        if (!active) return;
        if (user && product.sellerId !== user.id && user.role !== 'admin') {
          setUnauthorizedEdit(true);
          setError('You can only edit your own listings.');
          return;
        }
        setUnauthorizedEdit(false);
        setTitle(product.title);
        setCategorySlug(product.categorySlug);
        setDescription(product.description);
        setPrice(String(product.price));
        setOriginalPrice(product.originalPrice ? String(product.originalPrice) : '');
        setCondition(product.condition);
        setImages(product.images);
        setCollege(product.college);
        setLocation(product.location);
        setContactPreference(product.contactPreference);
      })
      .catch((err) => {
        if (!active) return;
        setError(err instanceof Error ? err.message : 'Unable to load listing.');
      });
    return () => {
      active = false;
    };
  }, [editId, user]);

  if (authLoading) {
    return (
      <div className="max-w-3xl mx-auto px-4 py-16 space-y-6">
        <div className="h-8 w-56 rounded-lg bg-slate-200/80 dark:bg-slate-800/80 animate-pulse" />
        <div className="h-72 rounded-2xl glass-surface animate-pulse" />
      </div>
    );
  }

  if (!user) {
    return (
      <div className="max-w-xl mx-auto px-4 py-20 text-center space-y-5">
        <h1 className="font-display text-3xl font-bold text-slate-900 dark:text-white">Sign in to list an item</h1>
        <p className="text-sm text-slate-600 dark:text-slate-400">
          Create a student account or sign in to publish listings, upload images, and chat safely
          with buyers on your campus.
        </p>
        <button
          type="button"
          onClick={() => navigate(`/auth?next=${encodeURIComponent(editId ? `/sell?edit=${editId}` : '/sell')}`)}
          className="px-6 py-3 rounded-xl bg-[#0B3B8C] dark:bg-teal-500 text-white dark:text-slate-950 text-sm font-semibold hover:bg-[#0D9488] cursor-pointer"
        >
          Login / Sign Up
        </button>
      </div>
    );
  }

  if (unauthorizedEdit) {
    return (
      <div className="max-w-xl mx-auto px-4 py-20 text-center space-y-5">
        <h1 className="font-display text-3xl font-bold text-slate-900 dark:text-white">Cannot edit this listing</h1>
        <p className="text-sm text-slate-600 dark:text-slate-400">
          You can only edit listings that belong to your account.
        </p>
        <button
          type="button"
          onClick={() => navigate('/dashboard?tab=listings')}
          className="px-6 py-3 rounded-xl bg-[#0B3B8C] dark:bg-teal-500 text-white dark:text-slate-950 text-sm font-semibold hover:bg-[#0D9488] cursor-pointer"
        >
          Go to My Listings
        </button>
      </div>
    );
  }

  const handleFileUpload = async (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (images.length >= 6) {
      setError('You can attach up to 6 images per listing.');
      e.target.value = '';
      return;
    }
    setUploading(true);
    setError(null);
    try {
      const url = await uploadImageFile(file, '/api/uploads', 2 * 1024 * 1024);
      setImages((prev) => [...prev.slice(0, 5), url]);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Image upload failed.');
    } finally {
      setUploading(false);
      e.target.value = '';
    }
  };

  const validateStep = (s: number): boolean => {
    setError(null);
    if (s === 1) {
      if (title.trim().length < 4) {
        setError('Please enter a product title (at least 4 characters).');
        return false;
      }
      if (description.trim().length < 15) {
        setError('Please write a short description (at least 15 characters).');
        return false;
      }
    }
    if (s === 2) {
      const numPrice = Number(price);
      if (!Number.isFinite(numPrice) || numPrice <= 0) {
        setError('Please enter a valid selling price greater than 0.');
        return false;
      }
      if (originalPrice.trim() !== '') {
        const numOrig = Number(originalPrice);
        if (!Number.isFinite(numOrig) || numOrig <= 0) {
          setError('Original MRP must be a valid positive number.');
          return false;
        }
        if (numOrig < numPrice) {
          setError('Original MRP should be greater than or equal to the selling price.');
          return false;
        }
      }
    }
    if (s === 3) {
      if (images.length === 0) {
        setError('Please upload at least one product image.');
        return false;
      }
    }
    if (s === 4) {
      if (college.trim().length < 2 || location.trim().length < 2) {
        setError('Please provide your college and campus meetup location.');
        return false;
      }
    }
    return true;
  };

  const handlePublish = async () => {
    if (submitting || uploading) return;
    if (!validateStep(1) || !validateStep(2) || !validateStep(3) || !validateStep(4)) return;
    setSubmitting(true);
    setError(null);
    try {
      const payload = {
        title: title.trim(),
        categorySlug,
        description: description.trim(),
        price: Number(price),
        originalPrice: originalPrice ? Number(originalPrice) : null,
        condition,
        images,
        college: college.trim(),
        location: location.trim(),
        contactPreference,
      };
      const res = editId
        ? await apiRequest<{ product: Product }>(`/api/products/${editId}`, {
            method: 'PATCH',
            body: JSON.stringify(payload),
          })
        : await apiRequest<{ product: Product }>('/api/products', {
            method: 'POST',
            body: JSON.stringify(payload),
          });
      navigate(`/products/${res.product.id}`);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not publish listing.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="max-w-3xl mx-auto px-4 sm:px-6 lg:px-8 py-12 space-y-8">
      <div>
        <h1 className="font-display text-3xl font-bold text-slate-900 dark:text-white">
          {editId ? 'Edit Listing' : 'Sell an Item on RESellit'}
        </h1>
        <p className="text-sm text-slate-600 dark:text-slate-400 mt-2">
          Complete the four short steps below to publish directly to your campus marketplace.
        </p>
      </div>

      {/* Step Indicator */}
      <div className="grid grid-cols-4 gap-2">
        {[
          { n: 1, label: 'Details' },
          { n: 2, label: 'Pricing' },
          { n: 3, label: 'Photos' },
          { n: 4, label: 'Pickup' },
        ].map((item) => (
          <button
            key={item.n}
            type="button"
            aria-pressed={step === item.n}
            onClick={() => {
              if (item.n < step || validateStep(step)) setStep(item.n);
            }}
            className={`py-2 sm:py-2.5 px-1 sm:px-2 rounded-xl text-[11px] sm:text-xs font-medium transition-colors border cursor-pointer whitespace-nowrap truncate ${
              step === item.n
                ? 'bg-accent border-transparent font-semibold'
                : step > item.n
                  ? 'bg-slate-200/80 dark:bg-slate-800/80 text-slate-900 dark:text-white border-slate-300 dark:border-slate-700'
                  : 'bg-slate-100 dark:bg-[#0C1220] text-slate-500 border-slate-200 dark:border-slate-800'
            }`}
          >
            {item.n}. {item.label}
          </button>
        ))}
      </div>

      <div className="rounded-2xl glass-surface-elevated p-6 sm:p-8 space-y-6">
        {error && (
          <div className="rounded-xl border border-rose-500/40 bg-rose-500/10 p-3.5 text-sm text-rose-800 dark:text-rose-200">
            {error}
          </div>
        )}

        {step === 1 && (
          <div className="space-y-5">
            <div className="space-y-2">
              <label className="text-sm font-medium text-slate-700 dark:text-slate-200 block">Product Title</label>
              <input
                type="text"
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder="e.g., Casio fx-991EX Scientific Calculator"
                className="w-full rounded-xl bg-slate-100 dark:bg-[#0C1220] border border-slate-300 dark:border-slate-700 px-4 py-3 text-sm text-slate-900 dark:text-white focus:border-[#0D9488] focus:outline-none"
              />
            </div>

            <div className="space-y-2">
              <label className="text-sm font-medium text-slate-700 dark:text-slate-200 block">Category</label>
              <select
                value={categorySlug}
                onChange={(e) => setCategorySlug(e.target.value)}
                className="w-full rounded-xl bg-slate-100 dark:bg-[#0C1220] border border-slate-300 dark:border-slate-700 px-4 py-3 text-sm text-slate-900 dark:text-white focus:border-[#0D9488] focus:outline-none"
              >
                {categories.map((cat) => (
                  <option key={cat.id} value={cat.slug}>
                    {cat.name}
                  </option>
                ))}
              </select>
            </div>

            <div className="space-y-2">
              <label className="text-sm font-medium text-slate-700 dark:text-slate-200 block">Description</label>
              <textarea
                rows={5}
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                placeholder="Mention specs, usage history, accessories included, and why you're selling."
                className="w-full rounded-xl bg-slate-100 dark:bg-[#0C1220] border border-slate-300 dark:border-slate-700 px-4 py-3 text-sm text-slate-900 dark:text-white focus:border-[#0D9488] focus:outline-none"
              />
            </div>
          </div>
        )}

        {step === 2 && (
          <div className="space-y-5">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div className="space-y-2">
                <label className="text-sm font-medium text-slate-700 dark:text-slate-200 block">Selling Price (INR ₹)</label>
                <input
                  type="number"
                  min={1}
                  step="1"
                  value={price}
                  onChange={(e) => setPrice(e.target.value)}
                  placeholder="1499"
                  className="w-full rounded-xl bg-slate-100 dark:bg-[#0C1220] border border-slate-300 dark:border-slate-700 px-4 py-3 text-sm text-slate-900 dark:text-white tabular-nums focus:border-[#0D9488] focus:outline-none"
                />
              </div>
              <div className="space-y-2">
                <label className="text-sm font-medium text-slate-700 dark:text-slate-200 block">
                  Original MRP (optional, INR ₹)
                </label>
                <input
                  type="number"
                  min={1}
                  step="1"
                  value={originalPrice}
                  onChange={(e) => setOriginalPrice(e.target.value)}
                  placeholder="3200"
                  className="w-full rounded-xl bg-slate-100 dark:bg-[#0C1220] border border-slate-300 dark:border-slate-700 px-4 py-3 text-sm text-slate-900 dark:text-white tabular-nums focus:border-[#0D9488] focus:outline-none"
                />
              </div>
            </div>

            <div className="space-y-2.5">
              <label className="text-sm font-medium text-slate-700 dark:text-slate-200 block">Condition</label>
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                {(['New', 'Like New', 'Good', 'Fair'] as ProductCondition[]).map((c) => (
                  <button
                    key={c}
                    type="button"
                    aria-pressed={condition === c}
                    onClick={() => setCondition(c)}
                    className={`py-3 rounded-xl text-sm font-medium border transition-colors cursor-pointer ${
                      condition === c
                        ? 'bg-[#0B3B8C] dark:bg-teal-500 text-white dark:text-slate-950 border-[#0D9488] font-semibold'
                        : 'bg-slate-100 dark:bg-[#0C1220] text-slate-700 dark:text-slate-300 border-slate-300 dark:border-slate-700 hover:border-slate-500'
                    }`}
                  >
                    {c}
                  </button>
                ))}
              </div>
            </div>
          </div>
        )}

        {step === 3 && (
          <div className="space-y-5">
            <label className="flex flex-col items-center justify-center gap-2 rounded-2xl border border-dashed border-slate-400 dark:border-slate-600 bg-slate-100/70 dark:bg-[#0C1220]/70 p-8 text-center hover:border-[#0D9488] transition-colors cursor-pointer">
              <Upload className={`w-6 h-6 text-[#0B3B8C] dark:text-teal-300 ${uploading ? 'animate-bounce' : ''}`} />
              <span className="text-sm font-medium text-slate-900 dark:text-white">
                {uploading
                  ? `Uploading & optimizing photo... (${images.length}/6)`
                  : images.length >= 6
                    ? 'Maximum 6 photos added'
                    : `Click to upload product photo (${images.length}/6)`}
              </span>
              <span className="text-xs text-slate-600 dark:text-slate-400">
                JPEG, PNG, or WebP · Automatically compressed for fast upload
              </span>
              <input
                type="file"
                accept="image/jpeg,image/png,image/webp"
                disabled={uploading || images.length >= 6}
                onChange={handleFileUpload}
                className="sr-only"
              />
            </label>

            {images.length > 0 && (
              <div className="grid grid-cols-2 sm:grid-cols-3 gap-4">
                {images.map((url, idx) => (
                  <div
                    key={url + idx}
                    className="relative aspect-[4/3] rounded-xl overflow-hidden border border-slate-300/70 dark:border-slate-700/70"
                  >
                    <img src={url} alt="" referrerPolicy="no-referrer" className="w-full h-full object-cover" />
                    <button
                      type="button"
                      onClick={() => setImages((prev) => prev.filter((_, i) => i !== idx))}
                      aria-label="Remove image"
                      className="absolute top-2 right-2 p-1.5 rounded-lg bg-white/90 dark:bg-slate-900/90 text-rose-700 dark:text-rose-300 hover:text-slate-900 dark:hover:text-white cursor-pointer"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                ))}
              </div>
            )}

            <div className="pt-2 space-y-2">
              <p className="text-xs text-slate-600 dark:text-slate-400">Or attach a studio sample image for quick testing:</p>
              <div className="flex flex-wrap gap-2">
                {SAMPLE_PRESETS.map((preset) => (
                  <button
                    key={preset.url}
                    type="button"
                    onClick={() => {
                      if (!images.includes(preset.url) && images.length < 6) {
                        setImages((prev) => [...prev, preset.url]);
                      }
                    }}
                    className="px-3 py-1.5 rounded-lg text-xs bg-slate-200/80 dark:bg-slate-800/80 text-slate-700 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white cursor-pointer"
                  >
                    + {preset.label}
                  </button>
                ))}
              </div>
            </div>
          </div>
        )}

        {step === 4 && (
          <div className="space-y-5">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div className="space-y-2">
                <label className="text-sm font-medium text-slate-700 dark:text-slate-200 block">College / University</label>
                <input
                  type="text"
                  value={college}
                  onChange={(e) => setCollege(e.target.value)}
                  placeholder="e.g., IIT Delhi"
                  className="w-full rounded-xl bg-slate-100 dark:bg-[#0C1220] border border-slate-300 dark:border-slate-700 px-4 py-3 text-sm text-slate-900 dark:text-white focus:border-[#0D9488] focus:outline-none"
                />
              </div>
              <div className="space-y-2">
                <label className="text-sm font-medium text-slate-700 dark:text-slate-200 block">Campus Meetup Spot</label>
                <input
                  type="text"
                  value={location}
                  onChange={(e) => setLocation(e.target.value)}
                  placeholder="e.g., Central Library Steps"
                  className="w-full rounded-xl bg-slate-100 dark:bg-[#0C1220] border border-slate-300 dark:border-slate-700 px-4 py-3 text-sm text-slate-900 dark:text-white focus:border-[#0D9488] focus:outline-none"
                />
              </div>
            </div>

            <div className="space-y-2">
              <label className="text-sm font-medium text-slate-700 dark:text-slate-200 block">Contact Preference</label>
              <select
                value={contactPreference}
                onChange={(e) => setContactPreference(e.target.value as ContactPreference)}
                className="w-full rounded-xl bg-slate-100 dark:bg-[#0C1220] border border-slate-300 dark:border-slate-700 px-4 py-3 text-sm text-slate-900 dark:text-white focus:border-[#0D9488] focus:outline-none"
              >
                <option value="message">In-app messages only (recommended)</option>
                <option value="message_and_phone">Messages + show my profile phone</option>
                <option value="email">Messages + show my student email</option>
              </select>
            </div>

            {/* Summary Preview */}
            <div className="pt-4 border-t border-slate-200/80 dark:border-slate-800/80 flex items-center justify-between gap-4">
              <div>
                <p className="text-sm font-semibold text-slate-900 dark:text-white">{title || 'Untitled item'}</p>
                <p className="text-xs text-slate-600 dark:text-slate-400">
                  {condition} · {images.length} photo{images.length === 1 ? '' : 's'}
                </p>
              </div>
              <p className="font-mono text-xl font-bold text-accent tabular-nums">
                {price ? formatCurrency(Number(price)) : formatCurrency(0)}
              </p>
            </div>
          </div>
        )}

        {/* Navigation Buttons */}
        <div className="pt-4 border-t border-slate-200/80 dark:border-slate-800/80 flex items-center justify-between">
          <button
            type="button"
            disabled={step === 1}
            onClick={() => setStep((s) => Math.max(1, s - 1))}
            className="px-4 py-2.5 rounded-xl text-sm font-medium text-slate-700 dark:text-slate-300 hover:bg-slate-200/70 dark:hover:bg-slate-800/70 disabled:opacity-35 inline-flex items-center gap-2 cursor-pointer"
          >
            <ArrowLeft className="w-4 h-4" /> Back
          </button>

          {step < 4 ? (
            <button
              type="button"
              onClick={() => {
                if (validateStep(step)) setStep((s) => s + 1);
              }}
              className="px-6 py-2.5 rounded-xl text-sm font-semibold bg-[#0B3B8C] hover:bg-[#082F70] dark:bg-teal-500 dark:hover:bg-teal-400 text-white dark:text-slate-950 inline-flex items-center gap-2 cursor-pointer"
            >
              Next <ArrowRight className="w-4 h-4" />
            </button>
          ) : (
            <button
              type="button"
              disabled={submitting}
              onClick={handlePublish}
              className="px-6 py-2.5 rounded-xl text-sm font-semibold bg-[#0B3B8C] hover:bg-[#082F70] dark:bg-teal-500 dark:hover:bg-teal-400 text-white dark:text-slate-950 disabled:opacity-50 inline-flex items-center gap-2 cursor-pointer"
            >
              <Check className="w-4 h-4" />
              <span>{submitting ? 'Publishing...' : editId ? 'Save Changes' : 'Publish Listing'}</span>
            </button>
          )}
        </div>
      </div>
    </div>
  );
}
