import React, { useEffect, useRef } from 'react';
import { ArrowRight, CheckCircle2, RotateCcw, Terminal, TrendingDown } from 'lucide-react';
import type { TrainingJob } from '../types';

interface TrainingJobMonitorProps {
  activeJob: TrainingJob | null;
  jobs: TrainingJob[];
  defaultEpochs: number;
  onSelectJob: (job: TrainingJob) => void;
  onRetryJob: () => void;
  onOpenPlayground: (modelId: string) => void;
}

export const TrainingJobMonitor: React.FC<TrainingJobMonitorProps> = ({
  activeJob,
  jobs,
  defaultEpochs,
  onSelectJob,
  onRetryJob,
  onOpenPlayground,
}) => {
  const logsEndRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    logsEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [activeJob?.logs?.length]);

  const chartW = 560;
  const chartH = 160;
  const lossPoints = activeJob?.lossHistory || [];
  const maxLoss = Math.max(2.0, ...lossPoints.map((p) => Math.max(p.loss, p.evalLoss || 0)));

  const buildPolyline = (getter: (pt: (typeof lossPoints)[number]) => number | undefined) => {
    const valid = lossPoints
      .map((pt) => ({ step: pt.step, val: getter(pt) }))
      .filter((x): x is { step: number; val: number } => typeof x.val === 'number');
    if (valid.length === 0 || !activeJob) return '';
    return valid
      .map((pt) => {
        const x = (pt.step / Math.max(1, activeJob.totalSteps)) * chartW;
        const y = chartH - (pt.val / maxLoss) * (chartH - 12) - 4;
        return `${x},${Math.max(4, Math.min(chartH - 4, y))}`;
      })
      .join(' ');
  };

  return (
    <div className="space-y-4">
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-left">
        <div className="p-3 bg-neutral-900 border border-neutral-800 rounded-xl">
          <span className="text-xs text-neutral-500 font-mono uppercase">Job Progress</span>
          <p className="text-lg font-bold text-white font-mono tabular-nums">
            {activeJob ? `${activeJob.progressPercent}%` : '0%'}
          </p>
          <span className="text-xs text-neutral-400 font-mono">
            {activeJob ? `${activeJob.currentStep}/${activeJob.totalSteps} steps` : 'Idle'}
          </span>
        </div>

        <div className="p-3 bg-neutral-900 border border-neutral-800 rounded-xl">
          <span className="text-xs text-neutral-500 font-mono uppercase">Train / Val Loss</span>
          <p className="text-lg font-bold text-amber-400 font-mono tabular-nums">
            {activeJob ? activeJob.currentLoss.toFixed(4) : '—'}
          </p>
          <span className="text-xs text-emerald-400 font-mono flex items-center gap-1">
            <TrendingDown className="w-3 h-3" />
            <span>Val: {activeJob?.valLoss != null ? activeJob.valLoss.toFixed(4) : '—'}</span>
          </span>
        </div>

        <div className="p-3 bg-neutral-900 border border-neutral-800 rounded-xl">
          <span className="text-xs text-neutral-500 font-mono uppercase">Accelerator / RSS</span>
          <p className="text-sm font-bold text-white font-mono tabular-nums mt-1">
            {activeJob?.hardwareTelemetry?.cpuCores || 1} CPU · {activeJob?.hardwareTelemetry?.processRssMb || 0} MB
          </p>
          <span className="text-[11px] text-neutral-400 font-mono">
            GPU: {activeJob?.hardwareTelemetry?.externalGpuWorkerStatus || 'NOT AVAILABLE'}
          </span>
        </div>

        <div className="p-3 bg-neutral-900 border border-neutral-800 rounded-xl">
          <span className="text-xs text-neutral-500 font-mono uppercase">Throughput</span>
          <p className="text-lg font-bold text-white font-mono tabular-nums">
            {activeJob?.hardwareTelemetry?.tokensPerSec || 0}{' '}
            <span className="text-xs font-normal text-neutral-400">tok/s</span>
          </p>
          <span className="text-xs text-neutral-400 font-mono">Measured CPU</span>
        </div>
      </div>

      <div className="bg-neutral-900 border border-neutral-800 rounded-xl p-4">
        <div className="flex items-center justify-between mb-2">
          <h4 className="text-xs font-mono uppercase text-neutral-400">
            Cross-Entropy Loss Curve (Amber = Train, Emerald = Val)
          </h4>
          <span className="text-xs font-mono text-neutral-500">
            Epoch {activeJob?.currentEpoch || 0} of {activeJob?.totalEpochs || defaultEpochs}
          </span>
        </div>

        <div className="w-full bg-neutral-950 border border-neutral-800/80 rounded-lg p-2 h-44 flex items-center justify-center">
          {lossPoints.length > 0 ? (
            <svg viewBox={`0 0 ${chartW} ${chartH}`} className="w-full h-full overflow-visible" preserveAspectRatio="none">
              <line x1="0" y1={chartH * 0.25} x2={chartW} y2={chartH * 0.25} stroke="#27272a" strokeDasharray="4" />
              <line x1="0" y1={chartH * 0.5} x2={chartW} y2={chartH * 0.5} stroke="#27272a" strokeDasharray="4" />
              <line x1="0" y1={chartH * 0.75} x2={chartW} y2={chartH * 0.75} stroke="#27272a" strokeDasharray="4" />
              <polyline
                fill="none"
                stroke="#f59e0b"
                strokeWidth="2.5"
                strokeLinecap="round"
                strokeLinejoin="round"
                points={buildPolyline((p) => p.loss)}
              />
              <polyline
                fill="none"
                stroke="#34d399"
                strokeWidth="2"
                strokeDasharray="4 3"
                points={buildPolyline((p) => p.evalLoss)}
              />
            </svg>
          ) : (
            <div className="text-center text-xs font-mono text-neutral-500">
              Launch a training job to observe real optimization loss convergence.
            </div>
          )}
        </div>
      </div>

      <div className="bg-neutral-950 border border-neutral-800 rounded-xl p-4">
        <div className="flex items-center justify-between border-b border-neutral-800 pb-2 mb-2">
          <div className="flex items-center gap-2 text-xs font-mono text-neutral-400">
            <Terminal className="w-3.5 h-3.5 text-amber-400" />
            <span>{activeJob?.hardwareTelemetry?.workerId || 'cpu-worker'}</span>
          </div>
          <span className="text-xs font-mono text-neutral-500 uppercase">{activeJob?.status || 'idle'}</span>
        </div>

        <div className="h-32 overflow-y-auto space-y-1 text-xs font-mono text-neutral-300">
          {(activeJob?.logs || []).map((log, i) => (
            <div key={i} className="leading-relaxed">
              {log.includes('[ERROR]') ? (
                <span className="text-rose-400">{log}</span>
              ) : log.includes('[CHECKPOINT]') || log.includes('[SHA256]') ? (
                <span className="text-emerald-400">{log}</span>
              ) : log.includes('[CPU-LORA]') ? (
                <span className="text-amber-400">{log}</span>
              ) : (
                log
              )}
            </div>
          ))}
          <div ref={logsEndRef} />
        </div>
      </div>

      {jobs.length > 0 && (
        <div className="bg-neutral-900 border border-neutral-800 rounded-xl p-4 space-y-2">
          <span className="text-xs font-mono uppercase text-neutral-400">Persisted Training Jobs ({jobs.length})</span>
          <div className="space-y-1.5 max-h-40 overflow-y-auto">
            {jobs.slice(0, 8).map((j) => (
              <button
                key={j.id}
                type="button"
                onClick={() => onSelectJob(j)}
                className={`w-full p-2 rounded-lg border text-left text-xs font-mono flex items-center justify-between cursor-pointer ${
                  activeJob?.id === j.id
                    ? 'bg-neutral-950 border-amber-400/60 text-white'
                    : 'bg-neutral-950/60 border-neutral-800 text-neutral-400 hover:text-white'
                }`}
              >
                <span className="truncate max-w-[220px]">{j.modelName}</span>
                <span
                  className={`text-[10px] font-bold uppercase ${
                    j.status === 'completed'
                      ? 'text-emerald-400'
                      : j.status === 'failed' || j.status === 'cancelled'
                      ? 'text-rose-400'
                      : 'text-amber-400'
                  }`}
                >
                  {j.status}
                </span>
              </button>
            ))}
          </div>
        </div>
      )}

      {(activeJob?.status === 'failed' || activeJob?.status === 'cancelled') && (
        <div className="p-4 bg-rose-950/40 border border-rose-700/60 rounded-xl flex items-center justify-between gap-3">
          <div className="text-xs font-mono text-rose-200">
            Job ended with status <strong>{activeJob.status.toUpperCase()}</strong>
            {activeJob.errorMessage ? `: ${activeJob.errorMessage}` : ''}
          </div>
          <button
            type="button"
            onClick={onRetryJob}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-neutral-950 bg-amber-400 hover:bg-amber-300 rounded-lg cursor-pointer"
          >
            <RotateCcw className="w-3.5 h-3.5" />
            <span>Retry Job</span>
          </button>
        </div>
      )}

      {activeJob?.status === 'completed' && activeJob.modelId && (
        <div className="p-4 bg-emerald-950/40 border border-emerald-600/40 rounded-xl flex flex-col sm:flex-row items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <CheckCircle2 className="w-6 h-6 text-emerald-400 shrink-0" />
            <div>
              <h4 className="text-sm font-bold text-white font-mono">{activeJob.modelName}</h4>
              <p className="text-xs text-neutral-300 mt-0.5 font-mono">
                Checkpoint written & registered in Model Registry Vault with SHA-256 digest.
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={() => onOpenPlayground(activeJob.modelId!)}
            className="inline-flex items-center gap-2 px-4 py-2 text-xs font-semibold text-neutral-950 bg-amber-400 hover:bg-amber-300 rounded-lg cursor-pointer whitespace-nowrap"
          >
            <span>Test in Inference Panel</span>
            <ArrowRight className="w-3.5 h-3.5" />
          </button>
        </div>
      )}
    </div>
  );
};
