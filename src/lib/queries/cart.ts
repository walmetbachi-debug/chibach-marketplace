import { supabase } from '@/lib/supabase';
import type { CartItem } from '@/lib/types';

export async function fetchCart(): Promise<CartItem[]> {
  const { data, error } = await supabase
    .from('cart_items')
    .select(
      `id, user_id, product_id, quantity, unit_price, created_at,
       products (id, title, slug, price, stock, primary_image_url, is_published, status, vendor_id,
         vendor_profiles (id, store_name, slug))`
    )
    .order('created_at', { ascending: true });
  if (error) throw new Error('Could not load your cart');
  return ((data ?? []) as any[]).filter((item) => item.products).map((item) => item as CartItem);
}

export async function addToCart(productId: string, quantity: number): Promise<void> {
  const { error } = await supabase
    .from('cart_items')
    .upsert(
      { product_id: productId, quantity },
      { onConflict: 'user_id,product_id', ignoreDuplicates: false }
    );
  if (error) throw new Error('Could not add this item to your cart');
}

export async function updateCartQuantity(cartItemId: string, quantity: number): Promise<void> {
  if (quantity < 1) {
    return removeFromCart(cartItemId);
  }
  const { error } = await supabase.from('cart_items').update({ quantity }).eq('id', cartItemId);
  if (error) throw new Error('Could not update the quantity');
}

export async function removeFromCart(cartItemId: string): Promise<void> {
  const { error } = await supabase.from('cart_items').delete().eq('id', cartItemId);
  if (error) throw new Error('Could not remove the item');
}

export async function clearCart(): Promise<void> {
  const { error } = await supabase.from('cart_items').delete().neq('id', '00000000-0000-0000-0000-000000000000');
  if (error) throw new Error('Could not clear your cart');
}
