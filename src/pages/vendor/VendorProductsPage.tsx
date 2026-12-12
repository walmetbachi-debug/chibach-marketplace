import { useEffect, useState, type FormEvent } from 'react';
import { Package, Plus, Pencil, Trash2, Upload, X } from 'lucide-react';
import { useAuth } from '@/lib/AuthContext';
import { fetchCategories } from '@/lib/queries/products';
import {
  fetchVendorProducts,
  createProduct,
  updateProduct,
  deleteProduct,
  setProductPublished,
  uploadProductImage,
  type VendorProductRow,
} from '@/lib/queries/vendorProducts';
import { formatNaira } from '@/lib/utils';
import type { Category } from '@/lib/types';
import {
  Button,
  Card,
  Input,
  Select,
  Textarea,
  Alert,
  Badge,
  EmptyState,
  Spinner,
} from '@/components/ui/primitives';

interface FormState {
  title: string;
  description: string;
  price: string;
  stock: string;
  categoryId: string;
  status: 'active' | 'inactive';
  images: string[];
}

const emptyForm: FormState = {
  title: '',
  description: '',
  price: '',
  stock: '1',
  categoryId: '',
  status: 'active',
  images: [],
};

function ProductForm({
  initial,
  categories,
  saving,
  error,
  userId,
  onSubmit,
  onCancel,
}: {
  initial: FormState;
  categories: Category[];
  saving: boolean;
  error: string | null;
  userId: string;
  onSubmit: (state: FormState) => void;
  onCancel: () => void;
}) {
  const [form, setForm] = useState<FormState>(initial);
  const [uploadingImage, setUploadingImage] = useState(false);
  const [imageError, setImageError] = useState<string | null>(null);

  async function handleUpload(files: FileList | null) {
    if (!files || files.length === 0) return;
    setUploadingImage(true);
    setImageError(null);
    try {
      const urls: string[] = [];
      for (const file of Array.from(files).slice(0, 6 - form.images.length)) {
        const url = await uploadProductImage(file, userId);
        urls.push(url);
      }
      setForm((prev) => ({ ...prev, images: [...prev.images, ...urls].slice(0, 6) }));
    } catch (err) {
      setImageError(err instanceof Error ? err.message : 'Image upload failed');
    } finally {
      setUploadingImage(false);
    }
  }

  return (
    <Card className="p-6">
      <form
        onSubmit={(e) => {
          e.preventDefault();
          onSubmit(form);
        }}
        className="space-y-4"
      >
        {error && <Alert tone="error">{error}</Alert>}

        <Input
          id="title"
          label="Product title"
          required
          value={form.title}
          onChange={(e) => setForm({ ...form, title: e.target.value })}
          placeholder="e.g. Ankara print gown"
        />

        <div className="grid gap-4 sm:grid-cols-3">
          <Input
            id="price"
            label="Price (₦)"
            type="number"
            min="0"
            step="0.01"
            required
            value={form.price}
            onChange={(e) => setForm({ ...form, price: e.target.value })}
          />
          <Input
            id="stock"
            label="Stock quantity"
            type="number"
            min="0"
            required
            value={form.stock}
            onChange={(e) => setForm({ ...form, stock: e.target.value })}
          />
          <Select
            id="categoryId"
            label="Category"
            value={form.categoryId}
            onChange={(e) => setForm({ ...form, categoryId: e.target.value })}
          >
            <option value="">Choose…</option>
            {categories.map((category) => (
              <option key={category.id} value={category.id}>{category.name}</option>
            ))}
          </Select>
        </div>

        <Textarea
          id="description"
          label="Description"
          rows={4}
          value={form.description}
          onChange={(e) => setForm({ ...form, description: e.target.value })}
          placeholder="Material, sizes, colours, delivery terms…"
        />

        <div>
          <label className="block text-sm font-medium text-surface-800 mb-1.5">Product images (up to 6)</label>
          <div className="flex flex-wrap gap-2">
            {form.images.map((url, index) => (
              <div key={url} className="relative">
                <img src={url} alt="" className="h-20 w-20 rounded-lg border border-surface-200 object-cover" />
                {index === 0 && (
                  <span className="absolute bottom-1 left-1 rounded bg-surface-900/80 px-1.5 text-[10px] font-medium text-white">
                    Main
                  </span>
                )}
                <button
                  type="button"
                  onClick={() => setForm({ ...form, images: form.images.filter((u) => u !== url) })}
                  className="absolute -right-1.5 -top-1.5 rounded-full bg-red-600 p-0.5 text-white"
                  aria-label="Remove image"
                >
                  <X className="h-3 w-3" />
                </button>
              </div>
            ))}
            {form.images.length < 6 && (
              <label className="flex h-20 w-20 cursor-pointer flex-col items-center justify-center gap-1 rounded-lg border border-dashed border-surface-300 bg-surface-50 text-surface-400 hover:border-brand-400">
                {uploadingImage ? <Upload className="h-5 w-5 animate-pulse" /> : <Plus className="h-5 w-5" />}
                <span className="text-[10px]">{uploadingImage ? 'Uploading…' : 'Add image'}</span>
                <input
                  type="file"
                  accept="image/*"
                  multiple
                  className="hidden"
                  onChange={(e) => handleUpload(e.target.files)}
                />
              </label>
            )}
          </div>
          {imageError && <p className="mt-1.5 text-xs text-red-600">{imageError}</p>}
        </div>

        <Select
          id="status"
          label="Availability"
          value={form.status}
          onChange={(e) => setForm({ ...form, status: e.target.value as 'active' | 'inactive' })}
        >
          <option value="active">Active (buyable)</option>
          <option value="inactive">Hidden from buyers</option>
        </Select>

        <div className="flex gap-2 pt-2">
          <Button type="submit" loading={saving}>Save product</Button>
          <Button type="button" variant="ghost" onClick={onCancel}>Cancel</Button>
        </div>
      </form>
    </Card>
  );
}

