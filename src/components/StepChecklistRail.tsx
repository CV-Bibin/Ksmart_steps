import React, { useState } from 'react';
import {
  CheckCircle2,
  XCircle,
  AlertTriangle,
  MinusCircle,
  Radar,
} from 'lucide-react';
import { PermitCategory, SolverType, StepValidationResult } from '../types/ksmart';

interface StepChecklistRailProps {
  category: PermitCategory;
  steps: StepValidationResult[];
  selectedStep: number;
  onSelectStep: (stepNumber: number) => void;
}

export const StepChecklistRail: React.FC<StepChecklistRailProps> = ({
  category,
  steps,
  selectedStep,
  onSelectStep,
}) => {
  const [filter, setFilter] = useState<'ALL' | 'FAILED' | 'RADAR' | SolverType>('ALL');

  const filtered = steps.filter((s) => {
    if (filter === 'ALL') return true;
    if (filter === 'FAILED') return s.status === 'FAIL' || s.status === 'WARNING';
    if (filter === 'RADAR') return s.issues.some((i) => Boolean(i.radarTag));
    return s.issues.some((i) => i.solver === filter) || s.step.defaultSolver === filter;
  });

  return (
    <div className="flex flex-col h-full glass-panel border-r border-slate-800/90">
      <div className="p-3.5 border-b border-slate-800/90">
        <div className="flex items-center justify-between mb-2">
          <span className="text-[11px] font-semibold uppercase tracking-wider text-slate-400">
            {category === 'SFR' ? '20-Step SFR Matrix' : '26-Step General Matrix'}
          </span>
          <span className="text-[10px] font-mono text-champagne">Ver 3.1</span>
        </div>
        <div className="flex flex-wrap gap-1">
          {(['ALL', 'FAILED', 'RADAR', 'AUTO_CODE', 'MANUAL'] as const).map((f) => (
            <button
              key={f}
              onClick={() => setFilter(f)}
              className={`px-2 py-0.5 rounded-md text-[10px] font-medium transition ${
                filter === f
                  ? 'bg-cyan-500/20 text-cyan-300 border border-cyan-500/40'
                  : 'bg-slate-900/80 text-slate-400 hover:text-slate-200 border border-slate-800'
              }`}
            >
              {f === 'AUTO_CODE' ? 'Auto-Fix' : f === 'RADAR' ? 'Radar Traps' : f}
            </button>
          ))}
        </div>
      </div>

      <div className="flex-1 overflow-y-auto divide-y divide-slate-800/50">
        {filtered.map((item) => {
          const isSelected = item.step.stepNumber === selectedStep;
          const hasRadar = item.issues.some((i) => Boolean(i.radarTag));
          return (
            <button
              key={item.step.stepNumber}
              onClick={() => onSelectStep(item.step.stepNumber)}
              className={`w-full text-left px-3.5 py-2.5 transition flex items-start gap-2.5 ${
                isSelected
                  ? 'bg-cyan-950/45 border-l-2 border-l-cyan-400'
                  : 'hover:bg-slate-800/40 border-l-2 border-l-transparent'
              }`}
            >
              <div className="mt-0.5 shrink-0">
                {item.status === 'PASS' && (
                  <CheckCircle2 className="w-4 h-4 text-emerald-400" />
                )}
                {item.status === 'FAIL' && <XCircle className="w-4 h-4 text-rose-400" />}
                {item.status === 'WARNING' && (
                  <AlertTriangle className="w-4 h-4 text-amber-400" />
                )}
                {item.status === 'NOT_APPLICABLE' && (
                  <MinusCircle className="w-4 h-4 text-slate-600" />
                )}
              </div>

              <div className="min-w-0 flex-1">
                <div className="flex items-center justify-between gap-1">
                  <span className="text-[10px] font-mono text-slate-400">
                    STEP {item.step.code} • {item.step.scope.replace('_', ' ')}
                  </span>
                  <div className="flex items-center gap-1">
                    {hasRadar && <Radar className="w-3 h-3 text-rose-400" />}
                    {item.issues.length > 0 && (
                      <span className="text-[10px] font-mono px-1.5 rounded-full bg-rose-500/20 text-rose-300">
                        {item.issues.length}
                      </span>
                    )}
                  </div>
                </div>
                <div className="text-xs font-medium text-slate-100 truncate mt-0.5">
                  {item.step.title}
                </div>
              </div>
            </button>
          );
        })}
      </div>
    </div>
  );
};
