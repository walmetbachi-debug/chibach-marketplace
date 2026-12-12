import { useState, type FormEvent } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { Store, ShieldCheck, Clock, XCircle, FileUp, Loader2 } from 'lucide-react';
import { useAuth } from '@/lib/AuthContext';
import {
  createVendorProfile,
  fetchOwnVerification,
  submitVerification,
  type VerificationInput,
} from '@/lib/queries/vendors';
import { uploadVerificationDocument } from '@/lib/queries/vendorProducts';
import { NIGERIAN_STATES } from '@/lib/utils';
import type { VendorType } from '@/lib/types';
import { Button, Card, Input, Select, Textarea, Alert, Badge } from '@/components/ui/primitives';

export function VendorOnboardingPage({ onStoreCreated }: { onStoreCreated: () => void }) {
  const { session, profile } = useAuth();
  const navigate = useNavigate();

  const [storeName, setStoreName] = useState('');
  const [vendorType, setVendorType] = useState<VendorType>('individual');
  const [description, setDescription] = useState('');
  const [phone, setPhone] = useState('');
  const [state, setState] = useState('Lagos');
  const [lga, setLga] = useState('');
  const [businessAddress, setBusinessAddress] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    setError(null);
    setSaving(true);
    try {
      await createVendorProfile({
        storeName,
        vendorType,
        description,
        phone: phone || profile?.phone || '',
        state,
        lga,
        businessAddress,
      });
      onStoreCreated();
      navigate('/vendor', { replace: true });
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not create your store');
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="mx-auto max-w-2xl px-4 py-10">
      <h1 className="font-display text-2xl font-bold text-surface-900">Create your storefront</h1>
      <p className="mt-1 text-sm text-surface-500">
        Set up your store, then submit verification to start selling.
      </p>

      <Card className="mt-8 p-6">
        <form onSubmit={handleSubmit} className="space-y-4">
          {error && <Alert tone="error">{error}</Alert>}

          <div className="grid grid-cols-2 gap-3">
            {(
              [
                { value: 'individual', label: 'Individual vendor', hint: 'Sole trader, no CAC' },
                { value: 'registered_business', label: 'Registered business', hint: 'Has CAC number' },
              ] as const
            ).map((option) => (
              <button
                key={option.value}
                type="button"
                onClick={() => setVendorType(option.value)}
                className={`rounded-xl border p-4 text-left transition-colors ${
                  vendorType === option.value
                    ? 'border-brand-600 bg-brand-50 ring-1 ring-brand-600'
                    : 'border-surface-300 bg-white hover:bg-surface-50'
                }`}
              >
                <Store className={`h-5 w-5 ${vendorType === option.value ? 'text-brand-600' : 'text-surface-400'}`} />
                <p className="mt-2 text-sm font-semibold text-surface-900">{option.label}</p>
                <p className="text-xs text-surface-500">{option.hint}</p>
              </button>
            ))}
          </div>

          <Input id="storeName" label="Store name" required value={storeName} onChange={(e) => setStoreName(e.target.value)} placeholder="e.g. Ade's Fashion House" />
          <Textarea id="description" label="Store description (optional)" rows={3} value={description} onChange={(e) => setDescription(e.target.value)} placeholder="Tell buyers what you sell" />
          <Input id="phone" label="Store phone" type="tel" required value={phone} onChange={(e) => setPhone(e.target.value)} placeholder={profile?.phone ?? '080...'} />

          <div className="grid gap-4 sm:grid-cols-2">
            <Select id="state" label="Operating state" value={state} onChange={(e) => setState(e.target.value)}>
              {NIGERIAN_STATES.map((s) => (
                <option key={s} value={s}>{s}</option>
              ))}
            </Select>
            <Input id="lga" label="LGA" required value={lga} onChange={(e) => setLga(e.target.value)} placeholder="e.g. Ikeja" />
          </div>

          <Input id="businessAddress" label="Business address" required value={businessAddress} onChange={(e) => setBusinessAddress(e.target.value)} placeholder="Street address of your shop or pickup point" />

          <Button type="submit" size="lg" className="w-full" loading={saving}>
            Create storefront
          </Button>
        </form>
      </Card>
    </div>
  );
}

