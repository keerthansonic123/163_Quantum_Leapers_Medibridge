import React from 'react';
import { VitalReading } from '../types';

interface SparklineChartProps {
  vitals: VitalReading[];
  height?: number;
}

export const SparklineChart: React.FC<SparklineChartProps> = ({ vitals, height = 64 }) => {
  const recent = vitals.slice(-6);
  if (recent.length === 0) {
    return <div className="text-xs text-slate-400">No readings yet</div>;
  }

  const width = 220;
  const padX = 8;
  const padY = 8;

  const buildPath = (values: number[], minVal: number, maxVal: number) => {
    const span = Math.max(1, maxVal - minVal);
    return values
      .map((val, idx) => {
        const x =
          recent.length === 1
            ? width / 2
            : padX + (idx / (recent.length - 1)) * (width - padX * 2);
        const y = height - padY - ((val - minVal) / span) * (height - padY * 2);
        return `${idx === 0 ? 'M' : 'L'} ${x.toFixed(1)} ${y.toFixed(1)}`;
      })
      .join(' ');
  };

  const bpValues = recent.map((v) => v.systolicBP);
  const sugarValues = recent.map((v) => v.bloodSugar);

  const bpPath = buildPath(bpValues, 90, 200);
  const sugarPath = buildPath(sugarValues, 70, 320);

  const latest = recent[recent.length - 1];

  return (
    <div className="w-full">
      <svg
        viewBox={`0 0 ${width} ${height}`}
        className="w-full overflow-visible"
        role="img"
        aria-label={`Vitals trend: BP ${latest.systolicBP}/${latest.diastolicBP}, Blood Sugar ${latest.bloodSugar}`}
      >
        <line x1={padX} y1={height - padY} x2={width - padX} y2={height - padY} stroke="#E2E8F0" strokeWidth="1" />
        <path d={bpPath} fill="none" stroke="#0F766E" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
        <path d={sugarPath} fill="none" stroke="#D97706" strokeWidth="2" strokeDasharray="3 3" strokeLinecap="round" />
      </svg>
      <div className="mt-1 flex items-center justify-between text-[11px] font-mono-tabular text-slate-600">
        <span>
          <span className="inline-block h-1.5 w-3 bg-teal-700 align-middle mr-1" />
          BP {latest.systolicBP}/{latest.diastolicBP}
        </span>
        <span>
          <span className="inline-block h-0.5 w-3 border-t-2 border-dashed border-amber-600 align-middle mr-1" />
          Sugar {latest.bloodSugar}
        </span>
      </div>
    </div>
  );
};
