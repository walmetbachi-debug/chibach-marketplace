import { useEffect, useState } from 'react';
import { ShieldCheck, XCircle, Eye, PauseCircle, PlayCircle, Ban, CheckCircle2, Banknote } from 'lucide-react';
import { supabase } from '@/lib/supabase';
import {
  fetchAllVerifications,
  reviewVerification,
  setVendorSuspension,
  type AdminVerificationRow,
} from '@/lib/queries/vendors';
import { createSignedDocumentUrl } from '@/lib/queries/vendorProducts';
import { fetchProfiles, setAccountSuspension } from '@/lib/queries/admin';
import { fetchAllOrders } from '@/lib/queries/orders';
import { fetchVendorProducts, setProductAdminHidden, type VendorProductRow } from '@/lib/queries/vendorProducts';
import { formatNaira, formatDateTime, ORDER_STATUS_LABELS, ORDER_STATUS_STYLES, PAYMENT_METHOD_LABELS, PAYMENT_STATUS_LABELS, PAYMENT_STATUS_STYLES, VERIFICATION_LABELS } from '@/lib/utils';
import type { Order, Profile } from '@/lib/types';
import {
  Button,
  Card,
  Badge,
  Spinner,
  EmptyState,
  ErrorState,
  Alert,
} from '@/components/ui/primitives';

function AdminVerifications() {
  const [rows, setRows] = useState<AdminVerificationRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [reviewingId, setReviewingId] = useState<string | null>(null);
  const [docUrl, setDocUrl] = useState<{ label: string; url: string }[] | null>(null);
  const [docError, setDocError] = useState<string | null>(null);

  async function load() {
    setLoading(true);
    try {
      setRows(await fetchAllVerifications());
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not load submissions');
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    load();
  }, []);

  async function decide(row: AdminVerificationRow, decision: 'approved' | 'rejected') {
    const note = decision === 'rejected' ? window.prompt('Reason for rejection (shared with the vendor):') ?? '' : undefined;
    setReviewingId(row.id);
    setError(null);
    try {
      await reviewVerification(row.id, row.vendor_id, decision, note);
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not record the decision');
    } finally {
      setReviewingId(null);
    }
  }

  async function viewDocuments(row: AdminVerificationRow) {
    setDocError(null);
    const entries: { label: string; url: string }[] = [];
    try {
      if (row.id_document_path) {
        entries.push({ label: 'ID document', url: await createSignedDocumentUrl(row.id_document_path) });
      }
      if (row.business_document_path) {
        entries.push({ label: 'CAC document', url: await createSignedDocumentUrl(row.business_document_path) });
      }
      if (row.utility_document_path) {
        entries.push({ label: 'Utility bill', url: await createSignedDocumentUrl(row.utility_document_path) });
      }
      if (entries.length === 0) setDocError('No documents were attached.');
      setDocUrl(entries);
    } catch (err) {
      setDocError(err instanceof Error ? err.message : 'Could not open the documents');
    }
  }

  if (loading) return <Spinner label="Loading submissions" />;

  return (
    <div className="space-y-4">
      <h2 className="font-display text-xl font-bold text-surface-900">Verification review</h2>
      {error && <Alert tone="error">{error}</Alert>}

      {rows.length === 0 ? (
        <EmptyState
          icon={<ShieldCheck className="h-8 w-8" />}
          title="No submissions"
          description="Vendor verification applications will appear here."
        />
      ) : (
        rows.map((row) => (
          <Card key={row.id} className="p-5">
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div>
                <p className="font-semibold text-surface-900">
                  {row.vendor_profiles?.store_name ?? 'Store'}{' '}
                  <span className="ml-1 text-xs font-normal capitalize text-surface-500">
                    ({row.vendor_type.replace('_', ' ')})
                  </span>
                </p>
                <p className="mt-0.5 text-sm text-surface-500">
                  {row.full_name} · {row.phone}
                  {row.business_name && <> · {row.business_name} (RC {row.business_rc_number})</>}
                </p>
                <p className="mt-0.5 text-xs text-surface-400">Submitted {formatDateTime(row.created_at)}</p>
              </div>
              <Badge
                className={
                  row.status === 'pending'
                    ? 'bg-amber-50 text-amber-700 ring-amber-200'
                    : row.status === 'approved'
                      ? 'bg-emerald-50 text-emerald-700 ring-emerald-200'
                      : 'bg-red-50 text-red-700 ring-red-200'
                }
              >
                {VERIFICATION_LABELS[row.status]}
              </Badge>
            </div>

            {docError && <p className="mt-3 text-xs text-red-600">{docError}</p>}
            {docUrl && (
              <div className="mt-3 flex flex-wrap gap-3">
                {docUrl.map((doc) => (
                  <a
                    key={doc.label}
                    href={doc.url}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1.5 rounded-lg border border-surface-300 px-3 py-1.5 text-xs font-medium text-surface-700 hover:bg-surface-100"
                  >
                    <Eye className="h-3.5 w-3.5" /> {doc.label}
                  </a>
                ))}
              </div>
            )}

            <div className="mt-4 flex flex-wrap gap-2">
              <Button size="sm" variant="outline" onClick={() => viewDocuments(row)}>
                <Eye className="h-4 w-4" /> View documents
              </Button>
              {row.status === 'pending' && (
                <>
                  <Button
                    size="sm"
                    loading={reviewingId === row.id}
                    onClick={() => decide(row, 'approved')}
                  >
                    <CheckCircle2 className="h-4 w-4" /> Approve
                  </Button>
                  <Button size="sm" variant="danger" onClick={() => decide(row, 'rejected')}>
                    <XCircle className="h-4 w-4" /> Reject
                  </Button>
                </>
              )}
            </div>
          </Card>
        ))
      )}
    </div>
  );
}

