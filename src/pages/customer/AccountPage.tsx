import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Plus, Trash2, Star } from 'lucide-react';
import { useAuth } from '@/lib/AuthContext';
import {
  fetchAddresses,
  createAddress,
  deleteAddress,
} from '@/lib/queries/addresses';
import { updateProfile } from '@/lib/auth';
import { NIGERIAN_STATES, formatDate } from '@/lib/utils';
import {
  Button,
  Card,
  Input,
  Select,
  Spinner,
  EmptyState,
  ErrorState,
} from '@/components/ui/primitives';
import type { CustomerAddress } from '@/lib/types';

const emptyForm = {
  label: '',
  full_name: '',
  phone: '',
  state: 'Lagos',
  lga: '',
  street_address: '',
  is_default: false,
};

export function AccountPage() {
  const { profile, session, refreshProfile } = useAuth();
  const navigate = useNavigate();

  const [fullName, setFullName] = useState('');
  const [phone, setPhone] = useState('');
  const [savingProfile, setSavingProfile] = useState(false);
  const [profileMessage, setProfileMessage] = useState<string | null>(null);

  const [addresses, setAddresses] = useState<CustomerAddress[]>([]);
  const [loadingAddresses, setLoadingAddresses] = useState(true);
  const [addressError, setAddressError] = useState<string | null>(null);
  const [showAddressForm, setShowAddressForm] = useState(false);
  const [addressForm, setAddressForm] = useState(emptyForm);
  const [savingAddress, setSavingAddress] = useState(false);
  const [addressMessage, setAddressMessage] = useState<string | null>(null);

  useEffect(() => {
    if (profile) {
      setFullName(profile.full_name ?? '');
      setPhone(profile.phone ?? '');
    }
  }, [profile]);

  useEffect(() => {
    let cancelled = false;
    fetchAddresses()
      .then((rows) => {
        if (!cancelled) setAddresses(rows);
      })
      .catch((err) => {
        if (!cancelled) setAddressError(err instanceof Error ? err.message : 'Could not load addresses');
      })
      .finally(() => {
        if (!cancelled) setLoadingAddresses(false);
      });
    return () => {
      cancelled = true;
    };
  }, []);

  if (!session) return null;

  async function saveProfile(e: React.FormEvent) {
    e.preventDefault();
    setSavingProfile(true);
    setProfileMessage(null);
    try {
      await updateProfile(session!.user.id, { full_name: fullName.trim(), phone: phone.trim() });
      await refreshProfile();
      setProfileMessage('Profile saved.');
    } catch (err) {
      setProfileMessage(err instanceof Error ? err.message : 'Could not save your profile');
    } finally {
      setSavingProfile(false);
    }
  }

  async function saveAddress(e: React.FormEvent) {
    e.preventDefault();
    setSavingAddress(true);
    setAddressMessage(null);
    try {
      await createAddress({
        label: addressForm.label.trim() || null,
        full_name: addressForm.full_name.trim(),
        phone: addressForm.phone.trim(),
        state: addressForm.state,
        lga: addressForm.lga.trim(),
        street_address: addressForm.street_address.trim(),
        is_default: addressForm.is_default || addresses.length === 0,
      });
      const rows = await fetchAddresses();
      setAddresses(rows);
      setAddressForm(emptyForm);
      setShowAddressForm(false);
      setAddressMessage('Address saved.');
    } catch (err) {
      setAddressMessage(err instanceof Error ? err.message : 'Could not save the address');
    } finally {
      setSavingAddress(false);
    }
  }

  async function removeAddress(id: string) {
    try {
      await deleteAddress(id);
      setAddresses((rows) => rows.filter((row) => row.id !== id));
    } catch (err) {
      setAddressMessage(err instanceof Error ? err.message : 'Could not delete the address');
    }
  }

  return (
    <div className="mx-auto max-w-3xl px-4 py-10 space-y-8">
      <div>
        <h1 className="font-display text-2xl font-bold text-surface-900">My account</h1>
        <p className="mt-1 text-sm text-surface-500">
          {profile?.email} · Member since {profile ? formatDate(profile.created_at) : '…'}
        </p>
      </div>

      {profile?.role === 'vendor' && (
        <Card className="p-4">
          <p className="text-sm text-surface-700">
            You have a vendor account. Manage your storefront from the{' '}
            <button className="font-semibold text-brand-700 hover:underline" onClick={() => navigate('/vendor')}>
              Vendor Hub
            </button>
            .
          </p>
        </Card>
      )}

      <Card className="p-6">
        <h2 className="font-semibold text-surface-900">Profile details</h2>
        <form onSubmit={saveProfile} className="mt-4 space-y-4">
          <div className="grid gap-4 sm:grid-cols-2">
            <Input id="fullName" label="Full name" value={fullName} onChange={(e) => setFullName(e.target.value)} required />
            <Input id="phone" label="Phone number" type="tel" value={phone} onChange={(e) => setPhone(e.target.value)} />
          </div>
          {profileMessage && <p className="text-sm text-emerald-700">{profileMessage}</p>}
          <Button type="submit" loading={savingProfile}>Save profile</Button>
        </form>
      </Card>

      <Card className="p-6">
        <div className="flex items-center justify-between">
          <h2 className="font-semibold text-surface-900">Delivery addresses</h2>
          <Button size="sm" variant="outline" onClick={() => setShowAddressForm((open) => !open)}>
            <Plus className="h-4 w-4" />
            Add address
          </Button>
        </div>

        {addressMessage && <p className="mt-3 text-sm text-emerald-700">{addressMessage}</p>}

        {loadingAddresses ? (
          <Spinner label="Loading addresses" />
        ) : addressError ? (
          <ErrorState message={addressError} />
        ) : addresses.length === 0 && !showAddressForm ? (
          <EmptyState
            icon={<Star className="h-8 w-8" />}
            title="No addresses yet"
            description="Add a delivery address so vendors know where to send your orders."
          />
        ) : (
          <ul className="mt-4 divide-y divide-surface-100">
            {addresses.map((address) => (
              <li key={address.id} className="flex items-start justify-between gap-4 py-3">
                <div>
                  <p className="text-sm font-medium text-surface-900">
                    {address.full_name}
                    {address.is_default && (
                      <span className="ml-2 rounded-full bg-brand-50 px-2 py-0.5 text-xs font-medium text-brand-700 ring-1 ring-brand-200">
                        Default
                      </span>
                    )}
                  </p>
                  <p className="text-sm text-surface-500">
                    {address.street_address}, {address.lga}, {address.state} · {address.phone}
                  </p>
                </div>
                <button
                  onClick={() => removeAddress(address.id)}
                  className="rounded-lg p-2 text-surface-400 hover:bg-red-50 hover:text-red-600"
                  aria-label="Delete address"
                >
                  <Trash2 className="h-4 w-4" />
                </button>
              </li>
            ))}
          </ul>
        )}

        {showAddressForm && (
          <form onSubmit={saveAddress} className="mt-4 space-y-4 rounded-xl bg-surface-50 p-4">
            <div className="grid gap-4 sm:grid-cols-2">
              <Input id="label" label="Label (optional)" placeholder="Home, Office" value={addressForm.label} onChange={(e) => setAddressForm({ ...addressForm, label: e.target.value })} />
              <Input id="aFullName" label="Recipient name" value={addressForm.full_name} onChange={(e) => setAddressForm({ ...addressForm, full_name: e.target.value })} required />
              <Input id="aPhone" label="Phone number" type="tel" value={addressForm.phone} onChange={(e) => setAddressForm({ ...addressForm, phone: e.target.value })} required />
              <Select
                id="aState"
                label="State"
                value={addressForm.state}
                onChange={(e) => setAddressForm({ ...addressForm, state: e.target.value })}
              >
                {NIGERIAN_STATES.map((state) => (
                  <option key={state} value={state}>{state}</option>
                ))}
              </Select>
              <Input id="aLga" label="LGA" value={addressForm.lga} onChange={(e) => setAddressForm({ ...addressForm, lga: e.target.value })} required />
            </div>
            <Input id="aStreet" label="Street address" value={addressForm.street_address} onChange={(e) => setAddressForm({ ...addressForm, street_address: e.target.value })} required />
            <div className="flex gap-2">
              <Button type="submit" loading={savingAddress}>Save address</Button>
              <Button type="button" variant="ghost" onClick={() => setShowAddressForm(false)}>Cancel</Button>
            </div>
          </form>
        )}
      </Card>
    </div>
  );
}
