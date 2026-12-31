import { useEffect, useState, type MouseEvent } from 'react';
import { motion } from 'framer-motion';
import { Heart, MapPin, Package } from 'lucide-react';
import { apiRequest, discountPercent, formatCurrency } from '../lib/api';
import { useAuth } from '../lib/auth';
import { useRouter } from '../lib/router';
import type { Product } from '../types';

interface ProductCardProps {
  product: Product;
  featuredLabel?: boolean;
  onWishlistChange?: (productId: string, isFavorited: boolean) => void;
}

export function ProductCard({ product, featuredLabel = false, onWishlistChange }: ProductCardProps) {
  const { user } = useAuth();
  const { navigate } = useRouter();
  const [imgFailed, setImgFailed] = useState(false);
  const [favorited, setFavorited] = useState(product.isFavorited);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    setFavorited(product.isFavorited);
  }, [product.isFavorited]);

  const discount = discountPercent(product.price, product.originalPrice);
  const hasRealDiscount = Boolean(product.originalPrice && product.originalPrice > product.price && discount > 0);
  const showFeatured = featuredLabel || product.isTrending;

  const handleToggleWishlist = async (e: MouseEvent) => {
    e.stopPropagation();
    if (!user) {
      navigate('/auth?next=' + encodeURIComponent(window.location.pathname + window.location.search));
      return;
    }
    if (busy) return;
    setBusy(true);
    const optimistic = !favorited;
    setFavorited(optimistic);
    try {
      const res = await apiRequest<{ isFavorited: boolean }>('/api/favorites/toggle', {
        method: 'POST',
        body: JSON.stringify({ productId: product.id }),
      });
      setFavorited(res.isFavorited);
      onWishlistChange?.(product.id, res.isFavorited);
    } catch {
      setFavorited(!optimistic);
    } finally {
      setBusy(false);
    }
  };

  return (
    <motion.article
      whileHover={{ y: -4, scale: 1.018 }}
      whileTap={{ y: -2, scale: 1.028 }}
      transition={{ type: 'spring', stiffness: 520, damping: 28, mass: 0.6 }}
      onClick={() => navigate(`/products/${product.id}`)}
      className="group flex flex-col rounded-2xl glass-card-product overflow-hidden cursor-pointer transition-[border-color,box-shadow] duration-150"
    >
      {/* 4:3 Image Frame */}
      <div className="relative aspect-[4/3] w-full bg-slate-100/90 dark:bg-slate-800/80 overflow-hidden">
        {!imgFailed && product.images[0] ? (
          <img
            src={product.images[0]}
            alt={product.title}
            loading="lazy"
            referrerPolicy="no-referrer"
            onError={() => setImgFailed(true)}
            className="w-full h-full object-cover transition-transform duration-300 group-hover:scale-[1.04]"
          />
        ) : (
          <div className="w-full h-full flex flex-col items-center justify-center bg-gradient-to-br from-slate-100 to-slate-200 dark:from-slate-800 dark:to-slate-900 text-slate-400 p-4 text-center">
            <Package className="w-8 h-8 mb-2 text-slate-400 dark:text-slate-500" />
            <span className="text-xs line-clamp-2 text-slate-500 dark:text-slate-400">{product.title}</span>
          </div>
        )}
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-x-0 bottom-0 h-8 bg-gradient-to-t from-slate-950/12 to-transparent"
        />

        {/* Featured subtle corner marker only when genuinely featured/trending */}
        {showFeatured && (
          <span className="absolute top-2.5 left-2.5 px-2 py-0.5 rounded-md bg-white/95 dark:bg-slate-900/90 text-[10px] font-semibold tracking-wide text-[#0B3B8C] dark:text-teal-300 border border-white/80 dark:border-white/15 shadow-[inset_0_1px_0_rgba(255,255,255,0.9),0_4px_10px_-4px_rgba(15,23,42,0.2)]">
            Featured
          </span>
        )}

        {/* Wishlist Heart — >=40px tap target */}
        <button
          type="button"
          onClick={handleToggleWishlist}
          aria-pressed={favorited}
          aria-label={favorited ? 'Remove from wishlist' : 'Add to wishlist'}
          className={`absolute top-2.5 right-2.5 w-9 h-9 sm:w-10 sm:h-10 rounded-full flex items-center justify-center border shadow-[inset_0_1px_0_rgba(255,255,255,0.85),0_4px_12px_-4px_rgba(15,23,42,0.2)] transition-colors cursor-pointer icon-pop-3d ${
            favorited
              ? 'bg-rose-50/95 dark:bg-rose-950/85 border-rose-200 dark:border-rose-700/70 text-rose-600 dark:text-rose-400'
              : 'bg-white/92 dark:bg-slate-900/88 border-white/80 dark:border-white/15 text-slate-600 dark:text-slate-300 hover:text-rose-600 dark:hover:text-rose-400'
          }`}
        >
          <Heart className="w-4 h-4" fill={favorited ? 'currentColor' : 'none'} />
        </button>
      </div>

      {/* Card Body — clean hierarchy & zero-pill metadata */}
      <div className="flex flex-1 flex-col p-3 sm:p-4 gap-1.5 sm:gap-2">
        {/* Price Row */}
        <div className="flex items-baseline flex-wrap gap-x-2 gap-y-0.5">
          <span className="font-mono text-[17px] sm:text-[19px] font-bold text-[#0F172A] dark:text-white tabular-nums tracking-tight">
            {formatCurrency(product.price, product.currency)}
          </span>
          {hasRealDiscount && (
            <>
              <span className="font-mono text-[11px] sm:text-xs text-slate-400 dark:text-slate-500 line-through tabular-nums">
                {formatCurrency(product.originalPrice!, product.currency)}
              </span>
              <span className="text-[11px] font-semibold text-teal-700 dark:text-teal-300 tabular-nums">
                {discount}% off
              </span>
            </>
          )}
        </div>

        {/* Title */}
        <h3 className="font-display text-[13.5px] sm:text-[15px] font-semibold text-slate-900 dark:text-slate-100 leading-snug line-clamp-2 min-h-[2.35rem] sm:min-h-[2.5rem] group-hover:text-[#0B3B8C] dark:group-hover:text-teal-300 transition-colors">
          {product.title}
        </h3>

        {/* Unboxed Category · Condition metadata */}
        <p className="text-[11px] sm:text-xs text-slate-500 dark:text-slate-400 truncate">
          {product.categoryName} · {product.condition}
          {product.isDemo ? ' · Demo' : ''}
        </p>

        {/* Campus & Seller Footer */}
        <div className="mt-auto pt-2 sm:pt-2.5 border-t border-slate-200/70 dark:border-white/8 flex items-center justify-between gap-2 text-[11px] sm:text-xs text-slate-500 dark:text-slate-400">
          <span className="inline-flex items-center gap-1 min-w-0 truncate">
            <MapPin className="w-3.5 h-3.5 text-teal-600 dark:text-teal-400 shrink-0" aria-hidden="true" />
            <span className="truncate">{product.college || product.location}</span>
          </span>
          <span className="text-slate-600 dark:text-slate-300 font-medium truncate max-w-[42%] shrink-0 text-right">
            {product.seller.fullName}
          </span>
        </div>
      </div>
    </motion.article>
  );
}
