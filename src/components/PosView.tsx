import React, { useMemo, useRef, useState } from 'react';
import {
  Camera,
  CheckCircle2,
  Loader2,
  Minus,
  Plus,
  Search,
  ShoppingBag,
  Trash2,
  X,
} from 'lucide-react';
import type {
  CartItem,
  Customer,
  DiscountType,
  Language,
  PaymentMethod,
  Product,
  Sale,
  ShopSettings,
} from '../types';
import { formatMoney } from '../lib/format';
import { getT } from '../lib/i18n';
import { completeSale } from '../lib/posService';
import { BarcodeScannerModal } from './BarcodeScannerModal';

interface PosViewProps {
  uid: string;
  products: Product[];
  customers: Customer[];
  settings: ShopSettings;
  lang: Language;
  onSaleCompleted: (sale: Sale) => void;
  onToast: (kind: 'success' | 'error' | 'info', text: string) => void;
  onGoToProducts: () => void;
}

export const PosView: React.FC<PosViewProps> = ({
  uid,
  products,
  customers,
  settings,
  lang,
  onSaleCompleted,
  onToast,
  onGoToProducts,
}) => {
  const t = getT(lang);
  const cur = settings.currencySymbol || '৳';
  const searchInputRef = useRef<HTMLInputElement | null>(null);

  const [search, setSearch] = useState('');
  const [selectedCategory, setSelectedCategory] = useState('ALL');
  const [cart, setCart] = useState<CartItem[]>([]);
  const [discountType, setDiscountType] = useState<DiscountType>('flat');
  const [discountValue, setDiscountValue] = useState('');
  const [taxPercent, setTaxPercent] = useState(String(settings.defaultTaxPercent || 0));
  const [selectedCustomerId, setSelectedCustomerId] = useState('');
  const [paymentMethod, setPaymentMethod] = useState<PaymentMethod>('Cash');
  const [paidAmountInput, setPaidAmountInput] = useState('');
  const [note, setNote] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [scannerOpen, setScannerOpen] = useState(false);
  const [mobileDrawerOpen, setMobileDrawerOpen] = useState(false);

  const categories = useMemo(() => {
    const set = new Set<string>();
    for (const p of products) {
      if (p.category) set.add(p.category);
    }
    return ['ALL', ...Array.from(set).sort()];
  }, [products]);

  const filteredProducts = useMemo(() => {
    const q = search.trim().toLowerCase();
    return products.filter((p) => {
      if (selectedCategory !== 'ALL' && p.category !== selectedCategory) return false;
      if (!q) return true;
      return (
        p.name.toLowerCase().includes(q) ||
        p.barcode.toLowerCase().includes(q) ||
        p.category.toLowerCase().includes(q)
      );
    });
  }, [products, search, selectedCategory]);

  const addToCart = (product: Product) => {
    if (product.stock <= 0) {
      onToast('error', `${product.name} is out of stock.`);
      return;
    }
    setCart((prev) => {
      const existing = prev.find((ci) => ci.product.id === product.id);
      if (existing) {
        if (existing.qty >= product.stock) {
          onToast('info', `Only ${product.stock} ${product.unit} available for ${product.name}.`);
          return prev;
        }
        return prev.map((ci) =>
          ci.product.id === product.id ? { ...ci, qty: ci.qty + 1 } : ci,
        );
      }
      return [...prev, { product, qty: 1 }];
    });
  };

  const handleBarcodeMatch = (code: string) => {
    const normalized = code.trim().toLowerCase();
    const match = products.find((p) => p.barcode.toLowerCase() === normalized);
    if (match) {
      addToCart(match);
      onToast('success', `Added ${match.name}`);
      setSearch('');
      searchInputRef.current?.focus();
      return true;
    }
    onToast('error', `No product found with barcode "${code}".`);
    return false;
  };

  const handleSearchKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'Enter' && search.trim()) {
      e.preventDefault();
      const matched = handleBarcodeMatch(search.trim());
      if (!matched && filteredProducts.length === 1) {
        addToCart(filteredProducts[0]);
        setSearch('');
      }
    }
  };

  const updateQty = (productId: string, delta: number) => {
    setCart((prev) =>
      prev
        .map((ci) => {
          if (ci.product.id !== productId) return ci;
          const next = ci.qty + delta;
          if (next <= 0) return null;
          if (next > ci.product.stock) {
            onToast('info', `Max available stock is ${ci.product.stock} ${ci.product.unit}.`);
            return ci;
          }
          return { ...ci, qty: next };
        })
        .filter((x): x is CartItem => x !== null),
    );
  };

  const removeItem = (productId: string) => {
    setCart((prev) => prev.filter((ci) => ci.product.id !== productId));
  };

  const totals = useMemo(() => {
    const subtotal = cart.reduce((sum, ci) => sum + ci.product.sellPrice * ci.qty, 0);
    const discVal = Number(discountValue) || 0;
    const rawDiscount = discountType === 'percent' ? (subtotal * Math.min(discVal, 100)) / 100 : discVal;
    const discountAmount = Math.min(subtotal, Math.max(0, rawDiscount));
    const taxable = Math.max(0, subtotal - discountAmount);
    const taxPct = Math.min(100, Math.max(0, Number(taxPercent) || 0));
    const taxAmount = (taxable * taxPct) / 100;
    const grandTotal = Math.round((taxable + taxAmount) * 100) / 100;

    const effectivePaid =
      paidAmountInput === ''
        ? paymentMethod === 'Due'
          ? 0
          : grandTotal
        : Math.max(0, Number(paidAmountInput) || 0);

    const dueAmount = Math.max(0, Math.round((grandTotal - effectivePaid) * 100) / 100);
    const changeAmount = Math.max(0, Math.round((effectivePaid - grandTotal) * 100) / 100);

    return {
      subtotal,
      discountAmount,
      taxPct,
      taxAmount,
      grandTotal,
      effectivePaid,
      dueAmount,
      changeAmount,
      itemCount: cart.reduce((s, ci) => s + ci.qty, 0),
    };
  }, [cart, discountType, discountValue, taxPercent, paidAmountInput, paymentMethod]);

  const handleCheckout = async () => {
    if (cart.length === 0) return;
    const customer = customers.find((c) => c.id === selectedCustomerId) || null;
    if (totals.dueAmount > 0 && !customer) {
      onToast('error', 'Select a customer from Due Khata to record a due balance.');
      return;
    }

    setSubmitting(true);
    try {
      const sale = await completeSale({
        uid,
        cart,
        customer,
        discountType,
        discountValue: Number(discountValue) || 0,
        taxPercent: totals.taxPct,
        paymentMethod,
        paidAmount: totals.effectivePaid,
        note,
      });
      setCart([]);
      setDiscountValue('');
      setPaidAmountInput('');
      setNote('');
      setSelectedCustomerId('');
      setMobileDrawerOpen(false);
      onSaleCompleted(sale);
      onToast('success', `Sale completed — ${sale.invoiceNumber}`);
    } catch (err) {
      onToast('error', err instanceof Error ? err.message : 'Failed to complete sale.');
    } finally {
      setSubmitting(false);
    }
  };

  const cartPanel = (
    <div className="flex flex-col h-full">
      <div className="flex items-center justify-between px-4 py-3.5 border-b border-slate-200 dark:border-slate-800 shrink-0">
        <div className="flex items-center gap-2">
          <ShoppingBag className="h-4 w-4 text-indigo-600 dark:text-indigo-400" />
          <h2 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
            {t('activeCart')} ({totals.itemCount})
          </h2>
        </div>
        <div className="flex items-center gap-2">
          {cart.length > 0 && (
            <button
              type="button"
              onClick={() => setCart([])}
              className="text-xs font-medium text-red-600 dark:text-red-400 hover:underline"
            >
              {t('clearCart')}
            </button>
          )}
          <button
            type="button"
            onClick={() => setMobileDrawerOpen(false)}
            className="lg:hidden h-8 w-8 rounded-lg inline-flex items-center justify-center text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800"
            aria-label="Close cart"
          >
            <X className="h-4 w-4" />
          </button>
        </div>
      </div>

      {/* Cart Items */}
      <div className="flex-1 overflow-y-auto thin-scroll px-4 py-3 space-y-2.5 min-h-[140px]">
        {cart.length === 0 ? (
          <p className="py-10 text-center text-sm text-slate-500 dark:text-slate-400">
            {t('emptyCart')}
          </p>
        ) : (
          cart.map((ci) => (
            <div
              key={ci.product.id}
              className="flex items-center justify-between gap-2 pb-2.5 border-b border-slate-100 dark:border-slate-800/80 last:border-0"
            >
              <div className="min-w-0 flex-1">
                <p className="text-sm font-medium text-slate-900 dark:text-slate-100 truncate">
                  {ci.product.name}
                </p>
                <p className="text-xs text-slate-500 dark:text-slate-400 tabular-nums">
                  {formatMoney(ci.product.sellPrice, cur)} × {ci.qty} ={' '}
                  <span className="font-semibold text-slate-800 dark:text-slate-200">
                    {formatMoney(ci.product.sellPrice * ci.qty, cur)}
                  </span>
                </p>
              </div>
              <div className="flex items-center gap-1 shrink-0">
                <button
                  type="button"
                  onClick={() => updateQty(ci.product.id, -1)}
                  className="h-7 w-7 rounded-lg border border-slate-200 dark:border-slate-700 inline-flex items-center justify-center text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800"
                  aria-label="Decrease quantity"
                >
                  <Minus className="h-3.5 w-3.5" />
                </button>
                <span className="w-7 text-center text-xs font-semibold tabular-nums">
                  {ci.qty}
                </span>
                <button
                  type="button"
                  onClick={() => updateQty(ci.product.id, 1)}
                  className="h-7 w-7 rounded-lg border border-slate-200 dark:border-slate-700 inline-flex items-center justify-center text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800"
                  aria-label="Increase quantity"
                >
                  <Plus className="h-3.5 w-3.5" />
                </button>
                <button
                  type="button"
                  onClick={() => removeItem(ci.product.id)}
                  className="h-7 w-7 rounded-lg inline-flex items-center justify-center text-slate-400 hover:text-red-600 dark:hover:text-red-400"
                  aria-label="Remove item"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                </button>
              </div>
            </div>
          ))
        )}
      </div>

      {/* Checkout Controls */}
      <div className="border-t border-slate-200 dark:border-slate-800 p-4 space-y-3 shrink-0 bg-slate-50/70 dark:bg-slate-900/80">
        <div>
          <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">
            {t('customer')}
          </label>
          <select
            value={selectedCustomerId}
            onChange={(e) => setSelectedCustomerId(e.target.value)}
            className="w-full h-9 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-2.5 text-sm text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-indigo-500"
          >
            <option value="">{t('walkInCustomer')}</option>
            {customers.map((c) => (
              <option key={c.id} value={c.id}>
                {c.name} {c.totalDue > 0 ? `(Due: ${formatMoney(c.totalDue, cur)})` : ''}
              </option>
            ))}
          </select>
        </div>

        <div className="grid grid-cols-2 gap-2.5">
          <div>
            <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">
              {t('discount')}
            </label>
            <div className="flex">
              <input
                type="number"
                min="0"
                step="0.01"
                value={discountValue}
                onChange={(e) => setDiscountValue(e.target.value)}
                placeholder="0"
                className="no-spinner w-full h-9 rounded-l-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-2.5 text-sm tabular-nums focus:outline-none focus:ring-2 focus:ring-indigo-500"
              />
              <button
                type="button"
                onClick={() => setDiscountType((prev) => (prev === 'flat' ? 'percent' : 'flat'))}
                className="h-9 px-2.5 rounded-r-lg border border-l-0 border-slate-200 dark:border-slate-700 bg-slate-100 dark:bg-slate-800 text-xs font-semibold text-slate-700 dark:text-slate-200 whitespace-nowrap"
              >
                {discountType === 'flat' ? cur : '%'}
              </button>
            </div>
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">
              {t('taxVat')}
            </label>
            <input
              type="number"
              min="0"
              max="100"
              step="0.1"
              value={taxPercent}
              onChange={(e) => setTaxPercent(e.target.value)}
              className="no-spinner w-full h-9 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-2.5 text-sm tabular-nums focus:outline-none focus:ring-2 focus:ring-indigo-500"
            />
          </div>
        </div>

        <div>
          <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">
            {t('paymentMethod')}
          </label>
          <div className="grid grid-cols-4 gap-1 p-0.5 bg-slate-200/70 dark:bg-slate-800 rounded-lg">
            {(['Cash', 'bKash/Nagad', 'Card', 'Due'] as PaymentMethod[]).map((method) => (
              <button
                key={method}
                type="button"
                onClick={() => {
                  setPaymentMethod(method);
                  if (method === 'Due') setPaidAmountInput('0');
                  else if (paidAmountInput === '0') setPaidAmountInput('');
                }}
                className={`py-1.5 text-[11px] font-semibold rounded-md transition-colors whitespace-nowrap truncate px-1 ${
                  paymentMethod === method
                    ? 'bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100 shadow-sm'
                    : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-100'
                }`}
              >
                {method === 'bKash/Nagad' ? 'bKash' : method === 'Due' ? (lang === 'bn' ? 'বাকি' : 'Due') : method}
              </button>
            ))}
          </div>
        </div>

        <div className="grid grid-cols-2 gap-2.5">
          <div>
            <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">
              {t('paidAmount')}
            </label>
            <input
              type="number"
              min="0"
              step="0.01"
              value={paidAmountInput}
              onChange={(e) => setPaidAmountInput(e.target.value)}
              placeholder={totals.grandTotal.toFixed(2)}
              className="no-spinner w-full h-9 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-2.5 text-sm tabular-nums focus:outline-none focus:ring-2 focus:ring-indigo-500"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">
              {t('note')}
            </label>
            <input
              type="text"
              maxLength={240}
              value={note}
              onChange={(e) => setNote(e.target.value)}
              placeholder="Optional"
              className="w-full h-9 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-2.5 text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500"
            />
          </div>
        </div>

        <div className="pt-1 space-y-1 text-xs border-t border-slate-200 dark:border-slate-800">
          <div className="flex justify-between text-slate-600 dark:text-slate-400">
            <span>{t('subtotal')}</span>
            <span className="tabular-nums">{formatMoney(totals.subtotal, cur)}</span>
          </div>
          {totals.discountAmount > 0 && (
            <div className="flex justify-between text-slate-600 dark:text-slate-400">
              <span>{t('discount')}</span>
              <span className="tabular-nums">-{formatMoney(totals.discountAmount, cur)}</span>
            </div>
          )}
          {totals.taxAmount > 0 && (
            <div className="flex justify-between text-slate-600 dark:text-slate-400">
              <span>{t('taxVat')}</span>
              <span className="tabular-nums">{formatMoney(totals.taxAmount, cur)}</span>
            </div>
          )}
          <div className="flex justify-between text-base font-bold text-slate-900 dark:text-slate-100 pt-1">
            <span>{t('grandTotal')}</span>
            <span className="tabular-nums">{formatMoney(totals.grandTotal, cur)}</span>
          </div>
          {totals.dueAmount > 0 && (
            <div className="flex justify-between font-semibold text-amber-600 dark:text-amber-400">
              <span>{t('dueBalance')}</span>
              <span className="tabular-nums">{formatMoney(totals.dueAmount, cur)}</span>
            </div>
          )}
          {totals.changeAmount > 0 && (
            <div className="flex justify-between font-semibold text-emerald-600 dark:text-emerald-400">
              <span>{t('changeReturn')}</span>
              <span className="tabular-nums">{formatMoney(totals.changeAmount, cur)}</span>
            </div>
          )}
        </div>

        <button
          type="button"
          disabled={cart.length === 0 || submitting}
          onClick={handleCheckout}
          className="w-full h-11 rounded-xl bg-indigo-600 hover:bg-indigo-700 disabled:opacity-50 disabled:cursor-not-allowed text-sm font-semibold text-white inline-flex items-center justify-center gap-2 transition-colors"
        >
          {submitting ? (
            <Loader2 className="h-4 w-4 animate-spin" />
          ) : (
            <CheckCircle2 className="h-4 w-4" />
          )}
          {t('completeSale')}
        </button>
      </div>
    </div>
  );

  return (
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
      {/* Left: Search, Scanner, Categories, Product Grid */}
      <div className="lg:col-span-8 space-y-4">
        <div className="flex items-center gap-2.5">
          <div className="relative flex-1">
            <Search className="h-4 w-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              ref={searchInputRef}
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              onKeyDown={handleSearchKeyDown}
              placeholder={t('searchProducts')}
              className="w-full h-11 pl-10 pr-4 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 text-sm text-slate-900 dark:text-slate-100 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-indigo-500"
            />
          </div>
          <button
            type="button"
            onClick={() => setScannerOpen(true)}
            className="h-11 px-4 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 text-sm font-medium text-slate-800 dark:text-slate-100 hover:bg-slate-100 dark:hover:bg-slate-800 inline-flex items-center gap-2 transition-colors whitespace-nowrap shrink-0"
          >
            <Camera className="h-4 w-4 text-indigo-600 dark:text-indigo-400" />
            <span className="hidden sm:inline">{t('scanBarcode')}</span>
          </button>
        </div>

        {/* Category Filter Buttons */}
        {categories.length > 1 && (
          <div className="flex items-center gap-1.5 overflow-x-auto thin-scroll pb-1">
            {categories.map((cat) => (
              <button
                key={cat}
                type="button"
                onClick={() => setSelectedCategory(cat)}
                className={`px-3.5 py-1.5 rounded-lg text-xs font-medium whitespace-nowrap shrink-0 transition-colors border ${
                  selectedCategory === cat
                    ? 'bg-slate-900 dark:bg-white text-white dark:text-slate-900 border-slate-900 dark:border-white'
                    : 'bg-white dark:bg-slate-900 text-slate-600 dark:text-slate-400 border-slate-200 dark:border-slate-800 hover:text-slate-900 dark:hover:text-slate-100'
                }`}
              >
                {cat === 'ALL' ? t('allCategories') : cat}
              </button>
            ))}
          </div>
        )}

        {/* Product Grid */}
        {products.length === 0 ? (
          <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-10 text-center">
            <p className="text-sm text-slate-500 dark:text-slate-400">{t('noProductsYet')}</p>
            <button
              type="button"
              onClick={onGoToProducts}
              className="mt-4 inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-indigo-600 hover:bg-indigo-700 text-sm font-medium text-white transition-colors"
            >
              <Plus className="h-4 w-4" />
              {t('addProduct')}
            </button>
          </div>
        ) : filteredProducts.length === 0 ? (
          <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-10 text-center text-sm text-slate-500 dark:text-slate-400">
            No matching products found.
          </div>
        ) : (
          <div className="grid grid-cols-2 sm:grid-cols-3 xl:grid-cols-4 gap-3 pb-20 lg:pb-0">
            {filteredProducts.map((p) => {
              const inCart = cart.find((ci) => ci.product.id === p.id);
              const out = p.stock <= 0;
              return (
                <button
                  key={p.id}
                  type="button"
                  disabled={out}
                  onClick={() => addToCart(p)}
                  className={`text-left rounded-2xl border p-4 transition-all flex flex-col justify-between min-h-[128px] ${
                    out
                      ? 'border-slate-200 dark:border-slate-800 bg-slate-100/70 dark:bg-slate-900/50 opacity-55 cursor-not-allowed'
                      : inCart
                        ? 'border-indigo-500 dark:border-indigo-500 bg-white dark:bg-slate-900 ring-1 ring-indigo-500/30'
                        : 'border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 hover:border-indigo-400 dark:hover:border-indigo-500'
                  }`}
                >
                  <div className="flex items-start justify-between gap-2">
                    <span className="text-2xl leading-none" aria-hidden="true">
                      {p.emoji || '📦'}
                    </span>
                    {inCart && (
                      <span className="text-xs font-bold text-indigo-600 dark:text-indigo-400 tabular-nums">
                        ×{inCart.qty}
                      </span>
                    )}
                  </div>
                  <div className="mt-3">
                    <p className="text-sm font-semibold text-slate-900 dark:text-slate-100 line-clamp-2 leading-snug">
                      {p.name}
                    </p>
                    <p className="mt-1 flex items-center justify-between text-xs gap-1">
                      <span className="font-bold text-indigo-600 dark:text-indigo-400 tabular-nums">
                        {formatMoney(p.sellPrice, cur)}
                      </span>
                      <span
                        className={`tabular-nums ${
                          p.stock <= p.lowStockThreshold
                            ? 'text-red-600 dark:text-red-400 font-medium'
                            : 'text-slate-500 dark:text-slate-400'
                        }`}
                      >
                        {p.stock} {p.unit}
                      </span>
                    </p>
                  </div>
                </button>
              );
            })}
          </div>
        )}
      </div>

      {/* Desktop Active Cart Sidebar */}
      <aside className="hidden lg:block lg:col-span-4 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 overflow-hidden sticky top-20 max-h-[calc(100vh-6rem)] flex flex-col">
        {cartPanel}
      </aside>

      {/* Mobile Floating Cart Summary Trigger */}
      {cart.length > 0 && !mobileDrawerOpen && (
        <div className="lg:hidden fixed bottom-[4.5rem] left-3 right-3 z-30">
          <button
            type="button"
            onClick={() => setMobileDrawerOpen(true)}
            className="w-full h-12 px-4 rounded-xl bg-indigo-600 text-white shadow-lg flex items-center justify-between text-sm font-semibold"
          >
            <span className="inline-flex items-center gap-2">
              <ShoppingBag className="h-4 w-4" />
              {totals.itemCount} {t('items')}
            </span>
            <span className="tabular-nums">{formatMoney(totals.grandTotal, cur)}</span>
          </button>
        </div>
      )}

      {/* Mobile Cart Drawer */}
      {mobileDrawerOpen && (
        <div className="lg:hidden fixed inset-0 z-50 flex flex-col justify-end bg-slate-950/70 backdrop-blur-sm">
          <div className="w-full max-h-[88vh] rounded-t-2xl bg-white dark:bg-slate-900 border-t border-slate-200 dark:border-slate-800 overflow-hidden flex flex-col">
            {cartPanel}
          </div>
        </div>
      )}

      <BarcodeScannerModal
        open={scannerOpen}
        onClose={() => setScannerOpen(false)}
        onDetected={handleBarcodeMatch}
        title={t('scanBarcode')}
      />
    </div>
  );
};
