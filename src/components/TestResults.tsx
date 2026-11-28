import React, { useState } from 'react';
import { Check, Copy, Download, FileText } from 'lucide-react';
import type { DiagnosticReport } from '../types';

interface TestResultsProps {
  report: DiagnosticReport;
}

function buildMarkdownReport(report: DiagnosticReport): string {
  const lines: string[] = [
    `# SparkAI Diagnostics & Verification Report`,
    `Generated: ${report.timestamp}`,
    ``,
    `- Total Checks: ${report.summary.total}`,
    `- Passed: ${report.summary.passed}`,
    `- Failed: ${report.summary.failed}`,
    `- Not Configured: ${report.summary.notConfigured}`,
    `- Info: ${report.summary.info}`,
    ``,
    `## Service Probes`,
    ...report.systemServices.map((s) => `- **${s.name}**: \`${s.status}\` — ${s.details}`),
    ``,
    `## Individual Checks (${report.tests.length})`,
    ...report.tests.map(
      (t) =>
        `- [${t.status}] **(${t.category}) ${t.name}** (\`${t.endpoint}\`, ${t.durationMs}ms): ${t.details}`
    ),
  ];
  return lines.join('\n');
}

export const TestResults: React.FC<TestResultsProps> = ({ report }) => {
  const [copiedType, setCopiedType] = useState<'json' | 'md' | null>(null);

  const downloadFile = (filename: string, content: string, mime: string) => {
    const blob = new Blob([content], { type: mime });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
  };

  const handleExportJson = () => {
    const payload = JSON.stringify(report, null, 2);
    navigator.clipboard?.writeText(payload).catch(() => {});
    downloadFile(`sparkai-diagnostics-${Date.now()}.json`, payload, 'application/json');
    setCopiedType('json');
    setTimeout(() => setCopiedType(null), 1800);
  };

  const handleExportMd = () => {
    const md = buildMarkdownReport(report);
    navigator.clipboard?.writeText(md).catch(() => {});
    downloadFile(`sparkai-diagnostics-${Date.now()}.md`, md, 'text/markdown');
    setCopiedType('md');
    setTimeout(() => setCopiedType(null), 1800);
  };

  return (
    <div className="bg-neutral-900 border border-neutral-800 rounded-xl p-4 space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="text-xs font-mono text-neutral-400">
          Last executed: <span className="text-neutral-200">{report.timestamp.slice(0, 19).replace('T', ' ')} UTC</span>
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={handleExportJson}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-mono text-neutral-200 bg-neutral-950 hover:bg-neutral-800 border border-neutral-700 rounded-lg cursor-pointer"
          >
            {copiedType === 'json' ? <Check className="w-3.5 h-3.5 text-emerald-400" /> : <Copy className="w-3.5 h-3.5 text-amber-400" />}
            <span>{copiedType === 'json' ? 'JSON Downloaded' : 'Export JSON'}</span>
          </button>
          <button
            type="button"
            onClick={handleExportMd}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-mono text-neutral-200 bg-neutral-950 hover:bg-neutral-800 border border-neutral-700 rounded-lg cursor-pointer"
          >
            {copiedType === 'md' ? <Download className="w-3.5 h-3.5 text-emerald-400" /> : <FileText className="w-3.5 h-3.5 text-amber-400" />}
            <span>{copiedType === 'md' ? 'Markdown Downloaded' : 'Export Markdown'}</span>
          </button>
        </div>
      </div>

      <div className="grid grid-cols-2 sm:grid-cols-5 gap-3 font-mono">
        <div className="p-3 bg-neutral-950 border border-neutral-800 rounded-lg">
          <span className="text-[10px] text-neutral-500 uppercase">Total Checks</span>
          <p className="text-xl font-bold text-white tabular-nums">{report.summary.total}</p>
        </div>
        <div className="p-3 bg-neutral-950 border border-emerald-700/40 rounded-lg">
          <span className="text-[10px] text-emerald-400 uppercase">Passed</span>
          <p className="text-xl font-bold text-emerald-400 tabular-nums">{report.summary.passed}</p>
        </div>
        <div className="p-3 bg-neutral-950 border border-rose-700/40 rounded-lg">
          <span className="text-[10px] text-rose-400 uppercase">Failed</span>
          <p className="text-xl font-bold text-rose-400 tabular-nums">{report.summary.failed}</p>
        </div>
        <div className="p-3 bg-neutral-950 border border-amber-700/40 rounded-lg">
          <span className="text-[10px] text-amber-400 uppercase">Not Configured</span>
          <p className="text-xl font-bold text-amber-400 tabular-nums">{report.summary.notConfigured}</p>
        </div>
        <div className="p-3 bg-neutral-950 border border-neutral-800 rounded-lg">
          <span className="text-[10px] text-neutral-400 uppercase">Informational</span>
          <p className="text-xl font-bold text-neutral-300 tabular-nums">{report.summary.info}</p>
        </div>
      </div>
    </div>
  );
};
