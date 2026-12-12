import { supabase } from '@/lib/supabase';
import type { Category, Product } from '@/lib/types';

const PRODUCT_CARD_SELECT = `
  id, vendor_id, category_id, title, slug, description, price, stock, status,
  is_published, primary_image_url, created_at, updated_at,
  vendor_profiles (id, store_name, slug, verification_status, state, lga),
  categories (id, name, slug)
`;

function mapCard(row: any): Product {
  return row as Product;
}

export async function fetchCategories(): Promise<Category[]> {
  const { data, error } = await supabase
    .from('categories')
    .select('*')
    .order('name');
  if (error) throw new Error('Could not load categories');
  return data ?? [];
}

export interface ProductQuery {
  categoryId?: string;
  search?: string;
  minPrice?: number;
  maxPrice?: number;
  sort?: 'newest' | 'price_asc' | 'price_desc';
  limit?: number;
  featured?: boolean;
}

export async function fetchPublishedProducts(query: ProductQuery = {}): Promise<Product[]> {
  let builder = supabase
    .from('products')
    .select(PRODUCT_CARD_SELECT)
    .eq('is_published', true)
    .eq('status', 'active')
    .gt('stock', 0);

  if (query.categoryId) builder = builder.eq('category_id', query.categoryId);
  if (query.search) {
    const term = query.search.trim().replace(/[%,()]/g, ' ');
    if (term) builder = builder.ilike('title', `%${term}%`);
  }
  if (query.minPrice !== undefined) builder = builder.gte('price', query.minPrice);
  if (query.maxPrice !== undefined) builder = builder.lte('price', query.maxPrice);

  switch (query.sort) {
    case 'price_asc':
      builder = builder.order('price', { ascending: true });
      break;
    case 'price_desc':
      builder = builder.order('price', { ascending: false });
      break;
    default:
      builder = builder.order('created_at', { ascending: false });
  }

  builder = builder.limit(query.limit ?? 24);

  const { data, error } = await builder;
  if (error) throw new Error('Could not load products');
  return (data ?? []).map(mapCard);
}

export async function fetchProductBySlug(slug: string): Promise<Product | null> {
  const { data, error } = await supabase
    .from('products')
    .select(
      `${PRODUCT_CARD_SELECT},
      product_images (id, url, sort_order)`
    )
    .eq('slug', slug)
    .eq('is_published', true)
    .maybeSingle();

  if (error) throw new Error('Could not load this product');
  if (!data) return null;
  const images = (data.product_images ?? []).slice().sort((a: any, b: any) => a.sort_order - b.sort_order);
  return { ...(data as unknown as Product), product_images: images };
}

export async function fetchProductsByIds(ids: string[]): Promise<Product[]> {
  if (ids.length === 0) return [];
  const { data, error } = await supabase
    .from('products')
    .select(PRODUCT_CARD_SELECT)
    .in('id', ids);
  if (error) throw new Error('Could not load products');
  return (data ?? []).map(mapCard);
}

export interface StorefrontQuery {
  categoryId?: string;
  sort?: 'newest' | 'price_asc' | 'price_desc';
  limit?: number;
}

export async function fetchStorefrontProducts(
  vendorId: string,
  query: StorefrontQuery = {}
): Promise<Product[]> {
  let builder = supabase
    .from('products')
    .select(PRODUCT_CARD_SELECT)
    .eq('vendor_id', vendorId)
    .eq('is_published', true)
    .eq('status', 'active');

  if (query.categoryId) builder = builder.eq('category_id', query.categoryId);

  switch (query.sort) {
    case 'price_asc':
      builder = builder.order('price', { ascending: true });
      break;
    case 'price_desc':
      builder = builder.order('price', { ascending: false });
      break;
    default:
      builder = builder.order('created_at', { ascending: false });
  }

  builder = builder.limit(query.limit ?? 24);

  const { data, error } = await builder;
  if (error) throw new Error('Could not load store products');
  return (data ?? []).map(mapCard);
}
