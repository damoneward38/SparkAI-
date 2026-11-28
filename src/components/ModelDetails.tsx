import React from 'react';
import {
  Activity,
  Archive,
  Box,
  Cpu,
  Download,
  GitCommit,
  Play,
  Power,
  RefreshCw,
  Shield,
  Square,
} from 'lucide-react';
import type { DeploymentRecord, ModelRecord } from '../types';

interface ModelDetailsProps {
  model: ModelRecord;
  activeDeployment?: DeploymentRecord;
  busyAction: string | null;
  onVerify: (model: ModelRecord) => void;
  onDownload: (model: ModelRecord) => void;
  onEvaluate: (model: ModelRecord) => void;
  onDeployLocal: (model: ModelRecord) => void;
  onHealthCheck: (deploymentId: string) => void;
  onStopDeployment: (deploymentId: string) => void;
  onToggleServingActive: (model: ModelRecord) => void;
  onToggleArchive: (model: ModelRecord) => void;
  onLaunchInference: (modelId: string) => void;
}

export const ModelDetails: React.FC<ModelDetailsProps> = ({
  model,
  activeDeployment,
  busyAction,
  onVerify,
  onDownload,
  onEvaluate,
  onDeployLocal,
  onHealthCheck,
  onStopDeployment,
  onToggleServingActive,
  onToggleArchive,
  onLaunchInference,
}) => {
  const isServing = model.status === 'serving';

  return (
    <div className="space-y-6">
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4 border-b border-neutral-800 pb-4">
        <div>
          <div className="flex items-center gap-2 text-xs font-mono text-neutral-400">
            <span>{model.id}</span>
            <span aria-hidden="true">·</span>
            <span>v{model.version}</span>
            <span aria-hidden="true">·</span>
            <span>Created {model.createdAt.slice(0, 19).replace('T', ' ')}</span>
          </div>
          <h3 className="text-lg font-bold text-white font-mono mt-1">{model.name}</h3>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => onVerify(model)}
            disabled={busyAction !== null}
            className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-mono text-neutral-200 bg-neutral-800 hover:bg-neutral-700 border border-neutral-700 rounded-lg cursor-pointer disabled:opacity-40"
          >
            <Shield className="w-3.5 h-3.5 text-amber-400" />
            <span>Verify SHA-256</span>
          </button>

          <button
            type="button"
            onClick={() => onDownload(model)}
            disabled={busyAction !== null}
            className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-mono text-neutral-200 bg-neutral-800 hover:bg-neutral-700 border border-neutral-700 rounded-lg cursor-pointer disabled:opacity-40"
          >
            <Download className="w-3.5 h-3.5 text-amber-400" />
            <span>Download Weights</span>
          </button>

          <button
            type="button"
            onClick={() => onEvaluate(model)}
            disabled={busyAction !== null}
            className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-mono text-neutral-200 bg-neutral-800 hover:bg-neutral-700 border border-neutral-700 rounded-lg cursor-pointer disabled:opacity-40"
          >
            <RefreshCw className={`w-3.5 h-3.5 text-emerald-400 ${busyAction === 'evaluate' ? 'animate-spin' : ''}`} />
            <span>Run Val Evaluation</span>
          </button>

          <button
            type="button"
            onClick={() => onToggleServingActive(model)}
            disabled={busyAction !== null || Boolean(model.archived)}
            className={`inline-flex items-center gap-1.5 px-3 py-2 text-xs font-mono rounded-lg border cursor-pointer disabled:opacity-40 ${
              isServing
                ? 'text-amber-300 bg-amber-950/40 border-amber-700 hover:bg-amber-900/50'
                : 'text-emerald-300 bg-emerald-950/40 border-emerald-700 hover:bg-emerald-900/50'
            }`}
          >
            <Power className="w-3.5 h-3.5" />
            <span>{isServing ? 'Deactivate Serving' : 'Activate Serving'}</span>
          </button>

          {activeDeployment ? (
            <>
              <button
                type="button"
                onClick={() => onHealthCheck(activeDeployment.id)}
                disabled={busyAction !== null}
                className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-mono text-emerald-300 bg-emerald-950/40 border border-emerald-700 rounded-lg cursor-pointer disabled:opacity-40"
              >
                <Activity className="w-3.5 h-3.5" />
                <span>Health Probe</span>
              </button>
              <button
                type="button"
                onClick={() => onStopDeployment(activeDeployment.id)}
                disabled={busyAction !== null}
                className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-mono text-rose-300 bg-rose-950/50 border border-rose-800 rounded-lg cursor-pointer disabled:opacity-40"
              >
                <Square className="w-3.5 h-3.5" />
                <span>Stop Deployment</span>
              </button>
            </>
          ) : (
            <button
              type="button"
              onClick={() => onDeployLocal(model)}
              disabled={busyAction !== null || Boolean(model.archived)}
              className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-mono text-emerald-300 bg-emerald-950/40 hover:bg-emerald-900/50 border border-emerald-700 rounded-lg cursor-pointer disabled:opacity-40"
            >
              <Activity className="w-3.5 h-3.5" />
              <span>Deploy Endpoint</span>
            </button>
          )}

          <button
            type="button"
            onClick={() => onToggleArchive(model)}
            disabled={busyAction !== null}
            className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-mono text-neutral-400 hover:text-white bg-neutral-950 border border-neutral-800 rounded-lg cursor-pointer disabled:opacity-40"
          >
            <Archive className="w-3.5 h-3.5" />
            <span>{model.archived ? 'Restore' : 'Archive'}</span>
          </button>

          <button
            type="button"
            onClick={() => onLaunchInference(model.id)}
            className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-neutral-950 bg-amber-400 hover:bg-amber-300 rounded-lg cursor-pointer"
          >
            <Play className="w-3.5 h-3.5 fill-current" />
            <span>Open Inference</span>
          </button>
        </div>
      </div>

      {/* Lineage & Hyperparameter Provenance */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        <div className="p-4 bg-neutral-950/70 border border-neutral-800 rounded-lg space-y-2 text-xs font-mono">
          <div className="flex items-center gap-2 text-neutral-400 uppercase font-bold">
            <GitCommit className="w-3.5 h-3.5 text-amber-400" />
            <span>Dataset Lineage</span>
          </div>
          <div className="space-y-1">
            <p className="text-neutral-300">
              Dataset: <span className="text-white font-semibold">{model.datasetName}</span> ({model.datasetId})
            </p>
            <p className="text-neutral-400 break-all">
              Dataset SHA-256: <span className="text-neutral-300">{model.datasetSha256 || 'Not recorded'}</span>
            </p>
            <p className="text-neutral-400 break-all">
              Checkpoint Path: <span className="text-amber-400">{model.checkpointPath}</span>
            </p>
            <p className="text-neutral-400 break-all">
              Model SHA-256: <span className="text-emerald-400">{model.digestSha256}</span>
            </p>
          </div>
        </div>

        <div className="p-4 bg-neutral-950/70 border border-neutral-800 rounded-lg space-y-2 text-xs font-mono">
          <div className="flex items-center gap-2 text-neutral-400 uppercase font-bold">
            <Cpu className="w-3.5 h-3.5 text-amber-400" />
            <span>LoRA Adapter Configuration</span>
          </div>
          {model.loraConfig ? (
            <div className="grid grid-cols-2 gap-2 text-neutral-300">
              <div>
                <span className="text-neutral-500">Base Model:</span> {model.loraConfig.baseModel}
              </div>
              <div>
                <span className="text-neutral-500">Quantization:</span> {model.loraConfig.quantization}
              </div>
              <div>
                <span className="text-neutral-500">Rank / Alpha:</span> r={model.loraConfig.rank} / α={model.loraConfig.alpha}
              </div>
              <div>
                <span className="text-neutral-500">Epochs / LR:</span> {model.loraConfig.epochs} / {model.loraConfig.learningRate}
              </div>
              <div className="col-span-2 text-neutral-400">
                <span className="text-neutral-500">Target Modules:</span>{' '}
                {(model.loraConfig.targetModules || []).join(', ') || 'q_proj, v_proj'}
              </div>
            </div>
          ) : (
            <div className="flex items-center gap-2 text-neutral-500">
              <Box className="w-3.5 h-3.5" />
              <span>Base profile: {model.baseModel}</span>
            </div>
          )}
        </div>
      </div>

      {/* Honest Computed Metrics Strip */}
      <div className="grid grid-cols-2 sm:grid-cols-5 gap-3 text-left font-mono">
        <div className="p-3 bg-neutral-950 border border-neutral-800 rounded-lg">
          <span className="text-[10px] text-neutral-500 uppercase">Val Loss / PPL</span>
          <p className="text-sm font-bold text-amber-400 mt-0.5 tabular-nums">
            {model.evalScore.valLoss != null ? model.evalScore.valLoss.toFixed(4) : '—'} · PPL{' '}
            {model.evalScore.perplexity ?? '—'}
          </p>
        </div>
        <div className="p-3 bg-neutral-950 border border-neutral-800 rounded-lg">
          <span className="text-[10px] text-neutral-500 uppercase">Token Overlap F1</span>
          <p className="text-sm font-bold text-white mt-0.5 tabular-nums">
            {model.evalScore.tokenOverlapF1 != null
              ? `${(model.evalScore.tokenOverlapF1 * 100).toFixed(1)}%`
              : 'Run Eval'}
          </p>
        </div>
        <div className="p-3 bg-neutral-950 border border-neutral-800 rounded-lg">
          <span className="text-[10px] text-neutral-500 uppercase">PII Leak Check</span>
          <p className="text-sm font-bold text-emerald-400 mt-0.5">{model.evalScore.toxicityCheck}</p>
        </div>
        <div className="p-3 bg-neutral-950 border border-neutral-800 rounded-lg">
          <span className="text-[10px] text-neutral-500 uppercase">P95 Latency</span>
          <p className="text-sm font-bold text-white mt-0.5 tabular-nums">
            {model.evalScore.latencyMs != null ? `${model.evalScore.latencyMs} ms` : 'Run Eval'}
          </p>
        </div>
        <div className="p-3 bg-neutral-950 border border-neutral-800 rounded-lg">
          <span className="text-[10px] text-neutral-500 uppercase">Benchmark Scope</span>
          <p className="text-[11px] font-medium text-neutral-400 mt-0.5">{model.evalScore.mmluDelta}</p>
        </div>
      </div>
    </div>
  );
};
