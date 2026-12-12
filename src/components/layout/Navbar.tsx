import { useState } from 'react';
import { Link, NavLink, useNavigate, useLocation } from 'react-router-dom';
import { Search, ShoppingCart, Store, LayoutDashboard, LogOut, Menu, X, ShieldCheck, Package } from 'lucide-react';
import { useAuth } from '@/lib/AuthContext';
import { useCart } from '@/lib/CartContext';
import { signOut } from '@/lib/auth';
import { cn } from '@/components/ui/primitives';

function Logo() {
  return (
    <Link to="/" className="flex items-center gap-2">
      <span className="flex h-9 w-9 items-center justify-center rounded-lg bg-brand-600 text-white font-display font-bold text-lg">
        C
      </span>
      <span className="font-display font-bold text-lg text-surface-900">
        Chibach<span className="text-brand-600">&nbsp;Marketplace</span>
      </span>
    </Link>
  );
}

export function Navbar() {
  const { session, profile } = useAuth();
  const { count } = useCart();
  const navigate = useNavigate();
  const location = useLocation();
  const [mobileOpen, setMobileOpen] = useState(false);
  const [search, setSearch] = useState(
    new URLSearchParams(location.search).get('q') ?? ''
  );

  const role = profile?.role ?? null;

  const navLinks = [
    { to: '/products', label: 'Browse' },
    { to: '/categories', label: 'Categories' },
  ];

  const roleLinks: { to: string; label: string; icon: typeof Store }[] = [];
  if (role === 'vendor') roleLinks.push({ to: '/vendor', label: 'Vendor Hub', icon: Store });
  if (role === 'admin') roleLinks.push({ to: '/admin', label: 'Admin', icon: LayoutDashboard });
  if (role === 'customer') roleLinks.push({ to: '/orders', label: 'My Orders', icon: Package });

  async function handleSignOut() {
    await signOut();
    navigate('/');
  }

  function submitSearch(e: React.FormEvent) {
    e.preventDefault();
    const q = search.trim();
    navigate(q ? `/products?q=${encodeURIComponent(q)}` : '/products');
    setMobileOpen(false);
  }

  const linkClass = ({ isActive }: { isActive: boolean }) =>
    cn(
      'rounded-lg px-3 py-2 text-sm font-medium transition-colors',
      isActive ? 'text-brand-700 bg-brand-50' : 'text-surface-600 hover:text-surface-900 hover:bg-surface-100'
    );

  return (
    <header className="sticky top-0 z-40 bg-white/95 backdrop-blur border-b border-surface-200">
      <div className="mx-auto max-w-7xl px-4 sm:px-6">
        <div className="flex h-16 items-center gap-4">
          <Logo />

          <form onSubmit={submitSearch} className="hidden md:flex flex-1 max-w-xl">
            <div className="relative w-full">
              <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-surface-400" />
              <input
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Search products, brands and categories"
                className="w-full rounded-full border border-surface-300 bg-surface-50 py-2 pl-10 pr-4 text-sm focus:outline-none focus:ring-2 focus:ring-brand-500 focus:border-brand-500"
              />
            </div>
          </form>

          <nav className="hidden md:flex items-center gap-1">
            {navLinks.map((link) => (
              <NavLink key={link.to} to={link.to} className={linkClass}>
                {link.label}
              </NavLink>
            ))}
            {roleLinks.map((link) => (
              <NavLink key={link.to} to={link.to} className={linkClass}>
                <span className="inline-flex items-center gap-1.5">
                  <link.icon className="h-4 w-4" />
                  {link.label}
                </span>
              </NavLink>
            ))}
          </nav>

          <div className="ml-auto flex items-center gap-2">
            <Link
              to="/cart"
              className="relative rounded-lg p-2 text-surface-600 hover:bg-surface-100 hover:text-surface-900"
              aria-label="Cart"
            >
              <ShoppingCart className="h-5 w-5" />
              {count > 0 && (
                <span className="absolute -top-0.5 -right-0.5 flex h-5 min-w-5 items-center justify-center rounded-full bg-brand-600 px-1 text-[11px] font-bold text-white">
                  {count > 99 ? '99+' : count}
                </span>
              )}
            </Link>

            {!session ? (
              <div className="hidden md:flex items-center gap-2">
                <Link
                  to="/signin"
                  className="rounded-lg px-4 py-2 text-sm font-semibold text-surface-800 hover:bg-surface-100"
                >
                  Sign in
                </Link>
                <Link
                  to="/signup"
                  className="rounded-lg bg-brand-600 px-4 py-2 text-sm font-semibold text-white hover:bg-brand-700"
                >
                  Create account
                </Link>
              </div>
            ) : (
              <div className="hidden md:flex items-center gap-2">
                <Link to="/account" className="rounded-lg px-3 py-2 text-sm font-medium text-surface-700 hover:bg-surface-100">
                  {profile?.full_name?.split(' ')[0] || 'Account'}
                </Link>
                <button
                  onClick={handleSignOut}
                  className="rounded-lg p-2 text-surface-500 hover:bg-surface-100 hover:text-surface-900"
                  aria-label="Sign out"
                  title="Sign out"
                >
                  <LogOut className="h-5 w-5" />
                </button>
              </div>
            )}

            <button
              className="rounded-lg p-2 text-surface-700 hover:bg-surface-100 md:hidden"
              onClick={() => setMobileOpen((open) => !open)}
              aria-label="Menu"
            >
              {mobileOpen ? <X className="h-5 w-5" /> : <Menu className="h-5 w-5" />}
            </button>
          </div>
        </div>
      </div>

      {mobileOpen && (
        <div className="border-t border-surface-200 bg-white md:hidden">
          <div className="mx-auto max-w-7xl space-y-1 px-4 py-3">
            <form onSubmit={submitSearch} className="relative pb-2">
              <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-surface-400" />
              <input
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Search products"
                className="w-full rounded-full border border-surface-300 bg-surface-50 py-2 pl-10 pr-4 text-sm focus:outline-none focus:ring-2 focus:ring-brand-500"
              />
            </form>
            {navLinks.map((link) => (
              <NavLink
                key={link.to}
                to={link.to}
                className={linkClass}
                onClick={() => setMobileOpen(false)}
              >
                {link.label}
              </NavLink>
            ))}
            {roleLinks.map((link) => (
              <NavLink
                key={link.to}
                to={link.to}
                className={linkClass}
                onClick={() => setMobileOpen(false)}
              >
                <span className="inline-flex items-center gap-1.5">
                  <link.icon className="h-4 w-4" />
                  {link.label}
                </span>
              </NavLink>
            ))}
            <div className="border-t border-surface-100 pt-2">
              {!session ? (
                <div className="flex flex-col gap-2">
                  <Link to="/signin" className="rounded-lg px-3 py-2 text-sm font-semibold text-surface-800 hover:bg-surface-100" onClick={() => setMobileOpen(false)}>
                    Sign in
                  </Link>
                  <Link to="/signup" className="rounded-lg bg-brand-600 px-3 py-2 text-center text-sm font-semibold text-white hover:bg-brand-700" onClick={() => setMobileOpen(false)}>
                    Create account
                  </Link>
                </div>
              ) : (
                <div className="flex flex-col gap-1">
                  <Link to="/account" className="rounded-lg px-3 py-2 text-sm font-medium text-surface-700 hover:bg-surface-100" onClick={() => setMobileOpen(false)}>
                    My account
                  </Link>
                  <button onClick={handleSignOut} className="rounded-lg px-3 py-2 text-left text-sm font-medium text-red-600 hover:bg-red-50">
                    Sign out
                  </button>
                </div>
              )}
            </div>
          </div>
        </div>
      )}
    </header>
  );
}

export function Footer() {
  return (
    <footer className="border-t border-surface-200 bg-white mt-16">
      <div className="mx-auto max-w-7xl px-4 sm:px-6 py-10">
        <div className="flex flex-col md:flex-row md:items-center md:justify-between gap-6">
          <div>
            <Logo />
            <p className="mt-2 text-sm text-surface-500">Where Trust Meets Commerce.</p>
          </div>
          <p className="flex items-center gap-1.5 text-xs text-surface-500">
            <ShieldCheck className="h-4 w-4 text-emerald-600" />
            Verified badges show a vendor passed review. They are not a guarantee that every transaction is safe.
          </p>
        </div>
        <p className="mt-8 text-xs text-surface-400">
          © {new Date().getFullYear()} Chibach Marketplace. Lagos, Nigeria.
        </p>
      </div>
    </footer>
  );
}
