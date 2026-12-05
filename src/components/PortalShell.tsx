import React from 'react';
import { BellRing, LayoutDashboard } from 'lucide-react';
import { Language, UserRole } from '../types';
import { t } from '../i18n/translations';

export type PortalSection = 'dashboard' | 'alerts';

interface PortalShellProps {
  role: UserRole;
  language: Language;
  activeSection: PortalSection;
  onSelectSection: (section: PortalSection) => void;
  alertCountBadge?: number;
  children: React.ReactNode;
}

export const PortalShell: React.FC<PortalShellProps> = ({
  role,
  language,
  activeSection,
  onSelectSection,
  alertCountBadge = 0,
  children,
}) => {
  const navItems: Array<{
    id: PortalSection;
    label: string;
    icon: React.ComponentType<{ className?: string }>;
    badge?: number;
  }> = [
    {
      id: 'dashboard',
      label: t(language, 'sidebarDashboard'),
      icon: LayoutDashboard,
    },
    {
      id: 'alerts',
      label: t(language, 'sidebarAlertsMessaging'),
      icon: BellRing,
      badge: alertCountBadge > 0 ? alertCountBadge : undefined,
    },
  ];

  return (
    <div className="mx-auto flex w-full max-w-[1440px] flex-col lg:flex-row">
      {/* Compact clinical sidebar for both Doctor & Patient portals */}
      <aside
        aria-label={role === 'doctor' ? 'Doctor navigation' : 'Patient navigation'}
        className="border-b border-slate-200 bg-white lg:min-h-[calc(100vh-3.5rem)] lg:w-72 lg:shrink-0 lg:border-b-0 lg:border-r"
      >
        <div className="flex flex-row flex-wrap gap-2 px-3 py-2.5 lg:sticky lg:top-14 lg:flex-col lg:p-4">
          {navItems.map((item) => {
            const Icon = item.icon;
            const active = activeSection === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => onSelectSection(item.id)}
                aria-current={active ? 'page' : undefined}
                className={`flex min-h-[44px] flex-1 items-center justify-between gap-2 rounded-xl px-3 py-2 text-left text-sm sm:text-base font-semibold transition-colors lg:flex-none lg:px-3.5 lg:py-2.5 ${
                  active
                    ? 'bg-slate-900 text-white'
                    : 'text-slate-700 hover:bg-slate-100 hover:text-slate-900'
                }`}
              >
                <span className="flex items-center gap-2.5 min-w-0">
                  <Icon
                    className={`h-4 w-4 shrink-0 ${active ? 'text-teal-300' : 'text-teal-700'}`}
                    aria-hidden="true"
                  />
                  <span className="truncate">{item.label}</span>
                </span>
                {typeof item.badge === 'number' && (
                  <span
                    className={`rounded-md px-2 py-0.5 text-xs font-mono-tabular font-bold ${
                      active ? 'bg-teal-700 text-white' : 'bg-slate-100 text-slate-800'
                    }`}
                  >
                    {item.badge}
                  </span>
                )}
              </button>
            );
          })}
        </div>
      </aside>

      {/* Main Portal Content */}
      <div className="min-w-0 flex-1">{children}</div>
    </div>
  );
};
