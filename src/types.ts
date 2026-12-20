export type Language = 'en' | 'bn';
export type ThemeMode = 'light' | 'dark';
export type PrintFormat = '58mm' | '80mm' | 'A4';
export type PaymentMethod = 'Cash' | 'bKash/Nagad' | 'Card' | 'Due';
export type DuePaymentMethod = 'Cash' | 'bKash/Nagad' | 'Card';
export type DiscountType = 'flat' | 'percent';
export type NavTab = 'dashboard' | 'pos' | 'products' | 'customers' | 'sales' | 'expenses' | 'settings';

export interface Product {
  id: string;
  ownerId: string;
  name: string;
  category: string;
  barcode: string;
  buyPrice: number;
  sellPrice: number;
  stock: number;
  lowStockThreshold: number;
  emoji: string;
  unit: string;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface Customer {
  id: string;
  ownerId: string;
  name: string;
  phone: string;
  address: string;
  totalDue: number;
  totalPurchased: number;
  purchaseCount: number;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface DuePayment {
  id: string;
  ownerId: string;
  customerId: string;
  amount: number;
  method: DuePaymentMethod;
  note: string;
  previousDue: number;
  newDue: number;
  createdAt?: unknown;
}

export interface SaleItem {
  productId: string;
  name: string;
  qty: number;
  buyPrice: number;
  sellPrice: number;
  total: number;
  unit: string;
}

export interface Sale {
  id: string;
  ownerId: string;
  invoiceNumber: string;
  customerId: string;
  customerName: string;
  customerPhone: string;
  items: SaleItem[];
  subtotal: number;
  discountType: DiscountType;
  discountValue: number;
  discountAmount: number;
  taxPercent: number;
  taxAmount: number;
  grandTotal: number;
  totalCost: number;
  profit: number;
  paymentMethod: PaymentMethod;
  paidAmount: number;
  dueAmount: number;
  changeAmount: number;
  note: string;
  status: 'completed' | 'voided';
  dateKey: string;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface Expense {
  id: string;
  ownerId: string;
  title: string;
  category: string;
  amount: number;
  dateKey: string;
  note: string;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface ShopSettings {
  ownerId: string;
  shopName: string;
  address: string;
  phone: string;
  receiptFooter: string;
  currencySymbol: string;
  defaultTaxPercent: number;
  printFormat: PrintFormat;
  language: Language;
  demoSeeded: boolean;
  updatedAt?: unknown;
}

export interface CartItem {
  product: Product;
  qty: number;
}

export interface DriveBackupFile {
  id: string;
  name: string;
  mimeType: string;
  size?: string;
  modifiedTime?: string;
  webViewLink?: string;
}

export interface BackupPayload {
  app: 'DokanFlow POS';
  version: 1;
  exportedAt: string;
  settings: Omit<ShopSettings, 'updatedAt' | 'ownerId'>;
  products: Array<Omit<Product, 'createdAt' | 'updatedAt' | 'ownerId'>>;
  customers: Array<Omit<Customer, 'createdAt' | 'updatedAt' | 'ownerId'>>;
  sales: Array<Omit<Sale, 'createdAt' | 'updatedAt' | 'ownerId'>>;
  expenses: Array<Omit<Expense, 'createdAt' | 'updatedAt' | 'ownerId'>>;
}

export type ToastKind = 'success' | 'error' | 'info';

export interface ToastMessage {
  id: number;
  kind: ToastKind;
  text: string;
}

export interface ConfirmDialogState {
  title: string;
  description: string;
  confirmLabel: string;
  destructive?: boolean;
  onConfirm: () => Promise<void> | void;
}
