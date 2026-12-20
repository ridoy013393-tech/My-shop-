import React, { useEffect, useRef, useState } from 'react';
import {
  CloudUpload,
  Download,
  ExternalLink,
  FileSpreadsheet,
  HardDrive,
  Loader2,
  RefreshCw,
  RotateCcw,
  Trash2,
  Upload,
} from 'lucide-react';
import type {
  BackupPayload,
  ConfirmDialogState,
  Customer,
  DriveBackupFile,
  Expense,
  Language,
  PrintFormat,
  Product,
  Sale,
  ShopSettings,
} from '../types';
import {
  deleteDriveFile,
  downloadDriveBackup,
  DriveAuthError,
  listDriveBackups,
  uploadCsvBackup,
  uploadJsonBackup,
} from '../lib/drive';
import { csvEscape, downloadTextFile, formatBytes, getDateKey } from '../lib/format';
import { reconnectGoogleDrive } from '../lib/firebase';
import { getT } from '../lib/i18n';
import { restoreBackupToFirestore, saveShopSettings } from '../lib/posService';

interface SettingsViewProps {
  uid: string;
  driveToken: string | null;
  settings: ShopSettings;
  hasSettingsDoc: boolean;
  products: Product[];
  customers: Customer[];
  sales: Sale[];
  expenses: Expense[];
  lang: Language;
  onDriveTokenLost: () => void;
  onToast: (kind: 'success' | 'error' | 'info', text: string) => void;
  onConfirm: (dialog: ConfirmDialogState) => void;
}

