import { supabase } from '@/lib/supabase';
import type { VendorProfile, VendorVerification, VendorType } from '@/lib/types';
import { slugify } from '@/lib/utils';

export async function fetchOwnVendorProfile(): Promise<VendorProfile | null> {
  const { data, error } = await supabase
    .from('vendor_profiles')
    .select('*')
    .maybeSingle();
  if (error) throw new Error('Could not load your store');
  return (data as VendorProfile) ?? null;
}

export async function fetchVendorBySlug(slug: string): Promise<VendorProfile | null> {
  const { data, error } = await supabase
    .from('vendor_profiles')
    .select('*')
    .eq('slug', slug)
    .maybeSingle();
  if (error) throw new Error('Could not load this store');
  return (data as VendorProfile) ?? null;
}

/** Public directory: only approved, non-suspended stores (also enforced by RLS). */
export async function fetchVendors(): Promise<VendorProfile[]> {
  const { data, error } = await supabase
    .from('vendor_profiles')
    .select('*')
    .eq('verification_status', 'approved')
    .eq('is_suspended', false)
    .order('created_at', { ascending: false });
  if (error) throw new Error('Could not load vendors');
  return (data ?? []) as VendorProfile[];
}

export async function fetchVendorById(id: string): Promise<VendorProfile | null> {
  const { data, error } = await supabase
    .from('vendor_profiles')
    .select('*')
    .eq('id', id)
    .maybeSingle();
  if (error) throw new Error('Could not load this store');
  return (data as VendorProfile) ?? null;
}

export interface CreateStoreInput {
  storeName: string;
  vendorType: VendorType;
  description?: string;
  phone: string;
  state: string;
  lga: string;
  businessAddress: string;
}

export interface CreateStoreWithGpsInput {
  vendor_id: string;
  store_name: string;
  slug: string;
  description: string | null;
  phone: string;
  state: string;
  lga: string;
  business_address: string;
  business_category: string;
  gps_latitude: number;
  gps_longitude: number;
  gps_captured_at: string;
}

/**
 * Creates a store during vendor signup, including GPS coordinates captured
 * at registration. Coordinates are informational — verification is still
 * required before selling.
 */
export async function createVendorProfileWithGps(input: CreateStoreWithGpsInput): Promise<VendorProfile> {
  const { data, error } = await supabase
    .from('vendor_profiles')
    .insert({
      vendor_id: input.vendor_id,
      store_name: input.store_name,
      slug: input.slug,
      description: input.description,
      phone: input.phone,
      state: input.state,
      lga: input.lga,
      business_address: input.business_address,
      business_category: input.business_category || null,
      gps_latitude: input.gps_latitude,
      gps_longitude: input.gps_longitude,
      gps_captured_at: input.gps_captured_at,
      vendor_type: 'individual',
      verification_status: 'not_submitted',
    })
    .select('*')
    .single();

  if (error) throw new Error('Account created but your store could not be set up. Contact support.');
  return data as VendorProfile;
}

export async function createVendorProfile(input: CreateStoreInput): Promise<VendorProfile> {
  const baseSlug = slugify(input.storeName) || 'store';
  const slug = `${baseSlug}-${Math.random().toString(36).slice(2, 7)}`;

  const { data, error } = await supabase
    .from('vendor_profiles')
    .insert({
      store_name: input.storeName.trim(),
      slug,
      vendor_type: input.vendorType,
      description: input.description?.trim() || null,
      phone: input.phone.trim(),
      state: input.state,
      lga: input.lga.trim(),
      business_address: input.businessAddress.trim(),
    })
    .select('*')
    .single();

  if (error) throw new Error('Could not create your store');
  return data as VendorProfile;
}

export async function updateVendorProfile(
  id: string,
  updates: Partial<Pick<VendorProfile, 'store_name' | 'description' | 'phone' | 'state' | 'lga' | 'business_address' | 'logo_url' | 'banner_url'>>
): Promise<void> {
  const { error } = await supabase.from('vendor_profiles').update(updates).eq('id', id);
  if (error) throw new Error('Could not update your store');
}

export async function fetchOwnVerification(): Promise<VendorVerification | null> {
  const { data, error } = await supabase
    .from('vendor_verifications')
    .select('*')
    .maybeSingle();
  if (error) throw new Error('Could not load your verification');
  return (data as VendorVerification) ?? null;
}

export interface VerificationInput {
  vendorType: VendorType;
  fullName: string;
  phone: string;
  bvnLast4?: string;
  idDocumentPath: string;
  businessName?: string;
  businessRcNumber?: string;
  businessDocumentPath?: string;
  utilityDocumentPath?: string;
}

export async function submitVerification(input: VerificationInput): Promise<void> {
  const { error } = await supabase.from('vendor_verifications').insert({
    vendor_type: input.vendorType,
    full_name: input.fullName.trim(),
    phone: input.phone.trim(),
    bvn_last4: input.bvnLast4?.trim() || null,
    id_document_path: input.idDocumentPath,
    business_name: input.businessName?.trim() || null,
    business_rc_number: input.businessRcNumber?.trim() || null,
    business_document_path: input.businessDocumentPath || null,
    utility_document_path: input.utilityDocumentPath || null,
    status: 'pending',
  });
  if (error) throw new Error('Could not submit your verification');

  const { error: statusError } = await supabase
    .from('vendor_profiles')
    .update({ verification_status: 'pending' })
    .eq('id', (await fetchOwnVendorProfile())?.id ?? '');
  if (statusError) throw new Error('Verification submitted but the status could not be updated');
}

export interface AdminVerificationRow extends VendorVerification {
  vendor_profiles: Pick<VendorProfile, 'id' | 'store_name' | 'slug' | 'vendor_id'> | null;
}

export async function fetchAllVerifications(): Promise<AdminVerificationRow[]> {
  const { data, error } = await supabase
    .from('vendor_verifications')
    .select('*, vendor_profiles (id, store_name, slug, vendor_id)')
    .order('created_at', { ascending: false });
  if (error) throw new Error('Could not load verification submissions');
  return (data ?? []) as AdminVerificationRow[];
}

export async function reviewVerification(
  verificationId: string,
  vendorId: string,
  decision: 'approved' | 'rejected',
  note?: string
): Promise<void> {
  const { error: verificationError } = await supabase
    .from('vendor_verifications')
    .update({
      status: decision,
      review_note: note?.trim() || null,
      reviewed_by: (await supabase.auth.getUser()).data.user?.id,
      reviewed_at: new Date().toISOString(),
    })
    .eq('id', verificationId);
  if (verificationError) throw new Error('Could not record the review decision');

  const { error: storeError } = await supabase
    .from('vendor_profiles')
    .update({ verification_status: decision })
    .eq('vendor_id', vendorId);
  if (storeError) throw new Error('Decision recorded but the store status could not be updated');
}

export async function setVendorSuspension(vendorId: string, suspended: boolean): Promise<void> {
  const { error } = await supabase
    .from('vendor_profiles')
    .update({ is_suspended: suspended })
    .eq('vendor_id', vendorId);
  if (error) throw new Error('Could not update the vendor suspension');
}
