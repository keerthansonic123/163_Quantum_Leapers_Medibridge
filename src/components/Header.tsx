import React, { useState } from 'react';
import { Download, Globe, LogOut } from 'lucide-react';
import { AuthSession, Language } from '../types';
import { LayoutMode } from '../types/addons';
import { LANGUAGE_LABELS, t } from '../i18n/translations';
import { usePWAInstall } from '../hooks/usePWAInstall';

interface HeaderProps {
  language: Language;
  onChangeLanguage: (lang: Language) => void;
  session: AuthSession | null;
  onNavigate: (path: string) => void;
  onSignOut: () => void;
  showNavLinks?: boolean;
  largerText?: boolean;
  onToggleLargerText?: () => void;
  layoutMode?: LayoutMode;
  onChangeLayoutMode?: (mode: LayoutMode) => void;
}

export const Header: React.FC<HeaderProps> = ({
  language,
  onChangeLanguage,
  session,
  onNavigate,
  onSignOut,
  showNavLinks = true,
  largerText = false,
  onToggleLargerText,
  layoutMode = 'focus',
  onChangeLayoutMode,
}) => {
  const { isInstallable, isInstalled, isIOS, install } = usePWAInstall();
  const [showIOSGuide, setShowIOSGuide] = useState(false);

  return (
    <>
      <header className="sticky top-0 z-40 border-b border-slate-200 bg-white/95 backdrop-blur-sm">
        <div className="mx-auto flex min-h-14 max-w-7xl flex-wrap items-center justify-between gap-2 px-3 py-2 sm:flex-nowrap sm:gap-4 sm:px-6 lg:px-8">
          {/* Zone 1: Single-element brand wordmark */}
          <button
            type="button"
            onClick={() => onNavigate('/')}
            className="text-left text-lg font-bold tracking-tight text-teal-800 whitespace-nowrap shrink-0 hover:text-teal-700 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-teal-700"
          >
            {t(language, 'appName')}
          </button>

          {/* Zone 2: Concise single-line nav links */}
          {showNavLinks && (
            <nav className="hidden md:flex items-center gap-6 text-sm font-medium text-slate-600">
              <button
                type="button"
                onClick={() => onNavigate('/')}
                className="whitespace-nowrap shrink-0 hover:text-slate-900 transition-colors"
              >
                {t(language, 'navHome')}
              </button>
              {(!session || session.role === 'doctor') && (
                <button
                  type="button"
                  onClick={() => onNavigate(session?.role === 'doctor' ? '/doctor' : '/login/doctor')}
                  className="whitespace-nowrap shrink-0 hover:text-slate-900 transition-colors"
                >
                  {t(language, 'navDoctorPortal')}
                </button>
              )}
              {(!session || session.role === 'patient') && (
                <button
                  type="button"
                  onClick={() => onNavigate(session?.role === 'patient' ? '/patient' : '/login/patient')}
                  className="whitespace-nowrap shrink-0 hover:text-slate-900 transition-colors"
                >
                  {t(language, 'navPatientPortal')}
                </button>
              )}
            </nav>
          )}

          {/* Zone 3: Language Switcher + PWA Install / Sign Out */}
          <div className="flex flex-wrap items-center gap-1.5 sm:flex-nowrap sm:gap-3">
            <label htmlFor="language-select" className="sr-only">
              Language
            </label>
            <div className="relative flex items-center">
              <Globe className="pointer-events-none absolute left-2 h-3.5 w-3.5 text-slate-500" aria-hidden="true" />
              <select
                id="language-select"
                aria-label="Language switcher"
                value={language}
                onChange={(e) => onChangeLanguage(e.target.value as Language)}
                className="h-9 max-w-[104px] sm:max-w-none rounded-lg border border-slate-200 bg-slate-50 pl-7 pr-2 sm:pl-8 sm:pr-3 text-xs font-medium text-slate-800 hover:bg-white focus-visible:outline-2 focus-visible:outline-teal-700"
              >
                {(['en', 'hi', 'kn', 'ta', 'te'] as Language[]).map((code) => (
                  <option key={code} value={code}>
                    {LANGUAGE_LABELS[code]}
                  </option>
                ))}
              </select>
            </div>

            {session && onChangeLayoutMode && (
              <div
                role="group"
                aria-label={t(language, 'layoutLabel')}
                className="inline-flex h-9 items-center rounded-lg border border-slate-200 bg-slate-100 p-0.5 shrink-0"
              >
                <span className="hidden lg:inline px-2 text-xs font-medium text-slate-600">
                  {t(language, 'layoutLabel')}:
                </span>
                <button
                  type="button"
                  aria-pressed={layoutMode === 'focus'}
                  onClick={() => onChangeLayoutMode('focus')}
                  className={`rounded-md px-2 py-1 text-xs font-semibold transition-colors whitespace-nowrap ${
                    layoutMode === 'focus'
                      ? 'bg-teal-700 text-white'
                      : 'text-slate-700 hover:text-slate-900'
                  }`}
                >
                  {t(language, 'layoutFocus')}
                </button>
                <button
                  type="button"
                  aria-pressed={layoutMode === 'full'}
                  onClick={() => onChangeLayoutMode('full')}
                  className={`rounded-md px-2 py-1 text-xs font-semibold transition-colors whitespace-nowrap ${
                    layoutMode === 'full'
                      ? 'bg-slate-900 text-white'
                      : 'text-slate-700 hover:text-slate-900'
                  }`}
                >
                  {t(language, 'layoutFull')}
                </button>
              </div>
            )}

            {onToggleLargerText && (
              <button
                type="button"
                aria-pressed={largerText}
                onClick={onToggleLargerText}
                className={`inline-flex h-9 items-center gap-1 rounded-lg border px-2.5 text-xs font-semibold transition-colors whitespace-nowrap shrink-0 ${
                  largerText
                    ? 'border-teal-700 bg-teal-50 text-teal-900'
                    : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
                }`}
              >
                <span aria-hidden="true">Aa</span>
                <span className="hidden sm:inline">
                  {largerText ? t(language, 'largerTextActive') : t(language, 'largerTextBtn')}
                </span>
              </button>
            )}

            {!isInstalled && isInstallable && (
              <button
                type="button"
                onClick={install}
                className="inline-flex h-9 items-center gap-1.5 rounded-lg bg-teal-700 px-3 text-xs font-medium text-white hover:bg-teal-800 transition-colors whitespace-nowrap shrink-0"
              >
                <Download className="h-3.5 w-3.5" aria-hidden="true" />
                <span className="hidden sm:inline">{t(language, 'installApp')}</span>
              </button>
            )}

            {!isInstalled && !isInstallable && isIOS && (
              <button
                type="button"
                onClick={() => setShowIOSGuide(true)}
                className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 text-xs font-medium text-slate-700 hover:bg-slate-50 whitespace-nowrap shrink-0"
              >
                <Download className="h-3.5 w-3.5" aria-hidden="true" />
                <span className="hidden sm:inline">{t(language, 'installIos')}</span>
              </button>
            )}

            {session && (
              <button
                type="button"
                aria-label={t(language, 'signOut')}
                onClick={onSignOut}
                className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-2.5 sm:px-3 text-xs font-medium text-slate-700 hover:bg-slate-50 transition-colors whitespace-nowrap shrink-0"
              >
                <LogOut className="h-3.5 w-3.5" aria-hidden="true" />
                <span className="hidden sm:inline">{t(language, 'signOut')}</span>
              </button>
            )}
          </div>
        </div>
      </header>

      {showIOSGuide && (
        <div
          role="dialog"
          aria-modal="true"
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4"
        >
          <div className="w-full max-w-sm rounded-xl border border-slate-200 bg-white p-6 shadow-lg">
            <h3 className="text-base font-semibold text-slate-900">{t(language, 'installIos')}</h3>
            <p className="mt-2 text-sm text-slate-600">
              1. Tap the <strong>Share</strong> icon in Safari.<br />
              2. Select <strong>Add to Home Screen</strong>.
            </p>
            <button
              type="button"
              onClick={() => setShowIOSGuide(false)}
              className="mt-4 w-full rounded-lg bg-teal-700 py-2 text-sm font-medium text-white hover:bg-teal-800"
            >
              OK
            </button>
          </div>
        </div>
      )}
    </>
  );
};
