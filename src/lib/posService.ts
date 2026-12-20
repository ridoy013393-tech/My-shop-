import {
  collection,
  deleteDoc,
  doc,
  getDocs,
  limit,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
  writeBatch,
} from 'firebase/firestore';
import type {
  BackupPayload,
  CartItem,
  Customer,
  DiscountType,
  DuePayment,
  DuePaymentMethod,
  Expense,
  PaymentMethod,
  Product,
  Sale,
  SaleItem,
  ShopSettings,
} from '../types';
import { db, handleFirestoreError, OperationType } from './firebase';
import { generateBarcode, generateInvoiceNumber, getDateKey, safeId, timestampToMillis } from './format';

export const DEFAULT_SETTINGS: Omit<ShopSettings, 'ownerId' | 'updatedAt'> = {
  shopName: 'My Retail Shop',
  address: 'Dhaka, Bangladesh',
  phone: '',
  receiptFooter: 'Thank you for shopping with us!',
  currencySymbol: '৳',
  defaultTaxPercent: 0,
  printFormat: '80mm',
  language: 'en',
  demoSeeded: false,
};

function clampStr(val: string, max: number): string {
  return String(val ?? '').trim().slice(0, max);
}

function clampNum(val: number, min = 0, max = 1_000_000_000): number {
  const n = Number(val);
  if (!Number.isFinite(n)) return min;
  return Math.max(min, Math.min(max, n));
}

function round2(n: number): number {
  return Math.round(n * 100) / 100;
}

// ---------- Settings ----------
export async function saveShopSettings(
  uid: string,
  settings: Omit<ShopSettings, 'ownerId' | 'updatedAt'>,
  isNew: boolean,
): Promise<void> {
  const path = `users/${uid}/settings/shop`;
  try {
    const payload = {
      ownerId: uid,
      shopName: clampStr(settings.shopName, 120) || 'My Retail Shop',
      address: clampStr(settings.address, 240),
      phone: clampStr(settings.phone, 32),
      receiptFooter: clampStr(settings.receiptFooter, 240),
      currencySymbol: clampStr(settings.currencySymbol, 8) || '৳',
      defaultTaxPercent: clampNum(settings.defaultTaxPercent, 0, 100),
      printFormat: settings.printFormat,
      language: settings.language,
      demoSeeded: Boolean(settings.demoSeeded),
      updatedAt: serverTimestamp(),
    };
    const ref = doc(db, 'users', uid, 'settings', 'shop');
    if (isNew) {
      await setDoc(ref, payload);
    } else {
      await updateDoc(ref, {
        shopName: payload.shopName,
        address: payload.address,
        phone: payload.phone,
        receiptFooter: payload.receiptFooter,
        currencySymbol: payload.currencySymbol,
        defaultTaxPercent: payload.defaultTaxPercent,
        printFormat: payload.printFormat,
        language: payload.language,
        demoSeeded: payload.demoSeeded,
        updatedAt: serverTimestamp(),
      });
    }
  } catch (err) {
    handleFirestoreError(err, isNew ? OperationType.CREATE : OperationType.UPDATE, path);
  }
}

// ---------- Products ----------
export interface ProductInput {
  name: string;
  category: string;
  barcode: string;
  buyPrice: number;
  sellPrice: number;
  stock: number;
  lowStockThreshold: number;
  emoji: string;
  unit: string;
}

