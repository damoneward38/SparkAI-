import React, { useState } from 'react';
import { DatasetRecord, PIIDetection, Language } from '../types';
import { Database, UploadCloud, ShieldCheck, FileText, CheckCircle2, AlertTriangle, Eye, ArrowRight, Trash2 } from 'lucide-react';
import { scanDataForPII, scanLicense } from '../data/sampleDatasets';

interface DatasetManagerProps {
  datasets: DatasetRecord[];
  activeDatasetId: string;
  onSelectDataset: (id: string) => void;
  onUploadDataset: (newDataset: DatasetRecord) => void;
  onNavigateToPII: (datasetId: string) => void;
  onNavigateToTrain: (datasetId: string) => void;
  lang: Language;
}

export const DatasetManager: React.FC<DatasetManagerProps> = ({
  datasets,
  activeDatasetId,
  onSelectDataset,
  onUploadDataset,
  onNavigateToPII,
  onNavigateToTrain,
  lang,
}) => {
  const isHe = lang === 'he';
  const [isUploadOpen, setIsUploadOpen] = useState(false);
  const [selectedPreviewDataset, setSelectedPreviewDataset] = useState<DatasetRecord | null>(
    datasets.find((d) => d.id === activeDatasetId) || datasets[0] || null
  );

  // Form state for custom upload
  const [customName, setCustomName] = useState('');
  const [customContent, setCustomContent] = useState('');
  const [customFormat, setCustomFormat] = useState<'csv' | 'jsonl' | 'parquet'>('csv');

  const handleUploadSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!customName.trim() || !customContent.trim()) return;

    const detectedPii = scanDataForPII(customContent);
    const detectedLicense = scanLicense(customContent);
    const lines = customContent.trim().split('\n');
    const header = lines[0] ? lines[0].split(',').map((h) => h.trim().replace(/"/g, '')) : ['text'];
    const rowCount = Math.max(1, lines.length - 1);

    const previewRows = lines.slice(1, 5).map((line, idx) => {
      const parts = line.split(',');
      const row: Record<string, string> = {};
      header.forEach((h, hIdx) => {
        row[h] = parts[hIdx]?.trim().replace(/"/g, '') || `Sample data ${idx + 1}`;
      });
      return row;
    });

    const newDs: DatasetRecord = {
      id: `ds-user-${Date.now()}`,
      name: customName.endsWith(`.${customFormat}`) ? customName : `${customName}.${customFormat}`,
      description: `User-provided ${customFormat.toUpperCase()} dataset uploaded via SparkAI ingest portal.`,
      format: customFormat,
      rowCount,
      tokenCount: rowCount * 140,
      sizeBytes: customContent.length,
      location: `s3://sparkai-datasets/user-uploads/${customName}.${customFormat}`,
      status: detectedPii.length > 0 ? 'validating' : 'prep',
      createdAt: new Date().toISOString().replace('T', ' ').slice(0, 19),
      columns: header,
      previewRows: previewRows.length > 0 ? previewRows : [{ content: customContent.slice(0, 80) }],
      piiFindings: detectedPii,
      license: detectedLicense,
      sanitized: false,
    };

    onUploadDataset(newDs);
    setSelectedPreviewDataset(newDs);
    onSelectDataset(newDs.id);
    setIsUploadOpen(false);
    setCustomName('');
    setCustomContent('');
  };

  const handleFileDrop = (e: React.DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    const file = e.dataTransfer.files[0];
    if (file) {
      setCustomName(file.name);
      const reader = new FileReader();
      reader.onload = (event) => {
        const text = event.target?.result as string;
        setCustomContent(text || '');
      };
      reader.readAsText(file);
    }
  };

  const handleFileInputChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) {
      setCustomName(file.name);
      const reader = new FileReader();
      reader.onload = (event) => {
        const text = event.target?.result as string;
        setCustomContent(text || '');
      };
      reader.readAsText(file);
    }
  };

  return (
    <div className="space-y-6">
      {/* Header and Actions */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-neutral-800 pb-5">
        <div>
          <h2 className="text-xl font-bold text-white tracking-tight">
            {isHe ? 'ניהול והעלאת מאגרי נתונים' : 'Dataset Repository & Ingest'}
          </h2>
          <p className="text-sm text-neutral-400 mt-1">
            {isHe
              ? 'טעינת קבצי CSV ו-Parquet, חילוץ סכמה אוטומטי, ובדיקת התאמה לכוונון LoRA.'
              : 'Upload and verify training corpuses. Automatic tokenization, schema mapping, and license validation.'}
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

      {/* Dataset Grid List */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        {datasets.map((ds) => {
          const isSelected = (selectedPreviewDataset?.id || activeDatasetId) === ds.id;
          const hasPii = ds.piiFindings.length > 0 && !ds.sanitized;

          return (
            <div
              key={ds.id}
              onClick={() => {
                setSelectedPreviewDataset(ds);
                onSelectDataset(ds.id);
              }}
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
                  <span className="tabular-nums">{(ds.rowCount).toLocaleString()} rows</span>
                </div>
                {hasPii ? (
                  <span className="text-xs text-rose-400 font-mono inline-flex items-center gap-1">
                    <AlertTriangle className="w-3 h-3" />
                    <span>{ds.piiFindings.length} PII</span>
                  </span>
                ) : (
                  <span className="text-xs text-emerald-400 font-mono inline-flex items-center gap-1">
                    <CheckCircle2 className="w-3 h-3" />
                    <span>{isHe ? 'מאומת' : 'Verified'}</span>
                  </span>
                )}
              </div>

              <h3 className="text-sm font-semibold text-white mt-2 truncate">{ds.name}</h3>
              <p className="text-xs text-neutral-400 mt-1 line-clamp-2 leading-relaxed">
                {ds.description}
              </p>

              {/* Quiet Metadata separator */}
              <div className="mt-4 pt-3 border-t border-neutral-800/80 flex items-center justify-between text-xs text-neutral-400 font-mono">
                <span>{(ds.tokenCount / 1000000).toFixed(1)}M tokens</span>
                <span className="text-neutral-500">{ds.createdAt.slice(0, 10)}</span>
              </div>
            </div>
          );
        })}
      </div>

      {/* Selected Dataset Detail Inspection Panel */}
      {selectedPreviewDataset && (
        <div className="bg-neutral-900/90 border border-neutral-800 rounded-xl p-5 space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-neutral-800 pb-3">
            <div>
              <div className="flex items-center gap-2 text-xs font-mono text-neutral-400">
                <span>{selectedPreviewDataset.id}</span>
                <span aria-hidden="true">·</span>
                <span className="text-amber-400">{selectedPreviewDataset.location}</span>
              </div>
              <h3 className="text-base font-bold text-white mt-1">
                {selectedPreviewDataset.name}
              </h3>
            </div>

            <div className="flex items-center gap-2">
              <button
                onClick={() => onNavigateToPII(selectedPreviewDataset.id)}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-neutral-200 bg-neutral-800 hover:bg-neutral-700 border border-neutral-700 rounded-md transition-colors cursor-pointer"
              >
                <ShieldCheck className="w-3.5 h-3.5 text-amber-400" />
                <span>{isHe ? 'סריקת PII ורישיונות' : 'Scan PII & License'}</span>
              </button>

              <button
                onClick={() => onNavigateToTrain(selectedPreviewDataset.id)}
                className="inline-flex items-center gap-1.5 px-3.5 py-1.5 text-xs font-semibold text-neutral-950 bg-amber-400 hover:bg-amber-300 rounded-md transition-colors cursor-pointer"
              >
                <span>{isHe ? 'התחל כוונון LoRA' : 'Configure LoRA Training'}</span>
                <ArrowRight className="w-3.5 h-3.5" />
              </button>
            </div>
          </div>

          {/* Quick Metrics Strip */}
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-left">
            <div className="p-3 bg-neutral-950/60 border border-neutral-800/80 rounded-lg">
              <span className="text-xs text-neutral-500 font-mono uppercase">{isHe ? 'סך שורות' : 'Total Rows'}</span>
              <p className="text-lg font-bold text-white font-mono tabular-nums">
                {selectedPreviewDataset.rowCount.toLocaleString()}
              </p>
            </div>
            <div className="p-3 bg-neutral-950/60 border border-neutral-800/80 rounded-lg">
              <span className="text-xs text-neutral-500 font-mono uppercase">{isHe ? 'סך טוקנים' : 'Est. Tokens'}</span>
              <p className="text-lg font-bold text-amber-400 font-mono tabular-nums">
                {(selectedPreviewDataset.tokenCount / 1000000).toFixed(2)}M
              </p>
            </div>
            <div className="p-3 bg-neutral-950/60 border border-neutral-800/80 rounded-lg">
              <span className="text-xs text-neutral-500 font-mono uppercase">{isHe ? 'רישיון נתונים' : 'License'}</span>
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

          {/* Table Data Preview */}
          <div>
            <h4 className="text-xs font-mono uppercase text-neutral-400 mb-2">
              {isHe ? 'תצוגה מקדימה של נתונים (דגימת שורות)' : 'Data Inspection Preview (First Rows)'}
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
        </div>
      )}

      {/* Upload Modal */}
      {isUploadOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/80 backdrop-blur-sm">
          <div className="w-full max-w-xl bg-neutral-900 border border-neutral-700 rounded-2xl shadow-2xl p-6 space-y-4">
            <div className="flex items-center justify-between border-b border-neutral-800 pb-3">
              <h3 className="text-lg font-bold text-white">
                {isHe ? 'העלאת מאגר נתונים חדש' : 'Upload Training Dataset'}
              </h3>
              <button
                onClick={() => setIsUploadOpen(false)}
                className="text-neutral-400 hover:text-white text-sm cursor-pointer"
              >
                ✕
              </button>
            </div>

            <form onSubmit={handleUploadSubmit} className="space-y-4">
              <div>
                <label className="block text-xs font-mono text-neutral-400 mb-1">
                  {isHe ? 'שם המאגר' : 'Dataset Name'}
                </label>
                <input
                  type="text"
                  placeholder="e.g. enterprise_helpdesk_corpus.csv"
                  value={customName}
                  onChange={(e) => setCustomName(e.target.value)}
                  className="w-full px-3 py-2 text-sm bg-neutral-950 border border-neutral-700 rounded-lg text-white focus:outline-none focus:border-amber-400 font-mono"
                  required
                />
              </div>

              <div className="grid grid-cols-3 gap-2">
                {(['csv', 'parquet', 'jsonl'] as const).map((fmt) => (
                  <button
                    key={fmt}
                    type="button"
                    onClick={() => setCustomFormat(fmt)}
                    className={`py-1.5 text-xs font-mono uppercase rounded-lg border transition-colors cursor-pointer ${
                      customFormat === fmt
                        ? 'bg-amber-400/20 text-amber-300 border-amber-400/50'
                        : 'bg-neutral-950 text-neutral-400 border-neutral-800 hover:border-neutral-700'
                    }`}
                  >
                    {fmt}
                  </button>
                ))}
              </div>

              {/* Dropzone */}
              <div
                onDragOver={(e) => e.preventDefault()}
                onDrop={handleFileDrop}
                className="border-2 border-dashed border-neutral-700 hover:border-amber-400/60 rounded-xl p-6 text-center cursor-pointer transition-colors bg-neutral-950/40"
              >
                <UploadCloud className="w-8 h-8 text-amber-400 mx-auto mb-2" />
                <p className="text-sm font-medium text-neutral-200">
                  {isHe ? 'גרור קובץ CSV או JSONL לכאן' : 'Drag & drop training file here'}
                </p>
                <p className="text-xs text-neutral-500 mt-1 font-mono">
                  {isHe ? 'או לחץ לבחירת קובץ מקומי' : 'or select a file from disk'}
                </p>
                <input
                  type="file"
                  accept=".csv,.jsonl,.txt,.parquet"
                  onChange={handleFileInputChange}
                  className="mt-3 text-xs text-neutral-400 file:mr-2 file:py-1 file:px-3 file:rounded-md file:border-0 file:text-xs file:font-semibold file:bg-neutral-800 file:text-white hover:file:bg-neutral-700 cursor-pointer"
                />
              </div>

              {/* Paste preview text area */}
              <div>
                <label className="block text-xs font-mono text-neutral-400 mb-1">
                  {isHe ? 'או הדבק תוכן נתונים גולמי (שורות CSV / JSON)' : 'Or paste raw samples / records'}
                </label>
                <textarea
                  rows={4}
                  placeholder={`instruction,response,category\n"How do I reset my API key?","Navigate to Settings -> API Keys and click Invalidate.","Security"\n"Billing cycle query","Monthly invoices are generated on the 1st of each month.","Billing"`}
                  value={customContent}
                  onChange={(e) => setCustomContent(e.target.value)}
                  className="w-full px-3 py-2 text-xs font-mono bg-neutral-950 border border-neutral-700 rounded-lg text-white focus:outline-none focus:border-amber-400"
                />
              </div>

              <div className="flex justify-end gap-3 pt-3 border-t border-neutral-800">
                <button
                  type="button"
                  onClick={() => setIsUploadOpen(false)}
                  className="px-4 py-2 text-xs font-medium text-neutral-400 hover:text-white cursor-pointer"
                >
                  {isHe ? 'ביטול' : 'Cancel'}
                </button>
                <button
                  type="submit"
                  className="px-4 py-2 text-xs font-semibold text-neutral-950 bg-amber-400 hover:bg-amber-300 rounded-lg transition-colors cursor-pointer"
                >
                  {isHe ? 'אשר והתחל אימות' : 'Ingest & Verify'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
