import { supabase } from '@/lib/supabase';
import type { Product, ProductImage } from '@/lib/types';
import { slugify } from '@/lib/utils';

export interface VendorProductRow extends Product {
  product_images?: Pick<ProductImage, 'id' | 'url' | 'sort_order'>[] | null;
}

export async function fetchVendorProducts(vendorProfileId: string): Promise<VendorProductRow[]> {
  const { data, error } = await supabase
    .from('products')
    .select('*, product_images (id, url, sort_order), categories (id, name, slug)')
    .eq('vendor_id', vendorProfileId)
    .order('created_at', { ascending: false });
  if (error) throw new Error('Could not load your products');
  return (data ?? []) as VendorProductRow[];
}

export interface SaveProductInput {
  title: string;
  description: string;
  price: number;
  stock: number;
  categoryId: string | null;
  status: 'active' | 'inactive';
  isPublished: boolean;
  images: string[];
}

function productPayload(vendorProfileId: string, input: SaveProductInput) {
  return {
    vendor_id: vendorProfileId,
    title: input.title.trim(),
    description: input.description.trim() || null,
    price: input.price,
    stock: input.stock,
    category_id: input.categoryId,
    status: input.status,
    is_published: input.isPublished,
  };
}

export async function createProduct(
  vendorProfileId: string,
  input: SaveProductInput
): Promise<Product> {
  const baseSlug = slugify(input.title) || 'product';
  const slug = `${baseSlug}-${Math.random().toString(36).slice(2, 7)}`;

  const { data, error } = await supabase
    .from('products')
    .insert({ ...productPayload(vendorProfileId, input), slug })
    .select('*')
    .single();
  if (error) throw new Error(error.message || 'Could not create the product');

  if (input.images.length > 0) {
    await replaceProductImages(data.id, input.images);
  }
  return data as Product;
}

export async function updateProduct(
  productId: string,
  input: SaveProductInput
): Promise<void> {
  const { error } = await supabase
    .from('products')
    .update(productPayload('', input))
    .eq('id', productId);
  if (error) throw new Error(error.message || 'Could not update the product');

  await replaceProductImages(productId, input.images);
}

async function replaceProductImages(productId: string, images: string[]): Promise<void> {
  const { error: deleteError } = await supabase
    .from('product_images')
    .delete()
    .eq('product_id', productId);
  if (deleteError) throw new Error('Could not update product images');

  if (images.length === 0) return;

  const { error: insertError } = await supabase.from('product_images').insert(
    images.map((url, index) => ({
      product_id: productId,
      url,
      sort_order: index,
    }))
  );
  if (insertError) throw new Error('Could not save product images');
}

export async function deleteProduct(productId: string): Promise<void> {
  const { error } = await supabase.from('products').delete().eq('id', productId);
  if (error) throw new Error('Could not delete the product');
}

export async function setProductPublished(
  productId: string,
  published: boolean
): Promise<void> {
  const { error } = await supabase
    .from('products')
    .update({ is_published: published })
    .eq('id', productId);
  if (error) throw new Error(error.message || 'Could not change publishing state');
}

export async function setProductAdminHidden(productId: string, hidden: boolean): Promise<void> {
  const { error } = await supabase
    .from('products')
    .update({ status: hidden ? 'inactive' : 'active' })
    .eq('id', productId);
  if (error) throw new Error('Could not update the product');
}

export async function uploadProductImage(file: File, userId: string): Promise<string> {
  const ext = file.name.split('.').pop()?.toLowerCase() || 'jpg';
  const path = `${userId}/${Date.now()}-${Math.random().toString(36).slice(2, 8)}.${ext}`;

  const { error } = await supabase.storage.from('product-images').upload(path, file, {
    cacheControl: '3600',
    upsert: false,
  });
  if (error) throw new Error('Image upload failed. Please try again.');

  const { data } = supabase.storage.from('product-images').getPublicUrl(path);
  return data.publicUrl;
}

export async function uploadVerificationDocument(
  file: File,
  userId: string,
  kind: 'id' | 'business' | 'utility'
): Promise<string> {
  const ext = file.name.split('.').pop()?.toLowerCase() || 'pdf';
  const path = `${userId}/${kind}-${Date.now()}.${ext}`;

  const { error } = await supabase.storage.from('vendor-documents').upload(path, file, {
    cacheControl: '3600',
    upsert: false,
  });
  if (error) throw new Error('Document upload failed. Please try again.');
  return path;
}

export async function createSignedDocumentUrl(path: string): Promise<string> {
  const { data, error } = await supabase.storage
    .from('vendor-documents')
    .createSignedUrl(path, 300);
  if (error) throw new Error('Could not open the document');
  return data.signedUrl;
}
