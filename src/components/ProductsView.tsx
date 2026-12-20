import React, { useMemo, useState } from 'react';
import { Barcode, Loader2, Pencil, Plus, Search, Sparkles, Trash2, X } from 'lucide-react';
import type { ConfirmDialogState, Language, Product, ShopSettings } from '../types';
import { formatMoney, generateBarcode } from '../lib/format';
import { getT } from '../lib/i18n';
import { createProduct, deleteProduct, loadSampleProducts, updateProduct } from '../lib/posService';

const EMOJI_OPTIONS = ['📦', '🍚', '🫙', '🍵', '🥛', '🧂', '🍪', '💧', '🧼', '🍞', '🥚', '🍎', '🥦', '🧴', '💊', '📱', '👕', '🖊️', '⚡', '🛒'];

interface ProductsViewProps {
  uid: string;
  products: Product[];
  settings: ShopSettings;
  hasSettingsDoc: boolean;
  lang: Language;
  onToast: (kind: 'success' | 'error' | 'info', text: string) => void;
  onConfirm: (dialog: ConfirmDialogState) => void;
}

const EMPTY_FORM = {
  name: '',
  category: 'Grocery',
  barcode: '',
  buyPrice: '',
  sellPrice: '',
  stock: '',
  lowStockThreshold: '5',
  emoji: '📦',
  unit: 'pcs',
};

