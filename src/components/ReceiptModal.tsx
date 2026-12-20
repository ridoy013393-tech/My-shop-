import React, { useState } from 'react';
import { createPortal } from 'react-dom';
import { MessageCircle, Printer, X } from 'lucide-react';
import type { Language, PrintFormat, Sale, ShopSettings } from '../types';
import { formatDateTime, formatMoney } from '../lib/format';
import { getT } from '../lib/i18n';

interface ReceiptModalProps {
  sale: Sale | null;
  settings: ShopSettings;
  lang: Language;
  onClose: () => void;
  onChangeFormat?: (format: PrintFormat) => void;
}

export const ReceiptModal: React.FC<ReceiptModalProps> = ({
  sale,
  settings,
  lang,
  onClose,
  onChangeFormat,
}) => {
  const [format, setFormat] = useState<PrintFormat>(settings.printFormat || '80mm');
  const t = getT(lang);

  if (!sale) return null;

  const cur = settings.currencySymbol || '৳';
  const dateText = formatDateTime(sale.createdAt, sale.dateKey);

  const handleFormat = (f: PrintFormat) => {
    setFormat(f);
    onChangeFormat?.(f);
  };

  const handlePrint = () => {
    window.print();
  };

  const handleWhatsApp = () => {
    const lines = [
      `*${settings.shopName}*`,
      settings.address ? settings.address : '',
      settings.phone ? `Tel: ${settings.phone}` : '',
      `---------------------------`,
      `Invoice: ${sale.invoiceNumber}`,
      `Date: ${dateText}`,
      `Customer: ${sale.customerName}`,
      `---------------------------`,
      ...sale.items.map(
        (it) => `${it.name} x${it.qty} = ${formatMoney(it.total, cur)}`,
      ),
      `---------------------------`,
      `Subtotal: ${formatMoney(sale.subtotal, cur)}`,
      sale.discountAmount > 0 ? `Discount: -${formatMoney(sale.discountAmount, cur)}` : '',
      sale.taxAmount > 0 ? `Tax (${sale.taxPercent}%): ${formatMoney(sale.taxAmount, cur)}` : '',
      `*Grand Total: ${formatMoney(sale.grandTotal, cur)}*`,
      `Paid (${sale.paymentMethod}): ${formatMoney(sale.paidAmount, cur)}`,
      sale.dueAmount > 0 ? `Due: ${formatMoney(sale.dueAmount, cur)}` : '',
      sale.changeAmount > 0 ? `Change: ${formatMoney(sale.changeAmount, cur)}` : '',
      settings.receiptFooter ? `\n${settings.receiptFooter}` : '',
    ].filter(Boolean);

    const encoded = encodeURIComponent(lines.join('\n'));
    const cleanPhone = sale.customerPhone.replace(/[^\d]/g, '');
    const url = cleanPhone
      ? `https://wa.me/${cleanPhone}?text=${encoded}`
      : `https://wa.me/?text=${encoded}`;
    window.open(url, '_blank', 'noopener,noreferrer');
  };

  const paperContent = (
    <div
      className={`receipt-paper-${format} bg-white text-black font-mono ${
        format === 'A4'
          ? 'p-8 border border-slate-200 max-w-2xl mx-auto'
          : format === '58mm'
            ? 'p-3 border border-slate-200 max-w-[230px] mx-auto text-[11px]'
            : 'p-4 border border-slate-200 max-w-[320px] mx-auto text-xs'
      }`}
    >
      <div className="text-center border-b border-dashed border-slate-400 pb-3">
        <h3 className={`font-bold ${format === 'A4' ? 'text-xl' : 'text-sm'}`}>
          {settings.shopName}
        </h3>
        {settings.address && <p className="mt-0.5 text-[11px]">{settings.address}</p>}
        {settings.phone && <p className="text-[11px]">Tel: {settings.phone}</p>}
        {sale.status === 'voided' && (
          <p className="mt-1 font-bold uppercase tracking-wider">[ VOIDED INVOICE ]</p>
        )}
      </div>

      <div className="py-2.5 border-b border-dashed border-slate-400 space-y-0.5 text-[11px]">
        <div className="flex justify-between gap-2">
          <span>Invoice:</span>
          <span className="font-semibold">{sale.invoiceNumber}</span>
        </div>
        <div className="flex justify-between gap-2">
          <span>Date:</span>
          <span>{dateText}</span>
        </div>
        <div className="flex justify-between gap-2">
          <span>Customer:</span>
          <span>{sale.customerName}</span>
        </div>
        {sale.customerPhone && (
          <div className="flex justify-between gap-2">
            <span>Phone:</span>
            <span>{sale.customerPhone}</span>
          </div>
        )}
      </div>

      <table className="w-full my-2.5 border-collapse text-[11px]">
        <thead>
          <tr className="border-b border-dashed border-slate-400 text-left">
            <th className="py-1 font-semibold">Item</th>
            <th className="py-1 text-right font-semibold">Qty</th>
            <th className="py-1 text-right font-semibold">Rate</th>
            <th className="py-1 text-right font-semibold">Total</th>
          </tr>
        </thead>
        <tbody>
          {sale.items.map((item, idx) => (
            <tr key={`${item.productId}-${idx}`} className="border-b border-dotted border-slate-300">
              <td className="py-1 pr-1">{item.name}</td>
              <td className="py-1 text-right tabular-nums">{item.qty}</td>
              <td className="py-1 text-right tabular-nums">{item.sellPrice.toFixed(2)}</td>
              <td className="py-1 text-right tabular-nums font-medium">{item.total.toFixed(2)}</td>
            </tr>
          ))}
        </tbody>
      </table>

      <div className="border-t border-dashed border-slate-400 pt-2 space-y-1 text-[11px]">
        <div className="flex justify-between">
          <span>Subtotal</span>
          <span className="tabular-nums">{formatMoney(sale.subtotal, cur)}</span>
        </div>
        {sale.discountAmount > 0 && (
          <div className="flex justify-between">
            <span>
              Discount {sale.discountType === 'percent' ? `(${sale.discountValue}%)` : ''}
            </span>
            <span className="tabular-nums">-{formatMoney(sale.discountAmount, cur)}</span>
          </div>
        )}
        {sale.taxAmount > 0 && (
          <div className="flex justify-between">
            <span>Tax ({sale.taxPercent}%)</span>
            <span className="tabular-nums">{formatMoney(sale.taxAmount, cur)}</span>
          </div>
        )}
        <div className="flex justify-between font-bold text-xs pt-1 border-t border-dashed border-slate-400">
          <span>GRAND TOTAL</span>
          <span className="tabular-nums">{formatMoney(sale.grandTotal, cur)}</span>
        </div>
        <div className="flex justify-between pt-0.5">
          <span>Paid ({sale.paymentMethod})</span>
          <span className="tabular-nums">{formatMoney(sale.paidAmount, cur)}</span>
        </div>
        {sale.dueAmount > 0 && (
          <div className="flex justify-between font-semibold">
            <span>Due Balance</span>
            <span className="tabular-nums">{formatMoney(sale.dueAmount, cur)}</span>
          </div>
        )}
        {sale.changeAmount > 0 && (
          <div className="flex justify-between">
            <span>Change Return</span>
            <span className="tabular-nums">{formatMoney(sale.changeAmount, cur)}</span>
          </div>
        )}
      </div>

      {sale.note && (
        <p className="mt-2 pt-2 border-t border-dashed border-slate-400 text-[10px]">
          Note: {sale.note}
        </p>
      )}

      {settings.receiptFooter && (
        <p className="mt-3 pt-2 border-t border-dashed border-slate-400 text-center text-[10px]">
          {settings.receiptFooter}
        </p>
      )}
    </div>
  );

  const printPortalTarget = document.getElementById('print-portal-root');

  return (
    <>
      {printPortalTarget && createPortal(paperContent, printPortalTarget)}

      <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/70 backdrop-blur-sm p-4 no-print">
        <div className="w-full max-w-2xl max-h-[90vh] flex flex-col rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-xl overflow-hidden">
          <div className="flex items-center justify-between px-5 py-4 border-b border-slate-200 dark:border-slate-800 shrink-0">
            <h3 className="text-base font-semibold text-slate-900 dark:text-slate-100">
              {sale.invoiceNumber}
            </h3>
            <div className="flex items-center gap-2">
              <div className="flex items-center gap-0.5 p-0.5 bg-slate-100 dark:bg-slate-800 rounded-lg">
                {(['58mm', '80mm', 'A4'] as PrintFormat[]).map((f) => (
                  <button
                    key={f}
                    type="button"
                    onClick={() => handleFormat(f)}
                    className={`px-2.5 py-1 text-xs font-medium rounded-md transition-colors whitespace-nowrap ${
                      format === f
                        ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 shadow-sm'
                        : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-100'
                    }`}
                  >
                    {f}
                  </button>
                ))}
              </div>
              <button
                type="button"
                onClick={onClose}
                className="h-8 w-8 rounded-lg inline-flex items-center justify-center text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors"
                aria-label="Close receipt"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
          </div>

          <div className="flex-1 overflow-y-auto thin-scroll p-6 bg-slate-100 dark:bg-slate-950">
            {paperContent}
          </div>

          <div className="flex flex-wrap items-center justify-end gap-2.5 px-5 py-4 border-t border-slate-200 dark:border-slate-800 shrink-0 bg-white dark:bg-slate-900">
            <button
              type="button"
              onClick={handleWhatsApp}
              className="inline-flex items-center gap-2 px-4 py-2 rounded-lg border border-slate-300 dark:border-slate-700 text-sm font-medium text-slate-800 dark:text-slate-100 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors whitespace-nowrap"
            >
              <MessageCircle className="h-4 w-4 text-emerald-600 dark:text-emerald-400" />
              {t('shareWhatsApp')}
            </button>
            <button
              type="button"
              onClick={handlePrint}
              className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-indigo-600 hover:bg-indigo-700 text-sm font-medium text-white transition-colors whitespace-nowrap"
            >
              <Printer className="h-4 w-4" />
              {t('printReceipt')}
            </button>
          </div>
        </div>
      </div>
    </>
  );
};
