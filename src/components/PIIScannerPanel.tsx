import React, { useState } from 'react';
import { AuthUser, DatasetRecord, Language } from '../types';
import { apiFetch } from '../lib/api';
import {
  AlertTriangle,
  ArrowRight,
  Check,
  CheckCircle2,
  FileCode,
  Lock,
  RefreshCw,
  ShieldCheck,
  Unlock,
} from 'lucide-react';

interface PIIScannerPanelProps {
  dataset: DatasetRecord | undefined;
  currentUser: AuthUser | null;
  onDatasetUpdated: (dataset: DatasetRecord) => void;
  onProceedToPrep: (datasetId: string) => void;
  lang: Language;
}

export const PIIScannerPanel: React.FC<PIIScannerPanelProps> = ({
  dataset,
  currentUser,
  onDatasetUpdated,
  onProceedToPrep,
  lang,
}) => {
  const isHe = lang === 'he';
  const [activeTab, setActiveTab] = useState<'pii' | 'license'>('pii');
  const [busy, setBusy] = useState(false);
  const [statusMessage, setStatusMessage] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [releaseReason, setReleaseReason] = useState('');

  if (!dataset) {
    return (
      <div className="bg-neutral-900 border border-neutral-800 rounded-xl p-8 text-center text-sm font-mono text-neutral-400">
        {isHe ? 'בחר או העלה מאגר נתונים כדי לבצע סריקת PII ורישוי.' : 'Select or upload a dataset first to inspect PII & licenses.'}
      </div>
    );
  }

  const highCount = dataset.piiFindings.filter((f) => f.severity === 'high').length;
  const mediumCount = dataset.piiFindings.filter((f) => f.severity === 'medium').length;
  const isClean = dataset.piiFindings.length === 0 || dataset.sanitized || Boolean(dataset.releasedBy);
  const canAuditRelease = currentUser?.role === 'admin' || currentUser?.role === 'compliance_auditor';

  const handleSanitize = async (mode: 'mask' | 'quarantine') => {
    setBusy(true);
    setErrorMsg(null);
    setStatusMessage(null);
    try {
      const res = await apiFetch<{ dataset: DatasetRecord }>(`/api/datasets/${dataset.id}/sanitize`, {
        method: 'POST',
        body: JSON.stringify({ mode }),
      });
      onDatasetUpdated(res.dataset);
      setStatusMessage(
        mode === 'mask'
          ? 'PII masked in new immutable dataset version (raw v1 preserved).'
          : 'High-risk rows quarantined into a clean dataset version.'
      );
    } catch (err: any) {
      setErrorMsg(err?.message || 'Sanitization failed.');
    } finally {
      setBusy(false);
    }
  };

  const handleRescan = async () => {
    setBusy(true);
    setErrorMsg(null);
    try {
      const res = await apiFetch<{ dataset: DatasetRecord }>(`/api/datasets/${dataset.id}/scan`, {
        method: 'POST',
        body: JSON.stringify({}),
      });
      onDatasetUpdated(res.dataset);
      setStatusMessage('Re-scan completed against latest dataset version.');
    } catch (err: any) {
      setErrorMsg(err?.message || 'Re-scan failed.');
    } finally {
      setBusy(false);
    }
  };

  const handleReleaseQuarantine = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setErrorMsg(null);
    try {
      const res = await apiFetch<{ dataset: DatasetRecord }>(`/api/datasets/${dataset.id}/release`, {
        method: 'POST',
        body: JSON.stringify({ reason: releaseReason }),
      });
      onDatasetUpdated(res.dataset);
      setReleaseReason('');
      setStatusMessage('Dataset released from quarantine with compliance audit record.');
    } catch (err: any) {
      setErrorMsg(err?.message || 'Release failed.');
    } finally {
      setBusy(false);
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
          </div>
          <h2 className="text-xl font-bold text-white tracking-tight mt-1">
            {isHe ? 'סורק PII ובקרת רישוי נתונים' : 'Automated PII & License Compliance Gate'}
          </h2>
          <p className="text-sm text-neutral-400 mt-1">
            {isHe
              ? 'זיהוי מזהים רגישים, מפתחות API וכרטיסי אשראי (Luhn), ושמירת גרסה נקייה חדשה לפני הכנה ואימון.'
              : 'Detects secrets, keys, SSNs, Luhn payment cards, emails, and licenses before dataset preparation.'}
          </p>
        </div>

        <div className="flex items-center gap-1 p-1 bg-neutral-900 border border-neutral-800 rounded-lg self-start sm:self-auto">
          <button
            onClick={() => setActiveTab('pii')}
            className={`px-3 py-1.5 text-xs font-mono rounded-md transition-colors cursor-pointer ${
              activeTab === 'pii' ? 'bg-amber-400 text-neutral-950 font-semibold' : 'text-neutral-400 hover:text-white'
            }`}
          >
            {isHe ? 'ממצאי PII' : 'PII Detections'} ({dataset.piiFindings.length})
          </button>
          <button
            onClick={() => setActiveTab('license')}
            className={`px-3 py-1.5 text-xs font-mono rounded-md transition-colors cursor-pointer ${
              activeTab === 'license' ? 'bg-amber-400 text-neutral-950 font-semibold' : 'text-neutral-400 hover:text-white'
            }`}
          >
            {isHe ? 'בדיקת רישוי' : 'License Compliance'}
          </button>
        </div>
      </div>

      {/* Summary Cards */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        <div className="p-4 bg-neutral-900 border border-neutral-800 rounded-xl flex items-center justify-between">
          <div>
            <span className="text-xs font-mono text-neutral-400 uppercase">{isHe ? 'סטטוס בטיחות' : 'Gate Status'}</span>
            <p className="text-base font-bold text-white font-mono mt-1">
              {isClean ? (
                <span className="text-emerald-400 flex items-center gap-1.5">
                  <CheckCircle2 className="w-4 h-4" />
                  {dataset.releasedBy ? `Audit Released` : 'Clean / Mask Applied'}
                </span>
              ) : highCount > 0 ? (
                <span className="text-rose-400 flex items-center gap-1.5">
                  <AlertTriangle className="w-4 h-4" />
                  QUARANTINED ({highCount} High)
                </span>
              ) : (
                <span className="text-amber-400 flex items-center gap-1.5">
                  <AlertTriangle className="w-4 h-4" />
                  {mediumCount} Medium Findings
                </span>
              )}
            </p>
          </div>
          <ShieldCheck className="w-8 h-8 text-neutral-700" />
        </div>

        <div className="p-4 bg-neutral-900 border border-neutral-800 rounded-xl flex items-center justify-between">
          <div>
            <span className="text-xs font-mono text-neutral-400 uppercase">{isHe ? 'רישיון מאותר' : 'Detected License'}</span>
            <p className="text-sm font-bold text-white font-mono mt-1">{dataset.license.licenseType}</p>
            <span
              className={`text-xs font-mono ${
                dataset.license.complianceStatus === 'compliant'
                  ? 'text-emerald-400'
                  : dataset.license.complianceStatus === 'restricted'
                  ? 'text-rose-400'
                  : 'text-amber-400'
              }`}
            >
              {dataset.license.complianceStatus.toUpperCase()}
            </span>
          </div>
          <FileCode className="w-8 h-8 text-neutral-700" />
        </div>

        <div className="p-4 bg-neutral-900 border border-neutral-800 rounded-xl flex flex-col justify-center">
          <span className="text-xs font-mono text-neutral-400 uppercase">Raw Value Protection</span>
          <p className="text-xs text-neutral-300 mt-1 font-mono">
            UI shows redacted secret previews only; raw corpus preserved only in immutable v1 storage.
          </p>
        </div>
      </div>

      {errorMsg && (
        <div className="p-3 bg-rose-950/60 border border-rose-700 rounded-xl text-xs font-mono text-rose-200">
          {errorMsg}
        </div>
      )}

      {statusMessage && (
        <div className="p-3 bg-emerald-950/50 border border-emerald-700/60 rounded-lg text-emerald-300 text-xs font-mono flex items-center gap-2">
          <Check className="w-4 h-4" />
          <span>{statusMessage}</span>
        </div>
      )}

      {activeTab === 'pii' ? (
        <div className="bg-neutral-900 border border-neutral-800 rounded-xl p-5 space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-neutral-800 pb-3">
            <h3 className="text-sm font-bold text-white font-mono">Scan Findings & Redaction Actions</h3>
            <div className="flex flex-wrap items-center gap-2">
              <button
                onClick={handleRescan}
                disabled={busy}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-mono text-neutral-200 bg-neutral-800 hover:bg-neutral-700 border border-neutral-700 rounded-md cursor-pointer"
              >
                <RefreshCw className={`w-3.5 h-3.5 ${busy ? 'animate-spin' : ''}`} />
                <span>Re-Scan</span>
              </button>
              <button
                onClick={() => handleSanitize('mask')}
                disabled={busy || dataset.piiFindings.length === 0 || dataset.sanitized}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-neutral-950 bg-amber-400 hover:bg-amber-300 disabled:opacity-40 rounded-md cursor-pointer"
              >
                <Lock className="w-3.5 h-3.5" />
                <span>Auto-Mask All PII</span>
              </button>
              <button
                onClick={() => handleSanitize('quarantine')}
                disabled={busy || highCount === 0 || dataset.sanitized}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-rose-300 bg-rose-950/60 hover:bg-rose-900 border border-rose-800 disabled:opacity-40 rounded-md cursor-pointer"
              >
                <AlertTriangle className="w-3.5 h-3.5" />
                <span>Drop High-Risk Rows</span>
              </button>
            </div>
          </div>

          {dataset.piiFindings.length === 0 ? (
            <div className="py-8 text-center text-neutral-400">
              <CheckCircle2 className="w-10 h-10 text-emerald-400 mx-auto mb-2" />
              <p className="text-sm font-semibold text-white">No PII or Sensitive Secrets Detected</p>
            </div>
          ) : (
            <div className="overflow-x-auto border border-neutral-800 rounded-lg">
              <table className="w-full text-left text-xs font-mono">
                <thead className="bg-neutral-950 text-neutral-400 uppercase border-b border-neutral-800">
                  <tr>
                    <th className="px-3 py-2.5">Type</th>
                    <th className="px-3 py-2.5">Severity</th>
                    <th className="px-3 py-2.5">Confidence</th>
                    <th className="px-3 py-2.5">Redacted Preview</th>
                    <th className="px-3 py-2.5">Replacement Tag</th>
                    <th className="px-3 py-2.5">Row / Column</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-neutral-800/60 text-neutral-300">
                  {dataset.piiFindings.map((f) => (
                    <tr key={f.id}>
                      <td className="px-3 py-2.5 font-semibold text-white uppercase">{f.type.replace('_', ' ')}</td>
                      <td className="px-3 py-2.5">
                        <span
                          className={`font-semibold ${
                            f.severity === 'high' ? 'text-rose-400' : f.severity === 'medium' ? 'text-amber-400' : 'text-neutral-400'
                          }`}
                        >
                          {f.severity.toUpperCase()}
                        </span>
                      </td>
                      <td className="px-3 py-2.5 text-neutral-400">{Math.round(f.confidence * 100)}%</td>
                      <td className="px-3 py-2.5 text-rose-300">{f.valuePreview}</td>
                      <td className="px-3 py-2.5 text-emerald-400">{f.masked}</td>
                      <td className="px-3 py-2.5 text-neutral-400">
                        Row {f.rowIndex + 1} · {f.column}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}

          {dataset.status === 'quarantined' && canAuditRelease && (
            <form onSubmit={handleReleaseQuarantine} className="p-4 bg-neutral-950 border border-amber-500/40 rounded-lg space-y-2">
              <div className="flex items-center gap-2 text-xs font-mono text-amber-300 font-bold">
                <Unlock className="w-3.5 h-3.5" />
                <span>Compliance Auditor Override Release</span>
              </div>
              <div className="flex gap-2">
                <input
                  type="text"
                  placeholder="Justification reason (min 6 chars, logged to audit trail)"
                  value={releaseReason}
                  onChange={(e) => setReleaseReason(e.target.value)}
                  className="flex-1 px-3 py-1.5 text-xs font-mono bg-neutral-900 border border-neutral-700 rounded text-white"
                  required
                  minLength={6}
                />
                <button
                  type="submit"
                  disabled={busy}
                  className="px-3 py-1.5 text-xs font-semibold text-neutral-950 bg-amber-400 hover:bg-amber-300 rounded cursor-pointer"
                >
                  Release Quarantine
                </button>
              </div>
            </form>
          )}

          <div className="pt-4 border-t border-neutral-800 flex justify-end">
            <button
              onClick={() => onProceedToPrep(dataset.id)}
              className="inline-flex items-center gap-2 px-5 py-2.5 text-xs font-semibold text-neutral-950 bg-amber-400 hover:bg-amber-300 rounded-lg cursor-pointer"
            >
              <span>{isHe ? 'המשך להכנה ופיצול (שלב 3)' : 'Proceed to Data Prep & Split (Step 3)'}</span>
              <ArrowRight className="w-4 h-4" />
            </button>
          </div>
        </div>
      ) : (
        <div className="bg-neutral-900 border border-neutral-800 rounded-xl p-5 space-y-4">
          <div className="border-b border-neutral-800 pb-3">
            <h3 className="text-sm font-bold text-white font-mono">License Provenance Inspection</h3>
          </div>
          <div className="p-4 bg-neutral-950/70 border border-neutral-800 rounded-lg space-y-3 text-xs font-mono">
            <div className="flex items-center justify-between">
              <span className="text-neutral-400 uppercase">Detected / Declared License</span>
              <span className="text-sm font-bold text-white">{dataset.license.licenseType}</span>
            </div>
            <div className="flex items-center justify-between">
              <span className="text-neutral-400 uppercase">Compliance Status</span>
              <span className="font-bold text-amber-400 uppercase">{dataset.license.complianceStatus}</span>
            </div>
            <div className="flex items-center justify-between">
              <span className="text-neutral-400 uppercase">Copyleft Flag</span>
              <span className={dataset.license.isCopyleft ? 'text-rose-400 font-bold' : 'text-emerald-400'}>
                {dataset.license.isCopyleft ? 'YES (Reciprocal Copyleft)' : 'No copyleft marker found'}
              </span>
            </div>
            <div className="pt-2 border-t border-neutral-800">
              <span className="text-neutral-400 uppercase block mb-1">Inspection Note</span>
              <p className="text-neutral-300 leading-relaxed">{dataset.license.notes}</p>
            </div>
          </div>

          <div className="pt-4 border-t border-neutral-800 flex justify-end">
            <button
              onClick={() => onProceedToPrep(dataset.id)}
              className="inline-flex items-center gap-2 px-5 py-2.5 text-xs font-semibold text-neutral-950 bg-amber-400 hover:bg-amber-300 rounded-lg cursor-pointer"
            >
              <span>{isHe ? 'המשך להכנה ופיצול (שלב 3)' : 'Proceed to Data Prep & Split (Step 3)'}</span>
              <ArrowRight className="w-4 h-4" />
            </button>
          </div>
        </div>
      )}
    </div>
  );
};
