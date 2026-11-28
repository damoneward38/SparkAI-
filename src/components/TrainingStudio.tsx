import React, { useEffect, useRef, useState } from 'react';
import { DatasetRecord, Language, LoraConfig, ModelRecord, TrainingJob } from '../types';
import { apiFetch } from '../lib/api';
import { AlertTriangle, Cpu, Play, Square } from 'lucide-react';
import { TrainingJobMonitor } from './TrainingJobMonitor';

interface TrainingStudioProps {
  dataset: DatasetRecord | undefined;
  onJobUpdated?: () => void;
  onTrainingComplete: (model: ModelRecord) => void;
  onOpenPlayground: (modelId: string) => void;
  onNavigateToPrep: (datasetId: string) => void;
  lang: Language;
}

export const TrainingStudio: React.FC<TrainingStudioProps> = ({
  dataset,
  onJobUpdated,
  onTrainingComplete,
  onOpenPlayground,
  onNavigateToPrep,
  lang,
}) => {
  const isHe = lang === 'he';

  const [baseModel, setBaseModel] = useState<LoraConfig['baseModel']>('spark-cpu-lora-1m');
  const [rank, setRank] = useState<number>(8);
  const [alpha, setAlpha] = useState<number>(16);
  const [learningRate, setLearningRate] = useState<number>(0.01);
  const [epochs, setEpochs] = useState<number>(4);
  const [batchSize, setBatchSize] = useState<number>(4);
  const [modelName, setModelName] = useState<string>('');

  const [jobs, setJobs] = useState<TrainingJob[]>([]);
  const [activeJob, setActiveJob] = useState<TrainingJob | null>(null);
  const [starting, setStarting] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const completedNotifiedRef = useRef<Set<string>>(new Set());

  const loadJobs = async () => {
    try {
      const res = await apiFetch<{ jobs: TrainingJob[] }>('/api/training/jobs');
      setJobs(res.jobs);
      if (res.jobs.length > 0 && !activeJob) {
        setActiveJob(res.jobs[0]);
      }
    } catch {
      // ignore if signed out
    }
  };

  useEffect(() => {
    loadJobs();
  }, []);

  // Poll active job while queued/running
  useEffect(() => {
    if (!activeJob) return;
    if (!['queued', 'validating', 'training', 'checkpointing', 'evaluating'].includes(activeJob.status)) {
      return;
    }

    const timer = setInterval(async () => {
      try {
        const res = await apiFetch<{ job: TrainingJob }>(`/api/training/jobs/${activeJob.id}`);
        setActiveJob(res.job);
        if (res.job.status === 'completed' && res.job.modelId && !completedNotifiedRef.current.has(res.job.id)) {
          completedNotifiedRef.current.add(res.job.id);
          const mRes = await apiFetch<{ model: ModelRecord }>(`/api/models/${res.job.modelId}`);
          onTrainingComplete(mRes.model);
          onJobUpdated?.();
          loadJobs();
        } else if (['failed', 'cancelled'].includes(res.job.status)) {
          onJobUpdated?.();
          loadJobs();
        }
      } catch {
        // ignore transient poll error
      }
    }, 350);

    return () => clearInterval(timer);
  }, [activeJob?.id, activeJob?.status]);

  if (!dataset) {
    return (
      <div className="bg-neutral-900 border border-neutral-800 rounded-xl p-8 text-center text-sm font-mono text-neutral-400">
        {isHe
          ? 'בחר, הכן ואשר מאגר נתונים לפני הפעלת אימון LoRA.'
          : 'Select, prepare, and approve a dataset in Steps 1–3 before starting a training job.'}
      </div>
    );
  }

  const hasPreparedSplits = Boolean(dataset.versions?.some((v) => Boolean(v.splitSummary)));
  const isApproved = Boolean(dataset.approvedForTraining);
  const canLaunch = hasPreparedSplits && isApproved;
  const isJobRunning =
    activeJob !== null &&
    ['queued', 'validating', 'training', 'checkpointing', 'evaluating'].includes(activeJob.status);

  const handleLaunchTraining = async () => {
    setStarting(true);
    setErrorMsg(null);
    try {
      const payload: Partial<LoraConfig> & { datasetId: string; modelName?: string } = {
        datasetId: dataset.id,
        modelName: modelName.trim() || undefined,
        baseModel,
        rank,
        alpha,
        learningRate,
        epochs,
        batchSize,
        quantization: 'fp32-cpu',
        targetModules: ['q_proj', 'v_proj'],
      };
      const res = await apiFetch<{ job: TrainingJob }>('/api/training/jobs', {
        method: 'POST',
        body: JSON.stringify(payload),
      });
      setActiveJob(res.job);
      loadJobs();
    } catch (err: any) {
      setErrorMsg(err?.message || 'Failed to launch training job.');
    } finally {
      setStarting(false);
    }
  };

  const handleCancelJob = async () => {
    if (!activeJob) return;
    try {
      const res = await apiFetch<{ job: TrainingJob }>(`/api/training/jobs/${activeJob.id}/cancel`, {
        method: 'POST',
      });
      setActiveJob(res.job);
      onJobUpdated?.();
    } catch (err: any) {
      setErrorMsg(err?.message || 'Failed to cancel job.');
    }
  };

  const handleRetryJob = async () => {
    if (!activeJob) return;
    setErrorMsg(null);
    try {
      const res = await apiFetch<{ job: TrainingJob }>(`/api/training/jobs/${activeJob.id}/retry`, {
        method: 'POST',
      });
      setActiveJob(res.job);
      loadJobs();
    } catch (err: any) {
      setErrorMsg(err?.message || 'Retry failed.');
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-neutral-800 pb-5">
        <div>
          <div className="flex flex-wrap items-center gap-2 text-xs font-mono text-neutral-400">
            <span>{dataset.name}</span>
            <span aria-hidden="true">·</span>
            <span className="text-amber-400">{dataset.tokenCount.toLocaleString()} Tokens</span>
            <span aria-hidden="true">·</span>
            <span>Runtime: CPU LoRA Factorized Trainer (CUDA GPU: NOT AVAILABLE)</span>
          </div>
          <h2 className="text-xl font-bold text-white tracking-tight mt-1">
            {isHe ? 'סטודיו אימון LoRA אמיתי על מעבד (CPU)' : 'Real CPU LoRA Factorized Training Studio'}
          </h2>
          <p className="text-sm text-neutral-400 mt-1">
            {isHe
              ? 'מאמן מטריצות A/B על גבי פיצול האימון האמיתי מהדיסק ושומר קובץ משקלים חתום ב-SHA-256.'
              : 'Trains low-rank A[V×r]·B[r×V] next-token matrices over your persisted train.jsonl & val.jsonl splits and writes SHA-256 adapter weights.'}
          </p>
        </div>

        <div className="flex items-center gap-2">
          {!isJobRunning ? (
            <button
              type="button"
              onClick={handleLaunchTraining}
              disabled={starting || !canLaunch}
              className="inline-flex items-center gap-2 px-5 py-2.5 text-xs font-semibold text-neutral-950 bg-amber-400 hover:bg-amber-300 disabled:opacity-40 disabled:cursor-not-allowed rounded-lg transition-all cursor-pointer whitespace-nowrap"
            >
              <Play className="w-4 h-4 fill-current" />
              <span>{starting ? 'Dispatching...' : 'Launch CPU LoRA Training'}</span>
            </button>
          ) : (
            <button
              type="button"
              onClick={handleCancelJob}
              className="inline-flex items-center gap-2 px-5 py-2.5 text-xs font-semibold text-rose-300 bg-rose-950/80 hover:bg-rose-900 border border-rose-700 rounded-lg cursor-pointer"
            >
              <Square className="w-4 h-4 fill-current" />
              <span>Cancel Job</span>
            </button>
          )}
        </div>
      </div>

      {(!hasPreparedSplits || !isApproved) && (
        <div className="p-4 bg-amber-950/40 border border-amber-700/60 rounded-xl flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs font-mono text-amber-200">
          <div className="flex items-center gap-2">
            <AlertTriangle className="w-4 h-4 text-amber-400 shrink-0" />
            <span>
              {!hasPreparedSplits
                ? 'Dataset must be prepared into train/val/test splits (Stage 7) and explicitly approved (Stage 8) before starting training.'
                : 'Dataset splits exist, but Stage 8 Dataset Approval is still required before launching training.'}
            </span>
          </div>
          <button
            type="button"
            onClick={() => onNavigateToPrep(dataset.id)}
            className="px-3 py-1.5 bg-amber-400 text-neutral-950 font-bold rounded cursor-pointer shrink-0"
          >
            Go to Step 3: Prep & Approval Gate
          </button>
        </div>
      )}

      {errorMsg && (
        <div className="p-3 bg-rose-950/60 border border-rose-700 rounded-xl text-xs font-mono text-rose-200">
          {errorMsg}
        </div>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <div className="lg:col-span-5 space-y-4">
          <div className="bg-neutral-900 border border-neutral-800 rounded-xl p-5 space-y-4">
            <div className="flex items-center justify-between border-b border-neutral-800 pb-3">
              <h3 className="text-sm font-bold text-white font-mono flex items-center gap-2">
                <Cpu className="w-4 h-4 text-amber-400" />
                <span>Stage 9–10: Model & LoRA Config</span>
              </h3>
              <span className="text-xs text-neutral-400 font-mono">fp32-cpu</span>
            </div>

            <div>
              <label className="block text-xs font-mono text-neutral-400 mb-1">Model Name (optional)</label>
              <input
                type="text"
                placeholder="auto-generated if blank"
                value={modelName}
                onChange={(e) => setModelName(e.target.value)}
                disabled={isJobRunning}
                className="w-full px-3 py-2 text-xs font-mono bg-neutral-950 border border-neutral-700 rounded-lg text-white"
              />
            </div>

            <div>
              <label className="block text-xs font-mono text-neutral-400 mb-1">Architecture / Target Profile</label>
              <select
                value={baseModel}
                onChange={(e) => setBaseModel(e.target.value as LoraConfig['baseModel'])}
                disabled={isJobRunning}
                className="w-full px-3 py-2 text-xs font-mono bg-neutral-950 border border-neutral-700 rounded-lg text-white"
              >
                <option value="spark-cpu-lora-1m">Spark-CPU-LoRA-1M (Native Factorized Adapter)</option>
                <option value="llama-3-8b">Llama-3-8B Adapter Profile (CPU Matrix Export)</option>
                <option value="mistral-7b">Mistral-7B Adapter Profile (CPU Matrix Export)</option>
                <option value="phi-3-mini">Phi-3-Mini Adapter Profile (CPU Matrix Export)</option>
              </select>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-mono text-neutral-400 mb-1">LoRA Rank (r)</label>
                <select
                  value={rank}
                  onChange={(e) => setRank(Number(e.target.value))}
                  disabled={isJobRunning}
                  className="w-full px-3 py-2 text-xs font-mono bg-neutral-950 border border-neutral-700 rounded-lg text-white"
                >
                  <option value={4}>r = 4</option>
                  <option value={8}>r = 8</option>
                  <option value={16}>r = 16</option>
                  <option value={32}>r = 32</option>
                </select>
              </div>
              <div>
                <label className="block text-xs font-mono text-neutral-400 mb-1">LoRA Alpha (α)</label>
                <select
                  value={alpha}
                  onChange={(e) => setAlpha(Number(e.target.value))}
                  disabled={isJobRunning}
                  className="w-full px-3 py-2 text-xs font-mono bg-neutral-950 border border-neutral-700 rounded-lg text-white"
                >
                  <option value={8}>α = 8</option>
                  <option value={16}>α = 16</option>
                  <option value={32}>α = 32</option>
                </select>
              </div>
            </div>

            <div className="grid grid-cols-3 gap-2">
              <div>
                <label className="block text-xs font-mono text-neutral-400 mb-1">Epochs</label>
                <select
                  value={epochs}
                  onChange={(e) => setEpochs(Number(e.target.value))}
                  disabled={isJobRunning}
                  className="w-full px-2 py-2 text-xs font-mono bg-neutral-950 border border-neutral-700 rounded-lg text-white"
                >
                  <option value={2}>2</option>
                  <option value={4}>4</option>
                  <option value={6}>6</option>
                  <option value={8}>8</option>
                </select>
              </div>
              <div>
                <label className="block text-xs font-mono text-neutral-400 mb-1">Batch Size</label>
                <select
                  value={batchSize}
                  onChange={(e) => setBatchSize(Number(e.target.value))}
                  disabled={isJobRunning}
                  className="w-full px-2 py-2 text-xs font-mono bg-neutral-950 border border-neutral-700 rounded-lg text-white"
                >
                  <option value={2}>2</option>
                  <option value={4}>4</option>
                  <option value={8}>8</option>
                </select>
              </div>
              <div>
                <label className="block text-xs font-mono text-neutral-400 mb-1">LR</label>
                <select
                  value={learningRate}
                  onChange={(e) => setLearningRate(Number(e.target.value))}
                  disabled={isJobRunning}
                  className="w-full px-2 py-2 text-xs font-mono bg-neutral-950 border border-neutral-700 rounded-lg text-white"
                >
                  <option value={0.005}>0.005</option>
                  <option value={0.01}>0.01</option>
                  <option value={0.02}>0.02</option>
                </select>
              </div>
            </div>
          </div>
        </div>

        <div className="lg:col-span-7">
          <TrainingJobMonitor
            activeJob={activeJob}
            jobs={jobs}
            defaultEpochs={epochs}
            onSelectJob={setActiveJob}
            onRetryJob={handleRetryJob}
            onOpenPlayground={onOpenPlayground}
          />
        </div>
      </div>
    </div>
  );
};
