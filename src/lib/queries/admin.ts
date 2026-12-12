import { supabase } from '@/lib/supabase';
import type { Profile } from '@/lib/types';

export async function fetchProfiles(): Promise<Profile[]> {
  const { data, error } = await supabase
    .from('profiles')
    .select('*')
    .order('created_at', { ascending: false })
    .limit(300);
  if (error) throw new Error('Could not load accounts');
  return data ?? [];
}

export async function setAccountSuspension(userId: string, suspended: boolean): Promise<void> {
  const { error } = await supabase
    .from('profiles')
    .update({ is_suspended: suspended })
    .eq('id', userId);
  if (error) throw new Error('Could not update the account');
}
