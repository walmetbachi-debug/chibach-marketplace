import { useEffect, useState } from 'react';
import { NavLink, Route, Routes, Navigate } from 'react-router-dom';
import { Store, ShieldCheck, Package, ShoppingCart } from 'lucide-react';
import { useAuth } from '@/lib/AuthContext';
import { fetchOwnVendorProfile, fetchOwnVerification } from '@/lib/queries/vendors';
import type { VendorProfile, VendorVerification } from '@/lib/types';
import { Spinner, ErrorState } from '@/components/ui/primitives';
import {
  VendorOnboardingPage,
  VendorVerificationPage,
  VerificationStatusCard,
} from './VendorOnboarding';
import { VendorProductsPage } from './VendorProductsPage';
import { VendorOrdersPage } from './VendorOrdersPage';

const tabs = [
  { to: '/vendor', label: 'Overview', icon: Store, end: true },
  { to: '/vendor/products', label: 'Products', icon: Package },
  { to: '/vendor/orders', label: 'Orders', icon: ShoppingCart },
  { to: '/vendor/verification', label: 'Verification', icon: ShieldCheck },
];

function VendorOverview({ store, verification }: { store: VendorProfile; verification: VendorVerification | null }) {
  return (
    <div className="space-y-6">
      <div>
        <h1 className="font-display text-2xl font-bold text-surface-900">{store.store_name}</h1>
        <p className="mt-1 text-sm text-surface-500">
          {store.verification_status === 'approved' && !store.is_suspended
            ? 'Your store is live. Keep your listings accurate to keep the trust badge.'
            : 'Complete verification to publish products and start selling.'}
        </p>
      </div>

      {store.is_suspended && (
        <ErrorState message="Your store has been suspended by Chibach. Contact support to resolve this." />
      )}

      <VerificationStatusCard status={store.verification_status} note={store.verification_note} />

      {verification?.status === 'rejected' && verification.review_note && (
        <ErrorState message={`Your last submission was rejected: ${verification.review_note}`} />
      )}

      <div className="grid gap-4 sm:grid-cols-3">
        <div className="rounded-xl border border-surface-200 bg-white p-5">
          <p className="text-sm text-surface-500">Storefront</p>
          <p className="mt-1 font-semibold text-surface-900">
            {store.verification_status === 'approved' ? 'Live' : 'Pending verification'}
          </p>
        </div>
        <div className="rounded-xl border border-surface-200 bg-white p-5">
          <p className="text-sm text-surface-500">Vendor type</p>
          <p className="mt-1 font-semibold text-surface-900 capitalize">
            {store.vendor_type.replace('_', ' ')}
          </p>
        </div>
        <div className="rounded-xl border border-surface-200 bg-white p-5">
          <p className="text-sm text-surface-500">Location</p>
          <p className="mt-1 font-semibold text-surface-900">
            {[store.lga, store.state].filter(Boolean).join(', ') || 'Not set'}
          </p>
        </div>
      </div>
    </div>
  );
}

export function VendorHubPage() {
  const { profile, refreshProfile } = useAuth();
  const [store, setStore] = useState<VendorProfile | null>(null);
  const [verification, setVerification] = useState<VendorVerification | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  async function load() {
    setLoading(true);
    setError(null);
    try {
      const [storeRow, verificationRow] = await Promise.all([
        fetchOwnVendorProfile(),
        fetchOwnVerification().catch(() => null),
      ]);
      setStore(storeRow);
      setVerification(verificationRow);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not load your store');
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    load();
  }, [profile?.id]);

  if (loading) return <Spinner label="Loading your store" />;
  if (error) return <div className="mx-auto max-w-4xl px-4 py-16"><ErrorState message={error} onRetry={load} /></div>;

  // No store yet: show onboarding
  if (!store) {
    return <VendorOnboardingPage onStoreCreated={() => { load(); refreshProfile(); }} />;
  }

  const canPublish = store.verification_status === 'approved' && !store.is_suspended;

  return (
    <div className="mx-auto max-w-5xl px-4 sm:px-6 py-8">
      <nav className="flex gap-1 overflow-x-auto border-b border-surface-200 pb-2">
        {tabs.map((tab) => (
          <NavLink
            key={tab.to}
            to={tab.to}
            end={tab.end}
            className={({ isActive }) =>
              `inline-flex items-center gap-1.5 whitespace-nowrap rounded-lg px-3 py-2 text-sm font-medium transition-colors ${
                isActive ? 'bg-brand-50 text-brand-700' : 'text-surface-600 hover:bg-surface-100'
              }`
            }
          >
            <tab.icon className="h-4 w-4" />
            {tab.label}
          </NavLink>
        ))}
      </nav>

      <div className="mt-8">
        <Routes>
          <Route index element={<VendorOverview store={store} verification={verification} />} />
          <Route
            path="products"
            element={<VendorProductsPage vendorProfileId={store.id} canPublish={canPublish} />}
          />
          <Route path="orders" element={<VendorOrdersPage />} />
          <Route
            path="verification"
            element={
              store.verification_status === 'approved' ? (
                <Navigate to="/vendor" replace />
              ) : (
                <VendorVerificationPage onSubmitted={() => { load(); refreshProfile(); }} />
              )
            }
          />
          <Route path="*" element={<Navigate to="/vendor" replace />} />
        </Routes>
      </div>
    </div>
  );
}
