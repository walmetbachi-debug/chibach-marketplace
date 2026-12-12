import { supabase } from '@/lib/supabase';
import type { CustomerAddress } from '@/lib/types';

export async function fetchAddresses(): Promise<CustomerAddress[]> {
  const { data, error } = await supabase
    .from('customer_addresses')
    .select('*')
    .order('is_default', { ascending: false })
    .order('created_at', { ascending: false });
  if (error) throw new Error('Could not load your addresses');
  return data ?? [];
}

export async function createAddress(
  input: Omit<CustomerAddress, 'id' | 'user_id'>
): Promise<CustomerAddress> {
  const { data, error } = await supabase
    .from('customer_addresses')
    .insert(input)
    .select('*')
    .single();
  if (error) throw new Error('Could not save the address');
  return data as CustomerAddress;
}

export async function updateAddress(
  id: string,
  input: Partial<Omit<CustomerAddress, 'id' | 'user_id'>>
): Promise<void> {
  const { error } = await supabase.from('customer_addresses').update(input).eq('id', id);
  if (error) throw new Error('Could not update the address');
}

export async function deleteAddress(id: string): Promise<void> {
  const { error } = await supabase.from('customer_addresses').delete().eq('id', id);
  if (error) throw new Error('Could not delete the address');
}
