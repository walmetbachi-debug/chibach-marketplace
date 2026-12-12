import { useEffect, useState, type FormEvent } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { Store, ShoppingBag, MapPin, ShieldCheck, AlertTriangle } from 'lucide-react';
import { signUp, signIn } from '@/lib/auth';
import { fetchCategories } from '@/lib/queries/products';
import { NIGERIAN_STATES } from '@/lib/utils';
import type { Category } from '@/lib/types';
import { Button, Card, Input, Select, Alert, Spinner } from '@/components/ui/primitives';

/** Result of a device GPS fix. */
interface GpsFix {
  latitude: number;
  longitude: number;
  accuracyMeters: number;
}

type GpsPhase = 'idle' | 'prompting' | 'granted' | 'denied' | 'unavailable' | 'timeout' | 'unsupported';

/**
 * Requests a precise device GPS fix. Blocking: vendors cannot proceed without
 * it. Never silently bypasses an unavailable or denied state.
 */
function useGps() {
  const [phase, setPhase] = useState<GpsPhase>('idle');
  const [fix, setFix] = useState<GpsFix | null>(null);

  async function request(): Promise<GpsFix | null> {
    setPhase('prompting');
    setFix(null);

    if (!('geolocation' in navigator)) {
      setPhase('unsupported');
      return null;
    }

    return new Promise((resolve) => {
      navigator.geolocation.getCurrentPosition(
        (position) => {
          const next: GpsFix = {
            latitude: position.coords.latitude,
            longitude: position.coords.longitude,
            accuracyMeters: Math.round(position.coords.accuracy),
          };
          setFix(next);
          setPhase('granted');
          resolve(next);
        },
        (error) => {
          switch (error.code) {
            case error.PERMISSION_DENIED:
              setPhase('denied');
              break;
            case error.POSITION_UNAVAILABLE:
              setPhase('unavailable');
              break;
            case error.TIMEOUT:
              setPhase('timeout');
              break;
            default:
              setPhase('unavailable');
          }
          resolve(null);
        },
        { enableHighAccuracy: true, timeout: 15000, maximumAge: 0 }
      );
    });
  }

  return { phase, fix, request };
}

export function SignUpPage() {
  const navigate = useNavigate();

  const [accountType, setAccountType] = useState<'customer' | 'vendor'>('customer');

  return (
    <div className="mx-auto max-w-md px-4 py-16">
      <h1 className="font-display text-2xl font-bold text-surface-900">Create your account</h1>
      <p className="mt-1 text-sm text-surface-500">Join Chibach Marketplace. Where Trust Meets Commerce.</p>

      <div className="mt-8 grid grid-cols-2 gap-3">
        {(
          [
            {
              value: 'customer' as const,
              label: 'Shop as a customer',
              description: 'Buy from verified vendors across Nigeria',
              icon: ShoppingBag,
            },
            {
              value: 'vendor' as const,
              label: 'Sell as a vendor',
              description: 'Open a storefront and reach more buyers',
              icon: Store,
            },
          ]
        ).map((option) => (
          <button
            key={option.value}
            type="button"
            onClick={() => setAccountType(option.value)}
            className={`rounded-xl border p-4 text-left transition-colors ${
              accountType === option.value
                ? 'border-brand-600 bg-brand-50 ring-1 ring-brand-600'
                : 'border-surface-300 bg-white hover:bg-surface-50'
            }`}
          >
            <option.icon className={`h-5 w-5 ${accountType === option.value ? 'text-brand-600' : 'text-surface-400'}`} />
            <p className="mt-2 text-sm font-semibold text-surface-900">{option.label}</p>
            <p className="mt-0.5 text-xs text-surface-500">{option.description}</p>
          </button>
        ))}
      </div>

      <div className="mt-6">
        {accountType === 'customer' ? <CustomerSignUpForm /> : <VendorSignUpForm />}
      </div>

      <p className="mt-6 text-center text-sm text-surface-600">
        Already have an account?{' '}
        <Link to="/signin" className="font-semibold text-brand-700 hover:text-brand-800">
          Sign in
        </Link>
      </p>
    </div>
  );
}

