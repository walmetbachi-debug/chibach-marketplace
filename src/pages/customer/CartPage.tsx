import { Link } from 'react-router-dom';
import { Minus, Plus, Trash2, ShoppingCart, ArrowRight } from 'lucide-react';
import { useCart } from '@/lib/CartContext';
import { formatNaira, DEFAULT_DELIVERY_FEE } from '@/lib/utils';
import { Button, Card, EmptyState, Spinner } from '@/components/ui/primitives';

function placeholder(title: string) {
  return `https://placehold.co/200x200/f4f4f2/6f6b63?text=${encodeURIComponent(title.slice(0, 12))}`;
}

export function CartPage() {
  const { items, subtotal, loading, updateQuantity, removeItem } = useCart();

  if (loading) return <Spinner label="Loading your cart" />;

  if (items.length === 0) {
    return (
      <div className="mx-auto max-w-7xl px-4 py-16">
        <EmptyState
          icon={<ShoppingCart className="h-8 w-8" />}
          title="Your cart is empty"
          description="Browse the marketplace and add products you love."
          action={<Link to="/products"><Button>Browse products</Button></Link>}
        />
      </div>
    );
  }

  // Group by vendor so customers can see how orders will be split
  const byVendor = new Map<string, { name: string; slug: string; items: typeof items }>();
  for (const item of items) {
    const vendor = item.products?.vendor_profiles;
    const key = vendor?.id ?? 'unknown';
    if (!byVendor.has(key)) {
      byVendor.set(key, {
        name: vendor?.store_name ?? 'Unknown store',
        slug: vendor?.slug ?? '',
        items: [],
      });
    }
    byVendor.get(key)!.items.push(item);
  }

  const vendorCount = byVendor.size;
  const deliveryTotal = vendorCount * DEFAULT_DELIVERY_FEE;
  const unavailable = items.filter(
    (item) => !item.products?.is_published || item.products?.status !== 'active'
  );

  return (
    <div className="mx-auto max-w-4xl px-4 py-10">
      <h1 className="font-display text-2xl font-bold text-surface-900">Your cart</h1>
      <p className="mt-1 text-sm text-surface-500">
        {items.length} item{items.length === 1 ? '' : 's'} from {vendorCount} store{vendorCount === 1 ? '' : 's'}
      </p>

      {unavailable.length > 0 && (
        <p className="mt-4 rounded-lg bg-amber-50 px-4 py-3 text-sm text-amber-800 ring-1 ring-amber-200">
          Some items are no longer available and will be skipped at checkout.
        </p>
      )}

      <div className="mt-6 space-y-6">
        {[...byVendor.entries()].map(([vendorId, group]) => (
          <Card key={vendorId} className="divide-y divide-surface-100">
            <div className="flex items-center justify-between p-4 pb-3">
              {group.slug ? (
                <Link to={`/vendors/${group.slug}`} className="text-sm font-semibold text-surface-900 hover:text-brand-700">
                  {group.name}
                </Link>
              ) : (
                <span className="text-sm font-semibold text-surface-900">{group.name}</span>
              )}
              <span className="text-xs text-surface-500">Ships as one order</span>
            </div>
            {group.items.map((item) => {
              const unavailableItem = !item.products?.is_published || item.products?.status !== 'active';
              return (
                <div key={item.id} className="flex gap-4 p-4 pt-3">
                  <img
                    src={item.products?.primary_image_url || placeholder(item.products?.title ?? 'Product')}
                    alt={item.products?.title ?? 'Product'}
                    className={`h-20 w-20 shrink-0 rounded-lg border border-surface-200 object-cover ${unavailableItem ? 'opacity-40' : ''}`}
                  />
                  <div className="flex flex-1 flex-col">
                    <div className="flex items-start justify-between gap-3">
                      <div>
                        <p className="text-sm font-medium text-surface-900">{item.products?.title}</p>
                        <p className="mt-0.5 text-sm text-surface-500">{formatNaira(Number(item.unit_price))} each</p>
                        {unavailableItem && <p className="mt-1 text-xs text-amber-700">Currently unavailable</p>}
                      </div>
                      <button
                        onClick={() => removeItem(item.id)}
                        className="rounded-lg p-2 text-surface-400 hover:bg-red-50 hover:text-red-600"
                        aria-label="Remove item"
                      >
                        <Trash2 className="h-4 w-4" />
                      </button>
                    </div>
                    <div className="mt-auto flex items-center justify-between">
                      <div className="flex items-center rounded-lg border border-surface-300">
                        <button onClick={() => updateQuantity(item.id, item.quantity - 1)} className="px-3 py-1.5 text-surface-600 hover:bg-surface-100" aria-label="Decrease">
                          <Minus className="h-3.5 w-3.5" />
                        </button>
                        <span className="w-8 text-center text-sm font-semibold">{item.quantity}</span>
                        <button onClick={() => updateQuantity(item.id, item.quantity + 1)} className="px-3 py-1.5 text-surface-600 hover:bg-surface-100" aria-label="Increase">
                          <Plus className="h-3.5 w-3.5" />
                        </button>
                      </div>
                      <p className="text-sm font-bold text-surface-900">
                        {formatNaira(Number(item.unit_price) * item.quantity)}
                      </p>
                    </div>
                  </div>
                </div>
              );
            })}
          </Card>
        ))}
      </div>

      <Card className="mt-6 p-6">
        <div className="space-y-2 text-sm">
          <div className="flex justify-between text-surface-600">
            <span>Items subtotal</span>
            <span>{formatNaira(subtotal)}</span>
          </div>
          <div className="flex justify-between text-surface-600">
            <span>Delivery fee ({vendorCount} order{vendorCount === 1 ? '' : 's'} × {formatNaira(DEFAULT_DELIVERY_FEE)})</span>
            <span>{formatNaira(deliveryTotal)}</span>
          </div>
          <div className="flex justify-between border-t border-surface-200 pt-3 text-base font-bold text-surface-900">
            <span>Total</span>
            <span>{formatNaira(subtotal + deliveryTotal)}</span>
          </div>
        </div>
        <p className="mt-3 text-xs text-surface-500">
          Items from different stores arrive in separate deliveries, one order per store.
        </p>
        <Link to="/checkout" className="mt-4 block">
          <Button size="lg" className="w-full">
            Proceed to checkout <ArrowRight className="h-4 w-4" />
          </Button>
        </Link>
      </Card>
    </div>
  );
}
