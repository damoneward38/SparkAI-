import React, { useState } from 'react';
import { DatasetRecord, DatasetVersionRecord, Language, PrepConfig } from '../types';
import { apiFetch } from '../lib/api';
import {
  AlertTriangle,
  ArrowRight,
  CheckCircle2,
  GitBranch,
  Layers,
  Lock,
  RefreshCw,
  ShieldCheck,
  Sliders,
} from 'lucide-react';

interface DataPreparationPanelProps {
  dataset: DatasetRecord | undefined;
  onDatasetUpdated: (dataset: DatasetRecord) => void;
  onProceedToTrain: (datasetId: string) => void;
  onNavigateToPII: (datasetId: string) => void;
  lang: Language;
}

export const DataPreparationPanel: React.FC<DataPreparationPanelProps> = ({
  dataset,
  onDatasetUpdated,
  onProceedToTrain,
  onNavigateToPII,
  lang,
}) => {
  const isHe = lang === 'he';

  const [deduplicate, setDeduplicate] = useState(true);
  const [normalizeWhitespace, setNormalizeWhitespace] = useState(true);
  const [lowercaseText, setLowercaseText] = useState(false);
  const [missingValueStrategy, setMissingValueStrategy] =
    useState<PrepConfig['missingValueStrategy']>('fill_empty');
  const [trainRatio, setTrainRatio] = useState(0.7);
  const [valRatio, setValRatio] = useState(0.15);
  const [testRatio, setTestRatio] = useState(0.15);
  const [seed, setSeed] = useState(42);
  const [promptColumn, setPromptColumn] = useState('');
  const [responseColumn, setResponseColumn] = useState('');

  const [submitting, setSubmitting] = useState(false);
  const [approving, setApproving] = useState(false);
  const [approvalNotes, setApprovalNotes] = useState('');
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [successInfo, setSuccessInfo] = useState<DatasetVersionRecord | null>(null);

  if (!dataset) {
    return (
      <div className="bg-neutral-900 border border-neutral-800 rounded-xl p-8 text-center space-y-2">
        <Layers className="w-8 h-8 text-neutral-600 mx-auto" />
        <p className="text-sm font-mono text-neutral-300">
          {isHe
            ? 'בחר או העלה מאגר נתונים בשלב 1 כדי להריץ הכנה, פיצול ואישור אימון.'
            : 'Select or upload a dataset in Step 1 before running preparation & splits.'}
        </p>
      </div>
    );
  }

  const hasHighPii = !dataset.sanitized && dataset.piiFindings.some((f) => f.severity === 'high');
  const ratioSum = Math.round((trainRatio + valRatio + testRatio) * 100) / 100;
  const preparedVersions = (dataset.versions || []).filter((v) => Boolean(v.splitSummary));
  const canApprove = preparedVersions.length > 0 && !hasHighPii && dataset.format !== 'parquet';

  const handlePrepare = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    setSuccessInfo(null);
    if (Math.abs(ratioSum - 1.0) > 0.02) {
      setErrorMsg('Train + Validation + Test ratios must sum to 1.00.');
      return;
    }

    setSubmitting(true);
    try {
      const payload: PrepConfig = {
        deduplicate,
        normalizeWhitespace,
        lowercaseText,
        missingValueStrategy,
        trainRatio,
        valRatio,
        testRatio,
        seed,
        promptColumn: promptColumn || undefined,
        responseColumn: responseColumn || undefined,
      };
      const res = await apiFetch<{ dataset: DatasetRecord; version: DatasetVersionRecord }>(
        `/api/datasets/${dataset.id}/prepare`,
        {
          method: 'POST',
          body: JSON.stringify(payload),
        }
      );
      onDatasetUpdated(res.dataset);
      setSuccessInfo(res.version);
    } catch (err: any) {
      setErrorMsg(err?.message || 'Preparation failed.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleToggleApproval = async (approve: boolean) => {
    setApproving(true);
    setErrorMsg(null);
    try {
      const res = await apiFetch<{ dataset: DatasetRecord }>(`/api/datasets/${dataset.id}/approve`, {
        method: 'POST',
        body: JSON.stringify({
          approved: approve,
          notes: approvalNotes.trim() || undefined,
        }),
      });
      onDatasetUpdated(res.dataset);
    } catch (err: any) {
      setErrorMsg(err?.message || 'Dataset approval action failed.');
    } finally {
      setApproving(false);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-neutral-800 pb-5">
        <div>
          <div className="flex items-center gap-2 text-xs font-mono text-neutral-400">
            <span>{dataset.name}</span>
            <span aria-hidden="true">·</span>
            <span className="text-amber-400">{dataset.rowCount.toLocaleString()} rows</span>
            <span aria-hidden="true">·</span>
            <span className="uppercase">{dataset.status}</span>
          </div>
          <h2 className="text-xl font-bold text-white tracking-tight mt-1">
            {isHe
              ? 'שלב 7–8: הכנת נתונים, פיצול ושער אישור לאימון'
              : 'Stage 7–8: Data Preparation, Splits & Explicit Approval Gate'}
          </h2>
          <p className="text-sm text-neutral-400 mt-1">
            {isHe
              ? 'הכנת פיצולי JSONL קבועים ואישור ידני מפורש לפני שהמודל רשאי להתחיל אימון.'
              : 'Materialize deterministic train/val/test JSONL splits, then explicitly approve the dataset before Stage 9–11 training can run.'}
          </p>
        </div>

        <button
          type="button"
          onClick={() => onProceedToTrain(dataset.id)}
          disabled={!dataset.approvedForTraining}
          className="inline-flex items-center gap-2 px-4 py-2 text-xs font-semibold text-neutral-950 bg-amber-400 hover:bg-amber-300 disabled:opacity-40 disabled:cursor-not-allowed rounded-lg transition-colors cursor-pointer self-start sm:self-auto"
        >
          <span>{isHe ? 'המשך לאימון LoRA' : 'Proceed to CPU LoRA Training'}</span>
          <ArrowRight className="w-3.5 h-3.5" />
        </button>
      </div>

      {hasHighPii && (
        <div className="p-4 bg-rose-950/50 border border-rose-700/70 rounded-xl flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex items-center gap-2.5 text-xs font-mono text-rose-200">
            <AlertTriangle className="w-4 h-4 text-rose-400 shrink-0" />
            <span>
              {isHe
                ? 'המאגר בהסגר PII ברמת סיכון גבוהה. יש למסך או לשחרר לפני הכנה.'
                : 'Dataset is quarantined due to unresolved high-severity PII. Sanitize or release in Step 2 before preparing.'}
            </span>
          </div>
          <button
            type="button"
            onClick={() => onNavigateToPII(dataset.id)}
            className="px-3 py-1.5 text-xs font-mono font-semibold text-white bg-rose-700 hover:bg-rose-600 rounded-md cursor-pointer shrink-0"
          >
            {isHe ? 'עבור לסורק PII' : 'Resolve in PII Gate'}
          </button>
        </div>
      )}

      {errorMsg && (
        <div className="p-3 bg-rose-950/60 border border-rose-700 rounded-xl text-xs font-mono text-rose-200">
          {errorMsg}
        </div>
      )}

      {successInfo && (
        <div className="p-4 bg-emerald-950/40 border border-emerald-700/60 rounded-xl flex flex-wrap items-center justify-between gap-4 text-xs font-mono text-emerald-200">
          <div className="flex items-center gap-2">
            <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" />
            <span>
              Prepared v{successInfo.versionNum}: train={successInfo.splitSummary?.trainCount}, val=
              {successInfo.splitSummary?.valCount}, test={successInfo.splitSummary?.testCount} rows (SHA-256{' '}
              {successInfo.sha256.slice(0, 12)}…). Now complete Stage 8 approval below.
            </span>
          </div>
        </div>
      )}

      {/* Stage 8 Explicit Dataset Approval Gate */}
      <div
        className={`rounded-xl border p-5 space-y-4 ${
          dataset.approvedForTraining
            ? 'bg-emerald-950/25 border-emerald-600/60'
            : 'bg-neutral-900 border-amber-500/40'
        }`}
      >
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-neutral-800/80 pb-3">
          <div className="flex items-center gap-2.5">
            {dataset.approvedForTraining ? (
              <ShieldCheck className="w-5 h-5 text-emerald-400" />
            ) : (
              <Lock className="w-5 h-5 text-amber-400" />
            )}
            <div>
              <h3 className="text-sm font-bold text-white font-mono">
                Stage 8: Dataset Approval Gate
              </h3>
              <p className="text-xs font-mono text-neutral-400">
                Upload and split generation never auto-approve a dataset. Explicit sign-off unlocks training jobs.
              </p>
            </div>
          </div>

          <span
            className={`px-2.5 py-1 text-[11px] font-mono font-bold rounded ${
              dataset.approvedForTraining
                ? 'bg-emerald-500/20 text-emerald-300'
                : 'bg-amber-500/20 text-amber-300'
            }`}
          >
            {dataset.approvedForTraining ? 'APPROVED FOR TRAINING' : 'APPROVAL REQUIRED'}
          </span>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-2 text-xs font-mono">
          <div className="p-2.5 bg-neutral-950 border border-neutral-800 rounded-lg flex items-center justify-between">
            <span className="text-neutral-400">PII & Quarantine</span>
            <span className={hasHighPii ? 'text-rose-400 font-bold' : 'text-emerald-400 font-bold'}>
              {hasHighPii ? 'BLOCKED' : 'RESOLVED'}
            </span>
          </div>
          <div className="p-2.5 bg-neutral-950 border border-neutral-800 rounded-lg flex items-center justify-between">
            <span className="text-neutral-400">License Status</span>
            <span className="text-neutral-200 font-semibold">{dataset.license.complianceStatus.toUpperCase()}</span>
          </div>
          <div className="p-2.5 bg-neutral-950 border border-neutral-800 rounded-lg flex items-center justify-between">
            <span className="text-neutral-400">Prepared Splits</span>
            <span className={preparedVersions.length > 0 ? 'text-emerald-400 font-bold' : 'text-amber-400 font-bold'}>
              {preparedVersions.length > 0 ? `${preparedVersions.length} Ready` : 'Not Built Yet'}
            </span>
          </div>
        </div>

        {dataset.approvedForTraining ? (
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs font-mono">
            <div className="text-emerald-200">
              Approved by <strong>{dataset.approvedBy}</strong> on{' '}
              {dataset.approvedAt?.slice(0, 19).replace('T', ' ')}
              {dataset.approvalNotes ? ` — "${dataset.approvalNotes}"` : ''}
            </div>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => handleToggleApproval(false)}
                disabled={approving}
                className="px-3 py-1.5 text-xs font-mono text-rose-300 bg-rose-950/60 hover:bg-rose-900 border border-rose-800 rounded-lg cursor-pointer"
              >
                Revoke Approval
              </button>
              <button
                type="button"
                onClick={() => onProceedToTrain(dataset.id)}
                className="inline-flex items-center gap-1.5 px-4 py-1.5 text-xs font-bold text-neutral-950 bg-amber-400 hover:bg-amber-300 rounded-lg cursor-pointer"
              >
                <span>Open Training Studio</span>
                <ArrowRight className="w-3.5 h-3.5" />
              </button>
            </div>
          </div>
        ) : (
          <div className="flex flex-col sm:flex-row gap-2">
            <input
              type="text"
              placeholder="Reviewer sign-off notes (e.g. Verified PII redaction & split counts)"
              value={approvalNotes}
              onChange={(e) => setApprovalNotes(e.target.value)}
              className="flex-1 px-3 py-2 text-xs font-mono bg-neutral-950 border border-neutral-700 rounded-lg text-white"
            />
            <button
              type="button"
              onClick={() => handleToggleApproval(true)}
              disabled={!canApprove || approving}
              className="px-4 py-2 text-xs font-bold text-neutral-950 bg-emerald-400 hover:bg-emerald-300 disabled:opacity-40 disabled:cursor-not-allowed rounded-lg cursor-pointer shrink-0"
            >
              {approving ? 'Recording Sign-Off...' : 'Approve Dataset for Training'}
            </button>
          </div>
        )}
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <form
          onSubmit={handlePrepare}
          className="lg:col-span-6 bg-neutral-900 border border-neutral-800 rounded-xl p-5 space-y-4"
        >
          <div className="flex items-center gap-2 border-b border-neutral-800 pb-3 text-sm font-bold text-white font-mono">
            <Sliders className="w-4 h-4 text-amber-400" />
            <span>{isHe ? 'תצורת עיבוד ופיצול' : 'Stage 7: Cleaning & Split Configuration'}</span>
          </div>

          <div className="space-y-2 text-xs font-mono text-neutral-300">
            <label className="flex items-center gap-2 cursor-pointer">
              <input
                type="checkbox"
                checked={deduplicate}
                onChange={(e) => setDeduplicate(e.target.checked)}
                className="accent-amber-400"
              />
              <span>Deduplicate exact repeated rows</span>
            </label>
            <label className="flex items-center gap-2 cursor-pointer">
              <input
                type="checkbox"
                checked={normalizeWhitespace}
                onChange={(e) => setNormalizeWhitespace(e.target.checked)}
                className="accent-amber-400"
              />
              <span>Normalize repeated whitespace & trim cells</span>
            </label>
            <label className="flex items-center gap-2 cursor-pointer">
              <input
                type="checkbox"
                checked={lowercaseText}
                onChange={(e) => setLowercaseText(e.target.checked)}
                className="accent-amber-400"
              />
              <span>Lowercase all text fields</span>
            </label>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-mono text-neutral-400 mb-1">Missing Value Strategy</label>
              <select
                value={missingValueStrategy}
                onChange={(e) => setMissingValueStrategy(e.target.value as PrepConfig['missingValueStrategy'])}
                className="w-full px-3 py-2 text-xs font-mono bg-neutral-950 border border-neutral-700 rounded-lg text-white"
              >
                <option value="fill_empty">Fill empty cells with N/A</option>
                <option value="drop">Drop rows with empty cells</option>
                <option value="keep">Keep raw empty cells</option>
              </select>
            </div>
            <div>
              <label className="block text-xs font-mono text-neutral-400 mb-1">Deterministic Seed</label>
              <input
                type="number"
                value={seed}
                onChange={(e) => setSeed(Number(e.target.value) || 42)}
                className="w-full px-3 py-2 text-xs font-mono bg-neutral-950 border border-neutral-700 rounded-lg text-white"
              />
            </div>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-mono text-neutral-400 mb-1">Prompt Column (optional)</label>
              <select
                value={promptColumn}
                onChange={(e) => setPromptColumn(e.target.value)}
                className="w-full px-3 py-2 text-xs font-mono bg-neutral-950 border border-neutral-700 rounded-lg text-white"
              >
                <option value="">Auto-detect</option>
                {dataset.columns.map((c) => (
                  <option key={c} value={c}>
                    {c}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-xs font-mono text-neutral-400 mb-1">Response Column (optional)</label>
              <select
                value={responseColumn}
                onChange={(e) => setResponseColumn(e.target.value)}
                className="w-full px-3 py-2 text-xs font-mono bg-neutral-950 border border-neutral-700 rounded-lg text-white"
              >
                <option value="">Auto-detect</option>
                {dataset.columns.map((c) => (
                  <option key={c} value={c}>
                    {c}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div className="grid grid-cols-3 gap-3">
            <div>
              <label className="block text-xs font-mono text-neutral-400 mb-1">Train Ratio</label>
              <input
                type="number"
                step="0.05"
                min="0.1"
                max="0.9"
                value={trainRatio}
                onChange={(e) => setTrainRatio(Number(e.target.value))}
                className="w-full px-3 py-2 text-xs font-mono bg-neutral-950 border border-neutral-700 rounded-lg text-white tabular-nums"
              />
            </div>
            <div>
              <label className="block text-xs font-mono text-neutral-400 mb-1">Val Ratio</label>
              <input
                type="number"
                step="0.05"
                min="0.05"
                max="0.5"
                value={valRatio}
                onChange={(e) => setValRatio(Number(e.target.value))}
                className="w-full px-3 py-2 text-xs font-mono bg-neutral-950 border border-neutral-700 rounded-lg text-white tabular-nums"
              />
            </div>
            <div>
              <label className="block text-xs font-mono text-neutral-400 mb-1">Test Ratio</label>
              <input
                type="number"
                step="0.05"
                min="0.05"
                max="0.5"
                value={testRatio}
                onChange={(e) => setTestRatio(Number(e.target.value))}
                className="w-full px-3 py-2 text-xs font-mono bg-neutral-950 border border-neutral-700 rounded-lg text-white tabular-nums"
              />
            </div>
          </div>

          <div className="flex items-center justify-between pt-2 border-t border-neutral-800 text-xs font-mono">
            <span className={Math.abs(ratioSum - 1) <= 0.02 ? 'text-emerald-400' : 'text-rose-400'}>
              Ratio Sum: {ratioSum.toFixed(2)} {Math.abs(ratioSum - 1) <= 0.02 ? '(Valid)' : '(Must equal 1.00)'}
            </span>
            <button
              type="submit"
              disabled={submitting || hasHighPii || dataset.format === 'parquet'}
              className="inline-flex items-center gap-2 px-4 py-2 text-xs font-semibold text-neutral-950 bg-amber-400 hover:bg-amber-300 disabled:opacity-40 rounded-lg cursor-pointer"
            >
              {submitting ? <RefreshCw className="w-3.5 h-3.5 animate-spin" /> : <Layers className="w-3.5 h-3.5" />}
              <span>{submitting ? 'Preparing...' : 'Build Prepared Splits'}</span>
            </button>
          </div>
        </form>

        <div className="lg:col-span-6 bg-neutral-900 border border-neutral-800 rounded-xl p-5 space-y-4">
          <div className="flex items-center gap-2 border-b border-neutral-800 pb-3 text-sm font-bold text-white font-mono">
            <GitBranch className="w-4 h-4 text-amber-400" />
            <span>{isHe ? 'שושלת גרסאות ומצב פיצול' : 'Dataset Version Lineage & Splits'}</span>
          </div>

          {!dataset.versions || dataset.versions.length === 0 ? (
            <p className="text-xs font-mono text-neutral-500">No versions recorded.</p>
          ) : (
            <div className="space-y-3 max-h-96 overflow-y-auto pr-1">
              {dataset.versions.map((ver) => (
                <div
                  key={ver.id}
                  className="p-3.5 bg-neutral-950 border border-neutral-800 rounded-lg space-y-1.5 text-xs font-mono"
                >
                  <div className="flex items-center justify-between">
                    <span className="font-bold text-amber-400">
                      Version v{ver.versionNum} ({ver.id})
                    </span>
                    <span className="text-neutral-500">{ver.createdAt.slice(0, 19).replace('T', ' ')}</span>
                  </div>
                  <div className="text-neutral-300">
                    Rows: <span className="text-white font-bold">{ver.rowCount}</span> · Est. Tokens:{' '}
                    <span className="text-white font-bold">{ver.tokenCount}</span>
                  </div>
                  <div className="text-[11px] text-neutral-500 break-all">SHA-256: {ver.sha256}</div>
                  {ver.splitSummary && (
                    <div className="pt-1.5 border-t border-neutral-900 flex flex-wrap gap-3 text-[11px] text-emerald-400">
                      <span>train: {ver.splitSummary.trainCount}</span>
                      <span>val: {ver.splitSummary.valCount}</span>
                      <span>test: {ver.splitSummary.testCount}</span>
                    </div>
                  )}
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
