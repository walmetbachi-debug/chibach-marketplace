import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { Search, ShieldCheck, Store, Truck, ArrowRight, ChevronRight, CreditCard } from 'lucide-react';
import {
  fetchCategories,
  fetchPublishedProducts,
} from '@/lib/queries/products';
import type { Category, Product } from '@/lib/types';
import { ProductGrid } from '@/components/marketplace/ProductCard';
import { Spinner, ErrorState, EmptyState, Button } from '@/components/ui/primitives';
import { PayOnDeliveryModal } from './MarketInfoPages';

const CATEGORY_ICONS: Record<string, string> = {
  tv: '📺',
  shirt: '👕',
  smartphone: '📱',
  armchair: '🛋️',
  'heart-pulse': '💚',
  'shopping-basket': '🧺',
  laptop: '💻',
  dumbbell: '🏋️',
};

export function HomePage() {
  const [categories, setCategories] = useState<Category[]>([]);
  const [featured, setFeatured] = useState<Product[]>([]);
  const [recent, setRecent] = useState<Product[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [search, setSearch] = useState('');
  const [showCodModal, setShowCodModal] = useState(false);

  useEffect(() => {
    let cancelled = false;
    Promise.all([
      fetchCategories(),
      fetchPublishedProducts({ limit: 8, sort: 'newest' }),
    ])
      .then(([categoryRows, productRows]) => {
        if (cancelled) return;
        setCategories(categoryRows);
        setFeatured(productRows.slice(0, 4));
        setRecent(productRows);
      })
      .catch((err) => {
        if (!cancelled) setError(err instanceof Error ? err.message : 'Could not load the marketplace');
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, []);

  function submitSearch(e: React.FormEvent) {
    e.preventDefault();
    const q = search.trim();
    window.location.href = q ? `/products?q=${encodeURIComponent(q)}` : '/products';
  }

  if (loading) return <Spinner label="Loading the marketplace" />;
  if (error) return <div className="mx-auto max-w-7xl px-4 py-16"><ErrorState message={error} /></div>;

  return (
    <div>
      {/* Hero */}
      <section className="border-b border-surface-200 bg-white">
        <div className="mx-auto max-w-7xl px-4 sm:px-6 py-16 md:py-24 text-center">
          <p className="inline-flex items-center gap-2 rounded-full bg-brand-50 px-4 py-1.5 text-sm font-medium text-brand-700 ring-1 ring-brand-200">
            <ShieldCheck className="h-4 w-4" />
            Verified vendors across Nigeria
          </p>
          <h1 className="mx-auto mt-6 max-w-2xl font-display text-4xl md:text-5xl font-bold text-surface-900 text-balance leading-tight">
            Where Trust Meets Commerce
          </h1>
          <p className="mx-auto mt-4 max-w-xl text-base md:text-lg text-surface-600">
            Buy from reviewed vendors, pay on delivery, and track every order — all in one trusted marketplace.
          </p>

          <form onSubmit={submitSearch} className="mx-auto mt-8 flex max-w-xl gap-2">
            <div className="relative flex-1">
              <Search className="pointer-events-none absolute left-4 top-1/2 h-5 w-5 -translate-y-1/2 text-surface-400" />
              <input
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="What are you looking for today?"
                className="w-full rounded-full border border-surface-300 bg-surface-50 py-3.5 pl-12 pr-4 text-sm focus:outline-none focus:ring-2 focus:ring-brand-500 focus:border-brand-500"
              />
            </div>
            <button
              type="submit"
              className="rounded-full bg-brand-600 px-6 py-3.5 text-sm font-semibold text-white hover:bg-brand-700 transition-colors"
            >
              Search
            </button>
          </form>
        </div>
      </section>

      {/* Categories */}
      <section className="mx-auto max-w-7xl px-4 sm:px-6 py-12">
        <h2 className="font-display text-xl font-bold text-surface-900">Shop by category</h2>
        <div className="mt-5 grid grid-cols-2 gap-3 sm:grid-cols-4 lg:grid-cols-8">
          {categories.map((category) => (
            <Link
              key={category.id}
              to={`/products?category=${category.slug}`}
              className="group flex flex-col items-center gap-2 rounded-xl border border-surface-200 bg-white p-4 text-center hover:border-brand-400 hover:shadow-card transition-all"
            >
              <span className="text-2xl">{CATEGORY_ICONS[category.icon ?? ''] ?? '🛍️'}</span>
              <span className="text-xs font-medium text-surface-800 group-hover:text-brand-700">
                {category.name}
              </span>
            </Link>
          ))}
        </div>
      </section>

      {/* Value props — each tile navigates or explains */}
      <section className="border-y border-surface-200 bg-white">
        <div className="mx-auto max-w-7xl px-4 sm:px-6 py-10 grid gap-4 sm:grid-cols-3">
          <Link
            to="/vendors"
            className="group flex items-start gap-3 rounded-xl p-3 text-left transition-colors hover:bg-brand-50 focus:outline-none focus:ring-2 focus:ring-brand-500"
          >
            <div className="rounded-lg bg-brand-50 p-2.5 ring-1 ring-brand-100 group-hover:bg-white">
              <ShieldCheck className="h-5 w-5 text-brand-600" />
            </div>
            <div>
              <p className="flex items-center font-semibold text-surface-900">
                Verified vendors
                <ChevronRight className="ml-1 h-4 w-4 text-brand-600 transition-transform group-hover:translate-x-0.5" />
              </p>
              <p className="mt-0.5 text-sm text-surface-500">
                Every store is reviewed before it can sell. Look for the shield badge.
              </p>
              <p className="mt-1 text-xs font-medium text-brand-700">See the verified vendor directory</p>
            </div>
          </Link>

          <button
            type="button"
            onClick={() => setShowCodModal(true)}
            className="group flex items-start gap-3 rounded-xl p-3 text-left transition-colors hover:bg-brand-50 focus:outline-none focus:ring-2 focus:ring-brand-500"
          >
            <div className="rounded-lg bg-brand-50 p-2.5 ring-1 ring-brand-100 group-hover:bg-white">
              <Truck className="h-5 w-5 text-brand-600" />
            </div>
            <div>
              <p className="flex items-center font-semibold text-surface-900">
                Pay on delivery
                <ChevronRight className="ml-1 h-4 w-4 text-brand-600 transition-transform group-hover:translate-x-0.5" />
              </p>
              <p className="mt-0.5 text-sm text-surface-500">
                Inspect your order at the door before paying — no card needed.
              </p>
              <p className="mt-1 text-xs font-medium text-brand-700">See how it works</p>
            </div>
          </button>

          <Link
            to="/vendors"
            className="group flex items-start gap-3 rounded-xl p-3 text-left transition-colors hover:bg-brand-50 focus:outline-none focus:ring-2 focus:ring-brand-500"
          >
            <div className="rounded-lg bg-brand-50 p-2.5 ring-1 ring-brand-100 group-hover:bg-white">
              <Store className="h-5 w-5 text-brand-600" />
            </div>
            <div>
              <p className="flex items-center font-semibold text-surface-900">
                Real Nigerian businesses
                <ChevronRight className="ml-1 h-4 w-4 text-brand-600 transition-transform group-hover:translate-x-0.5" />
              </p>
              <p className="mt-0.5 text-sm text-surface-500">
                From Lagos to Kano, discover vendors in every category.
              </p>
              <p className="mt-1 text-xs font-medium text-brand-700">Browse vendor stores</p>
            </div>
          </Link>
        </div>
      </section>

      {/* Payment methods */}
      <section className="mx-auto max-w-7xl px-4 sm:px-6 py-12">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div>
            <h2 className="font-display text-xl font-bold text-surface-900">Payment Methods</h2>
            <p className="mt-1 max-w-xl text-sm text-surface-500">
              Chibach offers different ways to pay securely and conveniently — pay online or when
              your order arrives.
            </p>
          </div>
          <Link to="/payment-methods">
            <Button variant="outline">View All Payment Methods</Button>
          </Link>
        </div>
        <div className="mt-6 grid gap-4 sm:grid-cols-3">
          {[
            {
              icon: Truck,
              name: 'Cash on Delivery',
              text: 'Pay when your order arrives. Inspect at the door before paying — nothing is charged upfront.',
              badge: 'Available',
              badgeClass: 'bg-emerald-50 text-emerald-700 ring-emerald-200',
            },
            {
              icon: null,
              name: 'Debit / Credit Card',
              text: 'Secure online payment through Paystack. Your card details go straight to Paystack, never to us.',
              badge: 'Awaiting setup',
              badgeClass: 'bg-amber-50 text-amber-700 ring-amber-200',
            },
            {
              icon: null,
              name: 'Bank Transfer',
              text: 'Pay from your banking app or USSD through Paystack\u2019s supported bank transfer flow.',
              badge: 'Awaiting setup',
              badgeClass: 'bg-amber-50 text-amber-700 ring-amber-200',
            },
          ].map((method) => (
            <div
              key={method.name}
              className="rounded-xl border border-surface-200 bg-white p-5"
            >
              <div className="flex items-center justify-between gap-2">
                {method.icon ? (
                  <method.icon className="h-5 w-5 text-brand-600" />
                ) : (
                  <CreditCard className="h-5 w-5 text-brand-600" />
                )}
                <span className={`rounded-full px-2 py-0.5 text-[11px] font-medium ring-1 ${method.badgeClass}`}>
                  {method.badge}
                </span>
              </div>
              <p className="mt-3 font-semibold text-surface-900">{method.name}</p>
              <p className="mt-1 text-sm text-surface-500">{method.text}</p>
            </div>
          ))}
        </div>
      </section>

      {/* Featured */}
      <section className="mx-auto max-w-7xl px-4 sm:px-6 py-12">
        <div className="flex items-center justify-between">
          <h2 className="font-display text-xl font-bold text-surface-900">Featured products</h2>
          <Link to="/products" className="inline-flex items-center gap-1 text-sm font-semibold text-brand-700 hover:text-brand-800">
            View all <ArrowRight className="h-4 w-4" />
          </Link>
        </div>
        <div className="mt-5">
          {featured.length > 0 ? (
            <ProductGrid products={featured} />
          ) : (
            <EmptyState title="No products yet" description="Vendors are setting up their stores. Check back soon." />
          )}
        </div>
      </section>

      {/* Recent */}
      {recent.length > 4 && (
        <section className="mx-auto max-w-7xl px-4 sm:px-6 pb-16">
          <h2 className="font-display text-xl font-bold text-surface-900">Recently listed</h2>
          <div className="mt-5">
            <ProductGrid products={recent.slice(4)} />
          </div>
        </section>
      )}

      {showCodModal && <PayOnDeliveryModal onClose={() => setShowCodModal(false)} />}
    </div>
  );
}

export function CategoriesPage() {
  const [categories, setCategories] = useState<Category[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    fetchCategories()
      .then(setCategories)
      .catch((err) => setError(err instanceof Error ? err.message : 'Could not load categories'))
      .finally(() => setLoading(false));
  }, []);

  if (loading) return <Spinner label="Loading categories" />;
  if (error) return <div className="mx-auto max-w-7xl px-4 py-16"><ErrorState message={error} /></div>;

  return (
    <div className="mx-auto max-w-7xl px-4 sm:px-6 py-10">
      <h1 className="font-display text-2xl font-bold text-surface-900">All categories</h1>
      <div className="mt-6 grid grid-cols-2 gap-4 sm:grid-cols-3 lg:grid-cols-4">
        {categories.map((category) => (
          <Link
            key={category.id}
            to={`/products?category=${category.slug}`}
            className="rounded-xl border border-surface-200 bg-white p-6 hover:border-brand-400 hover:shadow-card transition-all"
          >
            <span className="text-3xl">{CATEGORY_ICONS[category.icon ?? ''] ?? '🛍️'}</span>
            <p className="mt-3 font-semibold text-surface-900">{category.name}</p>
            {category.description && (
              <p className="mt-1 text-sm text-surface-500">{category.description}</p>
            )}
          </Link>
        ))}
      </div>
    </div>
  );
}
