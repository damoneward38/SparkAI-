import React, { useState } from 'react';
import { ModelRecord, Language } from '../types';
import { Box, Download, Play, CheckCircle2, Shield, Clock, ExternalLink, HardDrive } from 'lucide-react';

interface ModelRegistryProps {
  models: ModelRecord[];
  activeModelId: string;
  onSelectModel: (modelId: string) => void;
  onLaunchInference: (modelId: string) => void;
  onToggleServing: (modelId: string) => void;
  lang: Language;
}

export const ModelRegistry: React.FC<ModelRegistryProps> = ({
  models,
  activeModelId,
  onSelectModel,
  onLaunchInference,
  onToggleServing,
  lang,
}) => {
  const isHe = lang === 'he';
  const [selectedModel, setSelectedModel] = useState<ModelRecord>(
    models.find((m) => m.id === activeModelId) || models[0]
  );
  const [downloadSuccess, setDownloadSuccess] = useState<string | null>(null);

  const handleDownloadCheckpoint = (model: ModelRecord) => {
    const configData = {
      model_name: model.name,
      base_model_name_or_path: model.baseModel,
      checkpoint_s3_uri: model.checkpointS3,
      sha256_digest: model.digestSha256,
      peft_type: 'LORA',
      r: 16,
      lora_alpha: 32,
      lora_dropout: 0.05,
      target_modules: ['q_proj', 'v_proj', 'k_proj', 'o_proj'],
      dataset_reference: model.datasetName,
      created_at: model.createdAt,
    };

    const blob = new Blob([JSON.stringify(configData, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${model.name}_adapter_config.json`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);

    setDownloadSuccess(model.id);
    setTimeout(() => setDownloadSuccess(null), 3000);
  };

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-neutral-800 pb-5">
        <div>
          <h2 className="text-xl font-bold text-white tracking-tight">
            {isHe ? 'מרשם מודלים ותמונות מצב קריפטוגרפיות' : 'Model Registry & Versioning Vault'}
          </h2>
          <p className="text-sm text-neutral-400 mt-1">
            {isHe
              ? 'תמונות מצב חתומות בגיבוב SHA-256, נתיבי S3 עמידים ודוחות הערכת ביצועים.'
              : 'Immutable snapshots, cryptographic weights digests, and isolated endpoint provisioning.'}
          </p>
        </div>

        <div className="flex items-center gap-2">
          <span className="text-xs font-mono text-neutral-400">
            {models.length} {isHe ? 'מודלים רשומים' : 'registered snapshots'}
          </span>
        </div>
      </div>

      {/* Model Cards Grid */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        {models.map((model) => {
          const isSelected = selectedModel?.id === model.id;
          const isServing = model.status === 'serving';

          return (
            <div
              key={model.id}
              onClick={() => {
                setSelectedModel(model);
                onSelectModel(model.id);
              }}
              className={`p-5 rounded-xl border transition-all cursor-pointer text-left relative ${
                isSelected
                  ? 'bg-neutral-900 border-amber-500/60 shadow-lg shadow-amber-500/5'
                  : 'bg-neutral-900/60 border-neutral-800 hover:border-neutral-700'
              }`}
            >
              <div className="flex items-start justify-between gap-2">
                <span className="font-mono text-xs text-neutral-400">v{model.version}</span>
                <span
                  className={`text-xs font-mono font-semibold ${
                    isServing ? 'text-emerald-400' : 'text-neutral-400'
                  }`}
                >
                  {isServing ? '● ACTIVE SERVING' : 'READY IN S3'}
                </span>
              </div>

              <h3 className="text-sm font-bold text-white mt-2 truncate font-mono">
                {model.name}
              </h3>

              <div className="mt-2 space-y-1 text-xs text-neutral-400 font-mono">
                <p className="truncate">Base: {model.baseModel}</p>
                <p className="truncate text-neutral-500">Dataset: {model.datasetName}</p>
              </div>

              <div className="mt-4 pt-3 border-t border-neutral-800/80 flex items-center justify-between text-xs font-mono">
                <span className="text-amber-400">{model.evalScore.domainAccuracy}</span>
                <span className="text-neutral-500 tabular-nums">{model.evalScore.latencyMs}ms</span>
              </div>
            </div>
          );
        })}
      </div>

      {/* Selected Model Deep Inspection */}
      {selectedModel && (
        <div className="bg-neutral-900 border border-neutral-800 rounded-xl p-6 space-y-6">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-neutral-800 pb-4">
            <div>
              <div className="flex items-center gap-2 text-xs font-mono text-neutral-400">
                <span>{selectedModel.id}</span>
                <span aria-hidden="true">·</span>
                <span className="text-neutral-500">Recorded {selectedModel.createdAt}</span>
              </div>
              <h3 className="text-lg font-bold text-white font-mono mt-1">
                {selectedModel.name}
              </h3>
            </div>

            <div className="flex flex-wrap items-center gap-3">
              <button
                onClick={() => handleDownloadCheckpoint(selectedModel)}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium text-neutral-200 bg-neutral-800 hover:bg-neutral-700 border border-neutral-700 rounded-lg transition-colors cursor-pointer"
              >
                <Download className="w-3.5 h-3.5 text-amber-400" />
                <span>
                  {downloadSuccess === selectedModel.id
                    ? isHe
                      ? 'הורד בהצלחה!'
                      : 'Config Downloaded!'
                    : isHe
                    ? 'הורד קובץ מתאם (JSON)'
                    : 'Download Adapter Config'}
                </span>
              </button>

              <button
                onClick={() => onToggleServing(selectedModel.id)}
                className={`inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium rounded-lg border transition-colors cursor-pointer ${
                  selectedModel.status === 'serving'
                    ? 'bg-emerald-950/40 text-emerald-300 border-emerald-700'
                    : 'bg-neutral-800 text-neutral-300 border-neutral-700 hover:border-neutral-600'
                }`}
              >
                <span>
                  {selectedModel.status === 'serving'
                    ? isHe
                      ? 'פעיל בהסקה (Active Serving)'
                      : 'Serving on Port 11434'
                    : isHe
                    ? 'הפעל שרת הסקה'
                    : 'Provision Serving Worker'}
                </span>
              </button>

              <button
                onClick={() => onLaunchInference(selectedModel.id)}
                className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-neutral-950 bg-amber-400 hover:bg-amber-300 rounded-lg transition-colors cursor-pointer shadow-sm"
              >
                <Play className="w-3.5 h-3.5 fill-current" />
                <span>{isHe ? 'שגר ללוח ההסקה' : 'Launch in Live Playground'}</span>
              </button>
            </div>
          </div>

          {/* Cryptographic Details & Storage */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div className="p-4 bg-neutral-950/70 border border-neutral-800 rounded-lg space-y-2">
              <span className="text-xs font-mono text-neutral-400 uppercase">
                {isHe ? 'מיקום מאגר ה-S3' : 'S3 Checkpoint Key'}
              </span>
              <p className="text-xs text-amber-400 font-mono break-all">
                {selectedModel.checkpointS3}
              </p>
            </div>

            <div className="p-4 bg-neutral-950/70 border border-neutral-800 rounded-lg space-y-2">
              <span className="text-xs font-mono text-neutral-400 uppercase">
                {isHe ? 'חתימת גיבוב SHA-256' : 'Cryptographic SHA-256 Digest'}
              </span>
              <p className="text-xs text-neutral-300 font-mono break-all">
                {selectedModel.digestSha256}
              </p>
            </div>
          </div>

          {/* Benchmark Metrics Strip */}
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-4 text-left">
            <div className="p-3 bg-neutral-950 border border-neutral-800 rounded-lg">
              <span className="text-xs text-neutral-500 font-mono uppercase">{isHe ? 'שיפור MMLU' : 'MMLU Elev'}</span>
              <p className="text-base font-bold text-amber-400 font-mono mt-0.5">
                {selectedModel.evalScore.mmluDelta}
              </p>
            </div>
            <div className="p-3 bg-neutral-950 border border-neutral-800 rounded-lg">
              <span className="text-xs text-neutral-500 font-mono uppercase">{isHe ? 'חסימת רעילות' : 'Toxicity Shield'}</span>
              <p className="text-base font-bold text-emerald-400 font-mono mt-0.5">
                {selectedModel.evalScore.toxicityReduction}
              </p>
            </div>
            <div className="p-3 bg-neutral-950 border border-neutral-800 rounded-lg">
              <span className="text-xs text-neutral-500 font-mono uppercase">{isHe ? 'דיוק בתחום' : 'Domain F1/Acc'}</span>
              <p className="text-base font-bold text-white font-mono mt-0.5">
                {selectedModel.evalScore.domainAccuracy}
              </p>
            </div>
            <div className="p-3 bg-neutral-950 border border-neutral-800 rounded-lg">
              <span className="text-xs text-neutral-500 font-mono uppercase">{isHe ? 'זמן תגובה' : 'P95 Latency'}</span>
              <p className="text-base font-bold text-white font-mono mt-0.5 tabular-nums">
                {selectedModel.evalScore.latencyMs} ms
              </p>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
