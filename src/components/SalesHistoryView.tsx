import React, { useMemo, useState } from 'react';
import { Printer, RotateCcw, Search } from 'lucide-react';
import type { ConfirmDialogState, Customer, Language, Product, Sale, ShopSettings } from '../types';
import { formatDateTime, formatMoney } from '../lib/format';
import { getT } from '../lib/i18n';
import { voidSale } from '../lib/posService';

interface SalesHistoryViewProps {
  uid: string;
  sales: Sale[];
  products: Product[];
  customers: Customer[];
  settings: ShopSettings;
  lang: Language;
  onSelectSale: (sale: Sale) => void;
  onToast: (kind: 'success' | 'error' | 'info', text: string) => void;
  onConfirm: (dialog: ConfirmDialogState) => void;
}

export const SalesHistoryView: React.FC<SalesHistoryViewProps> = ({
  uid,
  sales,
  products,
  customers,
  settings,
  lang,
  onSelectSale,
  onToast,
  onConfirm,
}) => {
  const t = getT(lang);
  const cur = settings.currencySymbol || '৳';

  const [search, setSearch] = useState('');
  const [dateFilter, setDateFilter] = useState('');

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return sales.filter((s) => {
      if (dateFilter && s.dateKey !== dateFilter) return false;
      if (!q) return true;
      return (
        s.invoiceNumber.toLowerCase().includes(q) ||
        s.customerName.toLowerCase().includes(q) ||
        s.customerPhone.toLowerCase().includes(q)
      );
    });
  }, [sales, search, dateFilter]);

  const summaryTotal = useMemo(
    () => filtered.filter((s) => s.status === 'completed').reduce((sum, s) => sum + s.grandTotal, 0),
    [filtered],
  );

  const handleVoid = (sale: Sale) => {
    onConfirm({
      title: `Void invoice ${sale.invoiceNumber}?`,
      description:
        'This marks the invoice as voided, restores sold item quantities back to inventory, and reverses any due balance for the customer.',
      confirmLabel: t('voidSale'),
      destructive: true,
      onConfirm: async () => {
        try {
          await voidSale(uid, sale, products, customers);
          onToast('success', `Voided ${sale.invoiceNumber} and restored stock.`);
        } catch (err) {
          onToast('error', err instanceof Error ? err.message : 'Failed to void sale.');
        }
      },
    });
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-xl font-bold tracking-tight text-slate-900 dark:text-slate-100">
            {t('sales')}
          </h1>
          <p className="text-sm text-slate-500 dark:text-slate-400 tabular-nums">
            {filtered.length} {t('invoice').toLowerCase()} · {formatMoney(summaryTotal, cur)}
          </p>
        </div>
      </div>

      <div className="flex flex-wrap items-center gap-3">
        <div className="relative flex-1 min-w-[220px] max-w-md">
          <Search className="h-4 w-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search invoice ID or customer..."
            className="w-full h-10 pl-10 pr-4 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500"
          />
        </div>
        <input
          type="date"
          value={dateFilter}
          onChange={(e) => setDateFilter(e.target.value)}
          className="h-10 px-3 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500"
        />
        {dateFilter && (
          <button
            type="button"
            onClick={() => setDateFilter('')}
            className="text-xs font-medium text-indigo-600 dark:text-indigo-400 hover:underline"
          >
            Clear date
          </button>
        )}
      </div>

      {filtered.length === 0 ? (
        <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-10 text-center text-sm text-slate-500 dark:text-slate-400">
          {t('noSalesYet')}
        </div>
      ) : (
        <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b border-slate-200 dark:border-slate-800 text-left text-xs text-slate-500 dark:text-slate-400 bg-slate-50/70 dark:bg-slate-900/50">
                  <th className="py-3 pl-5 pr-3 font-medium">{t('invoice')}</th>
                  <th className="py-3 px-3 font-medium">{t('customer')}</th>
                  <th className="py-3 px-3 font-medium">{t('paymentMethod')}</th>
                  <th className="py-3 px-3 text-right font-medium">{t('grandTotal')}</th>
                  <th className="py-3 px-3 text-right font-medium">{t('dueBalance')}</th>
                  <th className="py-3 px-3 font-medium">{t('status')}</th>
                  <th className="py-3 pl-3 pr-5 text-right font-medium">{t('actions')}</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                {filtered.map((s) => (
                  <tr key={s.id} className="hover:bg-slate-50 dark:hover:bg-slate-800/40 transition-colors">
                    <td className="py-3 pl-5 pr-3 whitespace-nowrap">
                      <p className="font-mono text-xs font-semibold text-slate-900 dark:text-slate-100">
                        {s.invoiceNumber}
                      </p>
                      <p className="text-xs text-slate-500 dark:text-slate-400">
                        {formatDateTime(s.createdAt, s.dateKey)}
                      </p>
                    </td>
                    <td className="py-3 px-3 text-slate-700 dark:text-slate-300 whitespace-nowrap">
                      {s.customerName}
                    </td>
                    <td className="py-3 px-3 text-slate-600 dark:text-slate-400 whitespace-nowrap">
                      {s.paymentMethod}
                    </td>
                    <td className="py-3 px-3 text-right tabular-nums font-semibold text-slate-900 dark:text-slate-100 whitespace-nowrap">
                      {formatMoney(s.grandTotal, cur)}
                    </td>
                    <td className="py-3 px-3 text-right tabular-nums whitespace-nowrap">
                      <span className={s.dueAmount > 0 ? 'font-medium text-amber-600 dark:text-amber-400' : 'text-slate-400'}>
                        {s.dueAmount > 0 ? formatMoney(s.dueAmount, cur) : '—'}
                      </span>
                    </td>
                    <td className="py-3 px-3 text-xs font-medium whitespace-nowrap">
                      <span
                        className={
                          s.status === 'voided'
                            ? 'text-red-600 dark:text-red-400'
                            : 'text-emerald-600 dark:text-emerald-400'
                        }
                      >
                        {s.status === 'voided' ? t('voided') : t('completed')}
                      </span>
                    </td>
                    <td className="py-3 pl-3 pr-5 text-right whitespace-nowrap">
                      <div className="inline-flex items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => onSelectSale(s)}
                          className="h-8 px-2.5 rounded-lg border border-slate-200 dark:border-slate-700 text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 inline-flex items-center gap-1"
                        >
                          <Printer className="h-3.5 w-3.5" />
                          Receipt
                        </button>
                        {s.status === 'completed' && (
                          <button
                            type="button"
                            onClick={() => handleVoid(s)}
                            className="h-8 px-2.5 rounded-lg border border-red-200 dark:border-red-900/60 text-xs font-medium text-red-600 dark:text-red-400 hover:bg-red-50 dark:hover:bg-red-950/40 inline-flex items-center gap-1"
                          >
                            <RotateCcw className="h-3.5 w-3.5" />
                            {t('voidSale')}
                          </button>
                        )}
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </div>
  );
};
