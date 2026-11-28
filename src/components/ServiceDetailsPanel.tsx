import React, { useState } from 'react';
import { ArrowRight, Check, Copy, Link2, ShieldCheck } from 'lucide-react';
import type { ArchitectureEdgeRecord, ArchitectureNodeRecord } from '../types';

interface ServiceDetailsPanelProps {
  node: ArchitectureNodeRecord;
  edges: ArchitectureEdgeRecord[];
  onOpenDiagnostics?: (category?: 'ALL' | 'SYSTEM' | 'PIPELINES' | 'SECURITY') => void;
}

export const ServiceDetailsPanel: React.FC<ServiceDetailsPanelProps> = ({
  node,
  edges,
  onOpenDiagnostics,
}) => {
  const [copied, setCopied] = useState(false);

  const inbound = edges.filter((e) => e.to === node.id);
  const outbound = edges.filter((e) => e.from === node.id);

  const handleCopySnippet = () => {
    if (!node.codeHint) return;
    navigator.clipboard?.writeText(node.codeHint).catch(() => {});
    setCopied(true);
    setTimeout(() => setCopied(false), 1800);
  };

  return (
    <div className="bg-neutral-950 border border-neutral-800 rounded-xl p-5 space-y-4">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-neutral-800 pb-4">
        <div className="space-y-1">
          <div className="flex items-center gap-2 text-[11px] font-mono">
            <span className="uppercase text-amber-400 font-bold">{node.layer} layer</span>
            <span aria-hidden="true">·</span>
            <span className="text-neutral-400">{node.id}</span>
            <span aria-hidden="true">·</span>
            <span
              className={`px-2 py-0.5 rounded font-bold text-[10px] ${
                node.status === 'HEALTHY'
                  ? 'bg-emerald-500/20 text-emerald-300'
                  : node.status === 'DEGRADED' || node.status === 'UNREACHABLE'
                  ? 'bg-rose-500/20 text-rose-300'
                  : 'bg-neutral-800 text-neutral-300'
              }`}
            >
              {node.status}
            </span>
          </div>
          <h3 className="text-base font-bold text-white font-mono">{node.name}</h3>
          <p className="text-xs text-neutral-400 leading-relaxed">{node.purpose}</p>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          {onOpenDiagnostics && (
            <button
              type="button"
              onClick={() => onOpenDiagnostics(node.diagnosticCategory || 'ALL')}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-bold text-neutral-950 bg-amber-400 hover:bg-amber-300 rounded-lg cursor-pointer"
            >
              <ShieldCheck className="w-3.5 h-3.5" />
              <span>Open in Diagnostics ({node.diagnosticCategory || 'ALL'})</span>
              <ArrowRight className="w-3.5 h-3.5" />
            </button>
          )}
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4 text-xs font-mono">
        <div className="p-3.5 bg-neutral-900/70 border border-neutral-800 rounded-lg space-y-2">
          <span className="text-[10px] uppercase text-neutral-400 font-bold">Safe Runtime Configuration Summary</span>
          <div className="divide-y divide-neutral-800/80">
            {Object.entries(node.configSummary || {}).map(([k, v]) => (
              <div key={k} className="py-1.5 flex items-center justify-between gap-2">
                <span className="text-neutral-400">{k}</span>
                <span className="text-neutral-200 break-all text-right">{String(v ?? 'null')}</span>
              </div>
            ))}
          </div>
        </div>

        <div className="p-3.5 bg-neutral-900/70 border border-neutral-800 rounded-lg space-y-2">
          <div className="flex items-center gap-1.5 text-[10px] uppercase text-neutral-400 font-bold">
            <Link2 className="w-3 h-3 text-amber-400" />
            <span>Dependencies &amp; Directed Data Flows</span>
          </div>
          <div className="space-y-1.5 text-[11px]">
            <p className="text-neutral-400">
              Depends on:{' '}
              <span className="text-white">
                {node.dependencies.length > 0 ? node.dependencies.join(', ') : 'None (root entry)'}
              </span>
            </p>
            {inbound.map((e, i) => (
              <div key={`in-${i}`} className="text-emerald-300">
                ← {e.from} <span className="text-neutral-500">({e.label})</span>
              </div>
            ))}
            {outbound.map((e, i) => (
              <div key={`out-${i}`} className="text-amber-300">
                → {e.to} <span className="text-neutral-500">({e.label})</span>
              </div>
            ))}
          </div>
        </div>
      </div>

      {node.codeHint && (
        <div className="space-y-1.5">
          <div className="flex items-center justify-between">
            <span className="text-[10px] font-mono uppercase text-neutral-500">Implementation Reference</span>
            <button
              type="button"
              onClick={handleCopySnippet}
              className="inline-flex items-center gap-1 px-2.5 py-1 text-[11px] font-mono text-neutral-300 bg-neutral-900 border border-neutral-700 rounded cursor-pointer"
            >
              {copied ? <Check className="w-3 h-3 text-emerald-400" /> : <Copy className="w-3 h-3" />}
              <span>{copied ? 'Copied' : 'Copy Hint'}</span>
            </button>
          </div>
          <pre className="p-3.5 bg-neutral-900/90 border border-neutral-800 rounded-lg text-xs font-mono text-neutral-200 overflow-x-auto leading-relaxed">
            <code>{node.codeHint}</code>
          </pre>
        </div>
      )}
    </div>
  );
};
