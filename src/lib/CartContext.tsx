import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from 'react';
import { useAuth } from './AuthContext';
import { addToCart as addToCartApi, fetchCart, removeFromCart, updateCartQuantity } from './queries/cart';
import type { CartItem } from './types';

interface CartState {
  items: CartItem[];
  count: number;
  subtotal: number;
  loading: boolean;
  refresh: () => Promise<void>;
  addToCart: (productId: string, quantity?: number) => Promise<void>;
  updateQuantity: (cartItemId: string, quantity: number) => Promise<void>;
  removeItem: (cartItemId: string) => Promise<void>;
}

const CartContext = createContext<CartState | null>(null);

export function CartProvider({ children }: { children: ReactNode }) {
  const { session } = useAuth();
  const [items, setItems] = useState<CartItem[]>([]);
  const [loading, setLoading] = useState(false);

  const refresh = useCallback(async () => {
    if (!session) {
      setItems([]);
      return;
    }
    setLoading(true);
    try {
      const next = await fetchCart();
      setItems(next);
    } catch {
      setItems([]);
    } finally {
      setLoading(false);
    }
  }, [session]);

  useEffect(() => {
    refresh();
  }, [refresh]);

  const addToCart = useCallback(
    async (productId: string, quantity = 1) => {
      if (!session) throw new Error('Sign in to add items to your cart');
      await addToCartApi(productId, quantity);
      await refresh();
    },
    [session, refresh]
  );

  const updateQuantity = useCallback(
    async (cartItemId: string, quantity: number) => {
      await updateCartQuantity(cartItemId, quantity);
      await refresh();
    },
    [refresh]
  );

  const removeItem = useCallback(
    async (cartItemId: string) => {
      await removeFromCart(cartItemId);
      await refresh();
    },
    [refresh]
  );

  const value = useMemo<CartState>(() => {
    const count = items.reduce((sum, item) => sum + item.quantity, 0);
    const subtotal = items.reduce((sum, item) => sum + item.unit_price * item.quantity, 0);
    return { items, count, subtotal, loading, refresh, addToCart, updateQuantity, removeItem };
  }, [items, loading, refresh, addToCart, updateQuantity, removeItem]);

  return <CartContext.Provider value={value}>{children}</CartContext.Provider>;
}

export function useCart(): CartState {
  const ctx = useContext(CartContext);
  if (!ctx) throw new Error('useCart must be used within CartProvider');
  return ctx;
}