type UploadedFiles = {
  id: File | null;
  business: File | null;
  utility: File | null;
};

export function VendorVerificationPage({ onSubmitted }: { onSubmitted: () => void }) {
  const { session } = useAuth();

  const [vendorType, setVendorType] = useState<VendorType>('individual');
  const [fullName, setFullName] = useState('');
  const [phone, setPhone] = useState('');
  const [bvnLast4, setBvnLast4] = useState('');
  const [businessName, setBusinessName] = useState('');
  const [businessRcNumber, setBusinessRcNumber] = useState('');
  const [files, setFiles] = useState<UploadedFiles>({ id: null, business: null, utility: null });
  const [uploading, setUploading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    setError(null);

    if (!files.id) {
      setError('A valid ID document is required.');
      return;
    }
    if (vendorType === 'registered_business' && !files.business) {
      setError('A CAC document is required for registered businesses.');
      return;
    }
    if (!session) return;

    setUploading(true);
    try {
      const idDocumentPath = await uploadVerificationDocument(files.id, session.user.id, 'id');
      let businessDocumentPath: string | undefined;
      if (files.business) {
        businessDocumentPath = await uploadVerificationDocument(files.business, session.user.id, 'business');
      }
      let utilityDocumentPath: string | undefined;
      if (files.utility) {
        utilityDocumentPath = await uploadVerificationDocument(files.utility, session.user.id, 'utility');
      }

      const input: VerificationInput = {
        vendorType,
        fullName,
        phone,
        bvnLast4,
        idDocumentPath,
        businessName,
        businessRcNumber,
        businessDocumentPath,
        utilityDocumentPath,
      };
      await submitVerification(input);
      onSubmitted();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not submit your verification');
    } finally {
      setUploading(false);
    }
  }

  function fileInput(label: string, accept: string, file: File | null, onChange: (file: File | null) => void, required: boolean) {
    return (
      <div>
        <label className="block text-sm font-medium text-surface-800 mb-1.5">
          {label} {required && <span className="text-red-500">*</span>}
        </label>
        <label className="flex cursor-pointer items-center gap-3 rounded-lg border border-dashed border-surface-300 bg-surface-50 px-4 py-3 hover:border-brand-400 transition-colors">
          {uploading ? <Loader2 className="h-5 w-5 animate-spin text-brand-600" /> : <FileUp className="h-5 w-5 text-surface-400" />}
          <span className="text-sm text-surface-600">{file ? file.name : 'Choose a file (PDF, JPG or PNG)'}</span>
          <input
            type="file"
            accept={accept}
            className="hidden"
            onChange={(e) => onChange(e.target.files?.[0] ?? null)}
          />
        </label>
        <p className="mt-1 text-xs text-surface-400">
          Stored securely and privately. Only Chibach reviewers can see it.
        </p>
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-2xl px-4 py-10">
      <h1 className="font-display text-2xl font-bold text-surface-900">Vendor verification</h1>
      <p className="mt-1 text-sm text-surface-500">
        Buyers trust verified vendors more. Verification is free and usually reviewed within 48 hours.
      </p>

      <div className="mt-6">
        <Alert tone="warning">
          Verification confirms your identity. It is not a guarantee that every transaction on Chibach is safe.
        </Alert>
      </div>

      <Card className="mt-6 p-6">
        <form onSubmit={handleSubmit} className="space-y-4">
          {error && <Alert tone="error">{error}</Alert>}

          <div className="grid grid-cols-2 gap-3">
            {(
              [
                { value: 'individual', label: 'Individual', icon: Store },
                { value: 'registered_business', label: 'Registered business', icon: ShieldCheck },
              ] as const
            ).map((option) => (
              <button
                key={option.value}
                type="button"
                onClick={() => setVendorType(option.value)}
                className={`rounded-xl border p-3 text-left text-sm font-semibold transition-colors ${
                  vendorType === option.value
                    ? 'border-brand-600 bg-brand-50 ring-1 ring-brand-600'
                    : 'border-surface-300 bg-white hover:bg-surface-50'
                }`}
              >
                <option.icon className={`inline h-4 w-4 mr-1.5 ${vendorType === option.value ? 'text-brand-600' : 'text-surface-400'}`} />
                {option.label}
              </button>
            ))}
          </div>

          <div className="grid gap-4 sm:grid-cols-2">
            <Input id="vFullName" label="Legal name" required value={fullName} onChange={(e) => setFullName(e.target.value)} />
            <Input id="vPhone" label="Phone" type="tel" required value={phone} onChange={(e) => setPhone(e.target.value)} />
          </div>
          <Input
            id="bvnLast4"
            label="BVN last 4 digits (optional)"
            maxLength={4}
            value={bvnLast4}
            onChange={(e) => setBvnLast4(e.target.value.replace(/\D/g, ''))}
            hint="We never ask for your full BVN"
          />

          {vendorType === 'registered_business' && (
            <div className="grid gap-4 sm:grid-cols-2">
              <Input id="businessName" label="Business name" required value={businessName} onChange={(e) => setBusinessName(e.target.value)} />
              <Input id="businessRc" label="CAC number (RC)" required value={businessRcNumber} onChange={(e) => setBusinessRcNumber(e.target.value)} />
            </div>
          )}

          {fileInput('Government-issued ID', 'image/*,application/pdf', files.id, (f) => setFiles((prev) => ({ ...prev, id: f })), true)}
          {vendorType === 'registered_business' &&
            fileInput('CAC certificate', 'image/*,application/pdf', files.business, (f) => setFiles((prev) => ({ ...prev, business: f })), true)}
          {fileInput('Utility bill (optional)', 'image/*,application/pdf', files.utility, (f) => setFiles((prev) => ({ ...prev, utility: f })), false)}

          <Button type="submit" size="lg" className="w-full" loading={uploading}>
            Submit for review
          </Button>
        </form>
      </Card>
    </div>
  );
}

export function VerificationStatusCard({
  status,
  note,
}: {
  status: 'not_submitted' | 'pending' | 'approved' | 'rejected';
  note?: string | null;
}) {
  const config = {
    not_submitted: {
      icon: <Store className="h-6 w-6 text-surface-400" />,
      badge: <Badge>{'Not submitted'}</Badge>,
      text: 'Submit your verification to unlock publishing.',
    },
    pending: {
      icon: <Clock className="h-6 w-6 text-amber-500" />,
      badge: <Badge className="bg-amber-50 text-amber-700 ring-amber-200">Pending review</Badge>,
      text: 'Our team is reviewing your documents. You will be notified once a decision is made.',
    },
    approved: {
      icon: <ShieldCheck className="h-6 w-6 text-emerald-600" />,
      badge: <Badge className="bg-emerald-50 text-emerald-700 ring-emerald-200">Approved</Badge>,
      text: 'Your store is verified. You can publish products and receive orders.',
    },
    rejected: {
      icon: <XCircle className="h-6 w-6 text-red-500" />,
      badge: <Badge className="bg-red-50 text-red-700 ring-red-200">Rejected</Badge>,
      text: note ?? 'Your submission was rejected. Review the note and submit again.',
    },
  }[status];

  return (
    <Card className="flex items-start gap-4 p-5">
      {config.icon}
      <div className="flex-1">
        <div className="flex items-center gap-2">
          <h3 className="font-semibold text-surface-900">Verification status</h3>
          {config.badge}
        </div>
        <p className="mt-1 text-sm text-surface-500">{config.text}</p>
        {status === 'not_submitted' && (
          <Link to="/vendor/verification" className="mt-3 inline-block">
            <Button size="sm">Start verification</Button>
          </Link>
        )}
        {status === 'rejected' && (
          <Link to="/vendor/verification" className="mt-3 inline-block">
            <Button size="sm" variant="outline">Resubmit</Button>
          </Link>
        )}
      </div>
    </Card>
  );
}
