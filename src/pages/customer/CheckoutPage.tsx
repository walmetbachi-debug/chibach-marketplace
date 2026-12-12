import { useEffect, useMemo, useState, type FormEvent } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { CheckCircle2, Banknote, CreditCard, Landmark, ExternalLink, Loader2 } from 'lucide-react';
import { useAuth } from '@/lib/AuthContext';
import { useCart } from '@/lib/CartContext';
import { fetchAddresses } from '@/lib/queries/addresses';
import { checkout } from '@/lib/queries/orders';
import { initializePayment, verifyPayment } from '@/lib/queries/payments';
import { formatNaira, DEFAULT_DELIVERY_FEE, NIGERIAN_STATES, PAYMENT_METHOD_LABELS } from '@/lib/utils';
import type { CustomerAddress, Order, PaymentMethod } from '@/lib/types';
import { Button, Card, Input, Textarea, Alert, EmptyState, Spinner } from '@/components/ui/primitives';

type PaystackState = {
  order: Order;
  method: 'card' | 'bank_transfer';
  authorizationUrl: string;
  reference: string;
  verifying: boolean;
  verified: 'yes' | 'no' | null;
};

const PAYMENT_OPTIONS: {
  value: PaymentMethod;
  icon: typeof Banknote;
  title: string;
  description: string;
  badge?: string;
  badgeClass?: string;
}[] = [
  {
    value: 'pay_on_delivery',
    icon: Banknote,
    title: 'Cash on Delivery',
    description: 'Pay the vendor in cash when your order arrives. Inspect before you pay.',
  },
  {
    value: 'card',
    icon: CreditCard,
    title: 'Debit / Credit Card',
    description: 'Secure online payment through Paystack. You will be redirected to pay.',
    badge: 'Awaiting setup',
    badgeClass: 'bg-amber-50 text-amber-700 ring-amber-200',
  },
  {
    value: 'bank_transfer',
    icon: Landmark,
    title: 'Bank Transfer',
    description: 'Pay from your banking app or USSD through Paystack\u2019s transfer flow.',
    badge: 'Awaiting setup',
    badgeClass: 'bg-amber-50 text-amber-700 ring-amber-200',
  },
];

function MethodInstructions({ method, paystack }: { method: PaymentMethod; paystack: PaystackState | null }) {
  if (method === 'pay_on_delivery') {
    return (
      <p className="mt-2 text-xs text-surface-600">
        Nothing is charged now. Have the total ready in cash when your order arrives — the vendor
        records the payment after collecting it. Your order will show as "Payment on delivery" until then.
      </p>
    );
  }
  if (method === 'card') {
    return (
      <p className="mt-2 text-xs text-surface-600">
        You will be redirected to Paystack's secure page to enter your card details. Chibach never
        sees your card number or CVV. Your order is marked paid only after our servers verify the
        payment with Paystack.
      </p>
    );
  }
  return (
    <p className="mt-2 text-xs text-surface-600">
      After placing the order, Paystack will show you a one-time account number and the exact amount
      to transfer from your banking app or USSD. The transfer is confirmed automatically — receipt
      uploads are not accepted as proof of payment.
    </p>
  );
}

