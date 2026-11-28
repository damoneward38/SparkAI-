import React from 'react';
import { Columns, RefreshCw } from 'lucide-react';
import type { InferenceProviderStatus, ModelRecord } from '../types';

interface ModelSelectorProps {
  models: ModelRecord[];
  activeModel: ModelRecord;
  onSelectModel: (id: string) => void;
  provider: 'local-lora' | 'ollama' | 'gemini';
  onChangeProvider: (p: 'local-lora' | 'ollama' | 'gemini') => void;
  providerStatus: InferenceProviderStatus | null;
  loadingProviders: boolean;
  onRefreshProviders: () => void;
  compareMode: boolean;
  onToggleCompare: () => void;
}

export const ModelSelector: React.FC<ModelSelectorProps> = ({
  models,
  activeModel,
  onSelectModel,
  provider,
  onChangeProvider,
  providerStatus,
  loadingProviders,
  onRefreshProviders,
  compareMode,
  onToggleCompare,
}) => {
  const ollama = providerStatus?.ollama;
  const gemini = providerStatus?.gemini;

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center gap-3">
        <select
          value={activeModel.id}
          onChange={(e) => onSelectModel(e.target.value)}
          className="px-3 py-1.5 text-xs font-mono bg-neutral-900 border border-neutral-700 rounded-lg text-amber-400 cursor-pointer"
        >
          {models.map((m) => (
            <option key={m.id} value={m.id}>
              {m.name} ({m.status})
            </option>
          ))}
        </select>

        <select
          value={provider}
          onChange={(e) => onChangeProvider(e.target.value as 'local-lora' | 'ollama' | 'gemini')}
          className="px-3 py-1.5 text-xs font-mono bg-neutral-900 border border-neutral-700 rounded-lg text-white cursor-pointer"
        >
          <option value="local-lora">Local LoRA Weights (Isolated)</option>
          <option value="ollama">Ollama Local Host (OLLAMA_BASE_URL)</option>
          <option value="gemini">External Gemini API (Opt-In)</option>
        </select>

        <button
          type="button"
          onClick={onToggleCompare}
          className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-lg border cursor-pointer ${
            compareMode
              ? 'bg-amber-400/20 text-amber-300 border-amber-400/50'
              : 'bg-neutral-900 text-neutral-400 border-neutral-800 hover:text-white'
          }`}
        >
          <Columns className="w-3.5 h-3.5" />
          <span>{compareMode ? 'Compare Base Active' : `Compare vs ${activeModel.baseModel}`}</span>
        </button>

        <button
          type="button"
          onClick={onRefreshProviders}
          disabled={loadingProviders}
          className="inline-flex items-center gap-1.5 px-2.5 py-1.5 text-[11px] font-mono text-neutral-300 bg-neutral-900 border border-neutral-800 hover:border-neutral-700 rounded-lg cursor-pointer"
        >
          <RefreshCw className={`w-3 h-3 text-amber-400 ${loadingProviders ? 'animate-spin' : ''}`} />
          <span>Probe Providers</span>
        </button>
      </div>

      {/* Live Provider Status Bar (Truthful runtime probes; no silent fallbacks) */}
      {providerStatus && (
        <div className="grid grid-cols-1 md:grid-cols-3 gap-2 text-[11px] font-mono">
          <div className="p-2.5 bg-neutral-900/90 border border-neutral-800 rounded-lg flex items-center justify-between gap-2">
            <span className="text-neutral-300">Local LoRA</span>
            <span className="px-2 py-0.5 rounded bg-emerald-500/20 text-emerald-300 font-bold">
              {providerStatus.localLora.status}
            </span>
          </div>

          <div className="p-2.5 bg-neutral-900/90 border border-neutral-800 rounded-lg flex items-center justify-between gap-2">
            <span className="text-neutral-300 truncate">
              Ollama{ollama?.models?.length ? ` (${ollama.models.length} models)` : ''}
            </span>
            <span
              className={`px-2 py-0.5 rounded font-bold shrink-0 ${
                ollama?.status === 'HEALTHY'
                  ? 'bg-emerald-500/20 text-emerald-300'
                  : ollama?.status === 'UNREACHABLE'
                  ? 'bg-rose-500/20 text-rose-300'
                  : 'bg-neutral-800 text-neutral-400'
              }`}
            >
              {ollama?.status || 'NOT CONFIGURED'}
            </span>
          </div>

          <div className="p-2.5 bg-neutral-900/90 border border-neutral-800 rounded-lg flex items-center justify-between gap-2">
            <span className="text-neutral-300">External Gemini</span>
            <span
              className={`px-2 py-0.5 rounded font-bold shrink-0 ${
                gemini?.configured ? 'bg-amber-500/20 text-amber-300' : 'bg-neutral-800 text-neutral-400'
              }`}
            >
              {gemini?.configured ? 'CONFIGURED (Opt-In)' : 'NOT CONFIGURED'}
            </span>
          </div>
        </div>
      )}

      {provider === 'ollama' && ollama && ollama.status !== 'HEALTHY' && (
        <div className="p-2.5 bg-amber-950/30 border border-amber-700/50 rounded-lg text-[11px] font-mono text-amber-200">
          Ollama status is <strong>{ollama.status}</strong>
          {ollama.error ? ` (${ollama.error})` : ''}. SparkAI does not silently route Ollama requests to another provider.
        </div>
      )}
    </div>
  );
};