export async function createProduct(uid: string, input: ProductInput): Promise<string> {
  const id = safeId('prod');
  const path = `users/${uid}/products/${id}`;
  try {
    await setDoc(doc(db, 'users', uid, 'products', id), {
      ownerId: uid,
      name: clampStr(input.name, 120),
      category: clampStr(input.category, 60) || 'General',
      barcode: clampStr(input.barcode, 64),
      buyPrice: round2(clampNum(input.buyPrice)),
      sellPrice: round2(clampNum(input.sellPrice)),
      stock: round2(clampNum(input.stock)),
      lowStockThreshold: round2(clampNum(input.lowStockThreshold)),
      emoji: clampStr(input.emoji, 16) || '📦',
      unit: clampStr(input.unit, 24) || 'pcs',
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    return id;
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, path);
  }
}

export async function updateProduct(uid: string, productId: string, input: ProductInput): Promise<void> {
  const path = `users/${uid}/products/${productId}`;
  try {
    await updateDoc(doc(db, 'users', uid, 'products', productId), {
      name: clampStr(input.name, 120),
      category: clampStr(input.category, 60) || 'General',
      barcode: clampStr(input.barcode, 64),
      buyPrice: round2(clampNum(input.buyPrice)),
      sellPrice: round2(clampNum(input.sellPrice)),
      stock: round2(clampNum(input.stock)),
      lowStockThreshold: round2(clampNum(input.lowStockThreshold)),
      emoji: clampStr(input.emoji, 16) || '📦',
      unit: clampStr(input.unit, 24) || 'pcs',
      updatedAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, path);
  }
}

export async function deleteProduct(uid: string, productId: string): Promise<void> {
  const path = `users/${uid}/products/${productId}`;
  try {
    await deleteDoc(doc(db, 'users', uid, 'products', productId));
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, path);
  }
}

// Explicit user-triggered sample seeding (<= 10 docs, guarded by settings.demoSeeded)
export async function loadSampleProducts(
  uid: string,
  currentSettings: ShopSettings,
  hasSettingsDoc: boolean,
): Promise<number> {
  if (currentSettings.demoSeeded) return 0;
  const path = `users/${uid}/products`;
  const samples: ProductInput[] = [
    { name: 'Miniket Rice 5kg', category: 'Grocery', barcode: generateBarcode(), buyPrice: 340, sellPrice: 385, stock: 24, lowStockThreshold: 5, emoji: '🍚', unit: 'bag' },
    { name: 'Soybean Oil 1L', category: 'Grocery', barcode: generateBarcode(), buyPrice: 162, sellPrice: 178, stock: 18, lowStockThreshold: 6, emoji: '🫙', unit: 'bottle' },
    { name: 'Ispahani Tea 400g', category: 'Beverages', barcode: generateBarcode(), buyPrice: 195, sellPrice: 230, stock: 4, lowStockThreshold: 6, emoji: '🍵', unit: 'pack' },
    { name: 'Fresh Milk 1L', category: 'Dairy', barcode: generateBarcode(), buyPrice: 82, sellPrice: 95, stock: 14, lowStockThreshold: 5, emoji: '🥛', unit: 'pack' },
    { name: 'White Sugar 1kg', category: 'Grocery', barcode: generateBarcode(), buyPrice: 120, sellPrice: 135, stock: 3, lowStockThreshold: 5, emoji: '🧂', unit: 'kg' },
    { name: 'Biscuit Family Pack', category: 'Snacks', barcode: generateBarcode(), buyPrice: 45, sellPrice: 60, stock: 32, lowStockThreshold: 8, emoji: '🍪', unit: 'pack' },
    { name: 'Mineral Water 500ml', category: 'Beverages', barcode: generateBarcode(), buyPrice: 14, sellPrice: 20, stock: 48, lowStockThreshold: 12, emoji: '💧', unit: 'btl' },
    { name: 'Dishwashing Bar', category: 'Household', barcode: generateBarcode(), buyPrice: 32, sellPrice: 42, stock: 2, lowStockThreshold: 5, emoji: '🧼', unit: 'pcs' },
  ];

  try {
    const batch = writeBatch(db);
    for (const item of samples) {
      const id = safeId('prod');
      batch.set(doc(db, 'users', uid, 'products', id), {
        ownerId: uid,
        ...item,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }
    const settingsRef = doc(db, 'users', uid, 'settings', 'shop');
    if (hasSettingsDoc) {
      batch.update(settingsRef, {
        demoSeeded: true,
        updatedAt: serverTimestamp(),
      });
    } else {
      batch.set(settingsRef, {
        ...DEFAULT_SETTINGS,
        ...currentSettings,
        ownerId: uid,
        demoSeeded: true,
        updatedAt: serverTimestamp(),
      });
    }
    await batch.commit();
    return samples.length;
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, path);
  }
}

// ---------- Customers & Due Khata ----------
export interface CustomerInput {
  name: string;
  phone: string;
  address: string;
}

export async function createCustomer(uid: string, input: CustomerInput): Promise<string> {
  const id = safeId('cust');
  const path = `users/${uid}/customers/${id}`;
  try {
    await setDoc(doc(db, 'users', uid, 'customers', id), {
      ownerId: uid,
      name: clampStr(input.name, 100),
      phone: clampStr(input.phone, 32),
      address: clampStr(input.address, 240),
      totalDue: 0,
      totalPurchased: 0,
      purchaseCount: 0,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    return id;
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, path);
  }
}

export async function updateCustomer(uid: string, customerId: string, input: CustomerInput): Promise<void> {
  const path = `users/${uid}/customers/${customerId}`;
  try {
    await updateDoc(doc(db, 'users', uid, 'customers', customerId), {
      name: clampStr(input.name, 100),
      phone: clampStr(input.phone, 32),
      address: clampStr(input.address, 240),
      updatedAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, path);
  }
}

export async function deleteCustomer(uid: string, customerId: string): Promise<void> {
  const path = `users/${uid}/customers/${customerId}`;
  try {
    await deleteDoc(doc(db, 'users', uid, 'customers', customerId));
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, path);
  }
}

export async function collectCustomerDue(
  uid: string,
  customer: Customer,
  amount: number,
  method: DuePaymentMethod,
  note: string,
): Promise<void> {
  const cleanAmount = round2(clampNum(amount, 0.01, customer.totalDue));
  const previousDue = round2(customer.totalDue);
  const newDue = round2(Math.max(0, previousDue - cleanAmount));
  const payId = safeId('pay');
  const path = `users/${uid}/customers/${customer.id}/payments/${payId}`;
  try {
    const batch = writeBatch(db);
    batch.update(doc(db, 'users', uid, 'customers', customer.id), {
      totalDue: newDue,
      updatedAt: serverTimestamp(),
    });
    batch.set(doc(db, 'users', uid, 'customers', customer.id, 'payments', payId), {
      ownerId: uid,
      customerId: customer.id,
      amount: cleanAmount,
      method,
      note: clampStr(note, 240),
      previousDue,
      newDue,
      createdAt: serverTimestamp(),
    });
    await batch.commit();
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, path);
  }
}

export async function fetchCustomerPayments(uid: string, customerId: string): Promise<DuePayment[]> {
  const path = `users/${uid}/customers/${customerId}/payments`;
  try {
    const q = query(
      collection(db, 'users', uid, 'customers', customerId, 'payments'),
      where('ownerId', '==', uid),
      limit(40),
    );
    const snap = await getDocs(q);
    const list = snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<DuePayment, 'id'>) }));
    list.sort((a, b) => timestampToMillis(b.createdAt) - timestampToMillis(a.createdAt));
    return list;
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, path);
  }
}

