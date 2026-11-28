import React from 'react';
import { Clock } from 'lucide-react';

export interface InferenceHistoryItem {
  id: string;
  provider: string;
  prompt_preview: string;
  response_preview?: string;
  completion_tokens?: number;
  latency_ms: number;
  status: string;
  created_at: string;
}

interface InferenceHistoryProps {
  historyRows: InferenceHistoryItem[];
  onReusePrompt: (promptText: string) => void;
}

export const InferenceHistory: React.FC<InferenceHistoryProps> = ({
  historyRows,
  onReusePrompt,
}) => {
  return (
    <div className="bg-neutral-900 border border-neutral-800 rounded-xl p-4 space-y-3 h-full">
      <div className="flex items-center justify-between border-b border-neutral-800 pb-2">
        <div className="flex items-center gap-1.5 text-xs font-bold text-white font-mono">
          <Clock className="w-3.5 h-3.5 text-amber-400" />
          <span>Inference History ({historyRows.length})</span>
        </div>
      </div>

      {historyRows.length === 0 ? (
        <p className="text-[11px] font-mono text-neutral-500">
          No persisted inference requests recorded for this model yet.
        </p>
      ) : (
        <div className="space-y-2 max-h-[520px] overflow-y-auto pr-1 text-[11px] font-mono">
          {historyRows.slice(0, 15).map((h) => (
            <button
              key={h.id}
              type="button"
              onClick={() => onReusePrompt(h.prompt_preview)}
              title="Click to load prompt into editor"
              className="w-full text-left p-2.5 bg-neutral-950 hover:bg-neutral-950/60 border border-neutral-800 hover:border-amber-400/50 rounded-lg space-y-1 transition-colors cursor-pointer"
            >
              <div className="flex items-center justify-between gap-2">
                <span className="text-amber-400 font-bold uppercase">{h.provider}</span>
                <span
                  className={`text-[10px] font-bold ${
                    h.status === 'ok' ? 'text-emerald-400' : 'text-rose-400'
                  }`}
                >
                  {h.latency_ms}ms · {h.completion_tokens ?? 0} tok
                </span>
              </div>
              <p className="text-neutral-200 truncate">{h.prompt_preview}</p>
              <p className="text-[10px] text-neutral-500">
                {h.created_at.slice(0, 19).replace('T', ' ')}
              </p>
            </button>
          ))}
        </div>
      )}
    </div>
  );
};
