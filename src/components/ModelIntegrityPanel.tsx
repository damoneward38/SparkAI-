import React, { useEffect, useState } from 'react';
import { CheckCircle2, FileWarning, RefreshCw, ShieldCheck } from 'lucide-react';
import {
  evaluateRegistryModel,
  listModelEvaluations,
  verifyModelArtifact,
} from '../lib/ModelRegistryService';
import type { ModelEvalScore, ModelRecord } from '../types';

interface ModelIntegrityPanelProps {
  model: ModelRecord;
  onModelUpdated: () => void;
}

export const ModelIntegrityPanel: React.FC<ModelIntegrityPanelProps> = ({
  model,
  onModelUpdated,
}) => {
  const [verifying, setVerifying] = useState(false);
  const [evaluating, setEvaluating] = useState(false);
  const [verifyInfo, setVerifyInfo] = useState<{
    verified: boolean;
    storedSha256: string;
    computedSha256: string | null;
    fileExists: boolean;
  } | null>(null);
  const [evalRuns, setEvalRuns] = useState<
    {
      id: string;
      status: string;
      metrics: ModelEvalScore;
      samples: { prompt: string; expected: string; predictedTokens: string[]; tokenF1: number }[];
      createdAt: string;
      completedAt: string | null;
    }[]
  >([]);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const loadEvalHistory = async () => {
    try {
      const list = await listModelEvaluations(model.id);
      setEvalRuns(list);
    } catch {
      // ignore if empty or offline
    }
  };

  useEffect(() => {
    setVerifyInfo(null);
    loadEvalHistory();
  }, [model.id]);

  const handleVerify = async () => {
    setVerifying(true);
    setErrorMsg(null);
    try {
      const res = await verifyModelArtifact(model.id);
      setVerifyInfo(res);
    } catch (err: any) {
      setErrorMsg(err?.message || 'Artifact verification failed.');
    } finally {
      setVerifying(false);
    }
  };

  const handleEvaluate = async () => {
    setEvaluating(true);
    setErrorMsg(null);
    try {
      await evaluateRegistryModel(model.id);
      await loadEvalHistory();
      onModelUpdated();
    } catch (err: any) {
      setErrorMsg(err?.message || 'Evaluation run failed.');
    } finally {
      setEvaluating(false);
    }
  };

  const latestRun = evalRuns[0];

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-neutral-800 pb-3">
        <div className="flex items-center gap-2 text-xs font-mono font-bold text-white">
          <ShieldCheck className="w-4 h-4 text-amber-400" />
          <span>Cryptographic Artifact Integrity & Validation Evaluations</span>
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={handleVerify}
            disabled={verifying || evaluating}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-mono text-neutral-200 bg-neutral-800 hover:bg-neutral-700 border border-neutral-700 rounded-lg cursor-pointer disabled:opacity-40"
          >
            <RefreshCw className={`w-3.5 h-3.5 text-amber-400 ${verifying ? 'animate-spin' : ''}`} />
            <span>{verifying ? 'Verifying Disk File...' : 'Run SHA-256 Disk Check'}</span>
          </button>
          <button
            type="button"
            onClick={handleEvaluate}
            disabled={verifying || evaluating}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-bold text-neutral-950 bg-emerald-400 hover:bg-emerald-300 rounded-lg cursor-pointer disabled:opacity-40"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${evaluating ? 'animate-spin' : ''}`} />
            <span>{evaluating ? 'Evaluating Val Split...' : 'Execute Val Evaluation'}</span>
          </button>
        </div>
      </div>

      {errorMsg && (
        <div className="p-3 bg-rose-950/60 border border-rose-700 rounded-lg text-xs font-mono text-rose-200">
          {errorMsg}
        </div>
      )}

      <div className="p-4 bg-neutral-950 border border-neutral-800 rounded-xl space-y-2 text-xs font-mono">
        <div className="flex items-center justify-between">
          <span className="text-neutral-400 uppercase font-bold">On-Disk Digest Audit</span>
          {verifyInfo && (
            <span
              className={`px-2 py-0.5 text-[10px] font-bold rounded ${
                verifyInfo.verified ? 'bg-emerald-500/20 text-emerald-300' : 'bg-rose-500/20 text-rose-300'
              }`}
            >
              {verifyInfo.verified ? 'VERIFIED MATCH' : 'MISMATCH / MISSING'}
            </span>
          )}
        </div>
        <p className="text-neutral-400 break-all">
          Stored SHA-256: <span className="text-neutral-200">{model.digestSha256}</span>
        </p>
        {verifyInfo ? (
          <>
            <p className="text-neutral-400 break-all">
              Computed Disk SHA-256:{' '}
              <span className={verifyInfo.verified ? 'text-emerald-400' : 'text-rose-400'}>
                {verifyInfo.computedSha256 || 'File missing on disk'}
              </span>
            </p>
            <p className="text-neutral-400">
              File Exists on Disk: <strong>{String(verifyInfo.fileExists)}</strong>
            </p>
          </>
        ) : (
          <p className="text-neutral-500">
            Click &quot;Run SHA-256 Disk Check&quot; to hash the saved adapter_weights.json file in real time.
          </p>
        )}
      </div>

      <div className="space-y-3">
        <div className="flex items-center justify-between text-xs font-mono">
          <span className="text-neutral-400 uppercase font-bold">
            Recorded Evaluation Runs ({evalRuns.length})
          </span>
          {latestRun && (
            <span className="text-neutral-500">
              Latest: {latestRun.id} ({latestRun.createdAt.slice(0, 19).replace('T', ' ')})
            </span>
          )}
        </div>

        {evalRuns.length === 0 ? (
          <div className="p-4 bg-neutral-950 border border-neutral-800 rounded-xl flex items-center gap-2 text-xs font-mono text-neutral-400">
            <FileWarning className="w-4 h-4 text-amber-400 shrink-0" />
            <span>No validation-split evaluations executed yet. Click &quot;Execute Val Evaluation&quot;.</span>
          </div>
        ) : (
          <div className="space-y-3">
            {evalRuns.slice(0, 4).map((run) => (
              <div
                key={run.id}
                className="p-4 bg-neutral-950 border border-neutral-800 rounded-xl space-y-2 text-xs font-mono"
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <CheckCircle2 className="w-3.5 h-3.5 text-emerald-400" />
                    <span className="text-white font-bold">{run.id}</span>
                  </div>
                  <span className="text-neutral-400">
                    Val Loss: <strong className="text-amber-400">{run.metrics.valLoss ?? '—'}</strong> · Token-F1:{' '}
                    <strong className="text-white">{run.metrics.tokenOverlapF1 ?? '—'}</strong> · PII Leaks:{' '}
                    <strong className="text-emerald-400">{run.metrics.safetyLeakCount ?? 0}</strong> · Latency:{' '}
                    <strong className="text-white">{run.metrics.latencyMs ?? '—'}ms</strong>
                  </span>
                </div>

                {run.samples && run.samples.length > 0 && (
                  <div className="space-y-1.5 pt-2 border-t border-neutral-900">
                    {run.samples.map((s, idx) => (
                      <div key={idx} className="p-2.5 bg-neutral-900/80 rounded border border-neutral-800/80 space-y-0.5">
                        <div className="flex justify-between text-amber-400">
                          <span className="truncate max-w-xl">Prompt: {s.prompt}</span>
                          <span>F1: {s.tokenF1}</span>
                        </div>
                        <div className="text-neutral-400 truncate">Expected: {s.expected}</div>
                        <div className="text-emerald-400">Predicted Top Tokens: {s.predictedTokens.join(', ')}</div>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
};
