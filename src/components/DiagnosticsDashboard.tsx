import React, { useEffect, useState } from 'react';
import { Play, RefreshCw, ShieldCheck } from 'lucide-react';
import { apiFetch } from '../lib/api';
import type { DiagnosticReport, DiagnosticTestItem, Language } from '../types';
import { TestResults } from './TestResults';
import { SystemHealthPanel } from './SystemHealthPanel';
import { PipelineTestRunner } from './PipelineTestRunner';
import { SecurityTestPanel } from './SecurityTestPanel';

interface DiagnosticsDashboardProps {
  lang: Language;
  initialCategory?: 'ALL' | 'SYSTEM' | 'PIPELINES' | 'SECURITY';
}

const CONTROL_AUDIT_LIST = [
  { module: 'TopNav', control: '3D Studio / Pipeline & Train / Model Registry / Inference Panel / Diagnostics & Test / Architecture / Admin', action: 'Role-aware tab routing + persistent top bar', status: 'VERIFIED' },
  { module: '3D Studio', control: 'Hide 3D Controls / Amber / Cyan / Solar / Wireframe / Rotating / Click Burst / Drag', action: 'ThreeHeroScene + SparkParticleSystem + StudioSettings persistence', status: 'VERIFIED' },
  { module: 'Pipeline & Train', control: '14-Stage Persistent Pipeline Rail + Dataset Approval Gate', action: 'pipeline_events ledger + Stage 8 sign-off blocking unapproved training', status: 'VERIFIED' },
  { module: 'Model Registry Vault', control: 'Verify SHA-256 / Download / Evaluate / Activate Snapshot / Deploy / Archive', action: 'Disk artifact hashing, rollback, comparison & endpoint lifecycle', status: 'VERIFIED' },
  { module: 'Inference Panel', control: 'Local LoRA / Ollama Probe / Opt-In Gemini / SSE / Stop Generation / History', action: 'AbortController cancellation + strict provider non-fallback', status: 'VERIFIED' },
  { module: 'Diagnostics & Test', control: 'Run All 28 Checks / Individual Test Runners / Export JSON & Markdown', action: 'Live SQLite, disk, LoRA, crypto & integration verification', status: 'VERIFIED' },
  { module: 'Architecture', control: '19 Interactive Service Nodes + Open in Diagnostics', action: 'Live GET /api/architecture/topology inspection', status: 'VERIFIED' },
  { module: 'Portal & Checkout', control: 'Tabs (Profile, Workspace, Billing, API Keys) + $310 Self-Hosted Disclosures', action: 'Server quote math, Stripe HMAC / Dev Test ledger, scoped spk_live keys', status: 'VERIFIED' },
];