function AdminAccounts() {
  const [profiles, setProfiles] = useState<Profile[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  async function load() {
    setLoading(true);
    try {
      setProfiles(await fetchProfiles());
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not load accounts');
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    load();
  }, []);

  async function toggleSuspend(row: Profile) {
    setError(null);
    try {
      await setAccountSuspension(row.id, !row.is_suspended);
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not update the account');
    }
  }

  if (loading) return <Spinner label="Loading accounts" />;

  return (
    <div className="space-y-4">
      <h2 className="font-display text-xl font-bold text-surface-900">Accounts</h2>
      {error && <Alert tone="error">{error}</Alert>}
      <Card className="divide-y divide-surface-100">
        {profiles.map((row) => (
          <div key={row.id} className="flex flex-wrap items-center justify-between gap-3 p-4">
            <div>
              <p className="text-sm font-medium text-surface-900">
                {row.full_name ?? 'Unnamed'}{' '}
                {row.is_suspended && (
                  <Badge className="bg-red-50 text-red-700 ring-red-200">Suspended</Badge>
                )}
              </p>
              <p className="text-xs text-surface-500">{row.email}</p>
            </div>
            <div className="flex items-center gap-3">
              <Badge
                className={
                  row.role === 'admin'
                    ? 'bg-surface-900 text-white ring-surface-900'
                    : row.role === 'vendor'
                      ? 'bg-brand-50 text-brand-700 ring-brand-200'
                      : 'bg-surface-100 text-surface-700 ring-surface-200'
                }
              >
                {row.role}
              </Badge>
              {row.role !== 'admin' && (
                <Button size="sm" variant="outline" onClick={() => toggleSuspend(row)}>
                  {row.is_suspended ? <PlayCircle className="h-4 w-4" /> : <Ban className="h-4 w-4" />}
                  {row.is_suspended ? 'Restore' : 'Suspend'}
                </Button>
              )}
            </div>
          </div>
        ))}
        {profiles.length === 0 && <EmptyState title="No accounts yet" />}
      </Card>
    </div>
  );
}

function AdminProducts() {
  const [products, setProducts] = useState<VendorProductRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  async function load() {
    setLoading(true);
    try {
      setProducts(await fetchVendorProducts(''));
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not load products');
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    load();
  }, []);

  async function toggleHidden(row: VendorProductRow) {
    setError(null);
    try {
      await setProductAdminHidden(row.id, row.status === 'active');
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not update the product');
    }
  }

  if (loading) return <Spinner label="Loading listings" />;

  return (
    <div className="space-y-4">
      <h2 className="font-display text-xl font-bold text-surface-900">Product listings</h2>
      {error && <Alert tone="error">{error}</Alert>}
      {products.length === 0 ? (
        <EmptyState title="No products yet" description="Vendor listings will appear here." />
      ) : (
        <Card className="divide-y divide-surface-100">
          {products.map((row) => (
            <div key={row.id} className="flex flex-wrap items-center justify-between gap-3 p-4">
              <div className="flex items-center gap-3">
                {row.primary_image_url ? (
                  <img src={row.primary_image_url} alt="" className="h-12 w-12 rounded-lg object-cover" />
                ) : (
                  <div className="h-12 w-12 rounded-lg bg-surface-100" />
                )}
                <div>
                  <p className="text-sm font-medium text-surface-900">{row.title}</p>
                  <p className="text-xs text-surface-500">
                    {formatNaira(Number(row.price))} · {row.stock} in stock
                  </p>
                </div>
              </div>
              <div className="flex items-center gap-3">
                <Badge
                  className={
                    row.status === 'active'
                      ? 'bg-emerald-50 text-emerald-700 ring-emerald-200'
                      : 'bg-surface-100 text-surface-600 ring-surface-200'
                  }
                >
                  {row.status === 'active' ? 'Active' : 'Hidden'}
                </Badge>
                <Button size="sm" variant="outline" onClick={() => toggleHidden(row)}>
                  {row.status === 'active' ? <PauseCircle className="h-4 w-4" /> : <PlayCircle className="h-4 w-4" />}
                  {row.status === 'active' ? 'Hide' : 'Unhide'}
                </Button>
              </div>
            </div>
          ))}
        </Card>
      )}
    </div>
  );
}

function AdminOrders() {
  const [orders, setOrders] = useState<Order[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    fetchAllOrders()
      .then(setOrders)
      .catch((err) => setError(err instanceof Error ? err.message : 'Could not load orders'))
      .finally(() => setLoading(false));
  }, []);

  if (loading) return <Spinner label="Loading orders" />;

  const paymentCounts = orders.reduce<Record<string, number>>((acc, order) => {
    acc[order.payment_status] = (acc[order.payment_status] ?? 0) + 1;
    return acc;
  }, {});

  return (
    <div className="space-y-4">
      <h2 className="font-display text-xl font-bold text-surface-900">Marketplace orders</h2>
      {error && <Alert tone="error">{error}</Alert>}
      <div className="flex flex-wrap gap-2 text-xs">
        {(['unpaid', 'pending', 'paid', 'failed'] as const).map((status) => (
          <span key={status} className={`rounded-full px-2.5 py-1 font-medium ring-1 ${PAYMENT_STATUS_STYLES[status]}`}>
            {PAYMENT_STATUS_LABELS[status]}: {paymentCounts[status] ?? 0}
          </span>
        ))}
      </div>
      {orders.length === 0 ? (
        <EmptyState title="No orders yet" description="Buyer orders will appear here for monitoring." />
      ) : (
        <Card className="divide-y divide-surface-100">
          {orders.map((order) => (
            <div key={order.id} className="flex flex-wrap items-center justify-between gap-3 p-4">
              <div>
                <p className="font-mono text-sm font-semibold text-surface-900">{order.order_reference}</p>
                <p className="text-xs text-surface-500">
                  {order.profiles?.email ?? 'Customer'} → {order.vendor_profiles?.store_name ?? 'Store'} ·{' '}
                  {formatDateTime(order.created_at)}
                </p>
                {(order.payments ?? []).filter((p) => p.status === 'successful').map((p) => (
                  <p key={p.id} className="font-mono text-xs text-surface-500">
                    Transaction: {p.provider_reference} ({PAYMENT_METHOD_LABELS[p.method]})
                  </p>
                ))}
              </div>
              <div className="flex flex-wrap items-center gap-3">
                <span
                  className={`inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-xs font-medium ring-1 ${PAYMENT_STATUS_STYLES[order.payment_status]}`}
                >
                  <Banknote className="h-3.5 w-3.5" />
                  {PAYMENT_METHOD_LABELS[order.payment_method]} · {PAYMENT_STATUS_LABELS[order.payment_status]}
                </span>
                <Badge className={ORDER_STATUS_STYLES[order.status]}>{ORDER_STATUS_LABELS[order.status]}</Badge>
                <p className="text-sm font-bold text-surface-900">{formatNaira(order.total)}</p>
              </div>
            </div>
          ))}
        </Card>
      )}
    </div>
  );
}