export const ProductsView: React.FC<ProductsViewProps> = ({
  uid,
  products,
  settings,
  hasSettingsDoc,
  lang,
  onToast,
  onConfirm,
}) => {
  const t = getT(lang);
  const cur = settings.currencySymbol || '৳';

  const [search, setSearch] = useState('');
  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState<Product | null>(null);
  const [form, setForm] = useState(EMPTY_FORM);
  const [saving, setSaving] = useState(false);
  const [seeding, setSeeding] = useState(false);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return products;
    return products.filter(
      (p) =>
        p.name.toLowerCase().includes(q) ||
        p.category.toLowerCase().includes(q) ||
        p.barcode.toLowerCase().includes(q),
    );
  }, [products, search]);

  const openAdd = () => {
    setEditing(null);
    setForm({ ...EMPTY_FORM, barcode: generateBarcode() });
    setModalOpen(true);
  };

  const openEdit = (p: Product) => {
    setEditing(p);
    setForm({
      name: p.name,
      category: p.category,
      barcode: p.barcode,
      buyPrice: String(p.buyPrice),
      sellPrice: String(p.sellPrice),
      stock: String(p.stock),
      lowStockThreshold: String(p.lowStockThreshold),
      emoji: p.emoji || '📦',
      unit: p.unit || 'pcs',
    });
    setModalOpen(true);
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!form.name.trim()) {
      onToast('error', 'Product name is required.');
      return;
    }
    setSaving(true);
    try {
      const input = {
        name: form.name,
        category: form.category || 'General',
        barcode: form.barcode,
        buyPrice: Number(form.buyPrice) || 0,
        sellPrice: Number(form.sellPrice) || 0,
        stock: Number(form.stock) || 0,
        lowStockThreshold: Number(form.lowStockThreshold) || 0,
        emoji: form.emoji || '📦',
        unit: form.unit || 'pcs',
      };
      if (editing) {
        await updateProduct(uid, editing.id, input);
        onToast('success', 'Product updated.');
      } else {
        await createProduct(uid, input);
        onToast('success', 'Product added to inventory.');
      }
      setModalOpen(false);
    } catch (err) {
      onToast('error', err instanceof Error ? err.message : 'Failed to save product.');
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = (p: Product) => {
    onConfirm({
      title: `Delete "${p.name}"?`,
      description: 'This will remove the product from your inventory. Past invoices will remain intact.',
      confirmLabel: t('delete'),
      destructive: true,
      onConfirm: async () => {
        try {
          await deleteProduct(uid, p.id);
          onToast('success', `Deleted ${p.name}`);
        } catch (err) {
          onToast('error', err instanceof Error ? err.message : 'Delete failed.');
        }
      },
    });
  };

  const handleLoadSamples = async () => {
    setSeeding(true);
    try {
      const count = await loadSampleProducts(uid, settings, hasSettingsDoc);
      if (count > 0) {
        onToast('success', `Added ${count} sample products to your shop.`);
      }
    } catch (err) {
      onToast('error', err instanceof Error ? err.message : 'Failed to add sample products.');
    } finally {
      setSeeding(false);
    }
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-xl font-bold tracking-tight text-slate-900 dark:text-slate-100">
            {t('products')}
          </h1>
          <p className="text-sm text-slate-500 dark:text-slate-400 tabular-nums">
            {products.length} {t('items').toLowerCase()}
          </p>
        </div>
        <div className="flex items-center gap-2">
          {products.length === 0 && !settings.demoSeeded && (
            <button
              type="button"
              disabled={seeding}
              onClick={handleLoadSamples}
              className="inline-flex items-center gap-2 px-3.5 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-sm font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors whitespace-nowrap"
            >
              {seeding ? <Loader2 className="h-4 w-4 animate-spin" /> : <Sparkles className="h-4 w-4 text-indigo-500" />}
              {t('loadSampleItems')}
            </button>
          )}
          <button
            type="button"
            onClick={openAdd}
            className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-indigo-600 hover:bg-indigo-700 text-sm font-medium text-white transition-colors whitespace-nowrap"
          >
            <Plus className="h-4 w-4" />
            {t('addProduct')}
          </button>
        </div>
      </div>

      <div className="relative max-w-md">
        <Search className="h-4 w-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
        <input
          type="text"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          placeholder={t('searchProducts')}
          className="w-full h-10 pl-10 pr-4 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500"
        />
      </div>

      {filtered.length === 0 ? (
        <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-10 text-center">
          <p className="text-sm text-slate-500 dark:text-slate-400">{t('noProductsYet')}</p>
          <button
            type="button"
            onClick={openAdd}
            className="mt-4 inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-indigo-600 hover:bg-indigo-700 text-sm font-medium text-white transition-colors"
          >
            <Plus className="h-4 w-4" />
            {t('addProduct')}
          </button>
        </div>
      ) : (
        <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b border-slate-200 dark:border-slate-800 text-left text-xs text-slate-500 dark:text-slate-400 bg-slate-50/70 dark:bg-slate-900/50">
                  <th className="py-3 pl-5 pr-3 font-medium">{t('name')}</th>
                  <th className="py-3 px-3 font-medium">{t('category')}</th>
                  <th className="py-3 px-3 font-medium">{t('barcode')}</th>
                  <th className="py-3 px-3 text-right font-medium">{t('buyPrice')}</th>
                  <th className="py-3 px-3 text-right font-medium">{t('sellPrice')}</th>
                  <th className="py-3 px-3 text-right font-medium">{t('stock')}</th>
                  <th className="py-3 pl-3 pr-5 text-right font-medium">{t('actions')}</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                {filtered.map((p) => {
                  const low = p.stock <= p.lowStockThreshold;
                  return (
                    <tr key={p.id} className="hover:bg-slate-50 dark:hover:bg-slate-800/40 transition-colors">
                      <td className="py-3 pl-5 pr-3 whitespace-nowrap">
                        <div className="flex items-center gap-2.5">
                          <span className="text-lg" aria-hidden="true">{p.emoji || '📦'}</span>
                          <span className="font-medium text-slate-900 dark:text-slate-100">{p.name}</span>
                        </div>
                      </td>
                      <td className="py-3 px-3 text-slate-600 dark:text-slate-400 whitespace-nowrap">
                        {p.category}
                      </td>
                      <td className="py-3 px-3 font-mono text-xs text-slate-500 dark:text-slate-400 whitespace-nowrap">
                        {p.barcode || '—'}
                      </td>
                      <td className="py-3 px-3 text-right tabular-nums text-slate-600 dark:text-slate-400 whitespace-nowrap">
                        {formatMoney(p.buyPrice, cur)}
                      </td>
                      <td className="py-3 px-3 text-right tabular-nums font-semibold text-slate-900 dark:text-slate-100 whitespace-nowrap">
                        {formatMoney(p.sellPrice, cur)}
                      </td>
                      <td className="py-3 px-3 text-right tabular-nums whitespace-nowrap">
                        <span className={low ? 'font-semibold text-red-600 dark:text-red-400' : 'text-slate-800 dark:text-slate-200'}>
                          {p.stock} {p.unit}
                        </span>
                      </td>
                      <td className="py-3 pl-3 pr-5 text-right whitespace-nowrap">
                        <div className="inline-flex items-center gap-1">
                          <button
                            type="button"
                            onClick={() => openEdit(p)}
                            className="h-8 w-8 rounded-lg inline-flex items-center justify-center text-slate-500 hover:text-indigo-600 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors"
                            aria-label="Edit product"
                          >
                            <Pencil className="h-3.5 w-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() => handleDelete(p)}
                            className="h-8 w-8 rounded-lg inline-flex items-center justify-center text-slate-500 hover:text-red-600 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors"
                            aria-label="Delete product"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* Add / Edit Modal */}
      {modalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/70 backdrop-blur-sm p-4">
          <div className="w-full max-w-lg max-h-[90vh] overflow-y-auto thin-scroll rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-xl">
            <div className="flex items-center justify-between px-5 py-4 border-b border-slate-200 dark:border-slate-800">
              <h3 className="text-base font-semibold text-slate-900 dark:text-slate-100">
                {editing ? t('editProduct') : t('addProduct')}
              </h3>
              <button
                type="button"
                onClick={() => setModalOpen(false)}
                className="h-8 w-8 rounded-lg inline-flex items-center justify-center text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <form onSubmit={handleSave} className="p-5 space-y-4">
              <div>
                <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1.5">
                  Icon / Emoji
                </label>
                <div className="flex flex-wrap gap-1.5">
                  {EMOJI_OPTIONS.map((em) => (
                    <button
                      key={em}
                      type="button"
                      onClick={() => setForm((f) => ({ ...f, emoji: em }))}
                      className={`h-9 w-9 rounded-lg text-lg flex items-center justify-center border transition-colors ${
                        form.emoji === em
                          ? 'border-indigo-500 bg-indigo-50 dark:bg-indigo-950/60'
                          : 'border-slate-200 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800'
                      }`}
                    >
                      {em}
                    </button>
                  ))}
                </div>
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">
                  {t('name')} *
                </label>
                <input
                  type="text"
                  required
                  maxLength={120}
                  value={form.name}
                  onChange={(e) => setForm((f) => ({ ...f, name: e.target.value }))}
                  className="w-full h-10 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">
                    {t('category')}
                  </label>
                  <input
                    type="text"
                    maxLength={60}
                    value={form.category}
                    onChange={(e) => setForm((f) => ({ ...f, category: e.target.value }))}
                    className="w-full h-10 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">
                    {t('unit')}
                  </label>
                  <input
                    type="text"
                    maxLength={24}
                    value={form.unit}
                    onChange={(e) => setForm((f) => ({ ...f, unit: e.target.value }))}
                    placeholder="pcs, kg, bag"
                    className="w-full h-10 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">
                  {t('barcode')}
                </label>
                <div className="flex gap-2">
                  <input
                    type="text"
                    maxLength={64}
                    value={form.barcode}
                    onChange={(e) => setForm((f) => ({ ...f, barcode: e.target.value }))}
                    className="w-full h-10 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 font-mono text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500"
                  />
                  <button
                    type="button"
                    onClick={() => setForm((f) => ({ ...f, barcode: generateBarcode() }))}
                    className="h-10 px-3 rounded-lg border border-slate-200 dark:border-slate-700 text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 inline-flex items-center gap-1.5 whitespace-nowrap shrink-0"
                  >
                    <Barcode className="h-4 w-4" />
                    Generate
                  </button>
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">
                    {t('buyPrice')} ({cur})
                  </label>
                  <input
                    type="number"
                    min="0"
                    step="0.01"
                    required
                    value={form.buyPrice}
                    onChange={(e) => setForm((f) => ({ ...f, buyPrice: e.target.value }))}
                    className="no-spinner w-full h-10 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 text-sm tabular-nums focus:outline-none focus:ring-2 focus:ring-indigo-500"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">
                    {t('sellPrice')} ({cur})
                  </label>
                  <input
                    type="number"
                    min="0"
                    step="0.01"
                    required
                    value={form.sellPrice}
                    onChange={(e) => setForm((f) => ({ ...f, sellPrice: e.target.value }))}
                    className="no-spinner w-full h-10 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 text-sm tabular-nums focus:outline-none focus:ring-2 focus:ring-indigo-500"
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">
                    {t('stock')}
                  </label>
                  <input
                    type="number"
                    min="0"
                    step="0.01"
                    required
                    value={form.stock}
                    onChange={(e) => setForm((f) => ({ ...f, stock: e.target.value }))}
                    className="no-spinner w-full h-10 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 text-sm tabular-nums focus:outline-none focus:ring-2 focus:ring-indigo-500"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">
                    {t('threshold')}
                  </label>
                  <input
                    type="number"
                    min="0"
                    step="1"
                    required
                    value={form.lowStockThreshold}
                    onChange={(e) => setForm((f) => ({ ...f, lowStockThreshold: e.target.value }))}
                    className="no-spinner w-full h-10 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 text-sm tabular-nums focus:outline-none focus:ring-2 focus:ring-indigo-500"
                  />
                </div>
              </div>

              <div className="flex justify-end gap-2.5 pt-2">
                <button
                  type="button"
                  onClick={() => setModalOpen(false)}
                  className="px-4 py-2 rounded-lg border border-slate-200 dark:border-slate-700 text-sm font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800"
                >
                  {t('cancel')}
                </button>
                <button
                  type="submit"
                  disabled={saving}
                  className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-indigo-600 hover:bg-indigo-700 text-sm font-medium text-white disabled:opacity-60"
                >
                  {saving && <Loader2 className="h-4 w-4 animate-spin" />}
                  {t('save')}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
