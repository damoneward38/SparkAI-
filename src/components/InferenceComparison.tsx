import React from 'react';
import { Sparkles } from 'lucide-react';
import type { InferenceMessage, ModelRecord } from '../types';

interface InferenceComparisonProps {
  activeModel: ModelRecord;
  provider: string;
  compareMode: boolean;
  isLoading: boolean;
  messages: InferenceMessage[];
  baseMessages: InferenceMessage[];
}

export const InferenceComparison: React.FC<InferenceComparisonProps> = ({
  activeModel,
  provider,
  compareMode,
  isLoading,
  messages,
  baseMessages,
}) => {
  return (
    <div className={`grid gap-4 ${compareMode ? 'grid-cols-1 md:grid-cols-2' : 'grid-cols-1'}`}>
      <div className="bg-neutral-900 border border-neutral-800 rounded-xl flex flex-col h-[440px]">
        <div className="p-3 border-b border-neutral-800 bg-neutral-950/40 rounded-t-xl flex items-center justify-between text-xs font-mono">
          <span className="font-bold text-white truncate">{activeModel.name}</span>
          <span className="text-amber-400 uppercase">{provider}</span>
        </div>
        <div className="flex-1 p-4 overflow-y-auto space-y-4">
          {messages.map((msg) => (
            <div key={msg.id} className={`flex flex-col ${msg.role === 'user' ? 'items-end' : 'items-start'}`}>
              <div
                className={`max-w-[85%] rounded-2xl px-4 py-2.5 text-xs leading-relaxed ${
                  msg.role === 'user'
                    ? 'bg-amber-400 text-neutral-950 font-medium'
                    : 'bg-neutral-950 border border-neutral-800 text-neutral-200'
                }`}
              >
                <p className="whitespace-pre-wrap font-mono">{msg.content}</p>
              </div>
              {msg.role === 'assistant' && msg.latencyMs != null && (
                <div className="mt-1 flex items-center gap-2 text-[10px] font-mono text-neutral-500">
                  <span>{msg.provider}</span>
                  <span>·</span>
                  <span>{msg.latencyMs}ms</span>
                  <span>·</span>
                  <span>{msg.tokens} tok</span>
                </div>
              )}
            </div>
          ))}
          {isLoading && (
            <div className="flex items-center gap-2 text-xs font-mono text-neutral-400">
              <Sparkles className="w-3.5 h-3.5 text-amber-400 animate-spin" />
              <span>Running inference...</span>
            </div>
          )}
        </div>
      </div>

      {compareMode && (
        <div className="bg-neutral-900 border border-neutral-800 rounded-xl flex flex-col h-[440px]">
          <div className="p-3 border-b border-neutral-800 bg-neutral-950/40 rounded-t-xl flex items-center justify-between text-xs font-mono">
            <span className="font-bold text-neutral-300 truncate">Untuned Base ({activeModel.baseModel})</span>
            <span className="text-neutral-500">Reference</span>
          </div>
          <div className="flex-1 p-4 overflow-y-auto space-y-4">
            {baseMessages.length === 0 ? (
              <p className="text-xs font-mono text-neutral-500">
                Send a prompt to compare untuned base behavior against your LoRA weights.
              </p>
            ) : (
              baseMessages.map((msg) => (
                <div key={msg.id} className={`flex flex-col ${msg.role === 'user' ? 'items-end' : 'items-start'}`}>
                  <div
                    className={`max-w-[85%] rounded-2xl px-4 py-2.5 text-xs font-mono leading-relaxed ${
                      msg.role === 'user'
                        ? 'bg-neutral-800 text-white'
                        : 'bg-neutral-950 border border-neutral-800 text-neutral-400'
                    }`}
                  >
                    <p className="whitespace-pre-wrap">{msg.content}</p>
                  </div>
                </div>
              ))
            )}
          </div>
        </div>
      )}
    </div>
  );
};
