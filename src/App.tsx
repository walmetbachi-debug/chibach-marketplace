import { BrowserRouter, Routes, Route } from 'react-router-dom';
import { AuthProvider } from '@/lib/AuthContext';
import { CartProvider } from '@/lib/CartContext';
import { Navbar, Footer } from '@/components/layout/Navbar';
import { RequireAuth } from '@/components/auth/RequireAuth';

import { HomePage, CategoriesPage } from '@/pages/market/HomePage';
import { VendorsDirectoryPage, PaymentMethodsPage } from '@/pages/market/MarketInfoPages';
import { ProductListPage } from '@/pages/market/ProductListPage';
import { ProductDetailPage } from '@/pages/market/ProductDetailPage';
import { VendorStorefrontPage } from '@/pages/market/VendorStorefrontPage';
import { SignInPage, SignUpPage } from '@/pages/auth/AuthPages';
import { CartPage } from '@/pages/customer/CartPage';
import { CheckoutPage } from '@/pages/customer/CheckoutPage';
import { CustomerOrdersPage } from '@/pages/customer/CustomerOrdersPage';
import { AccountPage } from '@/pages/customer/AccountPage';
import { VendorHubPage } from '@/pages/vendor/VendorHubPage';
import { AdminDashboardPage } from '@/pages/admin/AdminDashboardPage';

function NotFoundPage() {
  return (
    <div className="mx-auto max-w-2xl px-4 py-24 text-center">
      <h1 className="font-display text-3xl font-bold text-surface-900">Page not found</h1>
      <p className="mt-2 text-sm text-surface-500">
        The page you are looking for does not exist or has moved.
      </p>
    </div>
  );
}

export default function App() {
  return (
    <BrowserRouter>
      <AuthProvider>
        <CartProvider>
          <div className="flex min-h-screen flex-col">
            <Navbar />
            <main className="flex-1">
              <Routes>
                <Route path="/" element={<HomePage />} />
                <Route path="/categories" element={<CategoriesPage />} />
                <Route path="/products" element={<ProductListPage />} />
                <Route path="/products/:slug" element={<ProductDetailPage />} />
                <Route path="/vendors/:slug" element={<VendorStorefrontPage />} />
                <Route path="/vendors" element={<VendorsDirectoryPage />} />
                <Route path="/payment-methods" element={<PaymentMethodsPage />} />
                <Route path="/signin" element={<SignInPage />} />
                <Route path="/signup" element={<SignUpPage />} />

                <Route path="/cart" element={<CartPage />} />
                <Route
                  path="/checkout"
                  element={
                    <RequireAuth>
                      <CheckoutPage />
                    </RequireAuth>
                  }
                />
                <Route
                  path="/orders"
                  element={
                    <RequireAuth>
                      <CustomerOrdersPage />
                    </RequireAuth>
                  }
                />
                <Route
                  path="/account"
                  element={
                    <RequireAuth>
                      <AccountPage />
                    </RequireAuth>
                  }
                />

                <Route
                  path="/vendor/*"
                  element={
                    <RequireAuth roles={['vendor']}>
                      <VendorHubPage />
                    </RequireAuth>
                  }
                />
                <Route
                  path="/admin/*"
                  element={
                    <RequireAuth roles={['admin']}>
                      <AdminDashboardPage />
                    </RequireAuth>
                  }
                />

                <Route path="*" element={<NotFoundPage />} />
              </Routes>
            </main>
            <Footer />
          </div>
        </CartProvider>
      </AuthProvider>
    </BrowserRouter>
  );
}
