import React, { useCallback, useEffect, useState } from 'react';
import type { User } from 'firebase/auth';
import {
  collection,
  doc,
  limit,
  onSnapshot,
  query,
  where,
} from 'firebase/firestore';
import {
  Languages,
  LayoutDashboard,
  Loader2,
  LogOut,
  Moon,
  Package,
  ReceiptText,
  Settings,
  ShoppingCart,
  Sun,
  Users,
  Wallet,
  WifiOff,
} from 'lucide-react';
import {
  db,
  googleSignIn,
  handleFirestoreError,
  initAuth,
  logout,
  OperationType,
  subscribeAccessToken,
  testConnection,
} from './lib/firebase';
import { DEFAULT_SETTINGS, saveShopSettings } from './lib/posService';
import { timestampToMillis } from './lib/format';
import { getT } from './lib/i18n';
import type {
  ConfirmDialogState,
  Customer,
  Expense,
  Language,
  NavTab,
  PrintFormat,
  Product,
  Sale,
  ShopSettings,
  ThemeMode,
  ToastKind,
  ToastMessage,
} from './types';
import { useOnlineStatus } from './hooks/usePWAInstall';
import { ErrorBoundary } from './components/ErrorBoundary';
import { SignedOutLanding } from './components/SignedOutLanding';
import { DashboardView } from './components/DashboardView';
import { PosView } from './components/PosView';
import { ProductsView } from './components/ProductsView';
import { CustomersView } from './components/CustomersView';
import { SalesHistoryView } from './components/SalesHistoryView';
import { ExpensesView } from './components/ExpensesView';
import { SettingsView } from './components/SettingsView';
import { ReceiptModal } from './components/ReceiptModal';
import { ConfirmModal } from './components/ConfirmModal';
import { ToastStack } from './components/ToastStack';
import { PWAInstallButton } from './components/PWAInstallButton';

const NAV_ITEMS: Array<{ id: NavTab; icon: React.ComponentType<{ className?: string }> }> = [
  { id: 'dashboard', icon: LayoutDashboard },
  { id: 'pos', icon: ShoppingCart },
  { id: 'products', icon: Package },
  { id: 'customers', icon: Users },
  { id: 'sales', icon: ReceiptText },
  { id: 'expenses', icon: Wallet },
  { id: 'settings', icon: Settings },
];

const MOBILE_NAV_IDS: NavTab[] = ['dashboard', 'pos', 'products', 'customers', 'sales'];

