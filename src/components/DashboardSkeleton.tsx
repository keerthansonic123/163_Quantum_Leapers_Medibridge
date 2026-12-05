import React from 'react';

interface DashboardSkeletonProps {
  blocks?: number;
}

export const DashboardSkeleton: React.FC<DashboardSkeletonProps> = ({ blocks = 3 }) => {
  return (
    <div
      aria-busy="true"
      aria-label="Loading view"
      className="space-y-5 animate-pulse"
    >
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
        {[1, 2, 3, 4].map((n) => (
          <div
            key={n}
            className="h-24 rounded-2xl border border-slate-200 bg-white p-4"
          >
            <div className="h-4 w-24 rounded bg-slate-200" />
            <div className="mt-3 h-7 w-16 rounded bg-slate-200" />
          </div>
        ))}
      </div>
      {Array.from({ length: blocks }).map((_, idx) => (
        <div
          key={idx}
          className="h-40 rounded-2xl border border-slate-200 bg-white p-5"
        >
          <div className="h-5 w-44 rounded bg-slate-200" />
          <div className="mt-4 space-y-2.5">
            <div className="h-4 w-full rounded bg-slate-100" />
            <div className="h-4 w-5/6 rounded bg-slate-100" />
          </div>
        </div>
      ))}
    </div>
  );
};