export function SignInPage() {
  const navigate = useNavigate();
  const location = useLocation();
  const from = (location.state as { from?: string } | null)?.from ?? '/';
  const message = (location.state as { message?: string } | null)?.message;

  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    setError(null);
    setLoading(true);
    try {
      await signIn(email.trim(), password);
      navigate(from, { replace: true });
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Sign in failed');
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="mx-auto max-w-md px-4 py-16">
      <h1 className="font-display text-2xl font-bold text-surface-900">Welcome back</h1>
      <p className="mt-1 text-sm text-surface-500">Sign in to continue to Chibach Marketplace.</p>

      <form onSubmit={handleSubmit} className="mt-8 space-y-4">
        {message && <Alert tone="success">{message}</Alert>}
        {error && <Alert tone="error">{error}</Alert>}
        <Input
          id="email"
          label="Email"
          type="email"
          autoComplete="email"
          required
          value={email}
          onChange={(e) => setEmail(e.target.value)}
        />
        <Input
          id="password"
          label="Password"
          type="password"
          autoComplete="current-password"
          required
          value={password}
          onChange={(e) => setPassword(e.target.value)}
        />
        <Button type="submit" className="w-full" size="lg" loading={loading}>
          Sign in
        </Button>
      </form>

      <p className="mt-6 text-center text-sm text-surface-600">
        New to Chibach?{' '}
        <Link to="/signup" className="font-semibold text-brand-700 hover:text-brand-800">
          Create an account
        </Link>
      </p>
    </div>
  );
}

function CustomerSignUpForm() {
  const navigate = useNavigate();

  const [fullName, setFullName] = useState('');
  const [phone, setPhone] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    setError(null);
    if (password.length < 8) {
      setError('Password must be at least 8 characters.');
      return;
    }
    setLoading(true);
    try {
      const result = await signUp({
        email: email.trim(),
        password,
        fullName,
        phone,
        accountType: 'customer',
      });
      if (result.needsEmailConfirmation) {
        navigate('/signin', {
          state: { message: 'Account created. Check your email to confirm your address before signing in.' },
        });
      } else {
        navigate('/account', { replace: true });
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Sign up failed');
    } finally {
      setLoading(false);
    }
  }

  return (
    <form onSubmit={handleSubmit} className="space-y-4">
      {error && <Alert tone="error">{error}</Alert>}
      <Input id="fullName" label="Full name" required value={fullName} onChange={(e) => setFullName(e.target.value)} />
      <Input id="phone" label="Phone number" type="tel" required value={phone} onChange={(e) => setPhone(e.target.value)} placeholder="080..." />
      <Input id="email" label="Email" type="email" autoComplete="email" required value={email} onChange={(e) => setEmail(e.target.value)} />
      <Input
        id="password"
        label="Password"
        type="password"
        autoComplete="new-password"
        required
        minLength={8}
        value={password}
        onChange={(e) => setPassword(e.target.value)}
        hint="At least 8 characters"
      />
      <Button type="submit" className="w-full" size="lg" loading={loading}>
        Create customer account
      </Button>
    </form>
  );
}

