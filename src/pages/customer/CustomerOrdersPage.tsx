import { useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { Package, ChevronDown, Banknote } from 'lucide-react';
import { useAuth } from '@/lib/AuthContext';
import { fetchCustomerOrders, cancelOrder, fetchOrderHistory } from '@/lib/queries/orders';
import { recordCashCollection } from '@/lib/queries/payments';
import {
  formatNaira,
  formatDateTime,
  ORDER_STATUS_LABELS,
  ORDER_STATUS_STYLES,
  PAYMENT_METHOD_LABELS,
  PAYMENT_STATUS_LABELS,
  PAYMENT_STATUS_STYLES,
} from '@/lib/utils';
import type { Order, OrderStatus, OrderStatusHistoryEntry, PaymentStatus } from '@/lib/types';
import {
  Button,
  Card,
  Badge,
  Spinner,
  EmptyState,
  ErrorState,
} from '@/components/ui/primitives';

function PaymentBadge({ method, status }: { method: Order['payment_method']; status: PaymentStatus }) {
  return (
    <span className="inline-flex items-center gap-1.5">
      <span className={`inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-xs font-medium ring-1 ${PAYMENT_STATUS_STYLES[status]}`}>
        <Banknote className="h-3.5 w-3.5" />
        {PAYMENT_STATUS_LABELS[status]}
      </span>
      <span className="text-xs text-surface-500">{PAYMENT_METHOD_LABELS[method]}</span>
    </span>
  );
}

const ACTIVE_STATUSES: OrderStatus[] = ['pending', 'confirmed', 'processing', 'shipped'];

export function CustomerOrdersPage() {
  const { session } = useAuth();
  const [orders, setOrders] = useState<Order[]>([]);
  const [history, setHistory] = useState<OrderStatusHistoryEntry[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [filter, setFilter] = useState<'all' | 'active' | 'delivered'>('all');
  const [expandedId, setExpandedId] = useState<string | null>(null);
  const [cancellingId, setCancellingId] = useState<string | null>(null);

  async function load() {
    if (!session) return;
    setLoading(true);
    setError(null);
    try {
      const rows = await fetchCustomerOrders();
      setOrders(rows);
      if (rows.length > 0) {
        const entries = await fetchOrderHistory(rows.map((row) => row.id)).catch(() => []);
        setHistory(entries);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not load your orders');
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    load();
  }, [session]);

  const filtered = useMemo(() => {
    if (filter === 'active') return orders.filter((order) => ACTIVE_STATUSES.includes(order.status));
    if (filter === 'delivered') return orders.filter((order) => ['delivered', 'cancelled'].includes(order.status));
    return orders;
  }, [orders, filter]);

  async function handleCancel(orderId: string) {
    setCancellingId(orderId);
    try {
      await cancelOrder(orderId);
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not cancel the order');
    } finally {
      setCancellingId(null);
    }
  }

  async function handleCashCollected(orderId: string) {
    setError(null);
    try {
      await recordCashCollection(orderId);
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not record the payment');
    }
  }

  if (loading) return <Spinner label="Loading your orders" />;
  if (error) return <div className="mx-auto max-w-4xl px-4 py-16"><ErrorState message={error} onRetry={load} /></div>;

  return (
    <div className="mx-auto max-w-4xl px-4 py-10">
      <h1 className="font-display text-2xl font-bold text-surface-900">My orders</h1>

      <div className="mt-6 flex gap-2">
        {(['all', 'active', 'delivered'] as const).map((key) => (
          <button
            key={key}
            onClick={() => setFilter(key)}
            className={`rounded-full px-4 py-1.5 text-sm font-medium capitalize ring-1 transition-colors ${
              filter === key
                ? 'bg-surface-900 text-white ring-surface-900'
                : 'bg-white text-surface-700 ring-surface-300 hover:bg-surface-100'
            }`}
          >
            {key === 'delivered' ? 'Past' : key}
          </button>
        ))}
      </div>

      {filtered.length === 0 ? (
        <EmptyState
          icon={<Package className="h-8 w-8" />}
          title="No orders here yet"
          description="When you place an order, it will show up here with live status updates."
          action={<Link to="/products"><Button>Browse products</Button></Link>}
        />
      ) : (
        <div className="mt-6 space-y-4">
          {filtered.map((order) => {
            const expanded = expandedId === order.id;
            const entries = history.filter((entry) => entry.order_id === order.id);
            return (
              <Card key={order.id} className="overflow-hidden">
                <div className="flex flex-wrap items-center justify-between gap-3 border-b border-surface-100 p-4">
                  <div>
                    <p className="font-mono text-sm font-semibold text-surface-900">{order.order_reference}</p>
                    <p className="mt-0.5 text-xs text-surface-500">
                      {order.vendor_profiles?.store_name ?? 'Store'} · placed {formatDateTime(order.created_at)}
                    </p>
                  </div>
                  <div className="flex items-center gap-3">
                    <PaymentBadge method={order.payment_method} status={order.payment_status} />
                    <Badge className={ORDER_STATUS_STYLES[order.status]}>
                      {ORDER_STATUS_LABELS[order.status]}
                    </Badge>
                    <p className="text-sm font-bold text-surface-900">{formatNaira(order.total)}</p>
                  </div>
                </div>

                <div className="divide-y divide-surface-100">
                  {(order.order_items ?? []).map((item) => (
                    <div key={item.id} className="flex items-center gap-3 p-4">
                      {item.product_image_url ? (
                        <img src={item.product_image_url} alt="" className="h-12 w-12 rounded-lg border border-surface-200 object-cover" />
                      ) : (
                        <div className="flex h-12 w-12 items-center justify-center rounded-lg bg-surface-100">
                          <Package className="h-5 w-5 text-surface-400" />
                        </div>
                      )}
                      <div className="flex-1">
                        <p className="text-sm font-medium text-surface-900">{item.product_title}</p>
                        <p className="text-xs text-surface-500">Qty {item.quantity} × {formatNaira(Number(item.unit_price))}</p>
                      </div>
                      <p className="text-sm font-semibold text-surface-900">{formatNaira(Number(item.line_total))}</p>
                    </div>
                  ))}
                </div>

                <div className="flex items-center justify-between bg-surface-50 px-4 py-2.5">
                  <button
                    onClick={() => setExpandedId(expanded ? null : order.id)}
                    className="inline-flex items-center gap-1 text-sm font-medium text-surface-600 hover:text-surface-900"
                  >
                    Order details
                    <ChevronDown className={`h-4 w-4 transition-transform ${expanded ? 'rotate-180' : ''}`} />
                  </button>
                  {order.status === 'pending' && (
                    <Button
                      size="sm"
                      variant="ghost"
                      className="text-red-600 hover:bg-red-50"
                      loading={cancellingId === order.id}
                      onClick={() => handleCancel(order.id)}
                    >
                      Cancel order
                    </Button>
                  )}
                </div>

                {expanded && (
                  <div className="border-t border-surface-100 p-4 text-sm">
                    <p className="font-medium text-surface-900">Delivery address</p>
                    <p className="mt-1 text-surface-600">
                      {order.delivery_full_name} · {order.delivery_phone}
                      <br />
                      {order.delivery_street_address}, {order.delivery_lga}, {order.delivery_state}
                    </p>
                    <p className="mt-3 text-surface-600">
                      Items: {formatNaira(order.items_subtotal)} · Delivery: {formatNaira(order.delivery_fee)}
                    </p>
                    <p className="mt-1 text-surface-600">
                      Payment: {PAYMENT_METHOD_LABELS[order.payment_method]} — {PAYMENT_STATUS_LABELS[order.payment_status]}
                    </p>
                    {(order.payments ?? []).filter((p) => p.status === 'successful').map((p) => (
                      <p key={p.id} className="mt-1 font-mono text-xs text-surface-500">
                        Transaction: {p.provider_reference}
                      </p>
                    ))}
                    {order.payment_method === 'pay_on_delivery' &&
                      order.status === 'delivered' &&
                      order.payment_status !== 'paid' && (
                        <Button
                          size="sm"
                          variant="outline"
                          className="mt-3"
                          onClick={() => handleCashCollected(order.id)}
                        >
                          I've paid the vendor — mark as paid
                        </Button>
                      )}
                    {order.customer_note && (
                      <p className="mt-2 text-surface-600">Note: {order.customer_note}</p>
                    )}
                    {entries.length > 0 && (
                      <div className="mt-4">
                        <p className="font-medium text-surface-900">Status history</p>
                        <ul className="mt-2 space-y-1.5">
                          {entries.map((entry) => (
                            <li key={entry.id} className="flex items-center gap-2 text-xs text-surface-500">
                              <span className="h-1.5 w-1.5 rounded-full bg-brand-500" />
                              {formatDateTime(entry.created_at)} — {ORDER_STATUS_LABELS[entry.new_status as OrderStatus] ?? entry.new_status}
                            </li>
                          ))}
                        </ul>
                      </div>
                    )}
                  </div>
                )}
              </Card>
            );
          })}
        </div>
      )}
    </div>
  );
}
