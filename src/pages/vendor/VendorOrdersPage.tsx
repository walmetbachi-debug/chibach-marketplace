import { useEffect, useMemo, useState } from 'react';
import { ChevronDown, Package, Banknote, CheckCircle2 } from 'lucide-react';
import { fetchVendorOrders, updateOrderStatus } from '@/lib/queries/orders';
import { recordCashCollection } from '@/lib/queries/payments';
import {
  formatNaira,
  formatDateTime,
  ORDER_STATUSES,
  ORDER_STATUS_LABELS,
  ORDER_STATUS_STYLES,
  PAYMENT_METHOD_LABELS,
  PAYMENT_STATUS_LABELS,
  PAYMENT_STATUS_STYLES,
} from '@/lib/utils';
import type { Order, OrderStatus } from '@/lib/types';
import { Button, Card, Badge, Spinner, EmptyState, ErrorState, Select, Alert } from '@/components/ui/primitives';

/** Allowed transitions for vendors. Cancelling after shipping is blocked. */
const VENDOR_TRANSITIONS: Record<OrderStatus, OrderStatus[]> = {
  pending: ['confirmed', 'cancelled'],
  confirmed: ['processing', 'cancelled'],
  processing: ['shipped', 'cancelled'],
  shipped: ['delivered'],
  delivered: [],
  cancelled: [],
};

export function VendorOrdersPage() {
  const [orders, setOrders] = useState<Order[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [expandedId, setExpandedId] = useState<string | null>(null);
  const [updatingId, setUpdatingId] = useState<string | null>(null);
  const [collectingId, setCollectingId] = useState<string | null>(null);

  async function load() {
    setLoading(true);
    setError(null);
    try {
      const rows = await fetchVendorOrders('');
      setOrders(rows);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not load store orders');
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    load();
  }, []);

  const counts = useMemo(() => {
    return orders.reduce<Record<string, number>>((acc, order) => {
      acc[order.status] = (acc[order.status] ?? 0) + 1;
      return acc;
    }, {});
  }, [orders]);

  async function changeStatus(order: Order, status: OrderStatus) {
    setUpdatingId(order.id);
    setError(null);
    try {
      await updateOrderStatus(order.id, status);
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not update the order');
    } finally {
      setUpdatingId(null);
    }
  }

  async function collectCash(order: Order) {
    setCollectingId(order.id);
    setError(null);
    try {
      await recordCashCollection(order.id);
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not record the cash payment');
    } finally {
      setCollectingId(null);
    }
  }

  if (loading) return <Spinner label="Loading orders" />;

  return (
    <div className="space-y-6">
      <div>
        <h1 className="font-display text-2xl font-bold text-surface-900">Store orders</h1>
        <div className="mt-3 flex flex-wrap gap-2 text-xs">
          {ORDER_STATUSES.map((status) => (
            <span key={status} className={`rounded-full px-2.5 py-1 font-medium ring-1 ${ORDER_STATUS_STYLES[status]}`}>
              {ORDER_STATUS_LABELS[status]}: {counts[status] ?? 0}
            </span>
          ))}
        </div>
      </div>

      {error && <Alert tone="error">{error}</Alert>}

      {orders.length === 0 ? (
        <EmptyState
          icon={<Package className="h-8 w-8" />}
          title="No orders yet"
          description="Orders from buyers will appear here for you to confirm and fulfil."
        />
      ) : (
        <div className="space-y-4">
          {orders.map((order) => {
            const expanded = expandedId === order.id;
            const nextStates = VENDOR_TRANSITIONS[order.status];
            return (
              <Card key={order.id} className="overflow-hidden">
                <div className="flex flex-wrap items-center justify-between gap-3 border-b border-surface-100 p-4">
                  <div>
                    <p className="font-mono text-sm font-semibold text-surface-900">{order.order_reference}</p>
                    <p className="mt-0.5 text-xs text-surface-500">
                      {order.profiles?.full_name ?? 'Customer'} · {formatDateTime(order.created_at)}
                    </p>
                  </div>
                  <div className="flex items-center gap-3">
                    <span
                      className={`inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-xs font-medium ring-1 ${PAYMENT_STATUS_STYLES[order.payment_status]}`}
                    >
                      <Banknote className="h-3.5 w-3.5" />
                      {PAYMENT_STATUS_LABELS[order.payment_status]}
                    </span>
                    <Badge className={ORDER_STATUS_STYLES[order.status]}>{ORDER_STATUS_LABELS[order.status]}</Badge>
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

                <div className="flex flex-wrap items-center justify-between gap-3 bg-surface-50 px-4 py-2.5">
                  <button
                    onClick={() => setExpandedId(expanded ? null : order.id)}
                    className="inline-flex items-center gap-1 text-sm font-medium text-surface-600 hover:text-surface-900"
                  >
                    Customer details
                    <ChevronDown className={`h-4 w-4 transition-transform ${expanded ? 'rotate-180' : ''}`} />
                  </button>
                  {nextStates.length > 0 && (
                    <div className="flex items-center gap-2">
                      <Select
                        label=""
                        className="w-44"
                        value=""
                        onChange={(e) => {
                          if (e.target.value) changeStatus(order, e.target.value as OrderStatus);
                        }}
                      >
                        <option value="">Move to…</option>
                        {nextStates.map((status) => (
                          <option key={status} value={status}>{ORDER_STATUS_LABELS[status]}</option>
                        ))}
                      </Select>
                      {updatingId === order.id && (
                        <Spinner />
                      )}
                    </div>
                  )}
                </div>

                {expanded && (
                  <div className="border-t border-surface-100 p-4 text-sm">
                    <p className="font-medium text-surface-900">Deliver to</p>
                    <p className="mt-1 text-surface-600">
                      {order.delivery_full_name} · {order.delivery_phone}
                      <br />
                      {order.delivery_street_address}, {order.delivery_lga}, {order.delivery_state}
                    </p>
                    {order.customer_note && <p className="mt-2 text-surface-600">Buyer note: {order.customer_note}</p>}
                    <p className="mt-3 text-surface-600">
                      Payment: {PAYMENT_METHOD_LABELS[order.payment_method]} — {PAYMENT_STATUS_LABELS[order.payment_status]}
                    </p>
                    {(order.payments ?? []).filter((p) => p.status === 'successful').map((p) => (
                      <p key={p.id} className="mt-1 font-mono text-xs text-surface-500">
                        Transaction: {p.provider_reference}
                      </p>
                    ))}
                    {order.payment_method === 'pay_on_delivery' && order.payment_status !== 'paid' && (
                      <Button
                        size="sm"
                        variant="outline"
                        className="mt-3"
                        loading={collectingId === order.id}
                        onClick={() => collectCash(order)}
                      >
                        <CheckCircle2 className="h-4 w-4" /> Cash collected — mark as paid
                      </Button>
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
