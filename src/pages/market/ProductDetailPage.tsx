import { useEffect, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { ShieldCheck, MapPin, ShoppingCart, ArrowLeft, Store } from 'lucide-react';
import { fetchProductBySlug, fetchStorefrontProducts } from '@/lib/queries/products';
import { addToCart } from '@/lib/queries/cart';
import { useAuth } from '@/lib/AuthContext';
import { useCart } from '@/lib/CartContext';
import { formatNaira } from '@/lib/utils';
import type { Product } from '@/lib/types';
import { Button, Spinner, ErrorState, Alert } from '@/components/ui/primitives';
import { ProductGrid } from '@/components/marketplace/ProductCard';

function placeholder(title: string) {
  return `https://placehold.co/800x800/f4f4f2/6f6b63?text=${encodeURIComponent(title.slice(0, 18))}`;
}

export function ProductDetailPage() {
  const { slug } = useParams<{ slug: string }>();
  const navigate = useNavigate();
  const { session } = useAuth();
  const { refresh } = useCart();

  const [product, setProduct] = useState<Product | null>(null);
  const [vendorProducts, setVendorProducts] = useState<Product[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [activeImage, setActiveImage] = useState(0);
  const [quantity, setQuantity] = useState(1);
  const [adding, setAdding] = useState(false);
  const [added, setAdded] = useState(false);
  const [cartError, setCartError] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    setLoading(true);
    setError(null);
    setActiveImage(0);
    setQuantity(1);
    setAdded(false);

    fetchProductBySlug(slug ?? '')
      .then(async (row) => {
        if (cancelled) return;
        setProduct(row);
        if (row) {
          const related = await fetchStorefrontProducts(row.vendor_id, { limit: 4 }).catch(() => []);
          setVendorProducts(related.filter((item) => item.id !== row.id));
        }
      })
      .catch((err) => {
        if (!cancelled) setError(err instanceof Error ? err.message : 'Could not load the product');
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [slug]);

  if (loading) return <Spinner label="Loading product" />;
  if (error) return <div className="mx-auto max-w-7xl px-4 py-16"><ErrorState message={error} onRetry={() => navigate(0)} /></div>;
  if (!product) {
    return (
      <div className="mx-auto max-w-7xl px-4 py-16">
        <ErrorState message="This product does not exist or is no longer available." />
        <div className="text-center">
          <Link to="/products"><Button variant="outline">Browse all products</Button></Link>
        </div>
      </div>
    );
  }

  const vendor = product.vendor_profiles;
  const images = product.product_images?.length
    ? product.product_images.map((image) => image.url)
    : [product.primary_image_url || placeholder(product.title)];
  const outOfStock = product.stock <= 0;

  async function handleAddToCart() {
    setCartError(null);
    if (!session) {
      navigate('/signin', { state: { from: `/products/${product!.slug}` } });
      return;
    }
    setAdding(true);
    try {
      await addToCart(product!.id, quantity);
      await refresh();
      setAdded(true);
      setTimeout(() => setAdded(false), 2500);
    } catch (err) {
      setCartError(err instanceof Error ? err.message : 'Could not add to cart');
    } finally {
      setAdding(false);
    }
  }

  return (
    <div className="mx-auto max-w-7xl px-4 sm:px-6 py-8">
      <button onClick={() => navigate(-1)} className="inline-flex items-center gap-1 text-sm text-surface-500 hover:text-surface-900">
        <ArrowLeft className="h-4 w-4" /> Back
      </button>

      <div className="mt-6 grid gap-8 lg:grid-cols-2">
        {/* Gallery */}
        <div>
          <div className="aspect-square overflow-hidden rounded-2xl border border-surface-200 bg-surface-100">
            <img src={images[activeImage]} alt={product.title} className="h-full w-full object-cover" />
          </div>
          {images.length > 1 && (
            <div className="mt-3 flex gap-2 overflow-x-auto">
              {images.map((url, index) => (
                <button
                  key={url}
                  onClick={() => setActiveImage(index)}
                  className={`h-16 w-16 shrink-0 overflow-hidden rounded-lg border-2 ${
                    activeImage === index ? 'border-brand-600' : 'border-surface-200'
                  }`}
                >
                  <img src={url} alt="" className="h-full w-full object-cover" />
                </button>
              ))}
            </div>
          )}
        </div>

        {/* Details */}
        <div>
          {product.categories && (
            <Link to={`/products?category=${product.categories.slug}`} className="text-xs font-semibold uppercase tracking-wide text-brand-700 hover:underline">
              {product.categories.name}
            </Link>
          )}
          <h1 className="mt-2 font-display text-2xl md:text-3xl font-bold text-surface-900">{product.title}</h1>
          <p className="mt-3 text-3xl font-bold text-surface-900">{formatNaira(Number(product.price))}</p>

          {vendor && (
            <Link
              to={`/vendors/${vendor.slug}`}
              className="mt-5 flex items-center gap-3 rounded-xl border border-surface-200 bg-white p-4 hover:border-brand-400 transition-colors"
            >
              <span className="flex h-10 w-10 items-center justify-center rounded-lg bg-surface-100 text-surface-500">
                <Store className="h-5 w-5" />
              </span>
              <div className="min-w-0">
                <p className="flex items-center gap-1.5 text-sm font-semibold text-surface-900">
                  {vendor.store_name}
                  {vendor.verification_status === 'approved' && (
                    <ShieldCheck className="h-4 w-4 text-emerald-600" aria-label="Verified vendor" />
                  )}
                </p>
                <p className="inline-flex items-center gap-1 text-xs text-surface-500">
                  <MapPin className="h-3 w-3" />
                  {[vendor.lga, vendor.state].filter(Boolean).join(', ') || 'Nigeria'}
                </p>
              </div>
            </Link>
          )}

          <div className="mt-6 flex items-center gap-3">
            <div className="flex items-center rounded-lg border border-surface-300">
              <button onClick={() => setQuantity((q) => Math.max(1, q - 1))} className="px-4 py-2.5 text-lg text-surface-600 hover:bg-surface-100" aria-label="Decrease quantity">−</button>
              <span className="w-10 text-center text-sm font-semibold">{quantity}</span>
              <button onClick={() => setQuantity((q) => Math.min(product.stock || 99, q + 1))} className="px-4 py-2.5 text-lg text-surface-600 hover:bg-surface-100" aria-label="Increase quantity">+</button>
            </div>
            <p className="text-sm text-surface-500">
              {outOfStock ? 'Out of stock' : `${product.stock} available`}
            </p>
          </div>

          {cartError && <div className="mt-4"><Alert tone="error">{cartError}</Alert></div>}
          {added && <div className="mt-4"><Alert tone="success">Added to your cart.</Alert></div>}

          <div className="mt-6 flex gap-3">
            <Button size="lg" className="flex-1" onClick={handleAddToCart} loading={adding} disabled={outOfStock}>
              <ShoppingCart className="h-5 w-5" />
              {outOfStock ? 'Out of stock' : 'Add to cart'}
            </Button>
          </div>

          <div className="mt-4 rounded-lg bg-surface-50 p-3 text-xs text-surface-500 ring-1 ring-surface-200">
            Pay on delivery is available for this item. Inspect before you pay.
          </div>

          {product.description && (
            <div className="mt-8">
              <h2 className="font-semibold text-surface-900">Description</h2>
              <p className="mt-2 whitespace-pre-line text-sm leading-relaxed text-surface-600">{product.description}</p>
            </div>
          )}
        </div>
      </div>

      {vendorProducts.length > 0 && (
        <section className="mt-16">
          <h2 className="font-display text-xl font-bold text-surface-900">More from this store</h2>
          <div className="mt-5">
            <ProductGrid products={vendorProducts} />
          </div>
        </section>
      )}
    </div>
  );
}
