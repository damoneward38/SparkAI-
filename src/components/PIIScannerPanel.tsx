import React, { useState } from 'react';
import { DatasetRecord, PIIDetection, Language } from '../types';
import { ShieldCheck, AlertTriangle, CheckCircle2, Lock, ArrowRight, RefreshCw, FileCode, Check } from 'lucide-react';

interface PIIScannerPanelProps {
  dataset: DatasetRecord;
  onSanitizeDataset: (datasetId: string, updatedFindings: PIIDetection[], sanitizedRows: Record<string, string>[]) => void;
  onProceedToTrain: (datasetId: string) => void;
  lang: Language;
}

export const PIIScannerPanel: React.FC<PIIScannerPanelProps> = ({
  dataset,
  onSanitizeDataset,
  onProceedToTrain,
  lang,
}) => {
  const isHe = lang === 'he';
  const [activeTab, setActiveTab] = useState<'pii' | 'license'>('pii');
  const [isRedactedSuccess, setIsRedactedSuccess] = useState(false);

  const handleAutoMaskAll = () => {
    // Generate sanitized rows by replacing PII values
    const newRows = dataset.previewRows.map((row) => {
      const cloned = { ...row };
      dataset.piiFindings.forEach((finding) => {
        Object.keys(cloned).forEach((col) => {
          if (cloned[col].includes(finding.value)) {
            cloned[col] = cloned[col].replace(finding.value, finding.masked);
          }
        });
      });
      return cloned;
    });

    const updatedFindings = dataset.piiFindings.map((f) => ({
      ...f,
      severity: 'low' as const,
    }));

    onSanitizeDataset(dataset.id, updatedFindings, newRows);
    setIsRedactedSuccess(true);
    setTimeout(() => setIsRedactedSuccess(false), 3000);
  };

  const handleQuarantineRows = () => {
    // Filter out rows containing high severity PII
    const highSeverityRowIndices = new Set(
      dataset.piiFindings.filter((f) => f.severity === 'high').map((f) => f.rowIndex)
    );

    const safeRows = dataset.previewRows.filter((_, idx) => !highSeverityRowIndices.has(idx));
    const remainingFindings = dataset.piiFindings.filter((f) => f.severity !== 'high');

    onSanitizeDataset(dataset.id, remainingFindings, safeRows);
    setIsRedactedSuccess(true);
    setTimeout(() => setIsRedactedSuccess(false), 3000);
  };

  const highCount = dataset.piiFindings.filter((f) => f.severity === 'high').length;
  const mediumCount = dataset.piiFindings.filter((f) => f.severity === 'medium').length;
  const isClean = dataset.piiFindings.length === 0 || dataset.sanitized;

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-neutral-800 pb-5">
        <div>
          <div className="flex items-center gap-2 text-xs font-mono text-neutral-400">
            <span>{dataset.name}</span>
            <span aria-hidden="true">·</span>
            <span className="text-amber-400">{dataset.rowCount.toLocaleString()} rows</span>
          </div>
          <h2 className="text-xl font-bold text-white tracking-tight mt-1">
            {isHe ? 'סורק PII ובקרת רישוי נתונים' : 'Automated PII & License Scanner'}
          </h2>
          <p className="text-sm text-neutral-400 mt-1">
            {isHe
              ? 'זיהוי מזהים רגישים (אימייל, ת.ז, מפתחות גישה) ובדיקת תאימות רישיונות קוד פתוח לפני אימון ה-GPU.'
              : 'Regex & heuristic safety prober detecting sensitive tokens, secrets, and copyleft licenses before model fine-tuning.'}
          </p>
        </div>

        {/* Tab Switcher */}
        <div className="flex items-center gap-1 p-1 bg-neutral-900 border border-neutral-800 rounded-lg self-start sm:self-auto">
          <button
            onClick={() => setActiveTab('pii')}
            className={`px-3 py-1.5 text-xs font-mono rounded-md transition-colors cursor-pointer ${
              activeTab === 'pii'
                ? 'bg-amber-400 text-neutral-950 font-semibold'
                : 'text-neutral-400 hover:text-white'
            }`}
          >
            {isHe ? 'ממצאי PII' : 'PII Detections'} ({dataset.piiFindings.length})
          </button>
          <button
            onClick={() => setActiveTab('license')}
            className={`px-3 py-1.5 text-xs font-mono rounded-md transition-colors cursor-pointer ${
              activeTab === 'license'
                ? 'bg-amber-400 text-neutral-950 font-semibold'
                : 'text-neutral-400 hover:text-white'
            }`}
          >
            {isHe ? 'בדיקת רישוי' : 'License Compliance'}
          </button>
        </div>
      </div>

      {/* Summary Scorecard Banner */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        <div className="p-4 bg-neutral-900 border border-neutral-800 rounded-xl flex items-center justify-between">
          <div>
            <span className="text-xs font-mono text-neutral-400 uppercase">{isHe ? 'רמת סיכון' : 'PII Risk Index'}</span>
            <p className="text-lg font-bold text-white font-mono mt-1">
              {isClean ? (
                <span className="text-emerald-400 flex items-center gap-1.5">
                  <CheckCircle2 className="w-4 h-4" />
                  {isHe ? 'תקין / ממוסך' : 'Clean / Safe'}
                </span>
              ) : highCount > 0 ? (
                <span className="text-rose-400 flex items-center gap-1.5">
                  <AlertTriangle className="w-4 h-4" />
                  {isHe ? 'נדרשת התערבות' : `${highCount} High Severity`}
                </span>
              ) : (
                <span className="text-amber-400 flex items-center gap-1.5">
                  <AlertTriangle className="w-4 h-4" />
                  {isHe ? 'אזהרה מתונה' : `${mediumCount} Medium`}
                </span>
              )}
            </p>
          </div>
          <ShieldCheck className="w-8 h-8 text-neutral-700" />
        </div>

        <div className="p-4 bg-neutral-900 border border-neutral-800 rounded-xl flex items-center justify-between">
          <div>
            <span className="text-xs font-mono text-neutral-400 uppercase">{isHe ? 'רישיון מאותר' : 'Detected License'}</span>
            <p className="text-sm font-bold text-white font-mono mt-1">
              {dataset.license.licenseType}
            </p>
            <span className="text-xs text-neutral-500 font-mono">
              {dataset.license.isCopyleft ? 'Copyleft Reciprocal' : 'Commercial Compatible'}
            </span>
          </div>
          <FileCode className="w-8 h-8 text-neutral-700" />
        </div>

        <div className="p-4 bg-neutral-900 border border-neutral-800 rounded-xl flex flex-col justify-center">
          <span className="text-xs font-mono text-neutral-400 uppercase">{isHe ? 'רגולציה רלוונטית' : 'Compliance Framework'}</span>
          <p className="text-xs text-neutral-300 mt-1">
            GDPR Art. 9, HIPAA Safe Harbor, CCPA PII Redaction
          </p>
        </div>
      </div>

      {/* Main Panel Content */}
      {activeTab === 'pii' ? (
        <div className="bg-neutral-900 border border-neutral-800 rounded-xl p-5 space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-neutral-800 pb-3">
            <h3 className="text-sm font-bold text-white font-mono">
              {isHe ? 'דוח מפורט של מזהים אישיים שזוהו' : 'Detailed Scan Findings & Redaction Queue'}
            </h3>

            {/* Safety Actions */}
            <div className="flex flex-wrap items-center gap-2">
              <button
                onClick={handleAutoMaskAll}
                disabled={dataset.piiFindings.length === 0}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-neutral-950 bg-amber-400 hover:bg-amber-300 disabled:opacity-50 disabled:cursor-not-allowed rounded-md transition-colors cursor-pointer"
              >
                <Lock className="w-3.5 h-3.5" />
                <span>{isHe ? 'מסך את כל ה-PII אוטומטית' : 'Auto-Mask All PII'}</span>
              </button>

              <button
                onClick={handleQuarantineRows}
                disabled={highCount === 0}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-rose-300 bg-rose-950/60 hover:bg-rose-900 border border-rose-800 disabled:opacity-40 disabled:cursor-not-allowed rounded-md transition-colors cursor-pointer"
              >
                <AlertTriangle className="w-3.5 h-3.5" />
                <span>{isHe ? 'הסגר שורות בסיכון גבוה' : 'Quarantine High-Risk Rows'}</span>
              </button>
            </div>
          </div>

          {isRedactedSuccess && (
            <div className="p-3 bg-emerald-950/50 border border-emerald-700/60 rounded-lg text-emerald-300 text-xs font-mono flex items-center gap-2">
              <Check className="w-4 h-4" />
              <span>{isHe ? 'פעולת המיסוך בוצעה בהצלחה! הנתונים מוגנים כעת.' : 'Redaction applied successfully! Data is scrubbed.'}</span>
            </div>
          )}

          {dataset.piiFindings.length === 0 ? (
            <div className="py-8 text-center text-neutral-400">
              <CheckCircle2 className="w-10 h-10 text-emerald-400 mx-auto mb-2" />
              <p className="text-sm font-semibold text-white">
                {isHe ? 'לא זוהו מזהי PII במאגר זה' : 'No PII or Sensitive Secrets Detected'}
              </p>
              <p className="text-xs text-neutral-500 mt-1 font-mono">
                {isHe ? 'המאגר מוכן לחלוטין לשלב אימון ה-LoRA' : 'Dataset meets enterprise compliance standards for training.'}
              </p>
            </div>
          ) : (
            <div className="overflow-x-auto border border-neutral-800 rounded-lg">
              <table className="w-full text-left text-xs font-mono">
                <thead className="bg-neutral-950 text-neutral-400 uppercase border-b border-neutral-800">
                  <tr>
                    <th className="px-3 py-2.5">{isHe ? 'סוג' : 'Type'}</th>
                    <th className="px-3 py-2.5">{isHe ? 'חומרה' : 'Severity'}</th>
                    <th className="px-3 py-2.5">{isHe ? 'ערך מקורי שזוהה' : 'Raw Detected Token'}</th>
                    <th className="px-3 py-2.5">{isHe ? 'תחליף ממוסך' : 'Masked Replacement'}</th>
                    <th className="px-3 py-2.5">{isHe ? 'עמודה' : 'Column'}</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-neutral-800/60 text-neutral-300">
                  {dataset.piiFindings.map((finding) => (
                    <tr key={finding.id} className="hover:bg-neutral-800/30">
                      <td className="px-3 py-2.5 font-semibold text-white uppercase">
                        {finding.type.replace('_', ' ')}
                      </td>
                      <td className="px-3 py-2.5">
                        <span
                          className={`font-semibold ${
                            finding.severity === 'high'
                              ? 'text-rose-400'
                              : finding.severity === 'medium'
                              ? 'text-amber-400'
                              : 'text-neutral-400'
                          }`}
                        >
                          {finding.severity.toUpperCase()}
                        </span>
                      </td>
                      <td className="px-3 py-2.5 text-rose-300 bg-rose-950/20 font-mono">
                        {dataset.sanitized ? (
                          <span className="line-through text-neutral-500">{finding.value}</span>
                        ) : (
                          finding.value
                        )}
                      </td>
                      <td className="px-3 py-2.5 text-emerald-400 font-mono">
                        {finding.masked}
                      </td>
                      <td className="px-3 py-2.5 text-neutral-400">{finding.column}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}

          {/* Proceed CTA */}
          <div className="pt-4 border-t border-neutral-800 flex justify-end">
            <button
              onClick={() => onProceedToTrain(dataset.id)}
              className="inline-flex items-center gap-2 px-5 py-2.5 text-xs font-semibold text-neutral-950 bg-amber-400 hover:bg-amber-300 rounded-lg shadow-sm transition-colors cursor-pointer"
            >
              <span>{isHe ? 'המשך לכוונון LoRA' : 'Proceed to LoRA Training Studio'}</span>
              <ArrowRight className="w-4 h-4" />
            </button>
          </div>
        </div>
      ) : (
        /* License Analysis Tab */
        <div className="bg-neutral-900 border border-neutral-800 rounded-xl p-5 space-y-4">
          <div className="border-b border-neutral-800 pb-3">
            <h3 className="text-sm font-bold text-white font-mono">
              {isHe ? 'ניתוח תאימות רישוי קוד פתוח' : 'Intellectual Property & Open Source License Audit'}
            </h3>
            <p className="text-xs text-neutral-400 mt-1">
              {isHe
                ? 'אימות זכויות שימוש מסחריות והגנה מפני דרישות העתקה פתוחה (GPL Reciprocity).'
                : 'Validation of commercial distribution rights and prevention of viral copyleft encumbrances on weights.'}
            </p>
          </div>

          <div className="p-4 bg-neutral-950/70 border border-neutral-800 rounded-lg space-y-3">
            <div className="flex items-center justify-between">
              <span className="text-xs font-mono text-neutral-400 uppercase">{isHe ? 'רישיון מקור' : 'Upstream License'}</span>
              <span className="text-sm font-bold text-white font-mono">
                {dataset.license.licenseType}
              </span>
            </div>
            <div className="flex items-center justify-between">
              <span className="text-xs font-mono text-neutral-400 uppercase">{isHe ? 'האם Copyleft' : 'Copyleft Nature'}</span>
              <span
                className={`text-xs font-mono font-semibold ${
                  dataset.license.isCopyleft ? 'text-amber-400' : 'text-emerald-400'
                }`}
              >
                {dataset.license.isCopyleft ? 'YES (Reciprocal)' : 'NO (Permissive)'}
              </span>
            </div>
            <div className="pt-2 border-t border-neutral-800">
              <span className="text-xs font-mono text-neutral-400 uppercase block mb-1">
                {isHe ? 'הערכת סיכון משפטי' : 'Legal Advisory Note'}
              </span>
              <p className="text-xs text-neutral-300 leading-relaxed font-mono">
                {dataset.license.notes}
              </p>
            </div>
          </div>

          <div className="pt-4 border-t border-neutral-800 flex justify-end">
            <button
              onClick={() => onProceedToTrain(dataset.id)}
              className="inline-flex items-center gap-2 px-5 py-2.5 text-xs font-semibold text-neutral-950 bg-amber-400 hover:bg-amber-300 rounded-lg shadow-sm transition-colors cursor-pointer"
            >
              <span>{isHe ? 'המשך לכוונון LoRA' : 'Proceed to LoRA Training Studio'}</span>
              <ArrowRight className="w-4 h-4" />
            </button>
          </div>
        </div>
      )}
    </div>
  );
};