// ---------- Sales / Invoices ----------
export interface CompleteSaleParams {
  uid: string;
  cart: CartItem[];
  customer: Customer | null;
  discountType: DiscountType;
  discountValue: number;
  taxPercent: number;
  paymentMethod: PaymentMethod;
  paidAmount: number;
  note: string;
}

export async function completeSale(params: CompleteSaleParams): Promise<Sale> {
  const { uid, cart, customer, discountType, discountValue, taxPercent, paymentMethod, paidAmount, note } = params;
  const saleId = safeId('sale');
  const path = `users/${uid}/sales/${saleId}`;

  const items: SaleItem[] = cart.slice(0, 100).map((ci) => ({
    productId: ci.product.id,
    name: clampStr(ci.product.name, 120),
    qty: round2(clampNum(ci.qty, 0.01, 100000)),
    buyPrice: round2(clampNum(ci.product.buyPrice)),
    sellPrice: round2(clampNum(ci.product.sellPrice)),
    total: round2(ci.product.sellPrice * ci.qty),
    unit: clampStr(ci.product.unit || 'pcs', 24),
  }));

  const subtotal = round2(items.reduce((s, it) => s + it.total, 0));
  const totalCost = round2(items.reduce((s, it) => s + it.buyPrice * it.qty, 0));
  const safeDiscVal = round2(clampNum(discountValue));
  const rawDiscount = discountType === 'percent' ? (subtotal * Math.min(safeDiscVal, 100)) / 100 : safeDiscVal;
  const discountAmount = round2(Math.min(subtotal, Math.max(0, rawDiscount)));
  const taxable = Math.max(0, subtotal - discountAmount);
  const safeTaxPct = round2(clampNum(taxPercent, 0, 100));
  const taxAmount = round2((taxable * safeTaxPct) / 100);
  const grandTotal = round2(taxable + taxAmount);
  const profit = round2(taxable - totalCost);

  const safePaid =
    paymentMethod === 'Due'
      ? round2(Math.min(grandTotal, clampNum(paidAmount)))
      : round2(clampNum(paidAmount));
  const dueAmount = round2(Math.max(0, grandTotal - safePaid));
  const changeAmount = round2(Math.max(0, safePaid - grandTotal));

  const invoiceNumber = generateInvoiceNumber();
  const dateKey = getDateKey();

  const saleRecord: Omit<Sale, 'id' | 'createdAt' | 'updatedAt'> = {
    ownerId: uid,
    invoiceNumber,
    customerId: customer?.id ?? '',
    customerName: clampStr(customer?.name || 'Walk-in Customer', 100),
    customerPhone: clampStr(customer?.phone || '', 32),
    items,
    subtotal,
    discountType,
    discountValue: safeDiscVal,
    discountAmount,
    taxPercent: safeTaxPct,
    taxAmount,
    grandTotal,
    totalCost,
    profit,
    paymentMethod,
    paidAmount: safePaid,
    dueAmount,
    changeAmount,
    note: clampStr(note, 240),
    status: 'completed',
    dateKey,
  };

  try {
    const batch = writeBatch(db);
    batch.set(doc(db, 'users', uid, 'sales', saleId), {
      ...saleRecord,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });

    // Deduct stock for each sold item
    for (const ci of cart.slice(0, 100)) {
      const nextStock = round2(Math.max(0, ci.product.stock - ci.qty));
      batch.update(doc(db, 'users', uid, 'products', ci.product.id), {
        stock: nextStock,
        updatedAt: serverTimestamp(),
      });
    }

    // Update customer purchase metrics and due balance
    if (customer) {
      batch.update(doc(db, 'users', uid, 'customers', customer.id), {
        totalDue: round2(customer.totalDue + dueAmount),
        totalPurchased: round2(customer.totalPurchased + grandTotal),
        purchaseCount: customer.purchaseCount + 1,
        updatedAt: serverTimestamp(),
      });
    }

    await batch.commit();
    return {
      id: saleId,
      ...saleRecord,
      createdAt: Date.now(),
      updatedAt: Date.now(),
    };
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, path);
  }
}

