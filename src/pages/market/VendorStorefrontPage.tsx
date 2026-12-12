import { useEffect, useState } from 'react';
import { useParams } from 'react-router-dom';
import { ShieldCheck, MapPin, Store } from 'lucide-react';
import { fetchVendorBySlug } from '@/lib/queries/vendors';
import { fetchStorefrontProducts } from '@/lib/queries/products';
import type { Product, VendorProfile } from '@/lib/types';
import { ProductGrid, VendorLocationLine } from '@/components/marketplace/ProductCard';
import { Spinner, ErrorState, EmptyState, Badge } from '@/components/ui/primitives';
import { VERIFICATION_LABELS } from '@/lib/utils';

export function VendorStorefrontPage() {
  const { slug } = useParams<{ slug: string }>();

  const [vendor, setVendor] = useState<VendorProfile | null>(null);
  const [products, setProducts] = useState<Product[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    setLoading(true);
    setError(null);

    fetchVendorBySlug(slug ?? '')
      .then(async (row) => {
        if (cancelled) return;
        setVendor(row);
        if (row) {
          const rows = await fetchStorefrontProducts(row.id, { limit: 48 }).catch(() => []);
          if (!cancelled) setProducts(rows);
        }
      })
      .catch((err) => {
        if (!cancelled) setError(err instanceof Error ? err.message : 'Could not load this store');
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [slug]);

  if (loading) return <Spinner label="Loading store" />;
  if (error || !vendor) {
    return (
      <div className="mx-auto max-w-7xl px-4 py-16">
        <ErrorState message={error ?? 'This store does not exist or is no longer available.'} />
      </div>
    );
  }

  return (
    <div>
      {/* Banner */}
      <div className="bg-surface-900">
        <div className="mx-auto max-w-7xl px-4 sm:px-6 py-12">
          <div className="flex items-center gap-4">
            <span className="flex h-16 w-16 items-center justify-center rounded-2xl bg-brand-600 text-white">
              <Store className="h-8 w-8" />
            </span>
            <div>
              <h1 className="flex items-center gap-2 font-display text-2xl font-bold text-white">
                {vendor.store_name}
                {vendor.verification_status === 'approved' && !vendor.is_suspended && (
                  <ShieldCheck className="h-5 w-5 text-emerald-400" aria-label="Verified vendor" />
                )}
              </h1>
              <div className="mt-1 flex items-center gap-3">
                <span className="text-surface-300 [&_span]:text-surface-300 [&_svg]:text-surface-300">
                  <VendorLocationLine state={vendor.state} lga={vendor.lga} />
                </span>
                {vendor.is_suspended ? (
                  <Badge className="bg-red-500/10 text-red-300 ring-red-400/30">Suspended</Badge>
                ) : vendor.verification_status === 'approved' ? (
                  <Badge className="bg-emerald-500/10 text-emerald-300 ring-emerald-400/30">Verified vendor</Badge>
                ) : (
                  <Badge className="bg-surface-500/10 text-surface-300 ring-surface-400/30">
                    {VERIFICATION_LABELS[vendor.verification_status]}
                  </Badge>
                )}
              </div>
            </div>
          </div>
          {vendor.description && (
            <p className="mt-4 max-w-2xl text-sm leading-relaxed text-surface-300">{vendor.description}</p>
          )}
        </div>
      </div>

      <div className="mx-auto max-w-7xl px-4 sm:px-6 py-10">
        <h2 className="font-display text-xl font-bold text-surface-900">Products</h2>
        <div className="mt-5">
          {products.length > 0 ? (
            <ProductGrid products={products} />
          ) : (
            <EmptyState
              title="No products listed yet"
              description="This store has not published any products. Check back soon."
            />
          )}
        </div>
      </div>
    </div>
  );
}