export function AdminDashboardPage() {
  const [tab, setTab] = useState<'verifications' | 'accounts' | 'products' | 'orders'>('verifications');

  return (
    <div className="mx-auto max-w-5xl px-4 sm:px-6 py-8">
      <div className="flex items-center gap-3">
        <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-surface-900 text-white">
          <ShieldCheck className="h-5 w-5" />
        </span>
        <div>
          <h1 className="font-display text-2xl font-bold text-surface-900">Admin dashboard</h1>
          <p className="text-sm text-surface-500">Chibach Marketplace operations</p>
        </div>
      </div>

      <nav className="mt-6 flex gap-1 overflow-x-auto border-b border-surface-200 pb-2">
        {(
          [
            { key: 'verifications', label: 'Verifications' },
            { key: 'accounts', label: 'Accounts' },
            { key: 'products', label: 'Listings' },
            { key: 'orders', label: 'Orders' },
          ] as const
        ).map((item) => (
          <button
            key={item.key}
            onClick={() => setTab(item.key)}
            className={`whitespace-nowrap rounded-lg px-3 py-2 text-sm font-medium transition-colors ${
              tab === item.key ? 'bg-brand-50 text-brand-700' : 'text-surface-600 hover:bg-surface-100'
            }`}
          >
            {item.label}
          </button>
        ))}
      </nav>

      <div className="mt-8">
        {tab === 'verifications' && <AdminVerifications />}
        {tab === 'accounts' && <AdminAccounts />}
        {tab === 'products' && <AdminProducts />}
        {tab === 'orders' && <AdminOrders />}
      </div>
    </div>
  );
}