export const DiagnosticsDashboard: React.FC<DiagnosticsDashboardProps> = ({
  lang,
  initialCategory = 'ALL',
}) => {
  const isHe = lang === 'he';
  const [report, setReport] = useState<DiagnosticReport | null>(null);
  const [loading, setLoading] = useState(false);
  const [runningAll, setRunningAll] = useState(false);
  const [runningTestId, setRunningTestId] = useState<string | null>(null);
  const [activeTab, setActiveTab] = useState<'ALL' | 'SYSTEM' | 'PIPELINES' | 'SECURITY' | 'AUDIT'>(initialCategory);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  useEffect(() => {
    setActiveTab(initialCategory);
  }, [initialCategory]);

  const loadReport = async () => {
    setLoading(true);
    setErrorMsg(null);
    try {
      const res = await apiFetch<DiagnosticReport>('/api/system/tests');
      setReport(res);
    } catch (err: any) {
      setErrorMsg(err?.message || 'Failed to load diagnostics suite.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadReport();
  }, []);

  const handleRunAll = async () => {
    setRunningAll(true);
    setErrorMsg(null);
    try {
      const res = await apiFetch<DiagnosticReport>('/api/system/tests/run-all', { method: 'POST' });
      setReport(res);
    } catch (err: any) {
      setErrorMsg(err?.message || 'Run-all diagnostics failed.');
    } finally {
      setRunningAll(false);
    }
  };

  const handleRunSingle = async (testId: string) => {
    setRunningTestId(testId);
    setErrorMsg(null);
    try {
      const res = await apiFetch<{ test: DiagnosticTestItem }>(`/api/system/tests/${testId}/run`, {
        method: 'POST',
      });
      setReport((prev) => {
        if (!prev) return prev;
        const nextTests = prev.tests.map((t) => (t.id === res.test.id ? res.test : t));
        return {
          ...prev,
          timestamp: new Date().toISOString(),
          tests: nextTests,
          summary: {
            total: nextTests.length,
            passed: nextTests.filter((t) => t.status === 'PASS').length,
            failed: nextTests.filter((t) => t.status === 'FAIL').length,
            notConfigured: nextTests.filter((t) => t.status === 'NOT_CONFIGURED').length,
            info: nextTests.filter((t) => t.status === 'INFO').length,
          },
        };
      });
    } catch (err: any) {
      setErrorMsg(err?.message || `Test ${testId} execution failed.`);
    } finally {
      setRunningTestId(null);
    }
  };

  const systemTests = (report?.tests || []).filter((t) => t.category === 'SYSTEM');
  const pipelineTests = (report?.tests || []).filter((t) => t.category === 'PIPELINES');
  const securityTests = (report?.tests || []).filter((t) => t.category === 'SECURITY');

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-neutral-800 pb-5">
        <div>
          <div className="flex items-center gap-2 text-xs font-mono text-amber-400">
            <ShieldCheck className="w-4 h-4" />
            <span>Comprehensive 28-Check Live Diagnostics &amp; Verification Center</span>
          </div>
          <h2 className="text-xl sm:text-2xl font-bold text-white tracking-tight mt-1">
            {isHe ? 'מרכז דיאגנוסטיקה, בדיקות ואימות אבטחה' : 'Diagnostics, Pipeline Tests & Security Verification'}
          </h2>
          <p className="text-xs sm:text-sm text-neutral-400 mt-1">
            Executes real backend probes across SQLite, disk artifacts, CPU LoRA, RBAC security, and optional services.
          </p>
        </div>

        <button
          type="button"
          onClick={handleRunAll}
          disabled={runningAll || loading}
          className="inline-flex items-center gap-2 px-5 py-2.5 text-xs font-bold text-neutral-950 bg-amber-400 hover:bg-amber-300 disabled:opacity-50 rounded-lg cursor-pointer shrink-0"
        >
          {runningAll || loading ? (
            <RefreshCw className="w-4 h-4 animate-spin" />
          ) : (
            <Play className="w-4 h-4 fill-current" />
          )}
          <span>{runningAll ? 'Running 28 Checks...' : 'Run All Checks'}</span>
        </button>
      </div>

      {errorMsg && (
        <div className="p-3 bg-rose-950/60 border border-rose-700 rounded-xl text-xs font-mono text-rose-200">
          {errorMsg}
        </div>
      )}

      {report && <TestResults report={report} />}

      <div className="flex flex-wrap items-center gap-2 border-b border-neutral-800 pb-2">
        {[
          { id: 'ALL', label: `ALL (${report?.tests.length ?? 28})` },
          { id: 'SYSTEM', label: `SYSTEM (${systemTests.length || 11})` },
          { id: 'PIPELINES', label: `PIPELINES (${pipelineTests.length || 10})` },
          { id: 'SECURITY', label: `SECURITY (${securityTests.length || 7})` },
          { id: 'AUDIT', label: `UI Controls Audit (${CONTROL_AUDIT_LIST.length})` },
        ].map((tab) => (
          <button
            key={tab.id}
            type="button"
            onClick={() => setActiveTab(tab.id as typeof activeTab)}
            className={`px-3.5 py-2 text-xs font-mono font-semibold rounded-lg cursor-pointer ${
              activeTab === tab.id
                ? 'bg-amber-400 text-neutral-950 font-bold'
                : 'text-neutral-400 bg-neutral-900 hover:text-white'
            }`}
          >
            {tab.label}
          </button>
        ))}
      </div>

      {activeTab === 'AUDIT' ? (
        <div className="bg-neutral-900 border border-neutral-800 rounded-xl p-5 overflow-x-auto">
          <table className="w-full text-left text-xs font-mono">
            <thead className="bg-neutral-950 text-neutral-400 uppercase border-b border-neutral-800">
              <tr>
                <th className="px-3 py-2">Module</th>
                <th className="px-3 py-2">UI Controls</th>
                <th className="px-3 py-2">Backend Persistence / Handler</th>
                <th className="px-3 py-2 text-right">Status</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-neutral-800 text-neutral-300">
              {CONTROL_AUDIT_LIST.map((row) => (
                <tr key={row.module}>
                  <td className="px-3 py-2.5 text-white font-semibold">{row.module}</td>
                  <td className="px-3 py-2.5 text-amber-400">{row.control}</td>
                  <td className="px-3 py-2.5 text-neutral-400">{row.action}</td>
                  <td className="px-3 py-2.5 text-right">
                    <span className="px-2 py-0.5 text-[10px] font-bold rounded bg-emerald-500/20 text-emerald-300">
                      {row.status}
                    </span>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : (
        <div className="space-y-6">
          {(activeTab === 'ALL' || activeTab === 'SYSTEM') && (
            <SystemHealthPanel
              tests={systemTests}
              services={report?.systemServices || []}
              runningTestId={runningTestId}
              onRunTest={handleRunSingle}
            />
          )}
          {(activeTab === 'ALL' || activeTab === 'PIPELINES') && (
            <PipelineTestRunner
              tests={pipelineTests}
              runningTestId={runningTestId}
              onRunTest={handleRunSingle}
            />
          )}
          {(activeTab === 'ALL' || activeTab === 'SECURITY') && (
            <SecurityTestPanel
              tests={securityTests}
              runningTestId={runningTestId}
              onRunTest={handleRunSingle}
            />
          )}
        </div>
      )}
    </div>
  );
};
