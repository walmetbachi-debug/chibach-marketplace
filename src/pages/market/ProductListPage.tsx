import { useEffect, useMemo, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { Search } from 'lucide-react';
import { fetchCategories, fetchPublishedProducts } from '@/lib/queries/products';
import type { Category, Product } from '@/lib/types';
import { ProductGrid } from '@/components/marketplace/ProductCard';
import { Spinner, ErrorState, EmptyState, Select } from '@/components/ui/primitives';

export function ProductListPage() {
  const [searchParams, setSearchParams] = useSearchParams();
  const search = searchParams.get('q') ?? '';
  const categorySlug = searchParams.get('category') ?? '';

  const [categories, setCategories] = useState<Category[]>([]);
  const [products, setProducts] = useState<Product[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [minPrice, setMinPrice] = useState('');
  const [maxPrice, setMaxPrice] = useState('');
  const [sort, setSort] = useState('newest');

  const activeCategory = useMemo(
    () => categories.find((category) => category.slug === categorySlug) ?? null,
    [categories, categorySlug]
  );

  useEffect(() => {
    fetchCategories().then(setCategories).catch(() => setCategories([]));
  }, []);

  useEffect(() => {
    let cancelled = false;
    setLoading(true);
    setError(null);

    const categoryId = categories.find((category) => category.slug === categorySlug)?.id;
    const query = {
      search,
      categoryId,
      minPrice: minPrice ? Number(minPrice) : undefined,
      maxPrice: maxPrice ? Number(maxPrice) : undefined,
      sort: sort as 'newest' | 'price_asc' | 'price_desc',
      limit: 48,
    };

    const timer = setTimeout(() => {
      fetchPublishedProducts(query)
        .then((rows) => {
          if (!cancelled) setProducts(rows);
        })
        .catch((err) => {
          if (!cancelled) setError(err instanceof Error ? err.message : 'Could not load products');
        })
        .finally(() => {
          if (!cancelled) setLoading(false);
        });
    }, search ? 300 : 0);

    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [search, categorySlug, minPrice, maxPrice, sort, categories]);

  function setParam(key: string, value: string) {
    const next = new URLSearchParams(searchParams);
    if (value) next.set(key, value);
    else next.delete(key);
    setSearchParams(next, { replace: true });
  }

  return (
    <div className="mx-auto max-w-7xl px-4 sm:px-6 py-8">
      <div className="flex flex-col gap-2">
        <h1 className="font-display text-2xl font-bold text-surface-900">
          {activeCategory ? activeCategory.name : search ? `Results for “${search}”` : 'All products'}
        </h1>
        <p className="text-sm text-surface-500">
          {loading ? 'Loading…' : `${products.length} product${products.length === 1 ? '' : 's'}`}
        </p>
      </div>

      <div className="mt-6 flex flex-col gap-6 lg:flex-row">
        {/* Filters */}
        <aside className="w-full lg:w-64 shrink-0 space-y-4">
          <div>
            <p className="mb-2 text-sm font-semibold text-surface-800">Category</p>
            <div className="flex flex-wrap gap-2">
              <button
                onClick={() => setParam('category', '')}
                className={`rounded-full px-3 py-1.5 text-xs font-medium ring-1 transition-colors ${
                  !categorySlug
                    ? 'bg-brand-600 text-white ring-brand-600'
                    : 'bg-white text-surface-700 ring-surface-300 hover:bg-surface-100'
                }`}
              >
                All
              </button>
              {categories.map((category) => (
                <button
                  key={category.id}
                  onClick={() => setParam('category', category.slug)}
                  className={`rounded-full px-3 py-1.5 text-xs font-medium ring-1 transition-colors ${
                    categorySlug === category.slug
                      ? 'bg-brand-600 text-white ring-brand-600'
                      : 'bg-white text-surface-700 ring-surface-300 hover:bg-surface-100'
                  }`}
                >
                  {category.name}
                </button>
              ))}
            </div>
          </div>

          <div>
            <p className="mb-2 text-sm font-semibold text-surface-800">Price (₦)</p>
            <div className="flex items-center gap-2">
              <input
                type="number"
                min="0"
                placeholder="Min"
                value={minPrice}
                onChange={(e) => setMinPrice(e.target.value)}
                className="w-full rounded-lg border border-surface-300 px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-brand-500"
              />
              <span className="text-surface-400">–</span>
              <input
                type="number"
                min="0"
                placeholder="Max"
                value={maxPrice}
                onChange={(e) => setMaxPrice(e.target.value)}
                className="w-full rounded-lg border border-surface-300 px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-brand-500"
              />
            </div>
          </div>

          <Select id="sort" label="Sort by" value={sort} onChange={(e) => setSort(e.target.value)}>
            <option value="newest">Newest</option>
            <option value="price_asc">Price: low to high</option>
            <option value="price_desc">Price: high to low</option>
          </Select>

          {(search || categorySlug || minPrice || maxPrice) && (
            <button
              onClick={() => setSearchParams({}, { replace: true })}
              className="text-sm font-medium text-brand-700 hover:underline"
            >
              Clear all filters
            </button>
          )}
        </aside>

        {/* Results */}
        <div className="flex-1">
          {loading ? (
            <Spinner label="Loading products" />
          ) : error ? (
            <ErrorState message={error} />
          ) : products.length === 0 ? (
            <EmptyState
              icon={<Search className="h-8 w-8" />}
              title="No products found"
              description="Try a different search term, category, or price range."
            />
          ) : (
            <ProductGrid products={products} />
          )}
        </div>
      </div>
    </div>
  );
}