export function CheckoutPage() {
  const { session, profile } = useAuth();
  const { items, subtotal, loading: cartLoading, refresh } = useCart();
  const navigate = useNavigate();

  const [addresses, setAddresses] = useState<CustomerAddress[]>([]);
  const [selectedAddressId, setSelectedAddressId] = useState<string>('');
  const [paymentMethod, setPaymentMethod] = useState<PaymentMethod>('pay_on_delivery');
  const [note, setNote] = useState('');
  const [placing, setPlacing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [placedOrders, setPlacedOrders] = useState<Order[] | null>(null);
  const [paystack, setPaystack] = useState<PaystackState | null>(null);

  useEffect(() => {
    if (!session) return;
    fetchAddresses()
      .then((rows) => {
        setAddresses(rows);
        const preferred = rows.find((row) => row.is_default) ?? rows[0];
        if (preferred) setSelectedAddressId(preferred.id);
      })
      .catch(() => setAddresses([]));
  }, [session]);

  const selectedAddress = useMemo(
    () => addresses.find((row) => row.id === selectedAddressId) ?? null,
    [addresses, selectedAddressId]
  );

  const vendorCount = useMemo(() => {
    const vendors = new Set(items.map((item) => item.products?.vendor_id).filter(Boolean));
    return vendors.size;
  }, [items]);

  const deliveryTotal = vendorCount * DEFAULT_DELIVERY_FEE;
  const total = subtotal + deliveryTotal;

  /** After placing: immediately start Paystack for the first order. */
  async function startPaystackPayment(order: Order, method: 'card' | 'bank_transfer') {
    setError(null);
    try {
      const result = await initializePayment(order.id, method);
      setPaystack({
        order,
        method,
        authorizationUrl: result.authorizationUrl,
        reference: result.reference,
        verifying: false,
        verified: null,
      });
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : 'Online payment could not be started. Your order was placed — you can pay on delivery or try again from My Orders.'
      );
    }
  }

  async function checkPayment() {
    if (!paystack) return;
    setPaystack({ ...paystack, verifying: true });
    try {
      const result = await verifyPayment(paystack.reference);
      if (result.status === 'successful') {
        setPaystack({ ...paystack, verifying: false, verified: 'yes' });
      } else {
        setPaystack({ ...paystack, verifying: false, verified: 'no' });
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not check the payment status');
      setPaystack({ ...paystack, verifying: false, verified: 'no' });
    }
  }

  async function placeOrder(e: FormEvent) {
    e.preventDefault();
    setError(null);
    if (!selectedAddress) {
      setError('Choose a delivery address to continue.');
      return;
    }
    if (!paymentMethod) {
      setError('Choose a payment method to continue.');
      return;
    }
    setPlacing(true);
    try {
      const result = await checkout({
        items,
        address: selectedAddress,
        customerNote: note,
        paymentMethod,
      });
      await refresh();

      if (paymentMethod === 'pay_on_delivery') {
        setPlacedOrders(result.orders);
      } else {
        // Online payment: start Paystack for the first order; the remaining
        // orders (multi-vendor carts) are payable afterwards from My Orders.
        setPlacedOrders(result.orders);
        const first = result.orders[0];
        if (first) {
          await startPaystackPayment(first, paymentMethod);
        }
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Checkout failed');
    } finally {
      setPlacing(false);
    }
  }

  if (!session) {
    return (
      <div className="mx-auto max-w-7xl px-4 py-16">
        <EmptyState
          title="Sign in to check out"
          description="You need an account to place orders on Chibach Marketplace."
          action={<Link to="/signin" state={{ from: '/checkout' }}><Button>Sign in</Button></Link>}
        />
      </div>
    );
  }

  if (placedOrders) {
    const firstOrder = placedOrders[0];
    const isOnline = paymentMethod !== 'pay_on_delivery' && firstOrder && paystack?.order.id === firstOrder.id;

    return (
      <div className="mx-auto max-w-2xl px-4 py-16">
        <div className="text-center">
          <CheckCircle2 className="mx-auto h-14 w-14 text-emerald-600" />
          <h1 className="mt-4 font-display text-2xl font-bold text-surface-900">Order placed</h1>
          <p className="mt-2 text-sm text-surface-600">
            {placedOrders.length === 1
              ? 'Your order has been sent to the vendor.'
              : `Your cart was split into ${placedOrders.length} orders, one per store.`}{' '}
            {paymentMethod === 'pay_on_delivery'
              ? 'Pay the vendor on delivery.'
              : 'Complete your payment below — the vendor will receive your order once payment is confirmed.'}
          </p>
        </div>

        {isOnline && paystack && (
          <Card className="mt-8 p-6">
            <div className="flex items-center justify-between gap-3">
              <div>
                <p className="font-semibold text-surface-900">
                  {paymentMethod === 'card' ? 'Card payment' : 'Bank transfer'} — {formatNaira(paystack.order.total)}
                </p>
                <p className="mt-0.5 text-xs text-surface-500">
                  Reference <span className="font-mono">{paystack.reference}</span>
                </p>
              </div>
              {paystack.verified === 'yes' && (
                <span className="rounded-full bg-emerald-50 px-3 py-1 text-xs font-semibold text-emerald-700 ring-1 ring-emerald-200">
                  Paid
                </span>
              )}
              {paystack.verified === 'no' && (
                <span className="rounded-full bg-amber-50 px-3 py-1 text-xs font-semibold text-amber-700 ring-1 ring-amber-200">
                  Not confirmed yet
                </span>
              )}
            </div>

            {paymentMethod === 'bank_transfer' && (
              <div className="mt-4 rounded-xl border border-surface-200 bg-surface-50 p-4 text-sm text-surface-600">
                <p className="font-medium text-surface-900">Transfer instructions</p>
                <p className="mt-1">
                  Open the Paystack page below to see the one-time account number, then transfer the
                  exact amount shown from your banking app or USSD before the time limit runs out.
                </p>
              </div>
            )}

            <div className="mt-4 flex flex-wrap gap-3">
              <a href={paystack.authorizationUrl} target="_blank" rel="noopener noreferrer">
                <Button>
                  {paymentMethod === 'card' ? 'Open secure card page' : 'Open transfer page'}
                  <ExternalLink className="ml-2 h-4 w-4" />
                </Button>
              </a>
              <Button variant="outline" onClick={checkPayment} loading={paystack.verifying}>
                I've completed payment — check status
              </Button>
            </div>

            {paystack.verified === 'yes' && (
              <Alert tone="success">
                Payment confirmed. Your order is marked as paid and the vendor has been notified.
              </Alert>
            )}
            {paystack.verified === 'no' && (
              <Alert tone="warning">
                We could not confirm your payment yet. If you just completed it, give it a moment and
                check again — you can also finish this payment later from My Orders.
              </Alert>
            )}
          </Card>
        )}

        {placedOrders.length > 1 && isOnline && (
          <p className="mt-4 text-center text-xs text-surface-500">
            Pay for your other orders any time from My Orders.
          </p>
        )}

        <div className="mt-8 space-y-3">
          {placedOrders.map((order) => (
            <Card key={order.id} className="flex items-center justify-between p-4">
              <div>
                <p className="font-mono text-sm font-semibold text-surface-900">{order.order_reference}</p>
                <p className="text-xs text-surface-500">
                  {formatNaira(order.total)} · {PAYMENT_METHOD_LABELS[order.payment_method]}
                </p>
              </div>
            </Card>
          ))}
        </div>

        <div className="mt-8 flex justify-center gap-3">
          <Button onClick={() => navigate('/orders')}>View my orders</Button>
          <Button variant="outline" onClick={() => navigate('/products')}>Keep shopping</Button>
        </div>
      </div>
    );
  }

  if (cartLoading) return <Spinner label="Loading checkout" />;

  if (items.length === 0) {
    return (
      <div className="mx-auto max-w-7xl px-4 py-16">
        <EmptyState
          title="Your cart is empty"
          description="Add products before checking out."
          action={<Link to="/products"><Button>Browse products</Button></Link>}
        />
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-4xl px-4 py-10">
      <h1 className="font-display text-2xl font-bold text-surface-900">Checkout</h1>

      <form onSubmit={placeOrder} className="mt-8 grid gap-8 lg:grid-cols-[1fr_360px]">
        <div className="space-y-6">
          <Card className="p-6">
            <h2 className="font-semibold text-surface-900">Delivery address</h2>
            {addresses.length === 0 ? (
              <div className="mt-4">
                <Alert tone="info">
                  You have no saved address.{' '}
                  <Link to="/account" className="font-semibold underline">Add one in your account</Link>{' '}
                  and come back to complete your order.
                </Alert>
              </div>
            ) : (
              <div className="mt-4 space-y-3">
                {addresses.map((address) => (
                  <label
                    key={address.id}
                    className={`flex cursor-pointer items-start gap-3 rounded-xl border p-4 transition-colors ${
                      selectedAddressId === address.id
                        ? 'border-brand-600 bg-brand-50 ring-1 ring-brand-600'
                        : 'border-surface-300 bg-white hover:bg-surface-50'
                    }`}
                  >
                    <input
                      type="radio"
                      name="address"
                      className="mt-1 accent-brand-600"
                      checked={selectedAddressId === address.id}
                      onChange={() => setSelectedAddressId(address.id)}
                    />
                    <span>
                      <span className="block text-sm font-medium text-surface-900">
                        {address.full_name} · {address.phone}
                        {address.is_default && <span className="ml-2 text-xs text-brand-700">Default</span>}
                      </span>
                      <span className="block text-sm text-surface-500">
                        {address.street_address}, {address.lga}, {address.state}
                      </span>
                    </span>
                  </label>
                ))}
              </div>
            )}
          </Card>

          <Card className="p-6">
            <h2 className="font-semibold text-surface-900">Payment method</h2>
            <p className="mt-0.5 text-xs text-surface-500">Choose how you want to pay for this order.</p>
            <div className="mt-4 space-y-3">
              {PAYMENT_OPTIONS.map((option) => {
                const selected = paymentMethod === option.value;
                return (
                  <label
                    key={option.value}
                    className={`flex cursor-pointer items-start gap-3 rounded-xl border p-4 transition-colors ${
                      selected
                        ? 'border-brand-600 bg-brand-50 ring-1 ring-brand-600'
                        : 'border-surface-300 bg-white hover:bg-surface-50'
                    }`}
                  >
                    <input
                      type="radio"
                      name="payment"
                      className="mt-1 accent-brand-600"
                      checked={selected}
                      onChange={() => setPaymentMethod(option.value)}
                    />
                    <option.icon className="mt-0.5 h-5 w-5 text-surface-500" />
                    <span className="flex-1">
                      <span className="flex flex-wrap items-center gap-2 text-sm font-semibold text-surface-900">
                        {option.title}
                        {option.badge && (
                          <span className={`rounded-full px-2 py-0.5 text-[11px] font-medium ring-1 ${option.badgeClass}`}>
                            {option.badge}
                          </span>
                        )}
                      </span>
                      <span className="mt-0.5 block text-xs text-surface-500">{option.description}</span>
                    </span>
                  </label>
                );
              })}
            </div>
            <MethodInstructions method={paymentMethod} paystack={paystack} />
            <p className="mt-3 text-xs text-surface-400">
              Card and transfer payments are processed by Paystack and only marked paid after our
              servers verify them. See{' '}
              <Link to="/payment-methods" className="underline">all payment methods</Link>.
            </p>
          </Card>

          <Card className="p-6">
            <h2 className="font-semibold text-surface-900">Order note (optional)</h2>
            <Textarea
              id="note"
              label="Anything the vendor should know?"
              rows={3}
              className="mt-3"
              value={note}
              onChange={(e) => setNote(e.target.value)}
              placeholder="e.g. Please call when you arrive at the gate"
            />
          </Card>
        </div>

        {/* Summary */}
        <div>
          <Card className="p-6 sticky top-24">
            <h2 className="font-semibold text-surface-900">Order summary</h2>
            <ul className="mt-4 space-y-2 text-sm">
              {items.map((item) => (
                <li key={item.id} className="flex justify-between gap-3 text-surface-600">
                  <span className="line-clamp-1">{item.products?.title} × {item.quantity}</span>
                  <span className="shrink-0">{formatNaira(Number(item.unit_price) * item.quantity)}</span>
                </li>
              ))}
            </ul>
            <div className="mt-4 space-y-2 border-t border-surface-200 pt-4 text-sm">
              <div className="flex justify-between text-surface-600">
                <span>Items subtotal</span>
                <span>{formatNaira(subtotal)}</span>
              </div>
              <div className="flex justify-between text-surface-600">
                <span>Delivery fee ({vendorCount} order{vendorCount === 1 ? '' : 's'})</span>
                <span>{formatNaira(deliveryTotal)}</span>
              </div>
              <div className="flex justify-between border-t border-surface-200 pt-3 text-base font-bold text-surface-900">
                <span>Total</span>
                <span>{formatNaira(total)}</span>
              </div>
              <div className="flex justify-between pt-1 text-sm">
                <span className="text-surface-600">Paying with</span>
                <span className="font-semibold text-surface-900">{PAYMENT_METHOD_LABELS[paymentMethod]}</span>
              </div>
            </div>
            <p className="mt-3 text-xs text-surface-500">
              Your cart will be split into {vendorCount} order{vendorCount === 1 ? '' : 's'}, one per store.
              {vendorCount > 1 && paymentMethod !== 'pay_on_delivery' && (
                <> You will start the online payment for the first order after placing it.</>
              )}
            </p>
            {error && <div className="mt-4"><Alert tone="error">{error}</Alert></div>}
            <Button
              type="submit"
              size="lg"
              className="mt-4 w-full"
              loading={placing}
              disabled={!selectedAddress || !paymentMethod}
            >
              {paymentMethod === 'pay_on_delivery' ? 'Place order' : 'Place order & pay'}
            </Button>
            <p className="mt-3 text-center text-xs text-surface-400">
              Ordering as {profile?.email}
            </p>
          </Card>
        </div>
      </form>
    </div>
  );
}
