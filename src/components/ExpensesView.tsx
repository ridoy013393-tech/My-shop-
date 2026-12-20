import React, { useMemo, useState } from 'react';
import { Loader2, Pencil, Plus, Trash2, X } from 'lucide-react';
import type { ConfirmDialogState, Expense, Language, ShopSettings } from '../types';
import { formatMoney, getDateKey } from '../lib/format';
import { getT } from '../lib/i18n';
import { createExpense, deleteExpense, updateExpense } from '../lib/posService';

const EXPENSE_CATEGORIES = ['Rent', 'Electricity', 'Staff Salary', 'Transport', 'Packaging', 'Supplies', 'Other'];

interface ExpensesViewProps {
  uid: string;
  expenses: Expense[];
  settings: ShopSettings;
  lang: Language;
  onToast: (kind: 'success' | 'error' | 'info', text: string) => void;
  onConfirm: (dialog: ConfirmDialogState) => void;
}

export const ExpensesView: React.FC<ExpensesViewProps> = ({
  uid,
  expenses,
  settings,
  lang,
  onToast,
  onConfirm,
}) => {
  const t = getT(lang);
  const cur = settings.currencySymbol || '৳';

  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState<Expense | null>(null);
  const [form, setForm] = useState({
    title: '',
    category: 'Rent',
    amount: '',
    dateKey: getDateKey(),
    note: '',
  });
  const [saving, setSaving] = useState(false);

  const totalAmount = useMemo(() => expenses.reduce((s, e) => s + e.amount, 0), [expenses]);
  const todayAmount = useMemo(
    () => expenses.filter((e) => e.dateKey === getDateKey()).reduce((s, e) => s + e.amount, 0),
    [expenses],
  );

  const openAdd = () => {
    setEditing(null);
    setForm({ title: '', category: 'Rent', amount: '', dateKey: getDateKey(), note: '' });
    setModalOpen(true);
  };

  const openEdit = (e: Expense) => {
    setEditing(e);
    setForm({
      title: e.title,
      category: e.category,
      amount: String(e.amount),
      dateKey: e.dateKey,
      note: e.note,
    });
    setModalOpen(true);
  };

  const handleSave = async (ev: React.FormEvent) => {
    ev.preventDefault();
    const amount = Number(form.amount);
    if (!form.title.trim() || !Number.isFinite(amount) || amount <= 0) {
      onToast('error', 'Enter a valid expense title and amount.');
      return;
    }
    setSaving(true);
    try {
      const input = {
        title: form.title,
        category: form.category || 'Other',
        amount,
        dateKey: form.dateKey || getDateKey(),
        note: form.note,
      };
      if (editing) {
        await updateExpense(uid, editing.id, input);
        onToast('success', 'Expense updated.');
      } else {
        await createExpense(uid, input);
        onToast('success', 'Expense recorded.');
      }
      setModalOpen(false);
    } catch (err) {
      onToast('error', err instanceof Error ? err.message : 'Failed to save expense.');
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = (exp: Expense) => {
    onConfirm({
      title: `Delete expense "${exp.title}"?`,
      description: `This removes the ${formatMoney(exp.amount, cur)} entry from your expense log.`,
      confirmLabel: t('delete'),
      destructive: true,
      onConfirm: async () => {
        try {
          await deleteExpense(uid, exp.id);
          onToast('success', 'Expense deleted.');
        } catch (err) {
          onToast('error', err instanceof Error ? err.message : 'Delete failed.');
        }
      },
    });
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-xl font-bold tracking-tight text-slate-900 dark:text-slate-100">
            {t('expenses')}
          </h1>
          <p className="text-sm text-slate-500 dark:text-slate-400 tabular-nums">
            {t('todayExpenses')}: {formatMoney(todayAmount, cur)} · Total: {formatMoney(totalAmount, cur)}
          </p>
        </div>
        <button
          type="button"
          onClick={openAdd}
          className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-indigo-600 hover:bg-indigo-700 text-sm font-medium text-white transition-colors whitespace-nowrap"
        >
          <Plus className="h-4 w-4" />
          {t('addExpense')}
        </button>
      </div>

      {expenses.length === 0 ? (
        <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-10 text-center">
          <p className="text-sm text-slate-500 dark:text-slate-400">{t('noExpensesYet')}</p>
          <button
            type="button"
            onClick={openAdd}
            className="mt-4 inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-indigo-600 hover:bg-indigo-700 text-sm font-medium text-white"
          >
            <Plus className="h-4 w-4" />
            {t('addExpense')}
          </button>
        </div>
      ) : (
        <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b border-slate-200 dark:border-slate-800 text-left text-xs text-slate-500 dark:text-slate-400 bg-slate-50/70 dark:bg-slate-900/50">
                  <th className="py-3 pl-5 pr-3 font-medium">{t('date')}</th>
                  <th className="py-3 px-3 font-medium">{t('title')}</th>
                  <th className="py-3 px-3 font-medium">{t('category')}</th>
                  <th className="py-3 px-3 font-medium">{t('note')}</th>
                  <th className="py-3 px-3 text-right font-medium">{t('amount')}</th>
                  <th className="py-3 pl-3 pr-5 text-right font-medium">{t('actions')}</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                {expenses.map((exp) => (
                  <tr key={exp.id} className="hover:bg-slate-50 dark:hover:bg-slate-800/40 transition-colors">
                    <td className="py-3 pl-5 pr-3 font-mono text-xs text-slate-600 dark:text-slate-400 whitespace-nowrap">
                      {exp.dateKey}
                    </td>
                    <td className="py-3 px-3 font-medium text-slate-900 dark:text-slate-100 whitespace-nowrap">
                      {exp.title}
                    </td>
                    <td className="py-3 px-3 text-slate-600 dark:text-slate-400 whitespace-nowrap">
                      {exp.category}
                    </td>
                    <td className="py-3 px-3 text-slate-500 dark:text-slate-400 max-w-[200px] truncate">
                      {exp.note || '—'}
                    </td>
                    <td className="py-3 px-3 text-right tabular-nums font-semibold text-red-600 dark:text-red-400 whitespace-nowrap">
                      -{formatMoney(exp.amount, cur)}
                    </td>
                    <td className="py-3 pl-3 pr-5 text-right whitespace-nowrap">
                      <div className="inline-flex items-center gap-1">
                        <button
                          type="button"
                          onClick={() => openEdit(exp)}
                          className="h-8 w-8 rounded-lg inline-flex items-center justify-center text-slate-500 hover:text-indigo-600 hover:bg-slate-100 dark:hover:bg-slate-800"
                          aria-label="Edit expense"
                        >
                          <Pencil className="h-3.5 w-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => handleDelete(exp)}
                          className="h-8 w-8 rounded-lg inline-flex items-center justify-center text-slate-500 hover:text-red-600 hover:bg-slate-100 dark:hover:bg-slate-800"
                          aria-label="Delete expense"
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

      {modalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/70 backdrop-blur-sm p-4">
          <div className="w-full max-w-md rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-xl">
            <div className="flex items-center justify-between px-5 py-4 border-b border-slate-200 dark:border-slate-800">
              <h3 className="text-base font-semibold text-slate-900 dark:text-slate-100">
                {editing ? t('editExpense') : t('addExpense')}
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
                  {t('title')} *
                </label>
                <input
                  type="text"
                  required
                  maxLength={120}
                  value={form.title}
                  onChange={(e) => setForm((f) => ({ ...f, title: e.target.value }))}
                  placeholder="Electricity bill, shop rent..."
                  className="w-full h-10 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500"
                />
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">
                    {t('category')}
                  </label>
                  <select
                    value={form.category}
                    onChange={(e) => setForm((f) => ({ ...f, category: e.target.value }))}
                    className="w-full h-10 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-2.5 text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500"
                  >
                    {EXPENSE_CATEGORIES.map((cat) => (
                      <option key={cat} value={cat}>{cat}</option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">
                    {t('amount')} ({cur}) *
                  </label>
                  <input
                    type="number"
                    required
                    min="0.01"
                    step="0.01"
                    value={form.amount}
                    onChange={(e) => setForm((f) => ({ ...f, amount: e.target.value }))}
                    className="no-spinner w-full h-10 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 text-sm tabular-nums focus:outline-none focus:ring-2 focus:ring-indigo-500"
                  />
                </div>
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">
                  {t('date')}
                </label>
                <input
                  type="date"
                  required
                  value={form.dateKey}
                  onChange={(e) => setForm((f) => ({ ...f, dateKey: e.target.value }))}
                  className="w-full h-10 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">
                  {t('note')}
                </label>
                <textarea
                  rows={2}
                  maxLength={300}
                  value={form.note}
                  onChange={(e) => setForm((f) => ({ ...f, note: e.target.value }))}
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
    </div>
  );
};
