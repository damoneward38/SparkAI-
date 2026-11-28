import React, { useEffect, useState } from 'react';
import { CheckCircle2, History, RefreshCw, RotateCcw } from 'lucide-react';
import { activateModelVersion, listModelVersions } from '../lib/ModelRegistryService';
import type { ModelRecord, ModelVersionRecord } from '../types';

interface ModelVersionHistoryProps {
  model: ModelRecord;
  onModelUpdated: () => void;
}

export const ModelVersionHistory: React.FC<ModelVersionHistoryProps> = ({
  model,
  onModelUpdated,
}) => {
  const [versions, setVersions] = useState<ModelVersionRecord[]>(model.versions || []);
  const [loading, setLoading] = useState(false);
  const [activatingId, setActivatingId] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const loadVersions = async () => {
    setLoading(true);
    setErrorMsg(null);
    try {
      const list = await listModelVersions(model.id);
      setVersions(list);
    } catch (err: any) {
      setErrorMsg(err?.message || 'Failed to load model version history.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadVersions();
  }, [model.id, model.version]);

  const handleRollback = async (versionId: string, versionLabel: string) => {
    setActivatingId(versionId);
    setErrorMsg(null);
    setNotice(null);
    try {
      await activateModelVersion(model.id, versionId);
      setNotice(`Active checkpoint switched to snapshot ${versionLabel}.`);
      await loadVersions();
      onModelUpdated();
    } catch (err: any) {
      setErrorMsg(err?.message || 'Rollback failed — verify checkpoint file exists on disk.');
    } finally {
      setActivatingId(null);
    }
  };

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-neutral-800 pb-3">
        <div className="flex items-center gap-2 text-xs font-mono font-bold text-white">
          <History className="w-4 h-4 text-amber-400" />
          <span>Model Snapshot & Version History ({versions.length})</span>
        </div>
        <button
          type="button"
          onClick={loadVersions}
          disabled={loading}
          className="inline-flex items-center gap-1.5 px-3 py-1 text-[11px] font-mono text-neutral-300 bg-neutral-950 border border-neutral-800 rounded hover:border-neutral-700 cursor-pointer"
        >
          <RefreshCw className={`w-3 h-3 text-amber-400 ${loading ? 'animate-spin' : ''}`} />
          <span>Refresh</span>
        </button>
      </div>

      {notice && (
        <div className="p-2.5 bg-emerald-950/40 border border-emerald-700/60 rounded-lg text-xs font-mono text-emerald-200 flex items-center gap-2">
          <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" />
          <span>{notice}</span>
        </div>
      )}

      {errorMsg && (
        <div className="p-2.5 bg-rose-950/60 border border-rose-700 rounded-lg text-xs font-mono text-rose-200">
          {errorMsg}
        </div>
      )}

      {versions.length === 0 ? (
        <p className="text-xs font-mono text-neutral-500">
          No immutable checkpoint snapshots recorded for this model yet.
        </p>
      ) : (
        <div className="space-y-2">
          {versions.map((v) => (
            <div
              key={v.id}
              className={`p-4 rounded-xl border text-xs font-mono flex flex-col sm:flex-row sm:items-center justify-between gap-3 ${
                v.isActiveVersion
                  ? 'bg-emerald-950/20 border-emerald-600/50'
                  : 'bg-neutral-950 border-neutral-800'
              }`}
            >
              <div className="space-y-1 min-w-0">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="font-bold text-white">v{v.version}</span>
                  <span className="text-neutral-500">({v.id})</span>
                  {v.isActiveVersion && (
                    <span className="px-2 py-0.5 text-[10px] font-bold bg-emerald-500/20 text-emerald-300 rounded">
                      ACTIVE SNAPSHOT
                    </span>
                  )}
                  <span className="text-neutral-500">{v.createdAt.slice(0, 19).replace('T', ' ')}</span>
                </div>
                <p className="text-[11px] text-neutral-400 break-all">Checkpoint: {v.checkpointPath}</p>
                <p className="text-[11px] text-neutral-500 break-all">SHA-256: {v.digestSha256}</p>
              </div>

              {!v.isActiveVersion && (
                <button
                  type="button"
                  onClick={() => handleRollback(v.id, `v${v.version}`)}
                  disabled={activatingId !== null}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-neutral-950 bg-amber-400 hover:bg-amber-300 rounded-lg cursor-pointer shrink-0 disabled:opacity-40"
                >
                  <RotateCcw className="w-3.5 h-3.5" />
                  <span>{activatingId === v.id ? 'Switching...' : 'Activate Snapshot'}</span>
                </button>
              )}
            </div>
          ))}
        </div>
      )}
    </div>
  );
};
