import { useEffect, useState } from 'react';
import {
  ArrowLeft,
  Flag,
  Heart,
  MapPin,
  MessageSquare,
  Package,
  ShieldCheck,
  X,
} from 'lucide-react';
import { ProductCard } from '../components/ProductCard';
import { apiRequest, discountPercent, formatCurrency, formatRelativeTime } from '../lib/api';
import { useAuth } from '../lib/auth';
import { useRouter } from '../lib/router';
import type { Product } from '../types';

export function ProductDetailPage({ productId }: { productId: string }) {
  const { user } = useAuth();
  const { navigate } = useRouter();
  const [product, setProduct] = useState<Product | null>(null);
  const [similar, setSimilar] = useState<Product[]>([]);
  const [activeImage, setActiveImage] = useState(0);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [contactOpen, setContactOpen] = useState(false);
  const [initialMessage, setInitialMessage] = useState('');
  const [sendingMsg, setSendingMsg] = useState(false);
  const [contactError, setContactError] = useState<string | null>(null);

  const [reportOpen, setReportOpen] = useState(false);
  const [reportReason, setReportReason] = useState('Misleading description');
  const [reportDetails, setReportDetails] = useState('');
  const [reportFeedback, setReportFeedback] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    setLoading(true);
    setError(null);
    setActiveImage(0);
    void apiRequest<{ product: Product; similar: Product[] }>(`/api/products/${productId}`)
      .then((res) => {
        if (!active) return;
        setProduct(res.product);
        setSimilar(res.similar);
        setInitialMessage(`Hi ${res.product.seller.fullName}, is "${res.product.title}" still available?`);
      })
      .catch((err) => {
        if (!active) return;
        setError(err instanceof Error ? err.message : 'Product not found.');
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [productId]);

  const handleWishlist = async () => {
    if (!product) return;
    if (!user) {
      navigate(`/auth?next=${encodeURIComponent(`/products/${product.id}`)}`);
      return;
    }
    try {
      const res = await apiRequest<{ isFavorited: boolean }>('/api/favorites/toggle', {
        method: 'POST',
        body: JSON.stringify({ productId: product.id }),
      });
      setProduct({
        ...product,
        isFavorited: res.isFavorited,
        favoriteCount: Math.max(0, product.favoriteCount + (res.isFavorited ? 1 : -1)),
      });
    } catch {
      // No-op
    }
  };

  const handleSendMessage = async () => {
    if (!product || sendingMsg) return;
    if (!user) {
      navigate(`/auth?next=${encodeURIComponent(`/products/${product.id}`)}`);
      return;
    }
    const trimmed = initialMessage.trim();
    if (!trimmed) {
      setContactError('Please enter a short message before sending.');
      return;
    }
    setSendingMsg(true);
    setContactError(null);
    try {
      const res = await apiRequest<{ conversation: { id: string } }>('/api/conversations', {
        method: 'POST',
        body: JSON.stringify({
          productId: product.id,
          message: trimmed,
        }),
      });
      setContactOpen(false);
      setContactError(null);
      navigate(`/dashboard?tab=messages&conv=${res.conversation.id}`);
    } catch (err) {
      setContactError(err instanceof Error ? err.message : 'Could not start conversation. Please try again.');
    } finally {
      setSendingMsg(false);
    }
  };

  const handleSubmitReport = async () => {
    if (!product) return;
    if (!user) {
      navigate(`/auth?next=${encodeURIComponent(`/products/${product.id}`)}`);
      return;
    }
    try {
      await apiRequest('/api/reports', {
        method: 'POST',
        body: JSON.stringify({
          targetType: 'product',
          targetId: product.id,
          reason: reportReason,
          details: reportDetails,
        }),
      });
      setReportFeedback('Report submitted for moderation review. Thank you.');
      setReportDetails('');
      window.setTimeout(() => {
        setReportOpen(false);
        setReportFeedback(null);
      }, 1500);
    } catch (err) {
      setReportFeedback(err instanceof Error ? err.message : 'Could not submit report.');
    }
  };

  if (loading) {
    return (
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-12">
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-8">
          <div className="lg:col-span-7 h-[420px] rounded-2xl glass-surface animate-pulse" />
          <div className="lg:col-span-5 h-[420px] rounded-2xl glass-surface animate-pulse" />
        </div>
      </div>
    );
  }

  if (error || !product) {
    return (
      <div className="max-w-3xl mx-auto px-4 py-20 text-center space-y-4">
        <h1 className="font-display text-2xl font-bold text-slate-900 dark:text-white">Listing unavailable</h1>
        <p className="text-sm text-slate-600 dark:text-slate-400">{error || 'This product could not be found.'}</p>
        <button
          type="button"
          onClick={() => navigate('/explore')}
          className="px-5 py-2.5 rounded-xl bg-[#0B3B8C] dark:bg-teal-500 text-white dark:text-slate-950 text-sm font-semibold cursor-pointer"
        >
          Back to Marketplace
        </button>
      </div>
    );
  }

  const discount = discountPercent(product.price, product.originalPrice);
  const isOwner = user?.id === product.sellerId;

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-10 space-y-16">
      <div>
        <button
          type="button"
          onClick={() => navigate('/explore')}
          className="text-sm text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white inline-flex items-center gap-2 mb-6 cursor-pointer"
        >
          <ArrowLeft className="w-4 h-4" /> Back to Explore
        </button>

        <div className="grid grid-cols-1 lg:grid-cols-12 gap-10 items-start">
          {/* Gallery */}
          <div className="lg:col-span-7 space-y-4">
            <div className="aspect-[4/3] w-full rounded-2xl overflow-hidden bg-[#0D1322] border border-slate-200/80 dark:border-slate-800/80">
              {product.images[activeImage] ? (
                <img
                  src={product.images[activeImage]}
                  alt={product.title}
                  referrerPolicy="no-referrer"
                  className="w-full h-full object-cover"
                />
              ) : (
                <div className="w-full h-full flex items-center justify-center text-slate-500">
                  <Package className="w-12 h-12" />
                </div>
              )}
            </div>
            {product.images.length > 1 && (
              <div className="flex gap-3 overflow-x-auto pb-1">
                {product.images.map((img, i) => (
                  <button
                    key={img + i}
                    type="button"
                    aria-pressed={activeImage === i}
                    onClick={() => setActiveImage(i)}
                    className={`w-24 aspect-[4/3] rounded-xl overflow-hidden border transition-colors shrink-0 cursor-pointer ${
                      activeImage === i ? 'border-[#0D9488]' : 'border-slate-300/60 dark:border-slate-700/60 opacity-70 hover:opacity-100'
                    }`}
                  >
                    <img src={img} alt="" referrerPolicy="no-referrer" className="w-full h-full object-cover" />
                  </button>
                ))}
              </div>
            )}
          </div>

          {/* Contiguous Purchase / Inquiry Module */}
          <div className="lg:col-span-5 rounded-2xl glass-surface-elevated p-6 sm:p-7 space-y-6">
            <div className="flex flex-wrap items-center gap-2 text-xs text-slate-600 dark:text-slate-400">
              <span>{product.categoryName}</span>
              <span aria-hidden="true">·</span>
              <span>{product.condition}</span>
              <span aria-hidden="true">·</span>
              <span>Posted {formatRelativeTime(product.createdAt)}</span>
              {product.isDemo && (
                <>
                  <span aria-hidden="true">·</span>
                  <span className="text-indigo-700 dark:text-indigo-300">Demo Listing</span>
                </>
              )}
            </div>

            {product.status !== 'active' && (
              <div
                className={`rounded-xl border p-3.5 text-xs space-y-1 ${
                  product.status === 'rejected'
                    ? 'border-rose-500/40 bg-rose-500/10 text-rose-800 dark:text-rose-200'
                    : product.status === 'pending'
                      ? 'border-amber-400/40 bg-amber-400/10 text-amber-900 dark:text-amber-200'
                      : 'border-slate-600/60 bg-slate-200/70 dark:bg-slate-800/70 text-slate-700 dark:text-slate-300'
                }`}
              >
                <p className="font-semibold capitalize">
                  Status: {product.status === 'pending' ? 'Pending moderator approval' : product.status}
                </p>
                {product.status === 'rejected' && product.rejectionReason && (
                  <p>Reason: {product.rejectionReason}</p>
                )}
                {product.status === 'sold' && <p>This item has already been marked as sold.</p>}
                {product.status === 'archived' && <p>This listing is currently archived and hidden from search.</p>}
              </div>
            )}

            <h1 className="font-display text-2xl sm:text-3xl font-bold text-slate-900 dark:text-white leading-tight">
              {product.title}
            </h1>

            <div className="flex items-baseline gap-3">
              <span className="font-mono text-3xl font-bold text-accent tabular-nums">
                {formatCurrency(product.price, product.currency)}
              </span>
              {product.originalPrice && product.originalPrice > product.price && (
                <>
                  <span className="font-mono text-sm text-slate-500 line-through tabular-nums">
                    {formatCurrency(product.originalPrice, product.currency)}
                  </span>
                  <span className="text-sm text-slate-700 dark:text-slate-300 tabular-nums">Save {discount}%</span>
                </>
              )}
            </div>

            <div className="flex items-start gap-2.5 text-sm text-slate-700 dark:text-slate-300">
              <MapPin className="w-4 h-4 text-[#0B3B8C] dark:text-teal-300 mt-0.5 shrink-0" />
              <span>
                {product.location} · {product.college}
              </span>
            </div>

            <p className="text-sm text-slate-700 dark:text-slate-300 leading-relaxed whitespace-pre-line">
              {product.description}
            </p>

            {/* Primary Actions */}
            <div className="flex flex-col sm:flex-row gap-3 pt-2">
              {isOwner ? (
                <button
                  type="button"
                  onClick={() => navigate(`/sell?edit=${product.id}`)}
                  className="flex-1 px-5 py-3 rounded-xl text-sm font-semibold bg-[#0B3B8C] hover:bg-[#082F70] dark:bg-teal-500 dark:hover:bg-teal-400 text-white dark:text-slate-950 cursor-pointer"
                >
                  Edit Your Listing
                </button>
              ) : (
                <button
                  type="button"
                  onClick={() => {
                    if (!user) {
                      navigate(`/auth?next=${encodeURIComponent(`/products/${product.id}`)}`);
                      return;
                    }
                    setContactError(null);
                    setContactOpen(true);
                  }}
                  className="flex-1 px-5 py-3 rounded-xl text-sm font-semibold bg-[#0B3B8C] hover:bg-[#082F70] dark:bg-teal-500 dark:hover:bg-teal-400 text-white dark:text-slate-950 inline-flex items-center justify-center gap-2 cursor-pointer"
                >
                  <MessageSquare className="w-4 h-4" />
                  <span>Contact Seller</span>
                </button>
              )}

              <button
                type="button"
                aria-pressed={product.isFavorited}
                onClick={handleWishlist}
                className={`px-5 py-3 rounded-xl text-sm font-semibold border transition-colors inline-flex items-center justify-center gap-2 cursor-pointer ${
                  product.isFavorited
                    ? 'border-[#0D9488] text-[#0B3B8C] dark:text-teal-300 bg-teal-50 dark:bg-teal-950/60'
                    : 'border-slate-300 dark:border-slate-700 text-slate-800 dark:text-slate-200 hover:bg-slate-200/70 dark:hover:bg-slate-800/70'
                }`}
              >
                <Heart className="w-4 h-4" fill={product.isFavorited ? 'currentColor' : 'none'} />
                <span>{product.isFavorited ? 'Saved' : 'Save'}</span>
              </button>
            </div>

            {/* Seller Card */}
            <div className="pt-5 border-t border-slate-200/80 dark:border-slate-800/80 space-y-3">
              <div className="flex items-center justify-between gap-3">
                <div className="flex items-center gap-3 min-w-0">
                  {product.seller.avatarUrl ? (
                    <img
                      src={product.seller.avatarUrl}
                      alt={product.seller.fullName}
                      className="w-10 h-10 rounded-xl object-cover border border-slate-300 dark:border-slate-700 shrink-0"
                    />
                  ) : null}
                  <div className="min-w-0">
                    <p className="text-sm font-semibold text-slate-900 dark:text-white truncate">{product.seller.fullName}</p>
                    <p className="text-xs text-slate-600 dark:text-slate-400 truncate">
                      {product.seller.college}
                      {product.seller.emailVerified ? ' · Verified email' : ''}
                    </p>
                  </div>
                </div>
                {product.seller.emailVerified && <ShieldCheck className="w-5 h-5 text-accent shrink-0" />}
              </div>
              {product.seller.bio && (
                <p className="text-xs text-slate-600 dark:text-slate-400 leading-relaxed">{product.seller.bio}</p>
              )}
              {product.seller.phone && (
                <p className="text-xs text-slate-700 dark:text-slate-300 font-mono">Phone: {product.seller.phone}</p>
              )}
              {product.seller.email && (
                <p className="text-xs text-slate-700 dark:text-slate-300 font-mono">Email: {product.seller.email}</p>
              )}
              <p className="text-xs text-slate-500">
                Contact preference:{' '}
                {product.contactPreference === 'message'
                  ? 'In-app messaging only (contact info kept private)'
                  : product.contactPreference === 'message_and_phone'
                    ? 'In-app messaging or shared phone'
                    : 'In-app messaging or email'}
              </p>
            </div>

            <div className="pt-3 border-t border-slate-200/80 dark:border-slate-800/80 flex items-center justify-between text-xs text-slate-500">
              <span className="tabular-nums">{product.views} views · {product.favoriteCount} saves</span>
              {!isOwner && (
                <button
                  type="button"
                  onClick={() => setReportOpen(true)}
                  className="hover:text-rose-300 inline-flex items-center gap-1 cursor-pointer"
                >
                  <Flag className="w-3.5 h-3.5" /> Report listing
                </button>
              )}
            </div>
          </div>
        </div>
      </div>

      {/* Similar Products */}
      {similar.length > 0 && (
        <section className="space-y-6 pt-8 border-t border-slate-200/80 dark:border-slate-800/80">
          <h2 className="font-display text-2xl font-bold text-slate-900 dark:text-white">Similar Listings</h2>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-6">
            {similar.map((item) => (
              <ProductCard key={item.id} product={item} />
            ))}
          </div>
        </section>
      )}

      {/* Contact Seller Modal */}
      {contactOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4">
          <div className="w-full max-w-md rounded-2xl glass-surface-elevated p-6 space-y-4">
            <div className="flex items-center justify-between">
              <h3 className="font-display text-lg font-semibold text-slate-900 dark:text-white">Message Seller</h3>
              <button
                type="button"
                onClick={() => {
                  setContactOpen(false);
                  setContactError(null);
                }}
                className="p-1 text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <p className="text-xs text-slate-600 dark:text-slate-400">
              Starting conversation with {product.seller.fullName} regarding &ldquo;{product.title}&rdquo;.
            </p>
            {product.status === 'sold' && (
              <div className="rounded-xl border border-amber-400/40 bg-amber-400/10 p-3 text-xs text-amber-900 dark:text-amber-200">
                Heads up: this item is already marked as <strong>sold</strong>. You can still message the seller if you have a question.
              </div>
            )}
            {contactError && (
              <div className="rounded-xl border border-rose-500/40 bg-rose-500/10 p-3 text-xs text-rose-800 dark:text-rose-200">
                {contactError}
              </div>
            )}
            <textarea
              rows={4}
              value={initialMessage}
              onChange={(e) => {
                setInitialMessage(e.target.value);
                if (contactError) setContactError(null);
              }}
              placeholder="Write your message to the seller..."
              className="w-full rounded-xl bg-slate-100 dark:bg-[#0C1220] border border-slate-300 dark:border-slate-700 p-3 text-sm text-slate-900 dark:text-white focus:border-[#0D9488] focus:outline-none"
            />
            <div className="flex justify-end gap-3">
              <button
                type="button"
                onClick={() => {
                  setContactOpen(false);
                  setContactError(null);
                }}
                className="px-4 py-2 rounded-lg text-xs font-medium text-slate-700 dark:text-slate-300 hover:bg-slate-200 dark:hover:bg-slate-800 cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={sendingMsg || !initialMessage.trim()}
                onClick={handleSendMessage}
                className="px-4 py-2 rounded-lg text-xs font-semibold bg-[#0B3B8C] hover:bg-[#082F70] dark:bg-teal-500 dark:hover:bg-teal-400 text-white dark:text-slate-950 disabled:opacity-50 cursor-pointer"
              >
                {sendingMsg ? 'Sending...' : 'Send Message'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Report Modal */}
      {reportOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4">
          <div className="w-full max-w-md rounded-2xl glass-surface-elevated p-6 space-y-4">
            <div className="flex items-center justify-between">
              <h3 className="font-display text-lg font-semibold text-slate-900 dark:text-white">Report Listing</h3>
              <button
                type="button"
                onClick={() => setReportOpen(false)}
                className="p-1 text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <div className="space-y-2">
              <label className="text-xs text-slate-700 dark:text-slate-300 block">Reason</label>
              <select
                value={reportReason}
                onChange={(e) => setReportReason(e.target.value)}
                className="w-full rounded-xl bg-slate-100 dark:bg-[#0C1220] border border-slate-300 dark:border-slate-700 p-3 text-sm text-slate-900 dark:text-white"
              >
                <option>Misleading description</option>
                <option>Suspected scam or fraud</option>
                <option>Prohibited campus item</option>
                <option>Duplicate or spam listing</option>
                <option>Inappropriate content</option>
              </select>
            </div>
            <div className="space-y-2">
              <label className="text-xs text-slate-700 dark:text-slate-300 block">Details (optional)</label>
              <textarea
                rows={3}
                value={reportDetails}
                onChange={(e) => setReportDetails(e.target.value)}
                placeholder="Share any context to help moderators review quickly."
                className="w-full rounded-xl bg-slate-100 dark:bg-[#0C1220] border border-slate-300 dark:border-slate-700 p-3 text-sm text-slate-900 dark:text-white focus:border-[#0D9488] focus:outline-none"
              />
            </div>
            {reportFeedback && <p className="text-xs text-[#0B3B8C] dark:text-teal-300">{reportFeedback}</p>}
            <div className="flex justify-end gap-3">
              <button
                type="button"
                onClick={() => setReportOpen(false)}
                className="px-4 py-2 rounded-lg text-xs font-medium text-slate-700 dark:text-slate-300 hover:bg-slate-200 dark:hover:bg-slate-800 cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={handleSubmitReport}
                className="px-4 py-2 rounded-lg text-xs font-semibold bg-rose-500 text-white hover:bg-rose-400 cursor-pointer"
              >
                Submit Report
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
