import React, { useState } from 'react';
import { GitCompare } from 'lucide-react';
import type { ModelRecord } from '../types';

interface ModelComparisonProps {
  models: ModelRecord[];
  defaultModelId: string;
}

export const ModelComparison: React.FC<ModelComparisonProps> = ({ models, defaultModelId }) => {
  const [modelAId, setModelAId] = useState<string>(defaultModelId);
  const [modelBId, setModelBId] = useState<string>(
    models.find((m) => m.id !== defaultModelId)?.id || defaultModelId
  );

  const modelA = models.find((m) => m.id === modelAId) || models[0];
  const modelB = models.find((m) => m.id === modelBId) || models[0];

  if (models.length === 0) {
    return (
      <p className="text-xs font-mono text-neutral-500">
        Train at least one model to inspect registry comparison metrics.
      </p>
    );
  }

  const rows = [
    {
      label: 'Registry Status',
      a: modelA.status.toUpperCase(),
      b: modelB.status.toUpperCase(),
    },
    {
      label: 'Base Architecture',
      a: modelA.baseModel,
      b: modelB.baseModel,
    },
    {
      label: 'Training Dataset',
      a: modelA.datasetName,
      b: modelB.datasetName,
    },
    {
      label: 'LoRA Rank / Alpha',
      a: modelA.loraConfig ? `r=${modelA.loraConfig.rank}, α=${modelA.loraConfig.alpha}` : '—',
      b: modelB.loraConfig ? `r=${modelB.loraConfig.rank}, α=${modelB.loraConfig.alpha}` : '—',
    },
    {
      label: 'Validation Loss',
      a: modelA.evalScore.valLoss != null ? modelA.evalScore.valLoss.toFixed(4) : 'Not evaluated',
      b: modelB.evalScore.valLoss != null ? modelB.evalScore.valLoss.toFixed(4) : 'Not evaluated',
    },
    {
      label: 'Perplexity (PPL)',
      a: modelA.evalScore.perplexity != null ? String(modelA.evalScore.perplexity) : 'Not evaluated',
      b: modelB.evalScore.perplexity != null ? String(modelB.evalScore.perplexity) : 'Not evaluated',
    },
    {
      label: 'Token Overlap F1',
      a:
        modelA.evalScore.tokenOverlapF1 != null
          ? `${(modelA.evalScore.tokenOverlapF1 * 100).toFixed(1)}%`
          : 'Not evaluated',
      b:
        modelB.evalScore.tokenOverlapF1 != null
          ? `${(modelB.evalScore.tokenOverlapF1 * 100).toFixed(1)}%`
          : 'Not evaluated',
    },
    {
      label: 'PII Safety Leaks',
      a:
        modelA.evalScore.safetyLeakCount != null
          ? String(modelA.evalScore.safetyLeakCount)
          : modelA.evalScore.toxicityCheck,
      b:
        modelB.evalScore.safetyLeakCount != null
          ? String(modelB.evalScore.safetyLeakCount)
          : modelB.evalScore.toxicityCheck,
    },
    {
      label: 'Measured P95 Latency',
      a: modelA.evalScore.latencyMs != null ? `${modelA.evalScore.latencyMs} ms` : 'Not evaluated',
      b: modelB.evalScore.latencyMs != null ? `${modelB.evalScore.latencyMs} ms` : 'Not evaluated',
    },
    {
      label: 'Artifact Digest Prefix',
      a: `${modelA.digestSha256.slice(0, 18)}…`,
      b: `${modelB.digestSha256.slice(0, 18)}…`,
    },
  ];

  return (
    <div className="space-y-4">
      <div className="flex items-center gap-2 border-b border-neutral-800 pb-3 text-xs font-mono font-bold text-white">
        <GitCompare className="w-4 h-4 text-amber-400" />
        <span>Side-by-Side Registry Metric Comparison</span>
      </div>

      {models.length < 2 && (
        <div className="p-3 bg-neutral-950 border border-neutral-800 rounded-lg text-xs font-mono text-neutral-400">
          Only 1 model is registered right now — train a second run or hyperparameter profile to compare side by side.
        </div>
      )}

      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs font-mono">
        <div>
          <label className="block text-[11px] text-neutral-400 mb-1">Model A</label>
          <select
            value={modelA.id}
            onChange={(e) => setModelAId(e.target.value)}
            className="w-full px-3 py-2 bg-neutral-950 border border-neutral-700 rounded-lg text-amber-400"
          >
            {models.map((m) => (
              <option key={m.id} value={m.id}>
                {m.name} (v{m.version})
              </option>
            ))}
          </select>
        </div>

        <div>
          <label className="block text-[11px] text-neutral-400 mb-1">Model B</label>
          <select
            value={modelB.id}
            onChange={(e) => setModelBId(e.target.value)}
            className="w-full px-3 py-2 bg-neutral-950 border border-neutral-700 rounded-lg text-emerald-400"
          >
            {models.map((m) => (
              <option key={m.id} value={m.id}>
                {m.name} (v{m.version})
              </option>
            ))}
          </select>
        </div>
      </div>

      <div className="overflow-x-auto border border-neutral-800 rounded-xl">
        <table className="w-full text-left text-xs font-mono">
          <thead className="bg-neutral-950 text-neutral-400 uppercase border-b border-neutral-800">
            <tr>
              <th className="px-4 py-2.5">Metric / Property</th>
              <th className="px-4 py-2.5 text-amber-400">{modelA.name}</th>
              <th className="px-4 py-2.5 text-emerald-400">{modelB.name}</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-neutral-800/70 text-neutral-200">
            {rows.map((r) => (
              <tr key={r.label}>
                <td className="px-4 py-2.5 text-neutral-400">{r.label}</td>
                <td className="px-4 py-2.5 tabular-nums">{r.a}</td>
                <td className="px-4 py-2.5 tabular-nums">{r.b}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
};