export function VendorProductsPage({ vendorProfileId, canPublish }: { vendorProfileId: string; canPublish: boolean }) {
  const { session } = useAuth();
  const [products, setProducts] = useState<VendorProductRow[]>([]);
  const [categories, setCategories] = useState<Category[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [editing, setEditing] = useState<VendorProductRow | 'new' | null>(null);
  const [saving, setSaving] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);

  async function load() {
    setLoading(true);
    setError(null);
    try {
      const [rows, categoryRows] = await Promise.all([
        fetchVendorProducts(vendorProfileId),
        fetchCategories(),
      ]);
      setProducts(rows);
      setCategories(categoryRows);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not load your products');
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    load();
  }, [vendorProfileId]);

  async function handleSave(form: FormState) {
    setSaving(true);
    setFormError(null);
    try {
      const input = {
        title: form.title,
        description: form.description,
        price: Number(form.price),
        stock: Number(form.stock),
        categoryId: form.categoryId || null,
        status: form.status,
        isPublished: false,
        images: form.images,
      };
      if (editing === 'new') {
        await createProduct(vendorProfileId, input);
      } else if (editing) {
        await updateProduct(editing.id, input);
      }
      setEditing(null);
      await load();
    } catch (err) {
      setFormError(err instanceof Error ? err.message : 'Could not save the product');
    } finally {
      setSaving(false);
    }
  }

  async function togglePublish(row: VendorProductRow) {
    try {
      await setProductPublished(row.id, !row.is_published);
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not update the product');
    }
  }

  async function handleDelete(row: VendorProductRow) {
    try {
      await deleteProduct(row.id);
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not delete the product');
    }
  }

  if (loading) return <Spinner label="Loading your products" />;

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <h1 className="font-display text-2xl font-bold text-surface-900">Products</h1>
        {!editing && (
          <Button onClick={() => { setFormError(null); setEditing('new'); }}>
            <Plus className="h-4 w-4" /> Add product
          </Button>
        )}
      </div>

      {error && <Alert tone="error">{error}</Alert>}

      {!canPublish && !editing && (
        <Alert tone="warning">
          Your verification must be approved before you can publish products. You can still save drafts.
        </Alert>
      )}

      {editing ? (
        <ProductForm
          initial={
            editing === 'new'
              ? emptyForm
              : {
                  title: editing.title,
                  description: editing.description ?? '',
                  price: String(editing.price),
                  stock: String(editing.stock),
                  categoryId: editing.category_id ?? '',
                  status: editing.status === 'sold_out' ? 'inactive' : editing.status,
                  images: (editing.product_images ?? []).map((image) => image.url),
                }
          }
          categories={categories}
          saving={saving}
          error={formError}
          userId={session!.user.id}
          onSubmit={handleSave}
          onCancel={() => setEditing(null)}
        />
      ) : products.length === 0 ? (
        <EmptyState
          icon={<Package className="h-8 w-8" />}
          title="No products yet"
          description="Add your first product to start selling."
          action={<Button onClick={() => setEditing('new')}><Plus className="h-4 w-4" /> Add product</Button>}
        />
      ) : (
        <div className="space-y-3">
          {products.map((row) => (
            <Card key={row.id} className="flex flex-wrap items-center gap-4 p-4">
              {row.primary_image_url ? (
                <img src={row.primary_image_url} alt="" className="h-16 w-16 rounded-lg border border-surface-200 object-cover" />
              ) : (
                <div className="flex h-16 w-16 items-center justify-center rounded-lg bg-surface-100">
                  <Package className="h-6 w-6 text-surface-400" />
                </div>
              )}
              <div className="min-w-0 flex-1">
                <p className="truncate font-medium text-surface-900">{row.title}</p>
                <p className="text-sm text-surface-500">
                  {formatNaira(Number(row.price))} · {row.stock} in stock
                </p>
              </div>
              <Badge
                className={
                  row.is_published
                    ? 'bg-emerald-50 text-emerald-700 ring-emerald-200'
                    : 'bg-surface-100 text-surface-600 ring-surface-200'
                }
              >
                {row.is_published ? 'Published' : 'Draft'}
              </Badge>
              <div className="flex items-center gap-1">
                <Button
                  size="sm"
                  variant={row.is_published ? 'outline' : 'primary'}
                  disabled={!canPublish}
                  onClick={() => togglePublish(row)}
                >
                  {row.is_published ? 'Unpublish' : 'Publish'}
                </Button>
                <button
                  onClick={() => { setFormError(null); setEditing(row); }}
                  className="rounded-lg p-2 text-surface-500 hover:bg-surface-100"
                  aria-label="Edit"
                >
                  <Pencil className="h-4 w-4" />
                </button>
                <button
                  onClick={() => handleDelete(row)}
                  className="rounded-lg p-2 text-surface-400 hover:bg-red-50 hover:text-red-600"
                  aria-label="Delete"
                >
                  <Trash2 className="h-4 w-4" />
                </button>
              </div>
            </Card>
          ))}
        </div>
      )}
    </div>
  );
}
