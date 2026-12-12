import { Star, ShieldCheck, MapPin } from 'lucide-react';
import type { Product } from '@/lib/types';
import { formatNaira } from '@/lib/utils';
import { Link } from 'react-router-dom';

function placeholder(title: string) {
  return `https://placehold.co/600x600/f4f4f2/6f6b63?text=${encodeURIComponent(title.slice(0, 18))}`;
}

export function ProductCard({ product }: { product: Product }) {
  const vendor = product.vendor_profiles;
  return (
    <Link
      to={`/products/${product.slug}`}
      className="group flex flex-col bg-white rounded-xl border border-surface-200 shadow-card hover:shadow-card-hover transition-shadow duration-200 overflow-hidden"
    >
      <div className="aspect-square overflow-hidden bg-surface-100">
        <img
          src={product.primary_image_url || placeholder(product.title)}
          alt={product.title}
          loading="lazy"
          className="h-full w-full object-cover group-hover:scale-[1.03] transition-transform duration-300"
        />
      </div>
      <div className="flex flex-col gap-1.5 p-4">
        <h3 className="text-sm font-semibold text-surface-900 line-clamp-2 leading-snug">
          {product.title}
        </h3>
        <p className="text-lg font-bold text-surface-900">{formatNaira(Number(product.price))}</p>
        {vendor && (
          <p className="flex items-center gap-1 text-xs text-surface-500">
            <span className="truncate">by {vendor.store_name}</span>
            {vendor.verification_status === 'approved' && (
              <ShieldCheck className="h-3.5 w-3.5 text-emerald-600 shrink-0" />
            )}
          </p>
        )}
        {product.categories && (
          <p className="text-xs text-surface-400">{product.categories.name}</p>
        )}
      </div>
    </Link>
  );
}

export function ProductGrid({ products }: { products: Product[] }) {
  return (
    <div className="grid grid-cols-2 gap-4 sm:grid-cols-3 lg:grid-cols-4">
      {products.map((product) => (
        <ProductCard key={product.id} product={product} />
      ))}
    </div>
  );
}

export function RatingStars({ rating, className }: { rating: number; className?: string }) {
  return (
    <span className={`inline-flex items-center gap-1 ${className ?? ''}`}>
      <Star className="h-4 w-4 fill-amber-400 text-amber-400" />
      <span className="text-sm font-medium">{Number(rating).toFixed(1)}</span>
    </span>
  );
}

export function VendorLocationLine({ state, lga }: { state: string | null; lga: string | null }) {
  if (!state) return null;
  return (
    <span className="inline-flex items-center gap-1 text-xs text-surface-500">
      <MapPin className="h-3.5 w-3.5" />
      {[lga, state].filter(Boolean).join(', ')}
    </span>
  );
}
