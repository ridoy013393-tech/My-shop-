import React from 'react';
import { HardDrive, Languages, Moon, Printer, ShieldCheck, Sun } from 'lucide-react';
import type { Language, ThemeMode } from '../types';
import { getT } from '../lib/i18n';
import { GoogleSignInButton } from './GoogleSignInButton';

interface SignedOutLandingProps {
  lang: Language;
  theme: ThemeMode;
  onToggleLang: () => void;
  onToggleTheme: () => void;
  onSignIn: () => void;
  isSigningIn: boolean;
  notice: string | null;
}

export const SignedOutLanding: React.FC<SignedOutLandingProps> = ({
  lang,
  theme,
  onToggleLang,
  onToggleTheme,
  onSignIn,
  isSigningIn,
  notice,
}) => {
  const t = getT(lang);

  return (
    <div className={`min-h-screen bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-slate-100 flex flex-col ${lang === 'bn' ? 'lang-bn' : ''}`}>
      {/* Minimal clean header */}
      <header className="w-full max-w-6xl mx-auto px-6 py-5 flex items-center justify-between gap-4">
        <div className="flex items-center gap-2.5 whitespace-nowrap shrink-0">
          <div className="h-9 w-9 rounded-xl bg-indigo-600 flex items-center justify-center shadow-sm">
            <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="white" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
              <rect x="3" y="4" width="18" height="16" rx="3" />
              <line x1="7" y1="9" x2="13" y2="9" />
              <circle cx="16.5" cy="9" r="1" fill="white" />
              <line x1="7" y1="14" x2="11" y2="14" />
              <line x1="14" y1="14" x2="17" y2="14" />
            </svg>
          </div>
          <span className="text-lg font-bold tracking-tight">DokanFlow POS</span>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={onToggleLang}
            className="inline-flex items-center gap-1.5 h-9 px-3 rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors whitespace-nowrap"
          >
            <Languages className="h-3.5 w-3.5" />
            {lang === 'en' ? 'বাংলা' : 'English'}
          </button>
          <button
            type="button"
            onClick={onToggleTheme}
            aria-label="Toggle color theme"
            className="inline-flex items-center justify-center h-9 w-9 rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors"
          >
            {theme === 'dark' ? <Sun className="h-4 w-4" /> : <Moon className="h-4 w-4" />}
          </button>
        </div>
      </header>

      {/* Main connect surface */}
      <main className="flex-1 w-full max-w-6xl mx-auto px-6 py-10 md:py-16 flex flex-col justify-center">
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-12 lg:gap-16 items-center">
          <div className="lg:col-span-7 space-y-6">
            <h1 className="text-3xl sm:text-4xl lg:text-5xl font-bold tracking-tight leading-tight text-balance">
              {t('connectHeadline')}
            </h1>
            <p className="text-base sm:text-lg text-slate-600 dark:text-slate-400 max-w-2xl leading-relaxed">
              {t('connectSubtitle')}
            </p>

            <div className="pt-2 flex flex-col sm:flex-row sm:items-center gap-4">
              <GoogleSignInButton
                label={t('signInWithGoogle')}
                onClick={onSignIn}
                loading={isSigningIn}
              />
            </div>

            {notice && (
              <p className="text-sm text-red-600 dark:text-red-400 font-medium pt-1">
                {notice}
              </p>
            )}

            <p className="text-xs text-slate-500 dark:text-slate-400 pt-1">
              {lang === 'en'
                ? 'Connects Firebase Authentication, Cloud Firestore, and Google Drive (app files only).'
                : 'Firebase Auth, Cloud Firestore এবং Google Drive (শুধুমাত্র এই অ্যাপের ফাইল) যুক্ত হবে।'}
            </p>
          </div>

          {/* Right structured capability column */}
          <div className="lg:col-span-5 divide-y divide-slate-200 dark:divide-slate-800 border border-slate-200 dark:border-slate-800 rounded-2xl bg-white dark:bg-slate-900">
            <div className="p-6 flex items-start gap-4">
              <div className="h-10 w-10 rounded-xl bg-slate-100 dark:bg-slate-800 flex items-center justify-center text-indigo-600 dark:text-indigo-400 shrink-0">
                <ShieldCheck className="h-5 w-5" />
              </div>
              <div>
                <h2 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                  {t('featureDbTitle')}
                </h2>
                <p className="mt-1 text-sm text-slate-600 dark:text-slate-400 leading-relaxed">
                  {t('featureDbDesc')}
                </p>
              </div>
            </div>

            <div className="p-6 flex items-start gap-4">
              <div className="h-10 w-10 rounded-xl bg-slate-100 dark:bg-slate-800 flex items-center justify-center text-indigo-600 dark:text-indigo-400 shrink-0">
                <HardDrive className="h-5 w-5" />
              </div>
              <div>
                <h2 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                  {t('featureDriveTitle')}
                </h2>
                <p className="mt-1 text-sm text-slate-600 dark:text-slate-400 leading-relaxed">
                  {t('featureDriveDesc')}
                </p>
              </div>
            </div>

            <div className="p-6 flex items-start gap-4">
              <div className="h-10 w-10 rounded-xl bg-slate-100 dark:bg-slate-800 flex items-center justify-center text-indigo-600 dark:text-indigo-400 shrink-0">
                <Printer className="h-5 w-5" />
              </div>
              <div>
                <h2 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                  {t('featurePosTitle')}
                </h2>
                <p className="mt-1 text-sm text-slate-600 dark:text-slate-400 leading-relaxed">
                  {t('featurePosDesc')}
                </p>
              </div>
            </div>
          </div>
        </div>
      </main>

      <footer className="w-full max-w-6xl mx-auto px-6 py-5 text-xs text-slate-500 dark:text-slate-500 flex flex-wrap items-center justify-between gap-2 border-t border-slate-200 dark:border-slate-800/80">
        <span>DokanFlow POS</span>
        <span>{lang === 'en' ? 'English · বাংলা · Thermal 58mm / 80mm / A4' : 'বাংলা · English · থার্মাল 58mm / 80mm / A4'}</span>
      </footer>
    </div>
  );
};
