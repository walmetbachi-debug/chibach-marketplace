import { supabase } from '@/lib/supabase';
import type {
  CartItem,
  CustomerAddress,
  Order,
  OrderStatus,
  OrderStatusHistoryEntry,
  PaymentMethod,
} from '@/lib/types';
import { DEFAULT_DELIVERY_FEE } from '@/lib/utils';

export interface CheckoutPayload {
  items: CartItem[];
  address: CustomerAddress;
  customerNote?: string;
  paymentMethod: PaymentMethod;
}

export interface CheckoutResult {
  orders: Order[];
}

interface OrderRow {
  id: string;
  order_reference: string;
  vendor_id: string;
  status: string;
}

/**
 * Splits the cart into one order per vendor, as required by the marketplace
 * business rule. Delivery fee is charged per order (per vendor shipment).
 */
export async function checkout({ items, address, customerNote, paymentMethod }: CheckoutPayload): Promise<CheckoutResult> {
  const validItems = items.filter(
    (item) => item.products && item.products.is_published && item.products.status === 'active'
  );
  if (validItems.length === 0) {
    throw new Error('Your cart is empty');
  }

  const byVendor = new Map<string, CartItem[]>();
  for (const item of validItems) {
    const vendorId = item.products!.vendor_id;
    const list = byVendor.get(vendorId) ?? [];
    list.push(item);
    byVendor.set(vendorId, list);
  }

  const createdOrders: Order[] = [];

  for (const [vendorId, vendorItems] of byVendor) {
    const itemsSubtotal = vendorItems.reduce(
      (sum, item) => sum + item.unit_price * item.quantity,
      0
    );
    const deliveryFee = DEFAULT_DELIVERY_FEE;

    const { data: order, error: orderError } = await supabase
      .from('orders')
      .insert({
        vendor_id: vendorId,
        payment_method: paymentMethod,
        delivery_full_name: address.full_name,
        delivery_phone: address.phone,
        delivery_state: address.state,
        delivery_lga: address.lga,
        delivery_street_address: address.street_address,
        items_subtotal: itemsSubtotal,
        delivery_fee: deliveryFee,
        total: itemsSubtotal + deliveryFee,
        customer_note: customerNote?.trim() ? customerNote.trim() : null,
      })
      .select('id, order_reference, vendor_id, status, payment_method, payment_status')
      .single();

    if (orderError || !order) {
      throw new Error('Checkout failed while creating your order. You have not been charged.');
    }

    const orderRow = order as OrderRow;
    const rows = vendorItems.map((item) => ({
      order_id: orderRow.id,
      product_id: item.product_id,
      vendor_id: vendorId,
      product_title: item.products!.title,
      product_image_url: item.products!.primary_image_url,
      unit_price: item.unit_price,
      quantity: item.quantity,
      line_total: item.unit_price * item.quantity,
    }));

    const { error: itemsError } = await supabase.from('order_items').insert(rows);
    if (itemsError) {
      throw new Error(
        `Checkout failed while saving items for order ${orderRow.order_reference}. Please contact support.`
      );
    }

    createdOrders.push({
      id: orderRow.id,
      order_reference: orderRow.order_reference,
      customer_id: '',
      vendor_id: vendorId,
      status: orderRow.status as OrderStatus,
      payment_method: orderRow.payment_method as PaymentMethod,
      payment_status: 'unpaid',
      paid_at: null,
      delivery_full_name: address.full_name,
      delivery_phone: address.phone,
      delivery_state: address.state,
      delivery_lga: address.lga,
      delivery_street_address: address.street_address,
      items_subtotal: itemsSubtotal,
      delivery_fee: deliveryFee,
      total: itemsSubtotal + deliveryFee,
      customer_note: customerNote ?? null,
      created_at: new Date().toISOString(),
      updated_at: new Date().toISOString(),
    });
  }

  return { orders: createdOrders };
}

