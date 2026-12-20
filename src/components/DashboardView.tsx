import React, { useEffect, useMemo, useRef } from 'react';
import {
  BarController,
  BarElement,
  CategoryScale,
  Chart,
  Legend,
  LinearScale,
  LineController,
  LineElement,
  PointElement,
  Tooltip,
} from 'chart.js';
import { AlertCircle, ArrowUpRight, Plus, ReceiptText } from 'lucide-react';
import type { Customer, Expense, Language, NavTab, Product, Sale, ThemeMode } from '../types';
import { formatDateTime, formatMoney, formatShortDate, getDateKey, getLast7DateKeys } from '../lib/format';
import { getT } from '../lib/i18n';

Chart.register(
  BarController,
  BarElement,
  LineController,
  LineElement,
  PointElement,
  CategoryScale,
  LinearScale,
  Tooltip,
  Legend,
);

interface DashboardViewProps {
  products: Product[];
  sales: Sale[];
  customers: Customer[];
  expenses: Expense[];
  currency: string;
  lang: Language;
  theme: ThemeMode;
  onNavigate: (tab: NavTab) => void;
  onSelectSale: (sale: Sale) => void;
}

export const DashboardView: React.FC<DashboardViewProps> = ({
  products,
  sales,
  customers,
  expenses,
  currency,
  lang,
  theme,
  onNavigate,
  onSelectSale,
}) => {
  const t = getT(lang);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const chartRef = useRef<Chart | null>(null);

  const todayKey = getDateKey();

  const metrics = useMemo(() => {
    const todayCompletedSales = sales.filter((s) => s.status === 'completed' && s.dateKey === todayKey);
    const todayExpenses = expenses
      .filter((e) => e.dateKey === todayKey)
      .reduce((acc, e) => acc + e.amount, 0);
    const todaySalesTotal = todayCompletedSales.reduce((acc, s) => acc + s.grandTotal, 0);
    const todayGrossProfit = todayCompletedSales.reduce((acc, s) => acc + s.profit, 0);
    const todayNetProfit = todayGrossProfit - todayExpenses;
    const totalDue = customers.reduce((acc, c) => acc + c.totalDue, 0);
    const lowStockProducts = products.filter((p) => p.stock <= p.lowStockThreshold);

    return {
      todaySalesTotal,
      todaySalesCount: todayCompletedSales.length,
      todayNetProfit,
      todayExpenses,
      totalDue,
      dueCustomerCount: customers.filter((c) => c.totalDue > 0).length,
      lowStockProducts,
    };
  }, [products, sales, customers, expenses, todayKey]);

  const series = useMemo(() => {
    const keys = getLast7DateKeys();
    const salesByDay = new Map<string, number>();
    const profitByDay = new Map<string, number>();
    for (const k of keys) {
      salesByDay.set(k, 0);
      profitByDay.set(k, 0);
    }
    for (const s of sales) {
      if (s.status !== 'completed') continue;
      if (salesByDay.has(s.dateKey)) {
        salesByDay.set(s.dateKey, (salesByDay.get(s.dateKey) || 0) + s.grandTotal);
        profitByDay.set(s.dateKey, (profitByDay.get(s.dateKey) || 0) + s.profit);
      }
    }
    for (const e of expenses) {
      if (profitByDay.has(e.dateKey)) {
        profitByDay.set(e.dateKey, (profitByDay.get(e.dateKey) || 0) - e.amount);
      }
    }
    return {
      labels: keys.map(formatShortDate),
      salesData: keys.map((k) => Number((salesByDay.get(k) || 0).toFixed(2))),
      profitData: keys.map((k) => Number((profitByDay.get(k) || 0).toFixed(2))),
    };
  }, [sales, expenses]);

  useEffect(() => {
    if (!canvasRef.current) return;
    if (chartRef.current) {
      chartRef.current.destroy();
    }

    const isDark = theme === 'dark';
    const textColor = isDark ? '#94a3b8' : '#475569';
    const gridColor = isDark ? 'rgba(148, 163, 184, 0.12)' : 'rgba(15, 23, 42, 0.06)';

    chartRef.current = new Chart(canvasRef.current, {
      type: 'bar',
      data: {
        labels: series.labels,
        datasets: [
          {
            label: t('salesLabel'),
            data: series.salesData,
            backgroundColor: isDark ? 'rgba(99, 102, 241, 0.85)' : 'rgba(79, 70, 229, 0.88)',
            borderRadius: 6,
            barPercentage: 0.6,
            categoryPercentage: 0.72,
          },
          {
            type: 'line',
            label: t('profitLabel'),
            data: series.profitData,
            borderColor: '#10b981',
            backgroundColor: '#10b981',
            borderWidth: 2.2,
            tension: 0.35,
            pointRadius: 3,
            pointHoverRadius: 5,
            fill: false,
          },
        ],
      },
      options: {
        responsive: true,
        maintainAspectRatio: false,
        interaction: { mode: 'index', intersect: false },
        plugins: {
          legend: {
            position: 'top',
            align: 'end',
            labels: {
              color: textColor,
              boxWidth: 10,
              boxHeight: 10,
              usePointStyle: true,
              font: { size: 12 },
            },
          },
          tooltip: {
            backgroundColor: isDark ? '#0f172a' : '#1e293b',
            titleColor: '#f8fafc',
            bodyColor: '#e2e8f0',
            padding: 10,
            cornerRadius: 8,
            callbacks: {
              label: (ctx) => `${ctx.dataset.label}: ${formatMoney(Number(ctx.raw || 0), currency)}`,
            },
          },
        },
        scales: {
          x: {
            grid: { display: false },
            ticks: { color: textColor, font: { size: 11 } },
          },
          y: {
            grid: { color: gridColor },
            ticks: {
              color: textColor,
              font: { size: 11 },
              callback: (v) => `${currency}${Number(v).toLocaleString()}`,
            },
          },
        },
      },
    });

    return () => {
      chartRef.current?.destroy();
      chartRef.current = null;
    };
  }, [series, theme, currency, lang]);

  const recentSales = sales.slice(0, 6);

  return (
    <div className="space-y-6">
      {/* Quick Action Bar */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-xl font-bold tracking-tight text-slate-900 dark:text-slate-100">
            {t('dashboard')}
          </h1>
          <p className="text-sm text-slate-500 dark:text-slate-400">
            {formatShortDate(todayKey)} · {products.length} {t('items').toLowerCase()}
          </p>
        </div>
        <button
          type="button"
          onClick={() => onNavigate('pos')}
          className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-indigo-600 hover:bg-indigo-700 text-sm font-medium text-white transition-colors whitespace-nowrap"
        >
          <Plus className="h-4 w-4" />
          {t('pos')}
        </button>
      </div>

      {/* 4-column Summary KPI Row */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5">
          <p className="text-xs font-medium text-slate-500 dark:text-slate-400">
            {t('todaySales')}
          </p>
          <p className="mt-2 text-2xl font-bold tracking-tight text-slate-900 dark:text-slate-100 tabular-nums">
            {formatMoney(metrics.todaySalesTotal, currency)}
          </p>
          <p className="mt-1 text-xs text-slate-500 dark:text-slate-400 tabular-nums">
            {metrics.todaySalesCount} {t('invoice').toLowerCase()}
          </p>
        </div>

        <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5">
          <p className="text-xs font-medium text-slate-500 dark:text-slate-400">
            {t('todayProfit')}
          </p>
          <p
            className={`mt-2 text-2xl font-bold tracking-tight tabular-nums ${
              metrics.todayNetProfit >= 0
                ? 'text-emerald-600 dark:text-emerald-400'
                : 'text-red-600 dark:text-red-400'
            }`}
          >
            {formatMoney(metrics.todayNetProfit, currency)}
          </p>
          <p className="mt-1 text-xs text-slate-500 dark:text-slate-400 tabular-nums">
            {t('todayExpenses')}: {formatMoney(metrics.todayExpenses, currency)}
          </p>
        </div>

        <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5">
          <p className="text-xs font-medium text-slate-500 dark:text-slate-400">
            {t('totalDue')}
          </p>
          <p className="mt-2 text-2xl font-bold tracking-tight text-amber-600 dark:text-amber-400 tabular-nums">
            {formatMoney(metrics.totalDue, currency)}
          </p>
          <p className="mt-1 text-xs text-slate-500 dark:text-slate-400 tabular-nums">
            {metrics.dueCustomerCount} {t('customer').toLowerCase()}
          </p>
        </div>

        <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5">
          <p className="text-xs font-medium text-slate-500 dark:text-slate-400">
            {t('lowStock')}
          </p>
          <p
            className={`mt-2 text-2xl font-bold tracking-tight tabular-nums ${
              metrics.lowStockProducts.length > 0
                ? 'text-red-600 dark:text-red-400'
                : 'text-slate-900 dark:text-slate-100'
            }`}
          >
            {metrics.lowStockProducts.length}
          </p>
          <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
            {metrics.lowStockProducts.length > 0 ? t('lowStockAlerts') : t('allStockHealthy')}
          </p>
        </div>
      </div>

      {/* 7-Day Chart */}
      <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5">
        <div className="flex items-center justify-between mb-4">
          <h2 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
            {t('last7Days')}
          </h2>
          <span className="text-xs text-slate-500 dark:text-slate-400">
            {currency}
          </span>
        </div>
        <div className="h-[260px] w-full">
          <canvas ref={canvasRef} />
        </div>
      </div>

      {/* Lower Split: Low Stock + Recent Transactions */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <div className="lg:col-span-5 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5">
          <div className="flex items-center justify-between mb-4">
            <h2 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
              {t('lowStockAlerts')}
            </h2>
            <button
              type="button"
              onClick={() => onNavigate('products')}
              className="inline-flex items-center gap-1 text-xs font-medium text-indigo-600 dark:text-indigo-400 hover:underline whitespace-nowrap"
            >
              {t('products')}
              <ArrowUpRight className="h-3.5 w-3.5" />
            </button>
          </div>

          {metrics.lowStockProducts.length === 0 ? (
            <p className="py-8 text-center text-sm text-slate-500 dark:text-slate-400">
              {t('allStockHealthy')}
            </p>
          ) : (
            <ul className="divide-y divide-slate-100 dark:divide-slate-800">
              {metrics.lowStockProducts.slice(0, 6).map((p) => (
                <li key={p.id} className="py-2.5 flex items-center justify-between gap-3">
                  <div className="flex items-center gap-2.5 min-w-0">
                    <span className="text-lg shrink-0" aria-hidden="true">
                      {p.emoji || '📦'}
                    </span>
                    <div className="min-w-0">
                      <p className="text-sm font-medium text-slate-900 dark:text-slate-100 truncate">
                        {p.name}
                      </p>
                      <p className="text-xs text-slate-500 dark:text-slate-400 truncate">
                        {p.category} · {t('threshold')}: {p.lowStockThreshold}
                      </p>
                    </div>
                  </div>
                  <div className="flex items-center gap-1.5 text-sm font-semibold text-red-600 dark:text-red-400 tabular-nums shrink-0">
                    <AlertCircle className="h-3.5 w-3.5" />
                    {p.stock} {p.unit}
                  </div>
                </li>
              ))}
            </ul>
          )}
        </div>

        <div className="lg:col-span-7 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5">
          <div className="flex items-center justify-between mb-4">
            <h2 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
              {t('recentTransactions')}
            </h2>
            <button
              type="button"
              onClick={() => onNavigate('sales')}
              className="inline-flex items-center gap-1 text-xs font-medium text-indigo-600 dark:text-indigo-400 hover:underline whitespace-nowrap"
            >
              {t('sales')}
              <ArrowUpRight className="h-3.5 w-3.5" />
            </button>
          </div>

          {recentSales.length === 0 ? (
            <div className="py-8 text-center">
              <p className="text-sm text-slate-500 dark:text-slate-400">{t('noSalesYet')}</p>
              <button
                type="button"
                onClick={() => onNavigate('pos')}
                className="mt-3 inline-flex items-center gap-1.5 text-xs font-semibold text-indigo-600 dark:text-indigo-400 hover:underline"
              >
                <ReceiptText className="h-3.5 w-3.5" />
                {t('pos')}
              </button>
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead>
                  <tr className="border-b border-slate-200 dark:border-slate-800 text-left text-xs text-slate-500 dark:text-slate-400">
                    <th className="py-2 pr-3 font-medium">{t('invoice')}</th>
                    <th className="py-2 pr-3 font-medium">{t('customer')}</th>
                    <th className="py-2 pr-3 font-medium">{t('status')}</th>
                    <th className="py-2 text-right font-medium">{t('amount')}</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                  {recentSales.map((s) => (
                    <tr
                      key={s.id}
                      onClick={() => onSelectSale(s)}
                      className="cursor-pointer hover:bg-slate-50 dark:hover:bg-slate-800/60 transition-colors"
                    >
                      <td className="py-2.5 pr-3 whitespace-nowrap">
                        <p className="font-mono text-xs font-medium text-slate-900 dark:text-slate-100">
                          {s.invoiceNumber}
                        </p>
                        <p className="text-xs text-slate-500 dark:text-slate-400">
                          {formatDateTime(s.createdAt, s.dateKey)}
                        </p>
                      </td>
                      <td className="py-2.5 pr-3 text-slate-700 dark:text-slate-300 truncate max-w-[140px]">
                        {s.customerName}
                      </td>
                      <td className="py-2.5 pr-3 text-xs whitespace-nowrap">
                        <span
                          className={
                            s.status === 'voided'
                              ? 'text-red-600 dark:text-red-400 font-medium'
                              : s.dueAmount > 0
                                ? 'text-amber-600 dark:text-amber-400 font-medium'
                                : 'text-emerald-600 dark:text-emerald-400 font-medium'
                          }
                        >
                          {s.status === 'voided' ? t('voided') : s.paymentMethod}
                        </span>
                      </td>
                      <td className="py-2.5 text-right font-semibold tabular-nums text-slate-900 dark:text-slate-100 whitespace-nowrap">
                        {formatMoney(s.grandTotal, currency)}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
