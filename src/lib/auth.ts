import { supabase } from './supabase';
import type { Profile, UserRole } from './types';
import { createVendorProfileWithGps } from './queries/vendors';
import { slugify } from './utils';

export interface VendorStoreDraft {
  storeName: string;
  businessCategory: string;
  businessAddress: string;
  state: string;
  lga: string;
  gpsLatitude: number;
  gpsLongitude: number;
  gpsAccuracyMeters: number;
}

export interface SignUpInput {
  email: string;
  password: string;
  fullName: string;
  phone: string;
  accountType: 'customer' | 'vendor';
  storeDraft?: VendorStoreDraft;
}

export async function signUp({ email, password, fullName, phone, accountType, storeDraft }: SignUpInput): Promise<{ needsEmailConfirmation: boolean }> {
  const { data, error } = await supabase.auth.signUp({
    email,
    password,
    options: {
      data: {
        full_name: fullName.trim(),
        phone: phone.trim(),
        // Role is derived server-side in the handle_new_user trigger from
        // this flag; 'admin' or any other value falls back to 'customer'.
        account_type: accountType,
      },
    },
  });
  if (error) {
    if (error.message.includes('already registered')) {
      throw new Error('An account with this email already exists. Try signing in instead.');
    }
    throw new Error(error.message);
  }

  // Vendor registration also creates the store row with GPS coordinates and
  // enters the existing verification workflow.
  if (accountType === 'vendor' && storeDraft && data.user) {
    const baseSlug = slugify(storeDraft.storeName) || 'store';
    const slug = `${baseSlug}-${Math.random().toString(36).slice(2, 7)}`;
    await createVendorProfileWithGps({
      vendor_id: data.user.id,
      store_name: storeDraft.storeName,
      slug,
      description: null,
      phone: phone.trim(),
      state: storeDraft.state,
      lga: storeDraft.lga,
      business_address: storeDraft.businessAddress,
      business_category: storeDraft.businessCategory,
      gps_latitude: storeDraft.gpsLatitude,
      gps_longitude: storeDraft.gpsLongitude,
      gps_captured_at: new Date().toISOString(),
    });
  }

  return { needsEmailConfirmation: !data.session };
}

export async function signIn(email: string, password: string): Promise<void> {
  const { error } = await supabase.auth.signInWithPassword({ email, password });
  if (error) {
    if (error.message.includes('Invalid login credentials')) {
      throw new Error('Incorrect email or password. Please try again.');
    }
    throw new Error(error.message);
  }
}

export async function signOut(): Promise<void> {
  const { error } = await supabase.auth.signOut();
  if (error) throw new Error('Could not sign out. Please try again.');
}

export async function fetchProfile(userId: string): Promise<Profile | null> {
  const { data, error } = await supabase
    .from('profiles')
    .select('*')
    .eq('id', userId)
    .maybeSingle();
  if (error) throw new Error('Could not load your account');
  return (data as Profile) ?? null;
}

export async function updateProfile(userId: string, updates: { full_name: string; phone: string }): Promise<void> {
  const { error } = await supabase.from('profiles').update(updates).eq('id', userId);
  if (error) throw new Error('Could not save your profile');
}

export async function getRoleForUser(userId: string): Promise<UserRole | null> {
  const { data } = await supabase
    .from('profiles')
    .select('role')
    .eq('id', userId)
    .maybeSingle();
  return (data?.role as UserRole) ?? null;
}
