import React from 'react';
import { WifiOff } from 'lucide-react';
import { Language } from '../types';
import { t } from '../i18n/translations';
import { useOnlineStatus } from '../hooks/usePWAInstall';

export const OfflineIndicator: React.FC<{ language: Language }> = ({ language }) => {
  const isOnline = useOnlineStatus();
  if (isOnline) return null;

  return (
    <div
      role="status"
      aria-live="polite"
      className="fixed bottom-4 left-4 z-50 flex items-center gap-2 rounded-lg border border-amber-300 bg-amber-50 px-3.5 py-2 text-xs font-medium text-amber-900 shadow-sm"
    >
      <WifiOff className="h-4 w-4 shrink-0 text-amber-700" aria-hidden="true" />
      <span>{t(language, 'offlineBanner')}</span>
    </div>
  );
};
