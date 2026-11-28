import React from 'react';
import type { ArchitectureNodeRecord } from '../types';

interface ArchitectureNodeProps {
  node: ArchitectureNodeRecord;
  selected: boolean;
  onSelect: (id: string) => void;
}

export const ArchitectureNode: React.FC<ArchitectureNodeProps> = ({
  node,
  selected,
  onSelect,
}) => {
  const statusStyles =
    node.status === 'HEALTHY'
      ? 'bg-emerald-500/20 text-emerald-300'
      : node.status === 'DEGRADED' || node.status === 'UNREACHABLE'
      ? 'bg-rose-500/20 text-rose-300'
      : node.status === 'NOT AVAILABLE'
      ? 'bg-amber-500/15 text-amber-300'
      : 'bg-neutral-800 text-neutral-400';

  const firstSummaryEntry = Object.entries(node.configSummary || {})[0];

  return (
    <button
      type="button"
      onClick={() => onSelect(node.id)}
      className={`p-3.5 rounded-xl border text-left transition-all cursor-pointer space-y-2 ${
        selected
          ? 'bg-amber-400/10 border-amber-400 shadow-lg shadow-amber-500/10'
          : 'bg-neutral-950 border-neutral-800 hover:border-neutral-700'
      }`}
    >
      <div className="flex items-start justify-between gap-2">
        <span className="text-xs font-bold font-mono text-white leading-snug">{node.name}</span>
        <span className={`px-1.5 py-0.5 text-[9px] font-mono font-bold rounded shrink-0 ${statusStyles}`}>
          {node.status}
        </span>
      </div>
      <p className="text-[11px] text-neutral-400 line-clamp-2 leading-relaxed">{node.purpose}</p>
      {firstSummaryEntry && (
        <div className="text-[10px] font-mono text-neutral-500 truncate pt-1 border-t border-neutral-900">
          {firstSummaryEntry[0]}: <span className="text-neutral-300">{String(firstSummaryEntry[1] ?? 'null')}</span>
        </div>
      )}
    </button>
  );
};