function VendorSignUpForm() {
  const navigate = useNavigate();
  const gps = useGps();

  const [fullName, setFullName] = useState('');
  const [phone, setPhone] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [storeName, setStoreName] = useState('');
  const [businessCategory, setBusinessCategory] = useState('');
  const [businessAddress, setBusinessAddress] = useState('');
  const [state, setState] = useState('Lagos');
  const [lga, setLga] = useState('');
  const [categories, setCategories] = useState<Category[]>([]);
  const [categoriesLoading, setCategoriesLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    fetchCategories()
      .then(setCategories)
      .catch(() => setCategories([]))
      .finally(() => setCategoriesLoading(false));
  }, []);

  const gpsBlocked = gps.phase !== 'granted' || !gps.fix;

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    setError(null);

    // Hard gate: registration cannot proceed without a GPS fix.
    if (!gps.fix) {
      setError('Location is required before registering. Please confirm your device location above.');
      return;
    }
    if (password.length < 8) {
      setError('Password must be at least 8 characters.');
      return;
    }

    setLoading(true);
    try {
      await signUp({
        email: email.trim(),
        password,
        fullName,
        phone,
        accountType: 'vendor',
        storeDraft: {
          storeName: storeName.trim(),
          businessCategory,
          businessAddress: businessAddress.trim(),
          state,
          lga: lga.trim(),
          gpsLatitude: gps.fix.latitude,
          gpsLongitude: gps.fix.longitude,
          gpsAccuracyMeters: gps.fix.accuracyMeters,
        },
      });
      navigate('/vendor', { replace: true });
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Vendor registration failed');
    } finally {
      setLoading(false);
    }
  }

  return (
    <form onSubmit={handleSubmit} className="space-y-4">
      {error && <Alert tone="error">{error}</Alert>}

      {/* GPS gate */}
      <Card className={`p-4 ${gpsBlocked ? 'ring-1 ring-amber-200 bg-amber-50' : 'ring-1 ring-emerald-200 bg-emerald-50'}`}>
        <div className="flex items-start gap-3">
          {gps.phase === 'granted' ? (
            <ShieldCheck className="h-5 w-5 text-emerald-600 mt-0.5" />
          ) : (
            <MapPin className="h-5 w-5 text-amber-600 mt-0.5" />
          )}
          <div className="flex-1">
            <p className="text-sm font-semibold text-surface-900">Device location required</p>
            {gps.phase === 'idle' && (
              <>
                <p className="mt-0.5 text-xs text-surface-600">
                  Vendors must share their device location to register. Your coordinates are stored for
                  reference only and are not proof of business ownership.
                </p>
                <Button size="sm" className="mt-2" onClick={gps.request}>
                  <MapPin className="h-4 w-4" /> Confirm my location
                </Button>
              </>
            )}
            {gps.phase === 'prompting' && (
              <div className="mt-1 flex items-center gap-2 text-xs text-surface-600">
                <Spinner /> Getting your location…
              </div>
            )}
            {gps.phase === 'granted' && gps.fix && (
              <p className="mt-0.5 text-xs text-emerald-800">
                Location captured (±{gps.fix.accuracyMeters} m). You can continue below.
              </p>
            )}
            {gps.phase === 'denied' && (
              <>
                <p className="mt-0.5 text-xs text-amber-900">
                  Permission was denied. To grant it: tap the lock icon in your browser's address bar,
                  set Location to “Allow”, then retry.
                </p>
                <Button size="sm" variant="outline" className="mt-2" onClick={gps.request}>
                  Retry location
                </Button>
              </>
            )}
            {gps.phase === 'unavailable' && (
              <>
                <p className="mt-0.5 text-xs text-amber-900">
                  Your device's location is unavailable. Turn on GPS / location services in your device
                  settings, make sure you have internet, then retry.
                </p>
                <Button size="sm" variant="outline" className="mt-2" onClick={gps.request}>
                  Try again
                </Button>
              </>
            )}
            {gps.phase === 'timeout' && (
              <>
                <p className="mt-0.5 text-xs text-amber-900">
                  Getting your location took too long. Move to an open area and retry.
                </p>
                <Button size="sm" variant="outline" className="mt-2" onClick={gps.request}>
                  Retry
                </Button>
              </>
            )}
            {gps.phase === 'unsupported' && (
              <p className="mt-0.5 flex items-center gap-1.5 text-xs text-amber-900">
                <AlertTriangle className="h-3.5 w-3.5" />
                This browser does not support location. Vendor registration requires it — please use a
                modern browser.
              </p>
            )}
          </div>
        </div>
      </Card>

      <Input id="vFullName" label="Your full name" required value={fullName} onChange={(e) => setFullName(e.target.value)} />
      <Input id="vPhone" label="Phone number" type="tel" required value={phone} onChange={(e) => setPhone(e.target.value)} placeholder="080..." />
      <Input id="vEmail" label="Email" type="email" autoComplete="email" required value={email} onChange={(e) => setEmail(e.target.value)} />
      <Input
        id="vPassword"
        label="Password"
        type="password"
        autoComplete="new-password"
        required
        minLength={8}
        value={password}
        onChange={(e) => setPassword(e.target.value)}
        hint="At least 8 characters"
      />

      <Input id="vStoreName" label="Store / business name" required value={storeName} onChange={(e) => setStoreName(e.target.value)} />
      <Select
        id="vCategory"
        label="Business category"
        required
        value={businessCategory}
        onChange={(e) => setBusinessCategory(e.target.value)}
        disabled={categoriesLoading}
      >
        <option value="">{categoriesLoading ? 'Loading…' : 'Choose a category'}</option>
        {categories.map((category) => (
          <option key={category.id} value={category.name}>{category.name}</option>
        ))}
      </Select>
      <Input
        id="vAddress"
        label="Business address"
        required
        value={businessAddress}
        onChange={(e) => setBusinessAddress(e.target.value)}
        placeholder="Street address of your shop or pickup point"
      />
      <p className="text-xs text-surface-400 -mt-2">
        Your typed address is what buyers and couriers see. GPS coordinates are kept separately for
        internal reference only.
      </p>

      <div className="grid gap-4 sm:grid-cols-2">
        <Select id="vState" label="State" value={state} onChange={(e) => setState(e.target.value)}>
          {NIGERIAN_STATES.map((s) => (
            <option key={s} value={s}>{s}</option>
          ))}
        </Select>
        <Input id="vLga" label="LGA" required value={lga} onChange={(e) => setLga(e.target.value)} placeholder="e.g. Ikeja" />
      </div>

      <Button type="submit" className="w-full" size="lg" loading={loading} disabled={gpsBlocked}>
        Register as vendor
      </Button>
      <p className="text-xs text-surface-500 text-center">
        After registering you'll complete identity verification. Unverified vendors cannot sell.
      </p>
    </form>
  );
}
