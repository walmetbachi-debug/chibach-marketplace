export type UserRole = 'customer' | 'vendor' | 'admin';

export type VerificationStatus = 'not_submitted' | 'pending' | 'approved' | 'rejected';

export type VendorType = 'individual' | 'registered_business';

export type ProductStatus = 'active' | 'inactive' | 'sold_out';

export type OrderStatus =
  | 'pending'
  | 'confirmed'
  | 'processing'
  | 'shipped'
  | 'delivered'
  | 'cancelled';

export type PaymentMethod = 'pay_on_delivery' | 'card' | 'bank_transfer';

export type PaymentStatus = 'unpaid' | 'pending' | 'paid' | 'failed';

export interface PaymentRecord {
  id: string;
  order_id: string;
  provider_reference: string;
  method: PaymentMethod;
  status: 'pending' | 'successful' | 'failed' | 'cancelled' | 'abandoned';
  amount_kobo: number;
  currency: string;
  paid_at: string | null;
}

export interface Profile {
  id: string;
  email: string | null;
  full_name: string | null;
  phone: string | null;
  role: UserRole;
  is_suspended: boolean;
  created_at: string;
}

export interface Category {
  id: string;
  name: string;
  slug: string;
  description: string | null;
  icon: string | null;
}

export interface VendorProfile {
  id: string;
  vendor_id: string;
  vendor_type: VendorType;
  store_name: string;
  slug: string;
  description: string | null;
  logo_url: string | null;
  banner_url: string | null;
  phone: string | null;
  state: string | null;
  lga: string | null;
  business_address: string | null;
  verification_status: VerificationStatus;
  verification_note: string | null;
  is_suspended: boolean;
  rating: number;
  created_at: string;
  updated_at: string;
}

export interface VendorVerification {
  id: string;
  vendor_id: string;
  vendor_type: VendorType;
  full_name: string;
  phone: string;
  bvn_last4: string | null;
  id_document_path: string | null;
  business_name: string | null;
  business_rc_number: string | null;
  business_document_path: string | null;
  utility_document_path: string | null;
  status: 'pending' | 'approved' | 'rejected';
  review_note: string | null;
  reviewed_at: string | null;
  created_at: string;
}

export interface Product {
  id: string;
  vendor_id: string;
  category_id: string | null;
  title: string;
  slug: string;
  description: string | null;
  price: number;
  stock: number;
  status: ProductStatus;
  is_published: boolean;
  primary_image_url: string | null;
  created_at: string;
  updated_at: string;
  vendor_profiles?: Pick<
    VendorProfile,
    'id' | 'store_name' | 'slug' | 'verification_status' | 'state' | 'lga'
  > | null;
  categories?: Pick<Category, 'id' | 'name' | 'slug'> | null;
  product_images?: Pick<ProductImage, 'id' | 'url' | 'sort_order'>[] | null;
}

export interface ProductImage {
  id: string;
  product_id: string;
  url: string;
  sort_order: number;
}

export interface CustomerAddress {
  id: string;
  user_id: string;
  label: string | null;
  full_name: string;
  phone: string;
  state: string;
  lga: string;
  street_address: string;
  is_default: boolean;
}

export interface CartItem {
  id: string;
  user_id: string;
  product_id: string;
  quantity: number;
  unit_price: number;
  created_at: string;
  products:
    | {
        id: string;
        title: string;
        slug: string;
        price: number;
        stock: number;
        primary_image_url: string | null;
        is_published: boolean;
        status: ProductStatus;
        vendor_id: string;
        vendor_profiles: Pick<VendorProfile, 'id' | 'store_name' | 'slug'> | null;
      }
    | null;
}

export interface Order {
  id: string;
  order_reference: string;
  customer_id: string;
  vendor_id: string;
  status: OrderStatus;
  payment_method: PaymentMethod;
  payment_status: PaymentStatus;
  paid_at: string | null;
  delivery_full_name: string;
  delivery_phone: string;
  delivery_state: string;
  delivery_lga: string;
  delivery_street_address: string;
  items_subtotal: number;
  delivery_fee: number;
  total: number;
  customer_note: string | null;
  created_at: string;
  updated_at: string;
  vendor_profiles?: Pick<VendorProfile, 'id' | 'store_name' | 'slug'> | null;
  profiles?: Pick<Profile, 'id' | 'full_name' | 'email' | 'phone'> | null;
  order_items?: OrderItem[] | null;
  payments?: PaymentRecord[] | null;
}

export interface OrderItem {
  id: string;
  order_id: string;
  product_id: string | null;
  vendor_id: string;
  product_title: string;
  product_image_url: string | null;
  unit_price: number;
  quantity: number;
  line_total: number;
  order_item_status: OrderStatus;
}

export interface OrderStatusHistoryEntry {
  id: string;
  order_id: string;
  previous_status: string | null;
  new_status: string;
  note: string | null;
  created_at: string;
}