export async function voidSale(
  uid: string,
  sale: Sale,
  products: Product[],
  customers: Customer[],
): Promise<void> {
  if (sale.status === 'voided') return;
  const path = `users/${uid}/sales/${sale.id}`;
  try {
    const batch = writeBatch(db);
    batch.update(doc(db, 'users', uid, 'sales', sale.id), {
      status: 'voided',
      updatedAt: serverTimestamp(),
    });

    // Restore product stock if product still exists
    const prodMap = new Map(products.map((p) => [p.id, p]));
    for (const item of sale.items) {
      const prod = prodMap.get(item.productId);
      if (prod) {
        batch.update(doc(db, 'users', uid, 'products', prod.id), {
          stock: round2(prod.stock + item.qty),
          updatedAt: serverTimestamp(),
        });
      }
    }

    // Reverse customer totals if customer still exists
    if (sale.customerId) {
      const cust = customers.find((c) => c.id === sale.customerId);
      if (cust) {
        batch.update(doc(db, 'users', uid, 'customers', cust.id), {
          totalDue: round2(Math.max(0, cust.totalDue - sale.dueAmount)),
          totalPurchased: round2(Math.max(0, cust.totalPurchased - sale.grandTotal)),
          purchaseCount: Math.max(0, cust.purchaseCount - 1),
          updatedAt: serverTimestamp(),
        });
      }
    }

    await batch.commit();
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, path);
  }
}

// ---------- Expenses ----------
export interface ExpenseInput {
  title: string;
  category: string;
  amount: number;
  dateKey: string;
  note: string;
}

