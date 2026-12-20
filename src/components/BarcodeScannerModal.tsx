import React, { useEffect, useRef, useState } from 'react';
import { Html5Qrcode } from 'html5-qrcode';
import { Camera, X } from 'lucide-react';

interface BarcodeScannerModalProps {
  open: boolean;
  onClose: () => void;
  onDetected: (code: string) => void;
  title?: string;
}

export const BarcodeScannerModal: React.FC<BarcodeScannerModalProps> = ({
  open,
  onClose,
  onDetected,
  title = 'Scan Barcode',
}) => {
  const scannerRef = useRef<Html5Qrcode | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [active, setActive] = useState(false);

  useEffect(() => {
    if (!open) return;

    const elementId = 'dokanflow-qr-reader';
    let cancelled = false;
    setError(null);
    setActive(false);

    const startScanner = async () => {
      try {
        const scanner = new Html5Qrcode(elementId);
        scannerRef.current = scanner;
        await scanner.start(
          { facingMode: 'environment' },
          { fps: 10, qrbox: { width: 240, height: 150 } },
          (decodedText) => {
            if (cancelled) return;
            const code = decodedText.trim();
            if (code) {
              onDetected(code);
              onClose();
            }
          },
          () => {
            // Frame without barcode — ignore
          },
        );
        if (!cancelled) setActive(true);
      } catch (err) {
        if (!cancelled) {
          setError(
            err instanceof Error
              ? err.message
              : 'Camera access was denied or unavailable on this device.',
          );
        }
      }
    };

    const timer = window.setTimeout(startScanner, 120);

    return () => {
      cancelled = true;
      window.clearTimeout(timer);
      const scanner = scannerRef.current;
      scannerRef.current = null;
      if (scanner) {
        scanner
          .stop()
          .then(() => scanner.clear())
          .catch(() => {
            try {
              scanner.clear();
            } catch {
              // Ignore cleanup errors
            }
          });
      }
    };
  }, [open, onClose, onDetected]);

  if (!open) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/70 backdrop-blur-sm p-4">
      <div className="w-full max-w-md rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 overflow-hidden shadow-xl">
        <div className="flex items-center justify-between px-5 py-4 border-b border-slate-200 dark:border-slate-800">
          <div className="flex items-center gap-2 font-semibold text-slate-900 dark:text-slate-100">
            <Camera className="h-4 w-4 text-indigo-600 dark:text-indigo-400" />
            <span>{title}</span>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="h-8 w-8 rounded-lg inline-flex items-center justify-center text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors"
            aria-label="Close scanner"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="p-5">
          <div className="relative rounded-xl overflow-hidden bg-slate-900 min-h-[240px] flex items-center justify-center">
            <div id="dokanflow-qr-reader" className="w-full" />
            {!active && !error && (
              <p className="absolute text-xs text-slate-300">Starting camera…</p>
            )}
          </div>

          {error && (
            <p className="mt-3 text-sm text-red-600 dark:text-red-400">{error}</p>
          )}

          <p className="mt-3 text-xs text-slate-500 dark:text-slate-400">
            Point your camera at an EAN-13, Code-128, or QR barcode. USB scanners also work directly inside the search box.
          </p>
        </div>
      </div>
    </div>
  );
};
