import React, { useEffect, useState } from 'react';
import { DatasetRecord, Language } from '../types';
import { apiFetch } from '../lib/api';
import {
  AlertTriangle,
  ArrowRight,
  CheckCircle2,
  Database,
  Download,
  RefreshCw,
  ShieldCheck,
  Trash2,
  UploadCloud,
} from 'lucide-react';
import { DatasetValidationPanel } from './DatasetValidationPanel';

interface DatasetTemplate {
  id: string;
  name: string;
  format: 'csv' | 'jsonl';
  description: string;
  declaredLicense?: string;
}

interface DatasetManagerProps {
  datasets: DatasetRecord[];
  activeDatasetId: string;
  onSelectDataset: (id: string) => void;
  onUploadDataset: (newDataset: DatasetRecord) => void;
  onDeleteDataset: (id: string) => void;
  onNavigateToPII: (datasetId: string) => void;
  onNavigateToPrep: (datasetId: string) => void;
  onNavigateToTrain: (datasetId: string) => void;
  lang: Language;
}

export const DatasetManager: React.FC<DatasetManagerProps> = ({
  datasets,
  activeDatasetId,
  onSelectDataset,
  onUploadDataset,
  onDeleteDataset,
  onNavigateToPII,
  onNavigateToPrep,
  onNavigateToTrain,
  lang,
}) => {
  const isHe = lang === 'he';
  const [isUploadOpen, setIsUploadOpen] = useState(false);
  const [templates, setTemplates] = useState<DatasetTemplate[]>([]);
  const [importingId, setImportingId] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const [customName, setCustomName] = useState('');
  const [customDescription, setCustomDescription] = useState('');
  const [customContent, setCustomContent] = useState('');
  const [customContentBase64, setCustomContentBase64] = useState<string | null>(null);
  const [customFormat, setCustomFormat] = useState<'csv' | 'jsonl' | 'parquet'>('csv');
  const [declaredLicense, setDeclaredLicense] = useState('');
  const [uploading, setUploading] = useState(false);

  const selectedPreviewDataset =
    datasets.find((d) => d.id === activeDatasetId) || datasets[0] || null;

  useEffect(() => {
    apiFetch<{ templates: DatasetTemplate[] }>('/api/datasets/templates')
      .then((res) => setTemplates(res.templates))
      .catch(() => {
        // non-fatal
      });
  }, []);

  const handleImportTemplate = async (templateId: string) => {
    setErrorMsg(null);
    setImportingId(templateId);
    try {
      const res = await apiFetch<{ dataset: DatasetRecord }>(
        `/api/datasets/import-template/${templateId}`,
        { method: 'POST' }
      );
      onUploadDataset(res.dataset);
      onSelectDataset(res.dataset.id);
    } catch (err: any) {
      setErrorMsg(err?.message || 'Failed to import template.');
    } finally {
      setImportingId(null);
    }
  };

  const handleUploadSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!customName.trim() || (!customContent.trim() && !customContentBase64)) return;
    setUploading(true);
    setErrorMsg(null);
    try {
      const res = await apiFetch<{ dataset: DatasetRecord }>('/api/datasets', {
        method: 'POST',
        body: JSON.stringify({
          name: customName.trim(),
          description: customDescription.trim() || undefined,
          format: customFormat,
          content: customContentBase64 ? undefined : customContent,
          contentBase64: customContentBase64 || undefined,
          declaredLicense: declaredLicense.trim() || undefined,
        }),
      });
      onUploadDataset(res.dataset);
      onSelectDataset(res.dataset.id);
      setIsUploadOpen(false);
      setCustomName('');
      setCustomDescription('');
      setCustomContent('');
      setCustomContentBase64(null);
      setDeclaredLicense('');
    } catch (err: any) {
      setErrorMsg(err?.message || 'Dataset upload failed.');
    } finally {
      setUploading(false);
    }
  };

  const readSelectedFile = (file: File) => {
    setCustomName(file.name);
    const lower = file.name.toLowerCase();
    if (lower.endsWith('.jsonl')) setCustomFormat('jsonl');
    else if (lower.endsWith('.parquet')) setCustomFormat('parquet');
    else setCustomFormat('csv');

    if (lower.endsWith('.parquet')) {
      const reader = new FileReader();
      reader.onload = (ev) => {
        const arr = new Uint8Array(ev.target?.result as ArrayBuffer);
        let bin = '';
        for (let i = 0; i < arr.length; i++) bin += String.fromCharCode(arr[i]);
        setCustomContentBase64(btoa(bin));
        setCustomContent(`[Binary Parquet file: ${file.name} (${arr.length} bytes)]`);
      };
      reader.readAsArrayBuffer(file);
    } else {
      const reader = new FileReader();
      reader.onload = (ev) => {
        setCustomContentBase64(null);
        setCustomContent((ev.target?.result as string) || '');
      };
      reader.readAsText(file);
    }
  };

  const handleDelete = async (datasetId: string) => {
    setErrorMsg(null);
    try {
      await apiFetch(`/api/datasets/${datasetId}`, { method: 'DELETE' });
      onDeleteDataset(datasetId);
    } catch (err: any) {
      setErrorMsg(err?.message || 'Delete failed.');
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-neutral-800 pb-5">
        <div>
          <h2 className="text-xl font-bold text-white tracking-tight">
            {isHe ? 'ניהול והעלאת מאגרי נתונים' : 'Dataset Repository & Persisted Ingest'}
          </h2>
          <p className="text-sm text-neutral-400 mt-1">
            {isHe
              ? 'טעינת קבצי CSV, JSONL ו-Parquet (אימות קסם PAR1), אחסון אמיתי בשרת וסריקת PII אוטומטית.'
              : 'Upload real CSV or JSONL corpuses to persistent server storage with RFC-4180 parsing, schema audit, and SHA-256 lineage.'}
          </p>
        </div>
        <button
          onClick={() => setIsUploadOpen(true)}
          className="inline-flex items-center gap-2 px-4 py-2 text-xs font-semibold text-neutral-950 bg-amber-400 hover:bg-amber-300 rounded-lg transition-colors cursor-pointer whitespace-nowrap self-start sm:self-auto"
        >
          <UploadCloud className="w-4 h-4" />
          <span>{isHe ? 'העלה מאגר חדש' : 'Upload Dataset'}</span>
        </button>
      </div>

      {errorMsg && (
        <div className="p-3 bg-rose-950/60 border border-rose-700 rounded-xl text-xs font-mono text-rose-200">
          {errorMsg}
        </div>
      )}

      {/* Explicit Built-in Compliance & Training Templates */}
      {templates.length > 0 && (
        <div className="p-4 bg-neutral-900/70 border border-neutral-800 rounded-xl space-y-3">
          <div className="flex items-center justify-between">
            <span className="text-xs font-mono uppercase text-neutral-400">
              {isHe ? 'ייבוא מאגרי דוגמה אמיתיים למסד הנתונים שלך' : 'Import Built-in Test Datasets into Your Workspace'}
            </span>
          </div>
          <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
            {templates.map((tpl) => (
              <div
                key={tpl.id}
                className="p-3 bg-neutral-950 border border-neutral-800 rounded-lg flex flex-col justify-between gap-2 text-xs font-mono"
              >
                <div>
                  <div className="flex items-center justify-between text-amber-400 font-bold">
                    <span className="truncate">{tpl.name}</span>
                    <span className="uppercase text-[10px] text-neutral-400">{tpl.format}</span>
                  </div>
                  <p className="text-[11px] text-neutral-400 mt-1 leading-relaxed">{tpl.description}</p>
                </div>
                <button
                  onClick={() => handleImportTemplate(tpl.id)}
                  disabled={importingId === tpl.id}
                  className="inline-flex items-center justify-center gap-1.5 px-3 py-1.5 text-[11px] font-semibold text-neutral-200 bg-neutral-800 hover:bg-neutral-700 border border-neutral-700 rounded cursor-pointer"
                >
                  {importingId === tpl.id ? (
                    <RefreshCw className="w-3 h-3 animate-spin" />
                  ) : (
                    <Download className="w-3 h-3 text-amber-400" />
                  )}
                  <span>{importingId === tpl.id ? 'Importing...' : 'Import Sample Dataset'}</span>
                </button>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Dataset Grid List */}
      {datasets.length === 0 ? (
        <div className="p-10 bg-neutral-900/60 border border-neutral-800 rounded-xl text-center space-y-3">
          <Database className="w-10 h-10 text-neutral-600 mx-auto" />
          <h3 className="text-sm font-bold text-white font-mono">
            {isHe ? 'אין מאגרי נתונים עדיין' : 'No Persisted Datasets in Your Workspace Yet'}
          </h3>
          <p className="text-xs text-neutral-400 font-mono max-w-md mx-auto">
            Upload a CSV/JSONL file or import one of the built-in test corpuses above to start PII scanning, data preparation, and CPU LoRA training.
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          {datasets.map((ds) => {
            const isSelected = selectedPreviewDataset?.id === ds.id;
            const hasHighPii = !ds.sanitized && ds.piiFindings.some((f) => f.severity === 'high');

            return (
              <div
                key={ds.id}
                onClick={() => onSelectDataset(ds.id)}
                className={`p-4 rounded-xl border transition-all cursor-pointer text-left relative ${
                  isSelected
                    ? 'bg-neutral-900 border-amber-500/60 shadow-lg shadow-amber-500/5'
                    : 'bg-neutral-900/60 border-neutral-800 hover:border-neutral-700'
                }`}
              >
                <div className="flex items-start justify-between gap-2">
                  <div className="flex items-center gap-2 font-mono text-xs text-neutral-400">
                    <Database className="w-3.5 h-3.5 text-amber-400 shrink-0" />
                    <span className="uppercase font-semibold">{ds.format}</span>
                    <span aria-hidden="true">·</span>
                    <span className="tabular-nums">{ds.rowCount.toLocaleString()} rows</span>
                  </div>
                  {ds.status === 'failed' ? (
                    <span className="text-xs text-rose-400 font-mono">UNSUPPORTED / FAILED</span>
                  ) : hasHighPii ? (
                    <span className="text-xs text-rose-400 font-mono inline-flex items-center gap-1">
                      <AlertTriangle className="w-3 h-3" />
                      <span>QUARANTINED ({ds.piiFindings.length})</span>
                    </span>
                  ) : (
                    <span className="text-xs text-emerald-400 font-mono inline-flex items-center gap-1 uppercase">
                      <CheckCircle2 className="w-3 h-3" />
                      <span>{ds.status}</span>
                    </span>
                  )}
                </div>

                <h3 className="text-sm font-semibold text-white mt-2 truncate">{ds.name}</h3>
                <p className="text-xs text-neutral-400 mt-1 line-clamp-2 leading-relaxed">{ds.description}</p>

                <div className="mt-4 pt-3 border-t border-neutral-800/80 flex items-center justify-between text-xs text-neutral-400 font-mono">
                  <span>{ds.tokenCount.toLocaleString()} tokens</span>
                  <div className="flex items-center gap-2">
                    {ds.approvedForTraining && (
                      <span className="px-1.5 py-0.5 text-[10px] font-bold bg-emerald-500/20 text-emerald-300 rounded">
                        APPROVED
                      </span>
                    )}
                    <span className="text-neutral-500">{ds.createdAt.slice(0, 10)}</span>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* Selected Dataset Detail Inspection Panel */}
      {selectedPreviewDataset && (
        <div className="bg-neutral-900/90 border border-neutral-800 rounded-xl p-5 space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-neutral-800 pb-3">
            <div className="min-w-0">
              <div className="flex items-center gap-2 text-xs font-mono text-neutral-400 truncate">
                <span>{selectedPreviewDataset.id}</span>
                <span aria-hidden="true">·</span>
                <span className="text-amber-400 truncate">{selectedPreviewDataset.location}</span>
              </div>
              <h3 className="text-base font-bold text-white mt-1">{selectedPreviewDataset.name}</h3>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <button
                onClick={() => handleDelete(selectedPreviewDataset.id)}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-rose-300 bg-rose-950/50 hover:bg-rose-900 border border-rose-800 rounded-md cursor-pointer"
              >
                <Trash2 className="w-3.5 h-3.5" />
                <span>{isHe ? 'מחק' : 'Delete'}</span>
              </button>

              <button
                onClick={() => onNavigateToPII(selectedPreviewDataset.id)}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-neutral-200 bg-neutral-800 hover:bg-neutral-700 border border-neutral-700 rounded-md transition-colors cursor-pointer"
              >
                <ShieldCheck className="w-3.5 h-3.5 text-amber-400" />
                <span>{isHe ? 'סריקת PII ורישוי' : '2. PII & License'}</span>
              </button>

              <button
                onClick={() => onNavigateToPrep(selectedPreviewDataset.id)}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-neutral-200 bg-neutral-800 hover:bg-neutral-700 border border-neutral-700 rounded-md transition-colors cursor-pointer"
              >
                <span>{isHe ? '3. הכנה ופיצול' : '3. Prep & Split'}</span>
              </button>

              <button
                onClick={() => onNavigateToTrain(selectedPreviewDataset.id)}
                className="inline-flex items-center gap-1.5 px-3.5 py-1.5 text-xs font-semibold text-neutral-950 bg-amber-400 hover:bg-amber-300 rounded-md transition-colors cursor-pointer"
              >
                <span>{isHe ? '4. אימון LoRA' : '4. Train LoRA'}</span>
                <ArrowRight className="w-3.5 h-3.5" />
              </button>
            </div>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-left">
            <div className="p-3 bg-neutral-950/60 border border-neutral-800/80 rounded-lg">
              <span className="text-xs text-neutral-500 font-mono uppercase">{isHe ? 'שורות' : 'Total Rows'}</span>
              <p className="text-lg font-bold text-white font-mono tabular-nums">
                {selectedPreviewDataset.rowCount.toLocaleString()}
              </p>
            </div>
            <div className="p-3 bg-neutral-950/60 border border-neutral-800/80 rounded-lg">
              <span className="text-xs text-neutral-500 font-mono uppercase">{isHe ? 'טוקנים משוערים' : 'Est. Tokens'}</span>
              <p className="text-lg font-bold text-amber-400 font-mono tabular-nums">
                {selectedPreviewDataset.tokenCount.toLocaleString()}
              </p>
            </div>
            <div className="p-3 bg-neutral-950/60 border border-neutral-800/80 rounded-lg">
              <span className="text-xs text-neutral-500 font-mono uppercase">{isHe ? 'רישיון' : 'License'}</span>
              <p className="text-sm font-semibold text-white truncate mt-1">
                {selectedPreviewDataset.license.licenseType}
              </p>
            </div>
            <div className="p-3 bg-neutral-950/60 border border-neutral-800/80 rounded-lg">
              <span className="text-xs text-neutral-500 font-mono uppercase">{isHe ? 'סטטוס PII' : 'PII Status'}</span>
              <p
                className={`text-sm font-semibold mt-1 ${
                  selectedPreviewDataset.piiFindings.length > 0 && !selectedPreviewDataset.sanitized
                    ? 'text-rose-400'
                    : 'text-emerald-400'
                }`}
              >
                {selectedPreviewDataset.piiFindings.length > 0 && !selectedPreviewDataset.sanitized
                  ? `${selectedPreviewDataset.piiFindings.length} flagged`
                  : 'Clean / Redacted'}
              </p>
            </div>
          </div>

          {selectedPreviewDataset.validationSummary?.parquetNote && (
            <div className="p-3 bg-amber-950/40 border border-amber-700/60 rounded-lg text-xs font-mono text-amber-200">
              {selectedPreviewDataset.validationSummary.parquetNote}
            </div>
          )}

          <DatasetValidationPanel
            dataset={selectedPreviewDataset}
            onDatasetUpdated={onUploadDataset}
          />

          {selectedPreviewDataset.columns.length > 0 && (
            <div>
              <h4 className="text-xs font-mono uppercase text-neutral-400 mb-2">
                {isHe ? 'תצוגה מקדימה של נתונים' : 'Data Inspection Preview (First Rows)'}
              </h4>
              <div className="overflow-x-auto border border-neutral-800 rounded-lg">
                <table className="w-full text-left text-xs">
                  <thead className="bg-neutral-950 text-neutral-400 uppercase font-mono border-b border-neutral-800">
                    <tr>
                      {selectedPreviewDataset.columns.map((col) => (
                        <th key={col} className="px-3 py-2 whitespace-nowrap">
                          {col}
                        </th>
                      ))}
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-neutral-800/60 text-neutral-300 font-mono">
                    {selectedPreviewDataset.previewRows.map((row, rIdx) => (
                      <tr key={rIdx} className="hover:bg-neutral-800/30">
                        {selectedPreviewDataset.columns.map((col) => (
                          <td key={col} className="px-3 py-2 max-w-xs truncate" title={row[col]}>
                            {row[col] || '—'}
                          </td>
                        ))}
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}
        </div>
      )}

      {/* Upload Modal */}
      {isUploadOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/80 overflow-y-auto">
          <div className="w-full max-w-xl bg-neutral-900 border border-neutral-700 rounded-2xl shadow-2xl p-6 space-y-4">
            <div className="flex items-center justify-between border-b border-neutral-800 pb-3">
              <h3 className="text-lg font-bold text-white">
                {isHe ? 'העלאת מאגר נתונים חדש' : 'Upload Training Dataset'}
              </h3>
              <button onClick={() => setIsUploadOpen(false)} className="text-neutral-400 hover:text-white text-sm cursor-pointer">
                ✕
              </button>
            </div>

            <form onSubmit={handleUploadSubmit} className="space-y-4">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-mono text-neutral-400 mb-1">Dataset Name</label>
                  <input
                    type="text"
                    placeholder="e.g. helpdesk_corpus.csv"
                    value={customName}
                    onChange={(e) => setCustomName(e.target.value)}
                    className="w-full px-3 py-2 text-xs bg-neutral-950 border border-neutral-700 rounded-lg text-white font-mono"
                    required
                  />
                </div>
                <div>
                  <label className="block text-xs font-mono text-neutral-400 mb-1">Declared License (optional)</label>
                  <input
                    type="text"
                    placeholder="e.g. Apache-2.0, MIT, Proprietary"
                    value={declaredLicense}
                    onChange={(e) => setDeclaredLicense(e.target.value)}
                    className="w-full px-3 py-2 text-xs bg-neutral-950 border border-neutral-700 rounded-lg text-white font-mono"
                  />
                </div>
              </div>

              <div className="grid grid-cols-3 gap-2">
                {(['csv', 'jsonl', 'parquet'] as const).map((fmt) => (
                  <button
                    key={fmt}
                    type="button"
                    onClick={() => setCustomFormat(fmt)}
                    className={`py-1.5 text-xs font-mono uppercase rounded-lg border transition-colors cursor-pointer ${
                      customFormat === fmt
                        ? 'bg-amber-400/20 text-amber-300 border-amber-400/50'
                        : 'bg-neutral-950 text-neutral-400 border-neutral-800'
                    }`}
                  >
                    {fmt}
                  </button>
                ))}
              </div>

              <div
                onDragOver={(e) => e.preventDefault()}
                onDrop={(e) => {
                  e.preventDefault();
                  const f = e.dataTransfer.files[0];
                  if (f) readSelectedFile(f);
                }}
                className="border-2 border-dashed border-neutral-700 hover:border-amber-400/60 rounded-xl p-5 text-center bg-neutral-950/40"
              >
                <UploadCloud className="w-7 h-7 text-amber-400 mx-auto mb-2" />
                <p className="text-xs font-mono text-neutral-300">Drag & drop CSV or JSONL file here</p>
                <input
                  type="file"
                  accept=".csv,.jsonl,.txt,.parquet"
                  onChange={(e) => {
                    const f = e.target.files?.[0];
                    if (f) readSelectedFile(f);
                  }}
                  className="mt-2 text-xs text-neutral-400 cursor-pointer"
                />
              </div>

              <div>
                <label className="block text-xs font-mono text-neutral-400 mb-1">
                  Or paste raw CSV / JSONL records
                </label>
                <textarea
                  rows={4}
                  placeholder={`prompt,completion\n"How do I rotate keys?","Generate a secondary key and revoke the legacy key."`}
                  value={customContent}
                  onChange={(e) => {
                    setCustomContentBase64(null);
                    setCustomContent(e.target.value);
                  }}
                  className="w-full px-3 py-2 text-xs font-mono bg-neutral-950 border border-neutral-700 rounded-lg text-white"
                />
              </div>

              <div className="flex justify-end gap-3 pt-3 border-t border-neutral-800">
                <button
                  type="button"
                  onClick={() => setIsUploadOpen(false)}
                  className="px-4 py-2 text-xs font-medium text-neutral-400 hover:text-white cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={uploading}
                  className="px-4 py-2 text-xs font-semibold text-neutral-950 bg-amber-400 hover:bg-amber-300 rounded-lg cursor-pointer"
                >
                  {uploading ? 'Ingesting...' : 'Ingest & Scan'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