export async function createExpense(uid: string, input: ExpenseInput): Promise<string> {
  const id = safeId('exp');
  const path = `users/${uid}/expenses/${id}`;
  try {
    await setDoc(doc(db, 'users', uid, 'expenses', id), {
      ownerId: uid,
      title: clampStr(input.title, 120),
      category: clampStr(input.category, 60) || 'Other',
      amount: round2(clampNum(input.amount, 0.01)),
      dateKey: input.dateKey || getDateKey(),
      note: clampStr(input.note, 300),
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    return id;
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, path);
  }
}

export async function updateExpense(uid: string, expenseId: string, input: ExpenseInput): Promise<void> {
  const path = `users/${uid}/expenses/${expenseId}`;
  try {
    await updateDoc(doc(db, 'users', uid, 'expenses', expenseId), {
      title: clampStr(input.title, 120),
      category: clampStr(input.category, 60) || 'Other',
      amount: round2(clampNum(input.amount, 0.01)),
      dateKey: input.dateKey || getDateKey(),
      note: clampStr(input.note, 300),
      updatedAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, path);
  }
}

export async function deleteExpense(uid: string, expenseId: string): Promise<void> {
  const path = `users/${uid}/expenses/${expenseId}`;
  try {
    await deleteDoc(doc(db, 'users', uid, 'expenses', expenseId));
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, path);
  }
}

// ---------- Restore Backup (JSON or Google Drive) ----------
export async function restoreBackupToFirestore(
  uid: string,
  payload: BackupPayload,
  hasSettingsDoc: boolean,
): Promise<{ products: number; customers: number; expenses: number }> {
  const path = `users/${uid}`;
  try {
    const ops: Array<(batch: ReturnType<typeof writeBatch>) => void> = [];

    for (const p of (payload.products || []).slice(0, 200)) {
      const id = (p.id && /^[a-zA-Z0-9_\-]+$/.test(p.id) ? p.id : safeId('prod')).slice(0, 120);
      ops.push((batch) =>
        batch.set(doc(db, 'users', uid, 'products', id), {
          ownerId: uid,
          name: clampStr(p.name, 120) || 'Unnamed Product',
          category: clampStr(p.category, 60) || 'General',
          barcode: clampStr(p.barcode || '', 64),
          buyPrice: round2(clampNum(p.buyPrice)),
          sellPrice: round2(clampNum(p.sellPrice)),
          stock: round2(clampNum(p.stock)),
          lowStockThreshold: round2(clampNum(p.lowStockThreshold ?? 5)),
          emoji: clampStr(p.emoji || '📦', 16),
          unit: clampStr(p.unit || 'pcs', 24),
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        }),
      );
    }

    for (const c of (payload.customers || []).slice(0, 200)) {
      const id = (c.id && /^[a-zA-Z0-9_\-]+$/.test(c.id) ? c.id : safeId('cust')).slice(0, 120);
      ops.push((batch) =>
        batch.set(doc(db, 'users', uid, 'customers', id), {
          ownerId: uid,
          name: clampStr(c.name, 100) || 'Customer',
          phone: clampStr(c.phone || '', 32),
          address: clampStr(c.address || '', 240),
          totalDue: round2(clampNum(c.totalDue)),
          totalPurchased: round2(clampNum(c.totalPurchased)),
          purchaseCount: Math.round(clampNum(c.purchaseCount)),
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        }),
      );
    }

    for (const e of (payload.expenses || []).slice(0, 200)) {
      const id = (e.id && /^[a-zA-Z0-9_\-]+$/.test(e.id) ? e.id : safeId('exp')).slice(0, 120);
      const validDate = /^\d{4}-\d{2}-\d{2}$/.test(e.dateKey) ? e.dateKey : getDateKey();
      ops.push((batch) =>
        batch.set(doc(db, 'users', uid, 'expenses', id), {
          ownerId: uid,
          title: clampStr(e.title, 120) || 'Expense',
          category: clampStr(e.category, 60) || 'Other',
          amount: round2(clampNum(e.amount, 0.01)),
          dateKey: validDate,
          note: clampStr(e.note || '', 300),
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        }),
      );
    }

    // Commit in chunks of 400 (Firestore batch limit is 500)
    for (let i = 0; i < ops.length; i += 400) {
      const batch = writeBatch(db);
      for (const op of ops.slice(i, i + 400)) {
        op(batch);
      }
      await batch.commit();
    }

    if (payload.settings) {
      await saveShopSettings(
        uid,
        {
          ...DEFAULT_SETTINGS,
          ...payload.settings,
          demoSeeded: Boolean(payload.settings.demoSeeded),
        },
        !hasSettingsDoc,
      );
    }

    return {
      products: Math.min(payload.products?.length || 0, 200),
      customers: Math.min(payload.customers?.length || 0, 200),
      expenses: Math.min(payload.expenses?.length || 0, 200),
    };
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, path);
  }
}