export async function fetchCustomerOrders(): Promise<Order[]> {
  const { data, error } = await supabase
    .from('orders')
    .select(
      `id, order_reference, customer_id, vendor_id, status, payment_method, payment_status, paid_at,
       delivery_full_name, delivery_phone, delivery_state, delivery_lga, delivery_street_address,
       items_subtotal, delivery_fee, total, customer_note, created_at, updated_at,
       vendor_profiles (id, store_name, slug),
       order_items (id, order_id, product_id, vendor_id, product_title, product_image_url, unit_price, quantity, line_total, order_item_status),
       payments (id, order_id, provider_reference, method, status, amount_kobo, currency, paid_at)`
    )
    .order('created_at', { ascending: false });
  if (error) throw new Error('Could not load your orders');
  return (data ?? []) as unknown as Order[];
}

export async function cancelOrder(orderId: string): Promise<void> {
  const { error } = await supabase
    .from('orders')
    .update({ status: 'cancelled', cancelled_at: new Date().toISOString() })
    .eq('id', orderId)
    .eq('status', 'pending');
  if (error) throw new Error('This order can no longer be cancelled');
}

export async function fetchOrderHistory(orderIds: string[]): Promise<OrderStatusHistoryEntry[]> {
  if (orderIds.length === 0) return [];
  const { data, error } = await supabase
    .from('order_status_history')
    .select('*')
    .in('order_id', orderIds)
    .order('created_at', { ascending: true });
  if (error) return [];
  return data ?? [];
}

export async function updateOrderStatus(
  orderId: string,
  status: OrderStatus
): Promise<void> {
  const stamp: Partial<Record<string, string>> = {};
  if (status === 'confirmed') stamp.confirmed_at = new Date().toISOString();
  if (status === 'shipped') stamp.shipped_at = new Date().toISOString();
  if (status === 'delivered') stamp.delivered_at = new Date().toISOString();
  if (status === 'cancelled') stamp.cancelled_at = new Date().toISOString();

  const { error } = await supabase.from('orders').update({ status, ...stamp }).eq('id', orderId);
  if (error) throw new Error('Could not update the order status');
}

export async function fetchVendorOrders(vendorProfileId?: string): Promise<Order[]> {
  let builder = supabase
    .from('orders')
    .select(
      `id, order_reference, customer_id, vendor_id, status, payment_method, payment_status, paid_at,
       delivery_full_name, delivery_phone, delivery_state, delivery_lga, delivery_street_address,
       items_subtotal, delivery_fee, total, customer_note, created_at, updated_at,
       profiles (id, full_name, email, phone),
       order_items (id, order_id, product_id, vendor_id, product_title, product_image_url, unit_price, quantity, line_total, order_item_status),
       payments (id, order_id, provider_reference, method, status, amount_kobo, currency, paid_at)`
    )
    .order('created_at', { ascending: false });
  if (vendorProfileId) builder = builder.eq('vendor_id', vendorProfileId);
  const { data, error } = await builder;
  if (error) throw new Error('Could not load store orders');
  return (data ?? []) as unknown as Order[];
}

export async function fetchAllOrders(): Promise<Order[]> {
  const { data, error } = await supabase
    .from('orders')
    .select(
      `id, order_reference, customer_id, vendor_id, status, payment_method, payment_status, paid_at,
       delivery_full_name, delivery_phone, delivery_state, delivery_lga, delivery_street_address,
       items_subtotal, delivery_fee, total, customer_note, created_at, updated_at,
       vendor_profiles (id, store_name, slug),
       profiles (id, full_name, email, phone),
       order_items (id, order_id, product_id, vendor_id, product_title, product_image_url, unit_price, quantity, line_total, order_item_status),
       payments (id, order_id, provider_reference, method, status, amount_kobo, currency, paid_at)`
    )
    .order('created_at', { ascending: false })
    .limit(200);
  if (error) throw new Error('Could not load marketplace orders');
  return (data ?? []) as unknown as Order[];
}
