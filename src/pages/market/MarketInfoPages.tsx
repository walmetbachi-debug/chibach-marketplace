import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { ShieldCheck, MapPin, Store, Banknote, CreditCard, Landmark, Info } from 'lucide-react';
import { fetchVendors } from '@/lib/queries/vendors';
import { formatNaira } from '@/lib/utils';
import type { VendorProfile } from '@/lib/types';
import { Card, Spinner, ErrorState, EmptyState, Badge } from '@/components/ui/primitives';

/**
 * Public directory of approved (verified) vendors. Only vendors whose
 * verification is approved and who are not suspended are listed — the
 * database policy already enforces this, and the query re-states it.
 */
export function VendorsDirectoryPage() {
  const [vendors, setVendors] = useState<VendorProfile[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    fetchVendors()
      .then((rows) => {
        if (!cancelled) setVendors(rows);
      })
      .catch((err) => {
        if (!cancelled) setError(err instanceof Error ? err.message : 'Could not load vendors');
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, []);

  if (loading) return <Spinner label="Loading verified vendors" />;
  if (error)
    return (
      <div className="mx-auto max-w-7xl px-4 py-16">
        <ErrorState message={error} />
      </div>
    );

  return (
    <div className="mx-auto max-w-7xl px-4 sm:px-6 py-10">
      <div className="flex items-center gap-3">
        <span className="flex h-11 w-11 items-center justify-center rounded-xl bg-emerald-50 ring-1 ring-emerald-200">
          <ShieldCheck className="h-6 w-6 text-emerald-600" />
        </span>
        <div>
          <h1 className="font-display text-2xl font-bold text-surface-900">Verified vendors</h1>
          <p className="text-sm text-surface-500">
            Every store here passed Chibach's identity and business review.
          </p>
        </div>
      </div>

      {vendors.length === 0 ? (
        <div className="mt-10">
          <EmptyState
            icon={<Store className="h-8 w-8" />}
            title="No verified vendors yet"
            description="Vendors appear here once their verification is approved. Check back soon."
            action={<Link to="/products"><Button variant="outline">Browse products</Button></Link>}
          />
        </div>
      ) : (
        <div className="mt-8 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {vendors.map((vendor) => (
            <Link key={vendor.id} to={`/vendors/${vendor.slug}`} className="group">
              <Card className="h-full p-5 transition-all group-hover:border-brand-400 group-hover:shadow-card">
                <div className="flex items-start justify-between gap-3">
                  <div className="flex items-center gap-3">
                    <span className="flex h-11 w-11 items-center justify-center rounded-xl bg-brand-50 text-brand-700 ring-1 ring-brand-100">
                      <Store className="h-5 w-5" />
                    </span>
                    <div>
                      <p className="font-semibold text-surface-900 group-hover:text-brand-700">
                        {vendor.store_name}
                      </p>
                      <p className="flex items-center gap-1 text-xs text-surface-500">
                        <MapPin className="h-3.5 w-3.5" />
                        {[vendor.lga, vendor.state].filter(Boolean).join(', ') || 'Nigeria'}
                      </p>
                    </div>
                  </div>
                  <Badge className="bg-emerald-50 text-emerald-700 ring-emerald-200">
                    <ShieldCheck className="mr-1 h-3.5 w-3.5" />
                    Verified
                  </Badge>
                </div>
                {vendor.description && (
                  <p className="mt-3 line-clamp-2 text-sm text-surface-500">{vendor.description}</p>
                )}
                <p className="mt-3 text-sm font-semibold text-brand-700">Visit store</p>
              </Card>
            </Link>
          ))}
        </div>
      )}
    </div>
  );
}

const METHODS = [
  {
    icon: Banknote,
    name: 'Cash on Delivery',
    available: true,
    summary: 'Pay the vendor in cash when your order arrives at your door.',
    details: [
      'Choose Cash on Delivery at checkout and place your order — no upfront payment is needed.',
      'The vendor confirms, prepares and ships your order. Payment is only collected when the order reaches you.',
      'Inspect the items at the door before paying. If something is wrong, refuse the delivery and contact support.',
      'Have the exact amount ready if possible — vendors may not carry change. Delivery fees are paid together with the order total.',
      'Some vendors may limit cash on delivery to certain states or order sizes; this is shown on their storefront.',
    ],
  },
  {
    icon: CreditCard,
    name: 'Debit / Credit Card',
    available: false,
    summary: 'Pay securely online with your card, processed through Paystack.',
    details: [
      'Choose Card at checkout and you will be taken to a secure Paystack page to enter your card details.',
      'Chibach never sees or stores your card number or CVV — the details go straight to Paystack.',
      'Your payment is verified on our servers before the order is marked as paid.',
      'Awaiting setup: card payments will become available once Paystack is connected to Chibach. Until then this option is shown but cannot be completed.',
    ],
  },
  {
    icon: Landmark,
    name: 'Bank Transfer',
    available: false,
    summary: 'Pay from your banking app or USSD through Paystack\u2019s transfer flow.',
    details: [
      'Choose Bank Transfer at checkout and Paystack will show you a one-time account number and amount.',
      'Transfer the exact amount from your banking app or USSD within the time limit shown.',
      'Your transfer is confirmed automatically and verified on our servers — no receipt upload is needed or accepted.',
      'Awaiting setup: bank transfers will become available once Paystack is connected to Chibach. Until then this option is shown but cannot be completed.',
    ],
  },
];