export const SettingsView: React.FC<SettingsViewProps> = ({
  uid,
  driveToken,
  settings,
  hasSettingsDoc,
  products,
  customers,
  sales,
  expenses,
  lang,
  onDriveTokenLost,
  onToast,
  onConfirm,
}) => {
  const t = getT(lang);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const [form, setForm] = useState({
    shopName: settings.shopName,
    address: settings.address,
    phone: settings.phone,
    receiptFooter: settings.receiptFooter,
    currencySymbol: settings.currencySymbol,
    defaultTaxPercent: String(settings.defaultTaxPercent),
    printFormat: settings.printFormat as PrintFormat,
  });
  const [savingSettings, setSavingSettings] = useState(false);

  // Google Drive state
  const [driveFiles, setDriveFiles] = useState<DriveBackupFile[]>([]);
  const [loadingDrive, setLoadingDrive] = useState(false);
  const [driveBusy, setDriveBusy] = useState(false);
  const [driveError, setDriveError] = useState<string | null>(null);

  useEffect(() => {
    setForm({
      shopName: settings.shopName,
      address: settings.address,
      phone: settings.phone,
      receiptFooter: settings.receiptFooter,
      currencySymbol: settings.currencySymbol,
      defaultTaxPercent: String(settings.defaultTaxPercent),
      printFormat: settings.printFormat,
    });
  }, [settings]);

  const buildBackupPayload = (): BackupPayload => ({
    app: 'DokanFlow POS',
    version: 1,
    exportedAt: new Date().toISOString(),
    settings: {
      shopName: settings.shopName,
      address: settings.address,
      phone: settings.phone,
      receiptFooter: settings.receiptFooter,
      currencySymbol: settings.currencySymbol,
      defaultTaxPercent: settings.defaultTaxPercent,
      printFormat: settings.printFormat,
      language: settings.language,
      demoSeeded: settings.demoSeeded,
    },
    products: products.map(({ id, name, category, barcode, buyPrice, sellPrice, stock, lowStockThreshold, emoji, unit }) => ({
      id,
      name,
      category,
      barcode,
      buyPrice,
      sellPrice,
      stock,
      lowStockThreshold,
      emoji,
      unit,
    })),
    customers: customers.map(({ id, name, phone, address, totalDue, totalPurchased, purchaseCount }) => ({
      id,
      name,
      phone,
      address,
      totalDue,
      totalPurchased,
      purchaseCount,
    })),
    sales: sales.map(({ createdAt: _c, updatedAt: _u, ownerId: _o, ...rest }) => rest),
    expenses: expenses.map(({ id, title, category, amount, dateKey, note }) => ({
      id,
      title,
      category,
      amount,
      dateKey,
      note,
    })),
  });

  const buildProductsCsv = () => {
    const header = ['Name', 'Category', 'Barcode', 'Unit', 'Buy Price', 'Sell Price', 'Stock', 'Alert Threshold'];
    const rows = products.map((p) =>
      [p.name, p.category, p.barcode, p.unit, p.buyPrice, p.sellPrice, p.stock, p.lowStockThreshold]
        .map(csvEscape)
        .join(','),
    );
    return [header.join(','), ...rows].join('\n');
  };

  const buildSalesCsv = () => {
    const header = ['Invoice', 'Date', 'Customer', 'Phone', 'Payment Method', 'Subtotal', 'Discount', 'Tax', 'Grand Total', 'Paid', 'Due', 'Profit', 'Status'];
    const rows = sales.map((s) =>
      [
        s.invoiceNumber,
        s.dateKey,
        s.customerName,
        s.customerPhone,
        s.paymentMethod,
        s.subtotal,
        s.discountAmount,
        s.taxAmount,
        s.grandTotal,
        s.paidAmount,
        s.dueAmount,
        s.profit,
        s.status,
      ]
        .map(csvEscape)
        .join(','),
    );
    return [header.join(','), ...rows].join('\n');
  };

  const refreshDriveFiles = async (tokenOverride?: string) => {
    const activeToken = tokenOverride || driveToken;
    if (!activeToken) return;
    setLoadingDrive(true);
    setDriveError(null);
    try {
      const files = await listDriveBackups(activeToken);
      setDriveFiles(files);
    } catch (err) {
      if (err instanceof DriveAuthError) {
        setDriveError(err.message);
        onDriveTokenLost();
      } else {
        setDriveError(err instanceof Error ? err.message : 'Unable to load Google Drive files.');
      }
    } finally {
      setLoadingDrive(false);
    }
  };

  useEffect(() => {
    if (driveToken) {
      void refreshDriveFiles(driveToken);
    }
  }, [driveToken]);

  const handleReconnectDrive = async () => {
    setDriveBusy(true);
    setDriveError(null);
    try {
      const newToken = await reconnectGoogleDrive();
      onToast('success', 'Google Drive connected.');
      await refreshDriveFiles(newToken);
    } catch (err) {
      setDriveError(err instanceof Error ? err.message : 'Failed to reconnect Google Drive.');
    } finally {
      setDriveBusy(false);
    }
  };

  const handleUploadJsonToDrive = async () => {
    if (!driveToken) {
      await handleReconnectDrive();
      return;
    }
    setDriveBusy(true);
    try {
      const filename = `dokanflow-backup-${getDateKey()}.json`;
      await uploadJsonBackup(driveToken, filename, buildBackupPayload());
      onToast('success', `Saved ${filename} to Google Drive.`);
      await refreshDriveFiles(driveToken);
    } catch (err) {
      if (err instanceof DriveAuthError) {
        onDriveTokenLost();
        setDriveError(err.message);
      } else {
        onToast('error', err instanceof Error ? err.message : 'Backup upload failed.');
      }
    } finally {
      setDriveBusy(false);
    }
  };

  const handleUploadCsvToDrive = async (type: 'products' | 'sales') => {
    if (!driveToken) {
      await handleReconnectDrive();
      return;
    }
    setDriveBusy(true);
    try {
      const filename = `dokanflow-${type}-${getDateKey()}.csv`;
      const content = type === 'products' ? buildProductsCsv() : buildSalesCsv();
      await uploadCsvBackup(driveToken, filename, content);
      onToast('success', `Saved ${filename} to Google Drive.`);
      await refreshDriveFiles(driveToken);
    } catch (err) {
      if (err instanceof DriveAuthError) {
        onDriveTokenLost();
        setDriveError(err.message);
      } else {
        onToast('error', err instanceof Error ? err.message : 'CSV upload failed.');
      }
    } finally {
      setDriveBusy(false);
    }
  };

  const handleRestoreFromDrive = (file: DriveBackupFile) => {
    if (!driveToken) return;
    onConfirm({
      title: `Restore from "${file.name}"?`,
      description:
        'Products, customers, expenses, and shop settings from this Google Drive backup will be merged into your Firestore shop database.',
      confirmLabel: 'Restore Backup',
      onConfirm: async () => {
        try {
          const payload = await downloadDriveBackup(driveToken, file.id);
          const result = await restoreBackupToFirestore(uid, payload, hasSettingsDoc);
          onToast(
            'success',
            `Restored ${result.products} products, ${result.customers} customers, and ${result.expenses} expenses.`,
          );
        } catch (err) {
          if (err instanceof DriveAuthError) {
            onDriveTokenLost();
            setDriveError(err.message);
          } else {
            onToast('error', err instanceof Error ? err.message : 'Restore failed.');
          }
        }
      },
    });
  };

  const handleDeleteFromDrive = (file: DriveBackupFile) => {
    if (!driveToken) return;
    onConfirm({
      title: `Delete "${file.name}" from Google Drive?`,
      description: 'This permanently deletes the backup file from your DokanFlow Backups folder in Google Drive.',
      confirmLabel: t('delete'),
      destructive: true,
      onConfirm: async () => {
        try {
          await deleteDriveFile(driveToken, file.id);
          setDriveFiles((prev) => prev.filter((f) => f.id !== file.id));
          onToast('success', `Deleted ${file.name} from Google Drive.`);
        } catch (err) {
          if (err instanceof DriveAuthError) {
            onDriveTokenLost();
            setDriveError(err.message);
          } else {
            onToast('error', err instanceof Error ? err.message : 'Could not delete Drive file.');
          }
        }
      },
    });
  };

  const handleSaveSettings = async (e: React.FormEvent) => {
    e.preventDefault();
    setSavingSettings(true);
    try {
      await saveShopSettings(
        uid,
        {
          shopName: form.shopName,
          address: form.address,
          phone: form.phone,
          receiptFooter: form.receiptFooter,
          currencySymbol: form.currencySymbol || '৳',
          defaultTaxPercent: Number(form.defaultTaxPercent) || 0,
          printFormat: form.printFormat,
          language: lang,
          demoSeeded: settings.demoSeeded,
        },
        !hasSettingsDoc,
      );
      onToast('success', 'Shop settings saved.');
    } catch (err) {
      onToast('error', err instanceof Error ? err.message : 'Failed to save settings.');
    } finally {
      setSavingSettings(false);
    }
  };

  const handleLocalImport = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const text = await file.text();
      const parsed = JSON.parse(text) as BackupPayload;
      if (!parsed || !Array.isArray(parsed.products)) {
        throw new Error('Invalid DokanFlow JSON backup file.');
      }
      onConfirm({
        title: `Import "${file.name}"?`,
        description: `Merge ${parsed.products.length} products, ${parsed.customers?.length || 0} customers, and ${parsed.expenses?.length || 0} expenses into your shop database?`,
        confirmLabel: 'Import',
        onConfirm: async () => {
          const result = await restoreBackupToFirestore(uid, parsed, hasSettingsDoc);
          onToast(
            'success',
            `Imported ${result.products} products, ${result.customers} customers, ${result.expenses} expenses.`,
          );
        },
      });
    } catch (err) {
      onToast('error', err instanceof Error ? err.message : 'Could not read backup JSON.');
    } finally {
      e.target.value = '';
    }
  };

  return (
    <div className="space-y-6 max-w-4xl">
      <div>
        <h1 className="text-xl font-bold tracking-tight text-slate-900 dark:text-slate-100">
          {t('settings')}
        </h1>
      </div>

      {/* Shop Profile Settings */}
      <form
        onSubmit={handleSaveSettings}
        className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6 space-y-4"
      >
        <h2 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
          {t('shopProfile')}
        </h2>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div>
            <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">
              {t('shopName')}
            </label>
            <input
              type="text"
              required
              maxLength={120}
              value={form.shopName}
              onChange={(e) => setForm((f) => ({ ...f, shopName: e.target.value }))}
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
              className="w-full h-10 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 text-sm font-mono focus:outline-none focus:ring-2 focus:ring-indigo-500"
            />
          </div>
          <div className="sm:col-span-2">
            <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">
              {t('address')}
            </label>
            <input
              type="text"
              maxLength={240}
              value={form.address}
              onChange={(e) => setForm((f) => ({ ...f, address: e.target.value }))}
              className="w-full h-10 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500"
            />
          </div>
          <div className="sm:col-span-2">
            <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">
              {t('receiptFooter')}
            </label>
            <input
              type="text"
              maxLength={240}
              value={form.receiptFooter}
              onChange={(e) => setForm((f) => ({ ...f, receiptFooter: e.target.value }))}
              className="w-full h-10 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">
              {t('currencySymbol')}
            </label>
            <input
              type="text"
              required
              maxLength={8}
              value={form.currencySymbol}
              onChange={(e) => setForm((f) => ({ ...f, currencySymbol: e.target.value }))}
              className="w-full h-10 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500"
            />
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">
                {t('defaultTax')}
              </label>
              <input
                type="number"
                min="0"
                max="100"
                step="0.1"
                value={form.defaultTaxPercent}
                onChange={(e) => setForm((f) => ({ ...f, defaultTaxPercent: e.target.value }))}
                className="no-spinner w-full h-10 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 text-sm tabular-nums focus:outline-none focus:ring-2 focus:ring-indigo-500"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">
                {t('printFormat')}
              </label>
              <select
                value={form.printFormat}
                onChange={(e) => setForm((f) => ({ ...f, printFormat: e.target.value as PrintFormat }))}
                className="w-full h-10 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-2.5 text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500"
              >
                <option value="58mm">58mm</option>
                <option value="80mm">80mm</option>
                <option value="A4">A4</option>
              </select>
            </div>
          </div>
        </div>
        <div className="pt-2 flex justify-end">
          <button
            type="submit"
            disabled={savingSettings}
            className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-indigo-600 hover:bg-indigo-700 text-sm font-medium text-white disabled:opacity-60"
          >
            {savingSettings && <Loader2 className="h-4 w-4 animate-spin" />}
            {t('saveSettings')}
          </button>
        </div>
      </form>

      {/* Google Drive Cloud Backups */}
      <section className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <HardDrive className="h-5 w-5 text-indigo-600 dark:text-indigo-400" />
            <div>
              <h2 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                {t('googleDriveSync')}
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Folder: DokanFlow Backups (app-created files only)
              </p>
            </div>
          </div>
          {driveToken && (
            <button
              type="button"
              disabled={loadingDrive}
              onClick={() => refreshDriveFiles()}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800"
            >
              <RefreshCw className={`h-3.5 w-3.5 ${loadingDrive ? 'animate-spin' : ''}`} />
              Refresh
            </button>
          )}
        </div>

        {!driveToken ? (
          <div className="rounded-xl border border-dashed border-slate-300 dark:border-slate-700 p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <p className="text-sm text-slate-600 dark:text-slate-400">
              {driveError || 'Connect Google Drive permission to save, browse, and restore your backups directly in your Drive.'}
            </p>
            <button
              type="button"
              disabled={driveBusy}
              onClick={handleReconnectDrive}
              className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-indigo-600 hover:bg-indigo-700 text-sm font-medium text-white whitespace-nowrap shrink-0"
            >
              {driveBusy && <Loader2 className="h-4 w-4 animate-spin" />}
              {t('reconnectDrive')}
            </button>
          </div>
        ) : (
          <>
            {driveError && (
              <p className="text-sm text-red-600 dark:text-red-400">{driveError}</p>
            )}
            <div className="flex flex-wrap gap-2.5">
              <button
                type="button"
                disabled={driveBusy}
                onClick={handleUploadJsonToDrive}
                className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-indigo-600 hover:bg-indigo-700 text-sm font-medium text-white disabled:opacity-60 whitespace-nowrap"
              >
                {driveBusy ? <Loader2 className="h-4 w-4 animate-spin" /> : <CloudUpload className="h-4 w-4" />}
                {t('backupToDrive')}
              </button>
              <button
                type="button"
                disabled={driveBusy}
                onClick={() => handleUploadCsvToDrive('products')}
                className="inline-flex items-center gap-2 px-3.5 py-2 rounded-lg border border-slate-200 dark:border-slate-700 text-sm font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 whitespace-nowrap"
              >
                <FileSpreadsheet className="h-4 w-4 text-emerald-600 dark:text-emerald-400" />
                {t('exportProductsCsvDrive')}
              </button>
              <button
                type="button"
                disabled={driveBusy}
                onClick={() => handleUploadCsvToDrive('sales')}
                className="inline-flex items-center gap-2 px-3.5 py-2 rounded-lg border border-slate-200 dark:border-slate-700 text-sm font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 whitespace-nowrap"
              >
                <FileSpreadsheet className="h-4 w-4 text-indigo-600 dark:text-indigo-400" />
                {t('exportSalesCsvDrive')}
              </button>
            </div>

            {loadingDrive ? (
              <div className="py-6 flex items-center gap-2 text-sm text-slate-500">
                <Loader2 className="h-4 w-4 animate-spin" />
                Loading Drive backups…
              </div>
            ) : driveFiles.length === 0 ? (
              <p className="py-4 text-sm text-slate-500 dark:text-slate-400">
                No backups saved in Google Drive yet.
              </p>
            ) : (
              <ul className="divide-y divide-slate-100 dark:divide-slate-800 border border-slate-200 dark:border-slate-800 rounded-xl px-4">
                {driveFiles.map((file) => {
                  const isJson = file.mimeType === 'application/json' || file.name.endsWith('.json');
                  return (
                    <li key={file.id} className="py-3 flex flex-wrap items-center justify-between gap-3">
                      <div className="min-w-0">
                        <p className="text-sm font-medium text-slate-900 dark:text-slate-100 truncate">
                          {file.name}
                        </p>
                        <p className="text-xs text-slate-500 dark:text-slate-400">
                          {formatBytes(file.size)} ·{' '}
                          {file.modifiedTime ? new Date(file.modifiedTime).toLocaleString() : 'Recently'}
                        </p>
                      </div>
                      <div className="flex items-center gap-1.5 shrink-0">
                        {isJson && (
                          <button
                            type="button"
                            onClick={() => handleRestoreFromDrive(file)}
                            className="h-8 px-2.5 rounded-lg border border-slate-200 dark:border-slate-700 text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 inline-flex items-center gap-1"
                          >
                            <RotateCcw className="h-3.5 w-3.5" />
                            Restore
                          </button>
                        )}
                        {file.webViewLink && (
                          <a
                            href={file.webViewLink}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="h-8 w-8 rounded-lg inline-flex items-center justify-center text-slate-500 hover:text-indigo-600 hover:bg-slate-100 dark:hover:bg-slate-800"
                            aria-label="Open in Google Drive"
                          >
                            <ExternalLink className="h-3.5 w-3.5" />
                          </a>
                        )}
                        <button
                          type="button"
                          onClick={() => handleDeleteFromDrive(file)}
                          className="h-8 w-8 rounded-lg inline-flex items-center justify-center text-slate-500 hover:text-red-600 hover:bg-slate-100 dark:hover:bg-slate-800"
                          aria-label="Delete from Drive"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    </li>
                  );
                })}
              </ul>
            )}
          </>
        )}
      </section>

      {/* Local JSON / CSV Export & Import */}
      <section className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6 space-y-4">
        <h2 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
          {t('localExport')}
        </h2>
        <div className="flex flex-wrap gap-2.5">
          <button
            type="button"
            onClick={() => {
              downloadTextFile(
                `dokanflow-backup-${getDateKey()}.json`,
                JSON.stringify(buildBackupPayload(), null, 2),
                'application/json',
              );
              onToast('success', 'Downloaded JSON backup.');
            }}
            className="inline-flex items-center gap-2 px-4 py-2 rounded-lg border border-slate-200 dark:border-slate-700 text-sm font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 whitespace-nowrap"
          >
            <Download className="h-4 w-4" />
            {t('downloadJson')}
          </button>

          <button
            type="button"
            onClick={() => fileInputRef.current?.click()}
            className="inline-flex items-center gap-2 px-4 py-2 rounded-lg border border-slate-200 dark:border-slate-700 text-sm font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 whitespace-nowrap"
          >
            <Upload className="h-4 w-4" />
            {t('importJson')}
          </button>
          <input
            ref={fileInputRef}
            type="file"
            accept="application/json,.json"
            onChange={handleLocalImport}
            className="hidden"
          />

          <button
            type="button"
            onClick={() => {
              downloadTextFile(`dokanflow-products-${getDateKey()}.csv`, buildProductsCsv(), 'text/csv');
              onToast('success', 'Exported Products CSV.');
            }}
            className="inline-flex items-center gap-2 px-4 py-2 rounded-lg border border-slate-200 dark:border-slate-700 text-sm font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 whitespace-nowrap"
          >
            <FileSpreadsheet className="h-4 w-4" />
            {t('productsCsv')}
          </button>

          <button
            type="button"
            onClick={() => {
              downloadTextFile(`dokanflow-sales-${getDateKey()}.csv`, buildSalesCsv(), 'text/csv');
              onToast('success', 'Exported Sales CSV.');
            }}
            className="inline-flex items-center gap-2 px-4 py-2 rounded-lg border border-slate-200 dark:border-slate-700 text-sm font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 whitespace-nowrap"
          >
            <FileSpreadsheet className="h-4 w-4" />
            {t('salesCsv')}
          </button>
        </div>
      </section>
    </div>
  );
};
