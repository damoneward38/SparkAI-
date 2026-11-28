import React, { useState } from 'react';
import { CheckCircle2, FileWarning, RefreshCw, TableProperties } from 'lucide-react';
import { apiFetch } from '../lib/api';
import type { DatasetRecord } from '../types';

interface DatasetValidationPanelProps {
  dataset: DatasetRecord;
  onDatasetUpdated: (dataset: DatasetRecord) => void;
}

export const DatasetValidationPanel: React.FC<DatasetValidationPanelProps> = ({
  dataset,
  onDatasetUpdated,
}) => {
  const [validating, setValidating] = useState(false);
  const [errMsg, setErrMsg] = useState<string | null>(null);
  const val = dataset.validationSummary;

  const handleRevalidate = async () => {
    setValidating(true);
    setErrMsg(null);
    try {
      const res = await apiFetch<{ dataset: DatasetRecord }>(`/api/datasets/${dataset.id}/validate`, {
        method: 'POST',
      });
      onDatasetUpdated(res.dataset);
    } catch (err: any) {
      setErrMsg(err?.message || 'Re-validation failed.');
    } finally {
      setValidating(false);
    }
  };

  return (
    <div className="bg-neutral-950/70 border border-neutral-800 rounded-xl p-4 space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2 text-xs font-mono font-bold text-white">
          <TableProperties className="w-4 h-4 text-amber-400" />
          <span>Stage 2–3: File Validation & Schema Detection Audit</span>
        </div>
        <button
          type="button"
          onClick={handleRevalidate}
          disabled={validating}
          className="inline-flex items-center gap-1.5 px-3 py-1 text-[11px] font-mono text-neutral-200 bg-neutral-900 hover:bg-neutral-800 border border-neutral-700 rounded cursor-pointer"
        >
          <RefreshCw className={`w-3 h-3 text-amber-400 ${validating ? 'animate-spin' : ''}`} />
          <span>{validating ? 'Validating...' : 'Re-run Validation'}</span>
        </button>
      </div>

      {errMsg && (
        <div className="text-xs font-mono text-rose-300 bg-rose-950/50 border border-rose-800 rounded p-2">
          {errMsg}
        </div>
      )}

      {val ? (
        <>
          <div className="grid grid-cols-2 sm:grid-cols-5 gap-2 text-xs font-mono">
            <div className="p-2.5 bg-neutral-900 border border-neutral-800 rounded">
              <span className="text-[10px] text-neutral-500 uppercase">Encoding</span>
              <p className="text-white font-semibold mt-0.5">{val.encoding}</p>
            </div>
            <div className="p-2.5 bg-neutral-900 border border-neutral-800 rounded">
              <span className="text-[10px] text-neutral-500 uppercase">Parsed Rows</span>
              <p className="text-white font-semibold mt-0.5 tabular-nums">{val.totalRows}</p>
            </div>
            <div className="p-2.5 bg-neutral-900 border border-neutral-800 rounded">
              <span className="text-[10px] text-neutral-500 uppercase">Malformed Rows</span>
              <p className={`font-semibold mt-0.5 tabular-nums ${val.malformedRows > 0 ? 'text-amber-400' : 'text-emerald-400'}`}>
                {val.malformedRows}
              </p>
            </div>
            <div className="p-2.5 bg-neutral-900 border border-neutral-800 rounded">
              <span className="text-[10px] text-neutral-500 uppercase">Duplicates</span>
              <p className="text-white font-semibold mt-0.5 tabular-nums">{val.duplicateRows}</p>
            </div>
            <div className="p-2.5 bg-neutral-900 border border-neutral-800 rounded">
              <span className="text-[10px] text-neutral-500 uppercase">Empty Cells</span>
              <p className="text-white font-semibold mt-0.5 tabular-nums">{val.emptyCells}</p>
            </div>
          </div>

          {val.columns.length > 0 && (
            <div className="overflow-x-auto border border-neutral-800 rounded-lg">
              <table className="w-full text-left text-[11px] font-mono">
                <thead className="bg-neutral-900 text-neutral-400 uppercase border-b border-neutral-800">
                  <tr>
                    <th className="px-3 py-1.5">Column</th>
                    <th className="px-3 py-1.5">Non-Empty</th>
                    <th className="px-3 py-1.5">Unique Values</th>
                    <th className="px-3 py-1.5">Avg Char Length</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-neutral-800/70 text-neutral-300">
                  {val.columns.map((c) => (
                    <tr key={c.name}>
                      <td className="px-3 py-1.5 text-amber-400 font-semibold">{c.name}</td>
                      <td className="px-3 py-1.5 tabular-nums">{c.nonNullCount}</td>
                      <td className="px-3 py-1.5 tabular-nums">{c.uniqueCount}</td>
                      <td className="px-3 py-1.5 tabular-nums">{c.avgLength}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </>
      ) : (
        <div className="flex items-center gap-2 text-xs font-mono text-neutral-400">
          {dataset.status === 'failed' ? (
            <FileWarning className="w-4 h-4 text-rose-400" />
          ) : (
            <CheckCircle2 className="w-4 h-4 text-emerald-400" />
          )}
          <span>Click Re-run Validation to inspect column cardinality and malformed records.</span>
        </div>
      )}
    </div>
  );
};
