import { useEffect, useState, type MouseEvent } from 'react';
import { motion } from 'framer-motion';
import { Heart, Package } from 'lucide-react';
import { apiRequest, discountPercent, formatCurrency } from '../lib/api';
import { useAuth } from '../lib/auth';
import { useRouter } from '../lib/router';
import type { Product } from '../types';

interface ProductCardProps {
  product: Product;
  onWishlistChange?: (productId: string, isFavorited: boolean) => void;
}

export function ProductCard({ product, onWishlistChange }: ProductCardProps) {
  const { user } = useAuth();
  const { navigate } = useRouter();
  const [imgFailed, setImgFailed] = useState(false);
  const [favorited, setFavorited] = useState(product.isFavorited);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    setFavorited(product.isFavorited);
  }, [product.isFavorited]);

  const discount = discountPercent(product.price, product.originalPrice);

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
      whileHover={{ y: -4 }}
      transition={{ duration: 0.2, ease: [0.16, 1, 0.3, 1] }}
      onClick={() => navigate(`/products/${product.id}`)}
      className="group flex flex-col rounded-2xl glass-surface overflow-hidden cursor-pointer hover:border-slate-600/70 transition-colors"
    >
      {/* 4:3 Uniform Studio Image Frame */}
      <div className="relative aspect-[4/3] w-full bg-[#0D1322] overflow-hidden">
        {!imgFailed && product.images[0] ? (
          <img
            src={product.images[0]}
            alt={product.title}
            loading="lazy"
            referrerPolicy="no-referrer"
            onError={() => setImgFailed(true)}
            className="w-full h-full object-cover transition-transform duration-300 group-hover:scale-[1.03]"
          />
        ) : (
          <div className="w-full h-full flex flex-col items-center justify-center bg-gradient-to-br from-[#121a2d] to-[#0b101d] text-slate-500 p-4 text-center">
            <Package className="w-8 h-8 mb-2 text-slate-600 dark:text-slate-400" />
            <span className="text-xs line-clamp-2">{product.title}</span>
          </div>
        )}

        <button
          type="button"
          onClick={handleToggleWishlist}
          aria-pressed={favorited}
          aria-label={favorited ? 'Remove from wishlist' : 'Add to wishlist'}
          className={`absolute top-3 right-3 p-2.5 rounded-xl border cursor-pointer ${
            favorited
              ? 'bg-[#B8FF2C]/25 dark:bg-[#B8FF2C]/20 border-[#B8FF2C] text-slate-900 dark:text-[#B8FF2C]'
              : 'bg-white/90 dark:bg-[#090D16]/85 border-slate-300/80 dark:border-slate-700/70 text-slate-700 dark:text-slate-200 hover:text-slate-950 dark:hover:text-white'
          }`}
        >
          <Heart className="w-4 h-4" fill={favorited ? 'currentColor' : 'none'} />
        </button>
      </div>

      {/* Card Body with Zero-Pill Unboxed Metadata */}
      <div className="flex flex-1 flex-col p-5 gap-3">
        <div className="flex items-center gap-2 text-xs text-slate-500 dark:text-slate-400 min-w-0">
          <span className="shrink-0">{product.categoryName}</span>
          <span aria-hidden="true">·</span>
          <span className="shrink-0">{product.condition}</span>
          {product.isDemo && (
            <>
              <span aria-hidden="true">·</span>
              <span className="text-indigo-600 dark:text-indigo-300 shrink-0">Demo Listing</span>
            </>
          )}
        </div>

        <h3 className="font-display text-base font-semibold text-slate-900 dark:text-white leading-snug line-clamp-2 min-h-[2.75rem]">
          {product.title}
        </h3>

        <div className="flex items-baseline gap-2.5 mt-auto pt-1">
          <span className="font-mono text-lg font-semibold text-accent tabular-nums">
            {formatCurrency(product.price, product.currency)}
          </span>
          {product.originalPrice && product.originalPrice > product.price && (
            <>
              <span className="font-mono text-xs text-slate-500 line-through tabular-nums">
                {formatCurrency(product.originalPrice, product.currency)}
              </span>
              <span className="text-xs text-slate-500 dark:text-slate-300 tabular-nums">-{discount}%</span>
            </>
          )}
        </div>

        <div className="pt-3 border-t border-slate-200 dark:border-slate-800/80 flex items-center justify-between gap-2 text-xs text-slate-500 dark:text-slate-400">
          <span className="truncate">
            {product.seller.fullName} · {product.college}
          </span>
          <span className="text-slate-800 dark:text-slate-200 font-medium whitespace-nowrap shrink-0 group-hover:text-accent transition-colors">
            View Details
          </span>
        </div>
      </div>
    </motion.article>
  );
}
