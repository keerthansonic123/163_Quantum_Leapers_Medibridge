import React from 'react';
import { ChevronDown, ChevronUp } from 'lucide-react';

interface CollapsibleCardProps {
  title: React.ReactNode;
  subtitle?: React.ReactNode;
  headerActions?: React.ReactNode;
  isOpen: boolean;
  onToggle: () => void;
  variant?: 'default' | 'critical' | 'warning';
  className?: string;
  children: React.ReactNode;
}

export const CollapsibleCard: React.FC<CollapsibleCardProps> = ({
  title,
  subtitle,
  headerActions,
  isOpen,
  onToggle,
  variant = 'default',
  className = '',
  children,
}) => {
  const containerStyles =
    variant === 'critical'
      ? 'border-red-200 bg-red-50'
      : variant === 'warning'
      ? 'border-amber-200 bg-amber-50/40'
      : 'border-slate-200 bg-white';

  return (
    <section className={`rounded-2xl border p-5 sm:p-6 ${containerStyles} ${className}`}>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="min-w-0 flex-1">
          <h2 className="text-lg font-bold text-slate-900">{title}</h2>
          {subtitle && <p className="mt-0.5 text-sm text-slate-600">{subtitle}</p>}
        </div>

        <div className="flex items-center gap-2 shrink-0">
          {headerActions}
          <button
            type="button"
            aria-expanded={isOpen}
            onClick={onToggle}
            className="inline-flex h-10 w-10 items-center justify-center rounded-xl border border-slate-200 bg-white text-slate-700 hover:bg-slate-50 focus-visible:outline-2 focus-visible:outline-teal-700"
            aria-label={isOpen ? 'Collapse section' : 'Expand section'}
          >
            {isOpen ? (
              <ChevronUp className="h-5 w-5" aria-hidden="true" />
            ) : (
              <ChevronDown className="h-5 w-5" aria-hidden="true" />
            )}
          </button>
        </div>
      </div>

      {isOpen && <div className="mt-4">{children}</div>}
    </section>
  );
};