export function PaymentMethodsPage() {
  return (
    <div className="mx-auto max-w-3xl px-4 py-10">
      <div className="text-center">
        <h1 className="font-display text-3xl font-bold text-surface-900">Payment Methods</h1>
        <p className="mx-auto mt-3 max-w-xl text-sm text-surface-600">
          Chibach offers different ways to pay securely and conveniently — pay online or when your
          order arrives. Here is how each one works and what to expect.
        </p>
      </div>

      <div className="mt-10 space-y-4">
        {METHODS.map((method, index) => (
          <Card key={method.name} className="p-6">
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div className="flex items-start gap-3">
                <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-brand-50 ring-1 ring-brand-100">
                  <method.icon className="h-5 w-5 text-brand-600" />
                </span>
                <div>
                  <p className="font-semibold text-surface-900">
                    {index + 1}. {method.name}
                  </p>
                  <p className="mt-0.5 text-sm text-surface-500">{method.summary}</p>
                </div>
              </div>
              {method.available ? (
                <Badge className="bg-emerald-50 text-emerald-700 ring-emerald-200">Available</Badge>
              ) : (
                <Badge className="bg-amber-50 text-amber-700 ring-amber-200">Awaiting setup</Badge>
              )}
            </div>
            <ul className="mt-4 space-y-2">
              {method.details.map((line, i) => (
                <li key={i} className="flex items-start gap-2 text-sm text-surface-600">
                  <span className="mt-1.5 h-1.5 w-1.5 shrink-0 rounded-full bg-brand-400" />
                  {line}
                </li>
              ))}
            </ul>
          </Card>
        ))}
      </div>

      <div className="mt-8 flex items-start gap-3 rounded-xl border border-surface-200 bg-surface-50 p-4">
        <Info className="mt-0.5 h-4 w-4 shrink-0 text-surface-400" />
        <p className="text-xs text-surface-500">
          Your order status and payment status are tracked separately — an order can be processing
          while its payment is still pending. Cash collection on delivery is confirmed by the vendor
          or an administrator, never automatically.
        </p>
      </div>

      <div className="mt-8 text-center">
        <Link to="/products"><Button size="lg">Start shopping</Button></Link>
      </div>
    </div>
  );
}

/** Small COD explainer modal body used by the homepage "Pay on delivery" tile. */
export function PayOnDeliveryModal({ onClose }: { onClose: () => void }) {
  return (
    <div
      className="fixed inset-0 z-50 flex items-end justify-center bg-surface-900/50 p-0 sm:items-center sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-label="How pay on delivery works"
      onClick={onClose}
    >
      <div
        className="max-h-[85vh] w-full max-w-lg overflow-y-auto rounded-t-2xl bg-white p-6 shadow-xl sm:rounded-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-start gap-3">
          <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-brand-50 ring-1 ring-brand-100">
            <Banknote className="h-5 w-5 text-brand-600" />
          </span>
          <div>
            <h2 className="font-display text-xl font-bold text-surface-900">How Cash on Delivery works</h2>
            <p className="mt-0.5 text-sm text-surface-500">Inspect first. Pay when it arrives.</p>
          </div>
        </div>

        <ol className="mt-5 space-y-3">
          {[
            'Place your order and choose Cash on Delivery at checkout — nothing is charged upfront.',
            'The vendor confirms your order and ships it to your address.',
            'When the order arrives, inspect the items at the door before paying.',
            'Pay the delivery agent in cash (or by transfer to the vendor, if they offer it). Have the exact amount ready if you can.',
            'The vendor then records your payment as collected — you can see the payment status in My Orders.',
          ].map((step, i) => (
            <li key={i} className="flex items-start gap-3 text-sm text-surface-600">
              <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-brand-50 text-xs font-bold text-brand-700 ring-1 ring-brand-200">
                {i + 1}
              </span>
              {step}
            </li>
          ))}
        </ol>

        <div className="mt-6">
          <Link to="/payment-methods">
            <Button variant="outline" className="w-full">See all payment methods</Button>
          </Link>
        </div>
      </div>
    </div>
  );
}
