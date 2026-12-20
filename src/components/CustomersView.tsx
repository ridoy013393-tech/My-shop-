import React, { useMemo, useState } from 'react';
import { Banknote, History, Loader2, Pencil, Plus, Search, Trash2, X } from 'lucide-react';
import type {
  ConfirmDialogState,
  Customer,
  DuePayment,
  DuePaymentMethod,
  Language,
  Sale,
  ShopSettings,
} from '../types';
import { formatDateTime, formatMoney } from '../lib/format';
import { getT } from '../lib/i18n';
import {
  collectCustomerDue,
  createCustomer,
  deleteCustomer,
  fetchCustomerPayments,
  updateCustomer,
} from '../lib/posService';

interface CustomersViewProps {
  uid: string;
  customers: Customer[];
  sales: Sale[];
  settings: ShopSettings;
  lang: Language;
  onToast: (kind: 'success' | 'error' | 'info', text: string) => void;
  onConfirm: (dialog: ConfirmDialogState) => void;
  onSelectSale: (sale: Sale) => void;
}

export const CustomersView: React.FC<CustomersViewProps> = ({
  uid,
  customers,
  sales,
  settings,
  lang,
  onToast,
  onConfirm,
  onSelectSale,
}) => {
  const t = getT(lang);
  const cur = settings.currencySymbol || '৳';

  const [search, setSearch] = useState('');
  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState<Customer | null>(null);
  const [form, setForm] = useState({ name: '', phone: '', address: '' });
  const [saving, setSaving] = useState(false);

  const [collectTarget, setCollectTarget] = useState<Customer | null>(null);
  const [collectAmount, setCollectAmount] = useState('');
  const [collectMethod, setCollectMethod] = useState<DuePaymentMethod>('Cash');
  const [collectNote, setCollectNote] = useState('');
  const [collecting, setCollecting] = useState(false);

  const [historyTarget, setHistoryTarget] = useState<Customer | null>(null);
  const [payments, setPayments] = useState<DuePayment[]>([]);
  const [loadingPayments, setLoadingPayments] = useState(false);

  const totalOutstanding = useMemo(
    () => customers.reduce((sum, c) => sum + c.totalDue, 0),
    [customers],
  );

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return customers;
    return customers.filter(
      (c) =>
        c.name.toLowerCase().includes(q) ||
        c.phone.toLowerCase().includes(q) ||
        c.address.toLowerCase().includes(q),
    );
  }, [customers, search]);

  const openAdd = () => {
    setEditing(null);
    setForm({ name: '', phone: '', address: '' });
    setModalOpen(true);
  };

  const openEdit = (c: Customer) => {
    setEditing(c);
    setForm({ name: c.name, phone: c.phone, address: c.address });
    setModalOpen(true);
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!form.name.trim()) {
      onToast('error', 'Customer name is required.');
      return;
    }
    setSaving(true);
    try {
      if (editing) {
        await updateCustomer(uid, editing.id, form);
        onToast('success', 'Customer updated.');
      } else {
        await createCustomer(uid, form);
        onToast('success', 'Customer added.');
      }
      setModalOpen(false);
    } catch (err) {
      onToast('error', err instanceof Error ? err.message : 'Failed to save customer.');
    } finally {
      setSaving(false);
    }
  };

  const openCollect = (c: Customer) => {
    setCollectTarget(c);
    setCollectAmount(c.totalDue.toFixed(2));
    setCollectMethod('Cash');
    setCollectNote('');
  };

  const handleCollect = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!collectTarget) return;
    const amt = Number(collectAmount);
    if (!Number.isFinite(amt) || amt <= 0 || amt > collectTarget.totalDue) {
      onToast('error', `Enter an amount between 0.01 and ${formatMoney(collectTarget.totalDue, cur)}.`);
      return;
    }
    setCollecting(true);
    try {
      await collectCustomerDue(uid, collectTarget, amt, collectMethod, collectNote);
      onToast('success', `Collected ${formatMoney(amt, cur)} from ${collectTarget.name}.`);
      setCollectTarget(null);
    } catch (err) {
      onToast('error', err instanceof Error ? err.message : 'Failed to record due payment.');
    } finally {
      setCollecting(false);
    }
  };

  const openHistory = async (c: Customer) => {
    setHistoryTarget(c);
    setPayments([]);
    setLoadingPayments(true);
    try {
      const list = await fetchCustomerPayments(uid, c.id);
      setPayments(list);
    } catch (err) {
      onToast('error', err instanceof Error ? err.message : 'Failed to load payment history.');
    } finally {
      setLoadingPayments(false);
    }
  };

  const handleDelete = (c: Customer) => {
    onConfirm({
      title: `Delete "${c.name}"?`,
      description: 'Customer contact details and ledger card will be removed.',
      confirmLabel: t('delete'),
      destructive: true,
      onConfirm: async () => {
        try {
          await deleteCustomer(uid, c.id);
          onToast('success', `Deleted ${c.name}`);
        } catch (err) {
          onToast('error', err instanceof Error ? err.message : 'Delete failed.');
        }
      },
    });
  };

  const customerSales = useMemo(() => {
    if (!historyTarget) return [];
    return sales.filter((s) => s.customerId === historyTarget.id);
  }, [historyTarget, sales]);

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-xl font-bold tracking-tight text-slate-900 dark:text-slate-100">
            {t('customers')}
          </h1>
          <p className="text-sm text-slate-500 dark:text-slate-400 tabular-nums">
            {customers.length} {t('customer').toLowerCase()} · {t('totalDue')}:{' '}
            <span className="font-semibold text-amber-600 dark:text-amber-400">
              {formatMoney(totalOutstanding, cur)}
            </span>
          </p>
        </div>
        <button
          type="button"
          onClick={openAdd}
          className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-indigo-600 hover:bg-indigo-700 text-sm font-medium text-white transition-colors whitespace-nowrap"
        >
          <Plus className="h-4 w-4" />
          {t('addCustomer')}
        </button>
      </div>

      <div className="relative max-w-md">
        <Search className="h-4 w-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
        <input
          type="text"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          placeholder="Search name, phone, or address..."
          className="w-full h-10 pl-10 pr-4 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500"
        />
      </div>

      {filtered.length === 0 ? (
        <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-10 text-center">
          <p className="text-sm text-slate-500 dark:text-slate-400">{t('noCustomersYet')}</p>
          <button
            type="button"
            onClick={openAdd}
            className="mt-4 inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-indigo-600 hover:bg-indigo-700 text-sm font-medium text-white"
          >
            <Plus className="h-4 w-4" />
            {t('addCustomer')}
          </button>
        </div>
      ) : (
        <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b border-slate-200 dark:border-slate-800 text-left text-xs text-slate-500 dark:text-slate-400 bg-slate-50/70 dark:bg-slate-900/50">
                  <th className="py-3 pl-5 pr-3 font-medium">{t('name')}</th>
                  <th className="py-3 px-3 font-medium">{t('phone')}</th>
                  <th className="py-3 px-3 text-right font-medium">Purchased</th>
                  <th className="py-3 px-3 text-right font-medium">{t('dueBalance')}</th>
                  <th className="py-3 pl-3 pr-5 text-right font-medium">{t('actions')}</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                {filtered.map((c) => (
                  <tr key={c.id} className="hover:bg-slate-50 dark:hover:bg-slate-800/40 transition-colors">
                    <td className="py-3 pl-5 pr-3 whitespace-nowrap">
                      <p className="font-medium text-slate-900 dark:text-slate-100">{c.name}</p>
                      {c.address && (
                        <p className="text-xs text-slate-500 dark:text-slate-400 truncate max-w-[200px]">
                          {c.address}
                        </p>
                      )}
                    </td>
                    <td className="py-3 px-3 text-slate-600 dark:text-slate-400 font-mono text-xs whitespace-nowrap">
                      {c.phone || '—'}
                    </td>
                    <td className="py-3 px-3 text-right tabular-nums text-slate-700 dark:text-slate-300 whitespace-nowrap">
                      {formatMoney(c.totalPurchased, cur)}
                    </td>
                    <td className="py-3 px-3 text-right tabular-nums whitespace-nowrap">
                      <span
                        className={
                          c.totalDue > 0
                            ? 'font-bold text-amber-600 dark:text-amber-400'
                            : 'text-slate-500 dark:text-slate-400'
                        }
                      >
                        {formatMoney(c.totalDue, cur)}
                      </span>
                    </td>
                    <td className="py-3 pl-3 pr-5 text-right whitespace-nowrap">
                      <div className="inline-flex items-center gap-1.5">
                        {c.totalDue > 0 && (
                          <button
                            type="button"
                            onClick={() => openCollect(c)}
                            className="inline-flex items-center gap-1 h-8 px-2.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-xs font-medium text-white transition-colors"
                          >
                            <Banknote className="h-3.5 w-3.5" />
                            {t('collectDue')}
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={() => openHistory(c)}
                          className="h-8 w-8 rounded-lg inline-flex items-center justify-center text-slate-500 hover:text-indigo-600 hover:bg-slate-100 dark:hover:bg-slate-800"
                          aria-label="View history"
                        >
                          <History className="h-3.5 w-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => openEdit(c)}
                          className="h-8 w-8 rounded-lg inline-flex items-center justify-center text-slate-500 hover:text-indigo-600 hover:bg-slate-100 dark:hover:bg-slate-800"
                          aria-label="Edit customer"
                        >
                          <Pencil className="h-3.5 w-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => handleDelete(c)}
                          className="h-8 w-8 rounded-lg inline-flex items-center justify-center text-slate-500 hover:text-red-600 hover:bg-slate-100 dark:hover:bg-slate-800"
                          aria-label="Delete customer"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* Add / Edit Customer Modal */}
      {modalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/70 backdrop-blur-sm p-4">
          <div className="w-full max-w-md rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-xl">
            <div className="flex items-center justify-between px-5 py-4 border-b border-slate-200 dark:border-slate-800">
              <h3 className="text-base font-semibold text-slate-900 dark:text-slate-100">
                {editing ? t('editCustomer') : t('addCustomer')}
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
                <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">
                  {t('name')} *
                </label>
                <input
                  type="text"
                  required
                  maxLength={100}
                  value={form.name}
                  onChange={(e) => setForm((f) => ({ ...f, name: e.target.value }))}
                  className="w-full h-10 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">
                  {t('phone')}
                </label>
                <input
                  type="tel"
                  maxLength={32}
                  value={form.phone}
                  onChange={(e) => setForm((f) => ({ ...f, phone: e.target.value }))}
                  placeholder="01XXXXXXXXX"
                  className="w-full h-10 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 text-sm font-mono focus:outline-none focus:ring-2 focus:ring-indigo-500"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">
                  {t('address')}
                </label>
                <textarea
                  rows={2}
                  maxLength={240}
                  value={form.address}
                  onChange={(e) => setForm((f) => ({ ...f, address: e.target.value }))}
                  className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500"
                />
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

      {/* Collect Due Modal */}
      {collectTarget && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/70 backdrop-blur-sm p-4">
          <div className="w-full max-w-md rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-xl">
            <div className="flex items-center justify-between px-5 py-4 border-b border-slate-200 dark:border-slate-800">
              <h3 className="text-base font-semibold text-slate-900 dark:text-slate-100">
                {t('collectDue')} — {collectTarget.name}
              </h3>
              <button
                type="button"
                onClick={() => setCollectTarget(null)}
                className="h-8 w-8 rounded-lg inline-flex items-center justify-center text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <form onSubmit={handleCollect} className="p-5 space-y-4">
              <div className="flex items-center justify-between text-sm py-2 px-3 rounded-lg bg-amber-50 dark:bg-amber-950/40 text-amber-800 dark:text-amber-200">
                <span>Current Due Balance</span>
                <span className="font-bold tabular-nums">{formatMoney(collectTarget.totalDue, cur)}</span>
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">
                  {t('amount')} ({cur}) *
                </label>
                <input
                  type="number"
                  required
                  min="0.01"
                  max={collectTarget.totalDue}
                  step="0.01"
                  value={collectAmount}
                  onChange={(e) => setCollectAmount(e.target.value)}
                  className="no-spinner w-full h-10 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 text-sm tabular-nums focus:outline-none focus:ring-2 focus:ring-emerald-500"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">
                  {t('paymentMethod')}
                </label>
                <div className="grid grid-cols-3 gap-1 p-0.5 bg-slate-100 dark:bg-slate-800 rounded-lg">
                  {(['Cash', 'bKash/Nagad', 'Card'] as DuePaymentMethod[]).map((m) => (
                    <button
                      key={m}
                      type="button"
                      onClick={() => setCollectMethod(m)}
                      className={`py-1.5 text-xs font-semibold rounded-md transition-colors ${
                        collectMethod === m
                          ? 'bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100 shadow-sm'
                          : 'text-slate-600 dark:text-slate-400'
                      }`}
                    >
                      {m}
                    </button>
                  ))}
                </div>
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">
                  {t('note')}
                </label>
                <input
                  type="text"
                  maxLength={240}
                  value={collectNote}
                  onChange={(e) => setCollectNote(e.target.value)}
                  placeholder="Optional reference"
                  className="w-full h-10 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 text-sm focus:outline-none focus:ring-2 focus:ring-emerald-500"
                />
              </div>
              <div className="flex justify-end gap-2.5 pt-2">
                <button
                  type="button"
                  onClick={() => setCollectTarget(null)}
                  className="px-4 py-2 rounded-lg border border-slate-200 dark:border-slate-700 text-sm font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800"
                >
                  {t('cancel')}
                </button>
                <button
                  type="submit"
                  disabled={collecting}
                  className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-sm font-medium text-white disabled:opacity-60"
                >
                  {collecting && <Loader2 className="h-4 w-4 animate-spin" />}
                  {t('collectDue')}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Customer Purchase & Due Payment History Modal */}
      {historyTarget && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/70 backdrop-blur-sm p-4">
          <div className="w-full max-w-2xl max-h-[85vh] flex flex-col rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-xl overflow-hidden">
            <div className="flex items-center justify-between px-5 py-4 border-b border-slate-200 dark:border-slate-800 shrink-0">
              <div>
                <h3 className="text-base font-semibold text-slate-900 dark:text-slate-100">
                  {historyTarget.name}
                </h3>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  {historyTarget.phone || 'No phone'} · {t('totalDue')}:{' '}
                  {formatMoney(historyTarget.totalDue, cur)}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setHistoryTarget(null)}
                className="h-8 w-8 rounded-lg inline-flex items-center justify-center text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <div className="flex-1 overflow-y-auto thin-scroll p-5 space-y-6">
              <div>
                <h4 className="text-xs font-semibold text-slate-500 dark:text-slate-400 mb-2.5">
                  Due Collection Payments
                </h4>
                {loadingPayments ? (
                  <div className="py-4 flex items-center gap-2 text-xs text-slate-500">
                    <Loader2 className="h-4 w-4 animate-spin" />
                    Loading…
                  </div>
                ) : payments.length === 0 ? (
                  <p className="text-sm text-slate-500 dark:text-slate-400">No due payments recorded yet.</p>
                ) : (
                  <ul className="divide-y divide-slate-100 dark:divide-slate-800 border border-slate-200 dark:border-slate-800 rounded-xl px-4">
                    {payments.map((pay) => (
                      <li key={pay.id} className="py-2.5 flex items-center justify-between gap-2 text-sm">
                        <div>
                          <p className="font-medium text-slate-900 dark:text-slate-100">
                            {pay.method} {pay.note ? `· ${pay.note}` : ''}
                          </p>
                          <p className="text-xs text-slate-500 dark:text-slate-400">
                            {formatDateTime(pay.createdAt)} · Balance: {formatMoney(pay.previousDue, cur)} →{' '}
                            {formatMoney(pay.newDue, cur)}
                          </p>
                        </div>
                        <span className="font-semibold text-emerald-600 dark:text-emerald-400 tabular-nums">
                          +{formatMoney(pay.amount, cur)}
                        </span>
                      </li>
                    ))}
                  </ul>
                )}
              </div>

              <div>
                <h4 className="text-xs font-semibold text-slate-500 dark:text-slate-400 mb-2.5">
                  Purchases ({customerSales.length})
                </h4>
                {customerSales.length === 0 ? (
                  <p className="text-sm text-slate-500 dark:text-slate-400">No purchases recorded for this customer.</p>
                ) : (
                  <ul className="divide-y divide-slate-100 dark:divide-slate-800 border border-slate-200 dark:border-slate-800 rounded-xl px-4">
                    {customerSales.map((s) => (
                      <li
                        key={s.id}
                        onClick={() => {
                          setHistoryTarget(null);
                          onSelectSale(s);
                        }}
                        className="py-2.5 flex items-center justify-between gap-2 text-sm cursor-pointer hover:bg-slate-50 dark:hover:bg-slate-800/40"
                      >
                        <div>
                          <p className="font-mono text-xs font-semibold text-slate-900 dark:text-slate-100">
                            {s.invoiceNumber}
                          </p>
                          <p className="text-xs text-slate-500 dark:text-slate-400">
                            {formatDateTime(s.createdAt, s.dateKey)} · {s.status === 'voided' ? t('voided') : s.paymentMethod}
                          </p>
                        </div>
                        <div className="text-right tabular-nums">
                          <p className="font-semibold text-slate-900 dark:text-slate-100">
                            {formatMoney(s.grandTotal, cur)}
                          </p>
                          {s.dueAmount > 0 && (
                            <p className="text-xs text-amber-600 dark:text-amber-400">
                              Due: {formatMoney(s.dueAmount, cur)}
                            </p>
                          )}
                        </div>
                      </li>
                    ))}
                  </ul>
                )}
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
