import React from 'react';
import { Send, Sliders, Square } from 'lucide-react';

interface PromptEditorProps {
  prompt: string;
  onChangePrompt: (v: string) => void;
  systemPrompt: string;
  onChangeSystemPrompt: (v: string) => void;
  temperature: number;
  onChangeTemperature: (v: number) => void;
  maxTokens: number;
  onChangeMaxTokens: (v: number) => void;
  useStreaming: boolean;
  onChangeStreaming: (v: boolean) => void;
  provider: 'local-lora' | 'ollama' | 'gemini';
  authorizeGemini: boolean;
  onChangeAuthorizeGemini: (v: boolean) => void;
  isLoading: boolean;
  isHe: boolean;
  onSubmit: (e: React.FormEvent) => void;
  onStopGeneration: () => void;
}

export const PromptEditor: React.FC<PromptEditorProps> = ({
  prompt,
  onChangePrompt,
  systemPrompt,
  onChangeSystemPrompt,
  temperature,
  onChangeTemperature,
  maxTokens,
  onChangeMaxTokens,
  useStreaming,
  onChangeStreaming,
  provider,
  authorizeGemini,
  onChangeAuthorizeGemini,
  isLoading,
  isHe,
  onSubmit,
  onStopGeneration,
}) => {
  return (
    <div className="space-y-4">
      <form onSubmit={onSubmit} className="flex gap-2">
        <input
          type="text"
          placeholder={isHe ? 'הקלד בקשה למודל...' : 'Send prompt to your persisted model...'}
          value={prompt}
          onChange={(e) => onChangePrompt(e.target.value)}
          disabled={isLoading}
          className="flex-1 px-4 py-2.5 text-xs font-mono bg-neutral-900 border border-neutral-700 rounded-xl text-white"
        />
        {isLoading ? (
          <button
            type="button"
            onClick={onStopGeneration}
            className="px-5 py-2.5 text-xs font-semibold text-rose-200 bg-rose-900/80 hover:bg-rose-800 border border-rose-700 rounded-xl cursor-pointer flex items-center gap-1.5"
          >
            <Square className="w-3.5 h-3.5 fill-current" />
            <span>Stop Generation</span>
          </button>
        ) : (
          <button
            type="submit"
            disabled={!prompt.trim()}
            className="px-5 py-2.5 text-xs font-semibold text-neutral-950 bg-amber-400 hover:bg-amber-300 disabled:opacity-40 rounded-xl cursor-pointer flex items-center gap-1.5"
          >
            <span>Generate</span>
            <Send className="w-3.5 h-3.5" />
          </button>
        )}
      </form>

      <div className="bg-neutral-900 border border-neutral-800 rounded-xl p-4 space-y-4">
        <div className="flex items-center gap-1.5 border-b border-neutral-800 pb-2 text-xs font-bold text-white font-mono">
          <Sliders className="w-3.5 h-3.5 text-amber-400" />
          <span>Sampling & Execution Controls</span>
        </div>

        {provider === 'gemini' && (
          <label className="flex items-start gap-2 p-2.5 bg-amber-950/30 border border-amber-500/40 rounded-lg text-[11px] font-mono text-amber-200 cursor-pointer">
            <input
              type="checkbox"
              checked={authorizeGemini}
              onChange={(e) => onChangeAuthorizeGemini(e.target.checked)}
              className="mt-0.5 accent-amber-400"
            />
            <span>Authorize sending prompt to external Gemini API (no PII recommended).</span>
          </label>
        )}

        <div className="grid grid-cols-1 md:grid-cols-3 gap-4 items-center">
          <label className="flex items-center gap-2 text-xs font-mono text-neutral-300 cursor-pointer">
            <input
              type="checkbox"
              checked={useStreaming}
              onChange={(e) => onChangeStreaming(e.target.checked)}
              className="accent-amber-400"
            />
            <span>SSE Token Streaming</span>
          </label>

          <div>
            <div className="flex justify-between text-xs font-mono text-neutral-400 mb-1">
              <span>Temperature</span>
              <span className="text-amber-400">{temperature}</span>
            </div>
            <input
              type="range"
              min="0.1"
              max="1.2"
              step="0.05"
              value={temperature}
              onChange={(e) => onChangeTemperature(parseFloat(e.target.value))}
              className="w-full accent-amber-400"
            />
          </div>

          <div>
            <div className="flex justify-between text-xs font-mono text-neutral-400 mb-1">
              <span>Max Tokens</span>
              <span className="text-amber-400">{maxTokens}</span>
            </div>
            <input
              type="range"
              min="64"
              max="1024"
              step="32"
              value={maxTokens}
              onChange={(e) => onChangeMaxTokens(parseInt(e.target.value, 10))}
              className="w-full accent-amber-400"
            />
          </div>
        </div>

        <div>
          <label className="block text-xs font-mono text-neutral-400 mb-1">System Instruction</label>
          <textarea
            rows={2}
            value={systemPrompt}
            onChange={(e) => onChangeSystemPrompt(e.target.value)}
            className="w-full p-2 text-xs font-mono bg-neutral-950 border border-neutral-700 rounded-lg text-neutral-300"
          />
        </div>
      </div>
    </div>
  );
};
