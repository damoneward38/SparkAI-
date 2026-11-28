import React, { useEffect, useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Clock,
  Lock,
  RefreshCw,
  XCircle,
} from 'lucide-react';
import { apiFetch } from '../lib/api';
import type { DatasetRecord, Language, PipelineStageRecord } from '../types';

interface PipelineStatusProps {
  dataset: DatasetRecord | undefined;
  activeStep: 'datasets' | 'pii' | 'prep' | 'train';
  onJumpToStep: (step: 'datasets' | 'pii' | 'prep' | 'train') => void;
  onJumpToRegistry?: () => void;
  onDatasetRefreshed?: (dataset: DatasetRecord) => void;
  lang: Language;
  refreshTrigger?: number;
}

export const PipelineStatus: React.FC<PipelineStatusProps> = ({
  dataset,
  activeStep,
  onJumpToStep,
  onJumpToRegistry,
  onDatasetRefreshed,
  lang,
  refreshTrigger = 0,
}) => {
  const isHe = lang === 'he';
  const [stages, setStages] = useState<PipelineStageRecord[]>(dataset?.pipelineStages || []);
  const [loading, setLoading] = useState(false);
  const [expandedStage, setExpandedStage] = useState<number | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const loadStatus = async () => {
    if (!dataset?.id) {
      setStages([]);
      return;
    }
    setLoading(true);
    setErrorMsg(null);
    try {
      const res = await apiFetch<{ dataset: DatasetRecord; stages: PipelineStageRecord[] }>(
        `/api/datasets/${dataset.id}/pipeline-status`
      );
      setStages(res.stages || []);
    } catch (err: any) {
      setErrorMsg(err?.message || 'Unable to load 14-stage pipeline status.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadStatus();
  }, [dataset?.id, dataset?.updatedAt, dataset?.status, dataset?.approvedForTraining, refreshTrigger]);

  if (!dataset) {
    return (
      <div className="p-4 bg-neutral-900/70 border border-neutral-800 rounded-xl text-xs font-mono text-neutral-400">
        {isHe
          ? 'העלה או בחר מאגר נתונים כדי לעקוב אחר 14 שלבי צינור האימון בזמן אמת.'
          : 'Upload or select a dataset below to track all 14 persisted pipeline stages with live events and timestamps.'}
      </div>
    );
  }

  const completedCount = stages.filter((s) => s.status === 'COMPLETED').length;

  const handleStageClick = (stage: PipelineStageRecord) => {
    if (stage.uiStep === 'registry' && onJumpToRegistry) {
      onJumpToRegistry();
    } else if (stage.uiStep !== 'registry') {
      onJumpToStep(stage.uiStep);
    }
  };

  const handleRetryValidate = async (e: React.MouseEvent) => {
    e.stopPropagation();
    try {
      const res = await apiFetch<{ dataset: DatasetRecord }>(`/api/datasets/${dataset.id}/validate`, {
        method: 'POST',
      });
      onDatasetRefreshed?.(res.dataset);
      loadStatus();
    } catch (err: any) {
      setErrorMsg(err?.message || 'Re-validation failed.');
    }
  };

  return (
    <div className="bg-neutral-900/90 border border-neutral-800 rounded-xl p-4 space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2 text-xs font-mono">
          <span className="font-bold text-white">{isHe ? 'מפת 14 שלבי הצינור:' : '14-Stage Pipeline Tracker:'}</span>
          <span className="text-amber-400">{dataset.name}</span>
          <span className="text-neutral-500">·</span>
          <span className="text-emerald-400 tabular-nums">
            {completedCount}/14 {isHe ? 'הושלמו' : 'completed'}
          </span>
        </div>
        <button
          type="button"
          onClick={loadStatus}
          disabled={loading}
          className="inline-flex items-center gap-1.5 px-2.5 py-1 text-[11px] font-mono text-neutral-300 bg-neutral-950 border border-neutral-800 hover:border-neutral-700 rounded cursor-pointer"
        >
          <RefreshCw className={`w-3 h-3 ${loading ? 'animate-spin text-amber-400' : ''}`} />
          <span>{isHe ? 'רענן שלבים' : 'Refresh Stages'}</span>
        </button>
      </div>

      {errorMsg && (
        <div className="text-xs font-mono text-rose-300 bg-rose-950/50 border border-rose-800 rounded p-2">
          {errorMsg}
        </div>
      )}

      <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-7 gap-2">
        {stages.map((st) => {
          const isCurrentTab = st.uiStep === activeStep;
          const statusStyle =
            st.status === 'COMPLETED'
              ? 'border-emerald-700/60 bg-emerald-950/20 text-emerald-300'
              : st.status === 'RUNNING'
              ? 'border-amber-500/70 bg-amber-950/30 text-amber-300'
              : st.status === 'FAILED' || st.status === 'CANCELLED'
              ? 'border-rose-700/70 bg-rose-950/30 text-rose-300'
              : st.status === 'BLOCKED' || st.status === 'ACTION_REQUIRED'
              ? 'border-amber-600/50 bg-neutral-950 text-amber-200'
              : 'border-neutral-800 bg-neutral-950/70 text-neutral-400';

          return (
            <div
              key={st.stageNumber}
              className={`rounded-lg border p-2 text-left transition-all ${statusStyle} ${
                isCurrentTab ? 'ring-1 ring-amber-400/60' : ''
              }`}
            >
              <div className="flex items-start justify-between gap-1">
                <button
                  type="button"
                  onClick={() => handleStageClick(st)}
                  className="text-[11px] font-mono font-bold text-left hover:underline cursor-pointer leading-tight"
                >
                  {st.label}
                </button>
                <span className="shrink-0 mt-0.5">
                  {st.status === 'COMPLETED' ? (
                    <CheckCircle2 className="w-3.5 h-3.5 text-emerald-400" />
                  ) : st.status === 'RUNNING' ? (
                    <RefreshCw className="w-3.5 h-3.5 text-amber-400 animate-spin" />
                  ) : st.status === 'FAILED' || st.status === 'CANCELLED' ? (
                    <XCircle className="w-3.5 h-3.5 text-rose-400" />
                  ) : st.status === 'BLOCKED' ? (
                    <Lock className="w-3.5 h-3.5 text-rose-400" />
                  ) : st.status === 'ACTION_REQUIRED' ? (
                    <AlertTriangle className="w-3.5 h-3.5 text-amber-400" />
                  ) : (
                    <Clock className="w-3.5 h-3.5 text-neutral-500" />
                  )}
                </span>
              </div>

              <div className="mt-1.5 flex items-center justify-between text-[10px] font-mono opacity-85">
                <span>{st.status}</span>
                <span className="tabular-nums">{st.progressPercent}%</span>
              </div>

              <div className="mt-1 w-full h-1 bg-neutral-800 rounded overflow-hidden">
                <div
                  className={`h-full ${
                    st.status === 'COMPLETED'
                      ? 'bg-emerald-400'
                      : st.status === 'FAILED'
                      ? 'bg-rose-400'
                      : 'bg-amber-400'
                  }`}
                  style={{ width: `${st.progressPercent}%` }}
                />
              </div>

              <div className="mt-1.5 flex items-center justify-between gap-1">
                <button
                  type="button"
                  onClick={() => setExpandedStage(expandedStage === st.stageNumber ? null : st.stageNumber)}
                  className="text-[10px] font-mono text-neutral-400 hover:text-white inline-flex items-center gap-0.5 cursor-pointer"
                >
                  <span>Logs</span>
                  {expandedStage === st.stageNumber ? (
                    <ChevronUp className="w-2.5 h-2.5" />
                  ) : (
                    <ChevronDown className="w-2.5 h-2.5" />
                  )}
                </button>
                {(st.stageNumber === 2 || st.stageNumber === 3) && st.retryable && (
                  <button
                    type="button"
                    onClick={handleRetryValidate}
                    className="text-[10px] font-mono text-amber-400 hover:underline cursor-pointer"
                  >
                    Re-validate
                  </button>
                )}
              </div>
            </div>
          );
        })}
      </div>

      {expandedStage !== null && (() => {
        const stage = stages.find((s) => s.stageNumber === expandedStage);
        if (!stage) return null;
        return (
          <div className="p-3 bg-neutral-950 border border-neutral-800 rounded-lg text-xs font-mono space-y-1.5">
            <div className="flex flex-wrap items-center justify-between gap-2 text-amber-400">
              <span className="font-bold">{stage.label}</span>
              <span className="text-[11px] text-neutral-500">
                {stage.timestamp ? stage.timestamp.slice(0, 19).replace('T', ' ') : 'Pending timestamp'}
              </span>
            </div>
            <p className="text-neutral-300">{stage.summary}</p>
            {stage.errorMessage && (
              <p className="text-rose-300">Error: {stage.errorMessage}</p>
            )}
            {stage.logs.length > 0 && (
              <div className="pt-1 border-t border-neutral-900 space-y-0.5 text-[11px] text-neutral-400 max-h-28 overflow-y-auto">
                {stage.logs.map((line, i) => (
                  <div key={i}>{line}</div>
                ))}
              </div>
            )}
          </div>
        );
      })()}
    </div>
  );
};