function AppContent() {
  const isOnline = useOnlineStatus();

  const [theme, setTheme] = useState<ThemeMode>(() => {
    try {
      const saved = localStorage.getItem('dokanflow_theme');
      if (saved === 'dark' || saved === 'light') return saved;
    } catch {
      // Ignore storage error
    }
    return 'light';
  });

  const [lang, setLang] = useState<Language>(() => {
    try {
      const saved = localStorage.getItem('dokanflow_lang');
      if (saved === 'bn' || saved === 'en') return saved;
    } catch {
      // Ignore storage error
    }
    return 'en';
  });

  const [isCheckingAuth, setIsCheckingAuth] = useState(true);
  const [needsAuth, setNeedsAuth] = useState(true);
  const [user, setUser] = useState<User | null>(null);
  const [driveToken, setDriveToken] = useState<string | null>(null);
  const [isLoggingIn, setIsLoggingIn] = useState(false);
  const [authNotice, setAuthNotice] = useState<string | null>(null);

  const [activeTab, setActiveTab] = useState<NavTab>('dashboard');
  const [loadingData, setLoadingData] = useState(false);

  const [products, setProducts] = useState<Product[]>([]);
  const [customers, setCustomers] = useState<Customer[]>([]);
  const [sales, setSales] = useState<Sale[]>([]);
  const [expenses, setExpenses] = useState<Expense[]>([]);
  const [settings, setSettings] = useState<ShopSettings>({
    ownerId: '',
    ...DEFAULT_SETTINGS,
  });
  const [hasSettingsDoc, setHasSettingsDoc] = useState(false);

  const [receiptSale, setReceiptSale] = useState<Sale | null>(null);
  const [confirmDialog, setConfirmDialog] = useState<ConfirmDialogState | null>(null);
  const [toasts, setToasts] = useState<ToastMessage[]>([]);

  const t = getT(lang);

  const addToast = useCallback((kind: ToastKind, text: string) => {
    const id = Date.now() + Math.floor(Math.random() * 1000);
    setToasts((prev) => [...prev.slice(-3), { id, kind, text }]);
    window.setTimeout(() => {
      setToasts((prev) => prev.filter((item) => item.id !== id));
    }, 3600);
  }, []);

  const dismissToast = useCallback((id: number) => {
    setToasts((prev) => prev.filter((item) => item.id !== id));
  }, []);

  // Sync theme class on <html>
  useEffect(() => {
    const root = document.documentElement;
    if (theme === 'dark') {
      root.classList.add('dark');
    } else {
      root.classList.remove('dark');
    }
    try {
      localStorage.setItem('dokanflow_theme', theme);
    } catch {
      // Ignore
    }
  }, [theme]);

  useEffect(() => {
    try {
      localStorage.setItem('dokanflow_lang', lang);
    } catch {
      // Ignore
    }
  }, [lang]);

  // Startup connection check
  useEffect(() => {
    void testConnection();
  }, []);

  // Subscribe to in-memory Drive OAuth token changes
  useEffect(() => {
    return subscribeAccessToken((nextToken) => {
      setDriveToken(nextToken);
    });
  }, []);

  // Auth listener
  useEffect(() => {
    const unsub = initAuth(
      (signedInUser, token) => {
        setUser(signedInUser);
        setDriveToken(token);
        setNeedsAuth(false);
        setIsCheckingAuth(false);
      },
      () => {
        setUser(null);
        setDriveToken(null);
        setNeedsAuth(true);
        setIsCheckingAuth(false);
        setProducts([]);
        setCustomers([]);
        setSales([]);
        setExpenses([]);
      },
    );
    return unsub;
  }, []);

  // Real-time multi-tenant Firestore listeners strictly scoped to users/{uid}
  const uid = user?.uid ?? null;
  useEffect(() => {
    if (!uid) return;
    setLoadingData(true);

    const settingsRef = doc(db, 'users', uid, 'settings', 'shop');
    const unsubSettings = onSnapshot(
      settingsRef,
      (snap) => {
        if (snap.exists()) {
          const data = snap.data() as ShopSettings;
          setSettings({ ...DEFAULT_SETTINGS, ...data, ownerId: uid });
          setHasSettingsDoc(true);
        } else {
          setSettings({ ownerId: uid, ...DEFAULT_SETTINGS, language: lang });
          setHasSettingsDoc(false);
        }
      },
      (error) => handleFirestoreError(error, OperationType.GET, `users/${uid}/settings/shop`),
    );

    const prodQ = query(
      collection(db, 'users', uid, 'products'),
      where('ownerId', '==', uid),
      limit(300),
    );
    const unsubProducts = onSnapshot(
      prodQ,
      (snap) => {
        const list = snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<Product, 'id'>) }));
        list.sort((a, b) => a.name.localeCompare(b.name));
        setProducts(list);
        setLoadingData(false);
      },
      (error) => handleFirestoreError(error, OperationType.LIST, `users/${uid}/products`),
    );

    const custQ = query(
      collection(db, 'users', uid, 'customers'),
      where('ownerId', '==', uid),
      limit(300),
    );
    const unsubCustomers = onSnapshot(
      custQ,
      (snap) => {
        const list = snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<Customer, 'id'>) }));
        list.sort((a, b) => a.name.localeCompare(b.name));
        setCustomers(list);
      },
      (error) => handleFirestoreError(error, OperationType.LIST, `users/${uid}/customers`),
    );

    const salesQ = query(
      collection(db, 'users', uid, 'sales'),
      where('ownerId', '==', uid),
      limit(250),
    );
    const unsubSales = onSnapshot(
      salesQ,
      (snap) => {
        const list = snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<Sale, 'id'>) }));
        list.sort((a, b) => timestampToMillis(b.createdAt) - timestampToMillis(a.createdAt));
        setSales(list);
      },
      (error) => handleFirestoreError(error, OperationType.LIST, `users/${uid}/sales`),
    );

    const expQ = query(
      collection(db, 'users', uid, 'expenses'),
      where('ownerId', '==', uid),
      limit(200),
    );
    const unsubExpenses = onSnapshot(
      expQ,
      (snap) => {
        const list = snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<Expense, 'id'>) }));
        list.sort((a, b) => b.dateKey.localeCompare(a.dateKey) || timestampToMillis(b.createdAt) - timestampToMillis(a.createdAt));
        setExpenses(list);
      },
      (error) => handleFirestoreError(error, OperationType.LIST, `users/${uid}/expenses`),
    );

    return () => {
      unsubSettings();
      unsubProducts();
      unsubCustomers();
      unsubSales();
      unsubExpenses();
    };
  }, [uid]);

  const handleLogin = async () => {
    setIsLoggingIn(true);
    setAuthNotice(null);
    try {
      const result = await googleSignIn();
      setUser(result.user);
      setDriveToken(result.accessToken);
      setNeedsAuth(false);
    } catch (err) {
      console.error('Sign in failed:', err);
      setAuthNotice('Sign-in was cancelled or blocked. Please allow pop-ups and try again.');
    } finally {
      setIsLoggingIn(false);
    }
  };

  const handleSignOut = async () => {
    await logout();
    addToast('info', 'Signed out.');
  };

  const handleToggleLang = () => {
    setLang((prev) => (prev === 'en' ? 'bn' : 'en'));
  };

  const handleToggleTheme = () => {
    setTheme((prev) => (prev === 'light' ? 'dark' : 'light'));
  };

  const handleFormatChange = async (format: PrintFormat) => {
    if (!uid) return;
    setSettings((s) => ({ ...s, printFormat: format }));
    try {
      await saveShopSettings(uid, { ...settings, printFormat: format }, !hasSettingsDoc);
    } catch {
      // Non-blocking preference save
    }
  };

  if (isCheckingAuth) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-slate-50 dark:bg-slate-950 text-slate-600 dark:text-slate-300">
        <div className="flex items-center gap-3 text-sm font-medium">
          <Loader2 className="h-5 w-5 animate-spin text-indigo-600 dark:text-indigo-400" />
          Loading DokanFlow POS…
        </div>
      </div>
    );
  }

  if (needsAuth || !user || !uid) {
    return (
      <SignedOutLanding
        lang={lang}
        theme={theme}
        onToggleLang={handleToggleLang}
        onToggleTheme={handleToggleTheme}
        onSignIn={handleLogin}
        isSigningIn={isLoggingIn}
        notice={authNotice}
      />
    );
  }

  const cur = settings.currencySymbol || '৳';

  return (
    <div
      className={`min-h-screen bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-slate-100 flex ${
        lang === 'bn' ? 'lang-bn' : ''
      }`}
    >
      {/* Desktop Left Sidebar */}
      <aside className="hidden lg:flex lg:flex-col lg:w-64 lg:fixed lg:inset-y-0 border-r border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 no-print">
        <div className="h-16 px-5 flex items-center gap-2.5 border-b border-slate-200 dark:border-slate-800 shrink-0">
          <div className="h-8 w-8 rounded-lg bg-indigo-600 flex items-center justify-center shrink-0">
            <svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="white" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
              <rect x="3" y="4" width="18" height="16" rx="3" />
              <line x1="7" y1="9" x2="13" y2="9" />
              <circle cx="16.5" cy="9" r="1" fill="white" />
              <line x1="7" y1="14" x2="11" y2="14" />
              <line x1="14" y1="14" x2="17" y2="14" />
            </svg>
          </div>
          <span className="text-base font-bold tracking-tight truncate">
            {settings.shopName || t('brand')}
          </span>
        </div>

        <nav className="flex-1 p-3 space-y-1 overflow-y-auto thin-scroll">
          {NAV_ITEMS.map(({ id, icon: Icon }) => {
            const active = activeTab === id;
            return (
              <button
                key={id}
                type="button"
                onClick={() => setActiveTab(id)}
                className={`w-full flex items-center gap-3 px-3.5 py-2.5 rounded-xl text-sm font-medium transition-colors whitespace-nowrap ${
                  active
                    ? 'bg-indigo-50 dark:bg-indigo-950/60 text-indigo-700 dark:text-indigo-300'
                    : 'text-slate-600 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800/70 hover:text-slate-900 dark:hover:text-slate-100'
                }`}
              >
                <Icon className="h-4 w-4 shrink-0" />
                {t(id)}
              </button>
            );
          })}
        </nav>

        <div className="p-3 border-t border-slate-200 dark:border-slate-800 space-y-2.5 shrink-0">
          <PWAInstallButton label={t('installApp')} />
          <div className="flex items-center gap-2.5 px-2 py-1.5">
            {user.photoURL ? (
              <img
                src={user.photoURL}
                alt={user.displayName || 'Account'}
                referrerPolicy="no-referrer"
                className="h-8 w-8 rounded-full object-cover shrink-0"
              />
            ) : (
              <div className="h-8 w-8 rounded-full bg-indigo-100 dark:bg-indigo-950 text-indigo-700 dark:text-indigo-300 flex items-center justify-center text-xs font-bold shrink-0">
                {(user.displayName || user.email || 'U').slice(0, 1).toUpperCase()}
              </div>
            )}
            <div className="min-w-0 flex-1">
              <p className="text-xs font-semibold text-slate-900 dark:text-slate-100 truncate">
                {user.displayName || 'Shop Owner'}
              </p>
              <p className="text-[11px] text-slate-500 dark:text-slate-400 truncate">
                {user.email}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={handleSignOut}
            className="w-full inline-flex items-center justify-center gap-2 px-3 py-2 rounded-lg text-xs font-medium text-slate-600 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800 hover:text-red-600 dark:hover:text-red-400 transition-colors"
          >
            <LogOut className="h-3.5 w-3.5" />
            {t('signOut')}
          </button>
        </div>
      </aside>

      {/* Main Content Shell */}
      <div className="flex-1 lg:pl-64 flex flex-col min-w-0">
        {/* Top Bar */}
        <header className="sticky top-0 z-20 h-14 px-4 sm:px-6 border-b border-slate-200 dark:border-slate-800 bg-white/95 dark:bg-slate-900/95 backdrop-blur flex items-center justify-between gap-4 no-print">
          <div className="flex items-center gap-2 min-w-0">
            <span className="lg:hidden text-sm font-bold tracking-tight truncate">
              {settings.shopName || t('brand')}
            </span>
            <span className="hidden lg:inline text-sm font-semibold text-slate-900 dark:text-slate-100 whitespace-nowrap">
              {t(activeTab)}
            </span>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={handleToggleLang}
              className="inline-flex items-center gap-1.5 h-8 px-2.5 rounded-lg border border-slate-200 dark:border-slate-700 text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors whitespace-nowrap"
            >
              <Languages className="h-3.5 w-3.5" />
              {lang === 'en' ? 'বাংলা' : 'EN'}
            </button>
            <button
              type="button"
              onClick={handleToggleTheme}
              aria-label="Toggle theme"
              className="h-8 w-8 rounded-lg border border-slate-200 dark:border-slate-700 inline-flex items-center justify-center text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors"
            >
              {theme === 'dark' ? <Sun className="h-3.5 w-3.5" /> : <Moon className="h-3.5 w-3.5" />}
            </button>
            <button
              type="button"
              onClick={() => setActiveTab('settings')}
              className="lg:hidden h-8 w-8 rounded-lg border border-slate-200 dark:border-slate-700 inline-flex items-center justify-center text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors"
              aria-label="Settings"
            >
              <Settings className="h-3.5 w-3.5" />
            </button>
          </div>
        </header>

        {/* Offline Connectivity Notice */}
        {!isOnline && (
          <div className="px-4 sm:px-6 py-2 bg-amber-50 dark:bg-amber-950/60 border-b border-amber-200 dark:border-amber-900 text-xs font-medium text-amber-800 dark:text-amber-200 flex items-center gap-2 no-print">
            <WifiOff className="h-3.5 w-3.5 shrink-0" />
            <span>{t('offlineBanner')}</span>
          </div>
        )}

        {/* Active View */}
        <main className="flex-1 p-4 sm:p-6 pb-24 lg:pb-8 max-w-[1440px] w-full mx-auto">
          {loadingData && products.length === 0 ? (
            <div className="py-16 flex items-center justify-center gap-2 text-sm text-slate-500">
              <Loader2 className="h-4 w-4 animate-spin text-indigo-600" />
              Loading your shop data…
            </div>
          ) : activeTab === 'dashboard' ? (
            <DashboardView
              products={products}
              sales={sales}
              customers={customers}
              expenses={expenses}
              currency={cur}
              lang={lang}
              theme={theme}
              onNavigate={setActiveTab}
              onSelectSale={setReceiptSale}
            />
          ) : activeTab === 'pos' ? (
            <PosView
              uid={uid}
              products={products}
              customers={customers}
              settings={settings}
              lang={lang}
              onSaleCompleted={(sale) => setReceiptSale(sale)}
              onToast={addToast}
              onGoToProducts={() => setActiveTab('products')}
            />
          ) : activeTab === 'products' ? (
            <ProductsView
              uid={uid}
              products={products}
              settings={settings}
              hasSettingsDoc={hasSettingsDoc}
              lang={lang}
              onToast={addToast}
              onConfirm={setConfirmDialog}
            />
          ) : activeTab === 'customers' ? (
            <CustomersView
              uid={uid}
              customers={customers}
              sales={sales}
              settings={settings}
              lang={lang}
              onToast={addToast}
              onConfirm={setConfirmDialog}
              onSelectSale={setReceiptSale}
            />
          ) : activeTab === 'sales' ? (
            <SalesHistoryView
              uid={uid}
              sales={sales}
              products={products}
              customers={customers}
              settings={settings}
              lang={lang}
              onSelectSale={setReceiptSale}
              onToast={addToast}
              onConfirm={setConfirmDialog}
            />
          ) : activeTab === 'expenses' ? (
            <ExpensesView
              uid={uid}
              expenses={expenses}
              settings={settings}
              lang={lang}
              onToast={addToast}
              onConfirm={setConfirmDialog}
            />
          ) : (
            <SettingsView
              uid={uid}
              driveToken={driveToken}
              settings={settings}
              hasSettingsDoc={hasSettingsDoc}
              products={products}
              customers={customers}
              sales={sales}
              expenses={expenses}
              lang={lang}
              onDriveTokenLost={() => setDriveToken(null)}
              onToast={addToast}
              onConfirm={setConfirmDialog}
            />
          )}
        </main>
      </div>

      {/* Mobile Bottom Navigation Bar */}
      <nav className="lg:hidden fixed bottom-0 inset-x-0 z-20 border-t border-slate-200 dark:border-slate-800 bg-white/95 dark:bg-slate-900/95 backdrop-blur grid grid-cols-5 pb-safe no-print">
        {MOBILE_NAV_IDS.map((id) => {
          const item = NAV_ITEMS.find((n) => n.id === id)!;
          const Icon = item.icon;
          const active = activeTab === id;
          return (
            <button
              key={id}
              type="button"
              onClick={() => setActiveTab(id)}
              className={`flex flex-col items-center justify-center gap-0.5 py-2 min-h-[54px] text-[10px] font-medium transition-colors ${
                active
                  ? 'text-indigo-600 dark:text-indigo-400'
                  : 'text-slate-500 dark:text-slate-400'
              }`}
            >
              <Icon className="h-4 w-4" />
              <span className="truncate max-w-[68px]">{t(id)}</span>
            </button>
          );
        })}
      </nav>

      {/* Modals & Toasts */}
      <ReceiptModal
        sale={receiptSale}
        settings={settings}
        lang={lang}
        onClose={() => setReceiptSale(null)}
        onChangeFormat={handleFormatChange}
      />

      <ConfirmModal
        dialog={confirmDialog}
        onClose={() => setConfirmDialog(null)}
        cancelLabel={t('cancel')}
      />

      <ToastStack toasts={toasts} onDismiss={dismissToast} />
    </div>
  );
}

export default function App() {
  return (
    <ErrorBoundary>
      <AppContent />
    </ErrorBoundary>
  );
}
