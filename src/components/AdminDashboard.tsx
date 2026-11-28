import React, { useEffect, useState } from 'react';
import { Language, SystemServiceStatus, UserRole } from '../types';
import { apiFetch } from '../lib/api';
import {
  Activity,
  CheckCircle2,
  Database,
  HardDrive,
  RefreshCw,
  Shield,
  Users,
  AlertTriangle,
} from 'lucide-react';

interface AdminDashboardProps {
  lang: Language;
}

interface AdminOverviewResponse {
  health: {
    status: string;
    uptimeSeconds: number;
    memory: { totalMb: number; freeMb: number; processRssMb: number };
    disk: { availableGb: number; totalGb: number };
    database: { healthy: boolean; latencyMs: number; tablesCount: number };
    jobs: { active: number; completed: number; failed: number; cancelled: number };
    counts: { users: number; datasets: number; models: number; deploymentsActive: number };
    errorsLast24h: number;
    lastBackupAt: string | null;
    services: SystemServiceStatus[];
  };
  backups: {
    id: string;
    file_path: string;
    sha256: string;
    size_bytes: number;
    created_by: string;
    created_at: string;
  }[];
  auditLogs: {
    id: string;
    actor_email: string;
    action: string;
    resource_type: string;
    resource_id: string;
    outcome: string;
    created_at: string;
  }[];
  users: {
    id: string;
    email: string;
    name: string;
    role: UserRole;
    plan: string;
    organization: string;
    license_mode: string | null;
    created_at: string;
  }[];
  recentLogs: {
    timestamp: string;
    level: string;
    component?: string;
    scope?: string;
    message: string;
  }[];
}

export const AdminDashboard: React.FC<AdminDashboardProps> = ({ lang }) => {
  const isHe = lang === 'he';
  const [data, setData] = useState<AdminOverviewResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [busyBackup, setBusyBackup] = useState(false);
  const [backupVerifyMsg, setBackupVerifyMsg] = useState<string | null>(null);

  const loadOverview = async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await apiFetch<AdminOverviewResponse>('/api/admin/overview');
      setData(res);
    } catch (err: any) {
      setError(err?.message || 'Failed to load admin overview.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadOverview();
  }, []);

  const handleRoleUpdate = async (userId: string, role: UserRole) => {
    try {
      await apiFetch(`/api/admin/users/${userId}/role`, {
        method: 'PATCH',
        body: JSON.stringify({ role }),
      });
      await loadOverview();
    } catch (err: any) {
      setError(err?.message || 'Failed to update role.');
    }
  };

  const handleCreateBackup = async () => {
    setBusyBackup(true);
    setBackupVerifyMsg(null);
    try {
      await apiFetch('/api/admin/backups', { method: 'POST' });
      await loadOverview();
      setBackupVerifyMsg('SQLite VACUUM INTO backup created and recorded.');
    } catch (err: any) {
      setError(err?.message || 'Backup creation failed.');
    } finally {
      setBusyBackup(false);
    }
  };

  const handleVerifyBackup = async (backupId: string) => {
    setBackupVerifyMsg(null);
    try {
      const res = await apiFetch<{
        valid: boolean;
        sha256Matches: boolean;
        sqliteIntegrityOk: boolean;
        tablesCount: number;
      }>(`/api/admin/backups/${backupId}/verify`, { method: 'POST' });
      setBackupVerifyMsg(
        `Backup ${backupId}: valid=${res.valid} | sha256Matches=${res.sha256Matches} | PRAGMA integrity_check=${res.sqliteIntegrityOk} (${res.tablesCount} tables)`
      );
    } catch (err: any) {
      setError(err?.message || 'Verification failed.');
    }
  };

  if (loading && !data) {
    return (
      <div className="p-10 text-center text-xs font-mono text-neutral-400">
        Loading system telemetry and admin controls...
      </div>
    );
  }

  if (error && !data) {
    return (
      <div className="p-6 bg-rose-950/50 border border-rose-700 rounded-xl text-xs font-mono text-rose-200 flex items-center justify-between">
        <span>{error}</span>
        <button onClick={loadOverview} className="px-3 py-1 bg-rose-800 rounded text-white cursor-pointer">
          Retry
        </button>
      </div>
    );
  }

  if (!data) return null;

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-neutral-800 pb-5">
        <div>
          <div className="flex items-center gap-2 text-xs font-mono text-amber-400">
            <Shield className="w-4 h-4" />
            <span>Administrator Operations & Monitoring</span>
          </div>
          <h2 className="text-xl font-bold text-white tracking-tight mt-1">
            {isHe ? 'לוח ניהול, גיבויים ובריאות מערכת' : 'System Health, RBAC, Backups & Audit Trail'}
          </h2>
        </div>

        <button
          onClick={loadOverview}
          className="inline-flex items-center gap-2 px-4 py-2 text-xs font-mono text-neutral-200 bg-neutral-900 hover:bg-neutral-800 border border-neutral-700 rounded-lg cursor-pointer self-start sm:self-auto"
        >
          <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
          <span>Refresh Telemetry</span>
        </button>
      </div>

      {error && (
        <div className="p-3 bg-rose-950/60 border border-rose-700 rounded-xl text-xs font-mono text-rose-200">
          {error}
        </div>
      )}

      {/* Real Host & DB Telemetry Cards */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="p-4 bg-neutral-900 border border-neutral-800 rounded-xl space-y-1">
          <span className="text-[11px] font-mono text-neutral-400 uppercase">SQLite DB & Latency</span>
          <p className="text-lg font-bold text-emerald-400 font-mono">
            {data.health.database.healthy ? 'HEALTHY' : 'DEGRADED'} · {data.health.database.latencyMs}ms
          </p>
          <span className="text-xs text-neutral-500 font-mono">{data.health.database.tablesCount} tables</span>
        </div>

        <div className="p-4 bg-neutral-900 border border-neutral-800 rounded-xl space-y-1">
          <span className="text-[11px] font-mono text-neutral-400 uppercase">Process RSS / Free RAM</span>
          <p className="text-lg font-bold text-white font-mono tabular-nums">
            {data.health.memory.processRssMb} MB
          </p>
          <span className="text-xs text-neutral-500 font-mono">
            Host Free: {data.health.memory.freeMb} / {data.health.memory.totalMb} MB
          </span>
        </div>

        <div className="p-4 bg-neutral-900 border border-neutral-800 rounded-xl space-y-1">
          <span className="text-[11px] font-mono text-neutral-400 uppercase">Disk Capacity</span>
          <p className="text-lg font-bold text-amber-400 font-mono tabular-nums">
            {data.health.disk.availableGb} GB Free
          </p>
          <span className="text-xs text-neutral-500 font-mono">Total: {data.health.disk.totalGb} GB</span>
        </div>

        <div className="p-4 bg-neutral-900 border border-neutral-800 rounded-xl space-y-1">
          <span className="text-[11px] font-mono text-neutral-400 uppercase">Jobs & Entities</span>
          <p className="text-lg font-bold text-white font-mono tabular-nums">
            {data.health.counts.datasets} DS · {data.health.counts.models} Models
          </p>
          <span className="text-xs text-neutral-500 font-mono">
            Active Deployments: {data.health.counts.deploymentsActive} | Err 24h: {data.health.errorsLast24h}
          </span>
        </div>
      </div>

      {/* Honest Service Configuration Matrix */}
      <div className="bg-neutral-900 border border-neutral-800 rounded-xl p-5 space-y-3">
        <div className="flex items-center gap-2 text-sm font-bold text-white font-mono border-b border-neutral-800 pb-2">
          <Activity className="w-4 h-4 text-amber-400" />
          <span>Runtime & External Services Configuration Matrix</span>
        </div>
        <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
          {data.health.services.map((svc) => (
            <div key={svc.name} className="p-3 bg-neutral-950 border border-neutral-800 rounded-lg space-y-1 text-xs font-mono">
              <div className="flex items-center justify-between gap-2">
                <span className="font-bold text-white">{svc.name}</span>
                <span
                  className={`px-2 py-0.5 text-[10px] font-bold rounded ${
                    svc.status === 'HEALTHY'
                      ? 'bg-emerald-500/20 text-emerald-300'
                      : svc.status === 'DEGRADED'
                      ? 'bg-rose-500/20 text-rose-300'
                      : 'bg-neutral-800 text-neutral-300'
                  }`}
                >
                  {svc.status}
                </span>
              </div>
              <p className="text-[11px] text-neutral-400">{svc.details}</p>
            </div>
          ))}
        </div>
      </div>

      {/* SQLite Backups & Integrity */}
      <div className="bg-neutral-900 border border-neutral-800 rounded-xl p-5 space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-neutral-800 pb-3">
          <div className="flex items-center gap-2 text-sm font-bold text-white font-mono">
            <HardDrive className="w-4 h-4 text-amber-400" />
            <span>Database Backups (SQLite VACUUM INTO + SHA-256)</span>
          </div>
          <button
            onClick={handleCreateBackup}
            disabled={busyBackup}
            className="px-4 py-1.5 text-xs font-semibold text-neutral-950 bg-amber-400 hover:bg-amber-300 rounded-lg cursor-pointer"
          >
            {busyBackup ? 'Creating Backup...' : 'Create Database Backup'}
          </button>
        </div>

        {backupVerifyMsg && (
          <div className="p-3 bg-emerald-950/40 border border-emerald-700/60 rounded-lg text-xs font-mono text-emerald-200 flex items-center gap-2">
            <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" />
            <span>{backupVerifyMsg}</span>
          </div>
        )}

        {data.backups.length === 0 ? (
          <p className="text-xs font-mono text-neutral-500">No backups created yet.</p>
        ) : (
          <div className="overflow-x-auto border border-neutral-800 rounded-lg">
            <table className="w-full text-left text-xs font-mono">
              <thead className="bg-neutral-950 text-neutral-400 uppercase border-b border-neutral-800">
                <tr>
                  <th className="px-3 py-2">Backup File</th>
                  <th className="px-3 py-2">Size</th>
                  <th className="px-3 py-2">SHA-256</th>
                  <th className="px-3 py-2">Created At</th>
                  <th className="px-3 py-2 text-right">Verify</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-neutral-800 text-neutral-300">
                {data.backups.map((b) => (
                  <tr key={b.id}>
                    <td className="px-3 py-2 text-white">{b.file_path}</td>
                    <td className="px-3 py-2 tabular-nums">{(b.size_bytes / 1024).toFixed(1)} KB</td>
                    <td className="px-3 py-2 text-neutral-400">{b.sha256.slice(0, 16)}…</td>
                    <td className="px-3 py-2 text-neutral-400">{b.created_at.slice(0, 19)}</td>
                    <td className="px-3 py-2 text-right">
                      <button
                        onClick={() => handleVerifyBackup(b.id)}
                        className="px-2.5 py-1 text-[11px] bg-neutral-800 hover:bg-neutral-700 border border-neutral-700 rounded cursor-pointer text-amber-300"
                      >
                        Verify Integrity
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* User & RBAC Directory */}
      <div className="bg-neutral-900 border border-neutral-800 rounded-xl p-5 space-y-3">
        <div className="flex items-center gap-2 text-sm font-bold text-white font-mono border-b border-neutral-800 pb-2">
          <Users className="w-4 h-4 text-amber-400" />
          <span>Users & Role Assignments ({data.users.length})</span>
        </div>
        <div className="overflow-x-auto border border-neutral-800 rounded-lg">
          <table className="w-full text-left text-xs font-mono">
            <thead className="bg-neutral-950 text-neutral-400 uppercase border-b border-neutral-800">
              <tr>
                <th className="px-3 py-2">Email</th>
                <th className="px-3 py-2">Name</th>
                <th className="px-3 py-2">Plan</th>
                <th className="px-3 py-2">Role</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-neutral-800 text-neutral-300">
              {data.users.map((u) => (
                <tr key={u.id}>
                  <td className="px-3 py-2 text-white">{u.email}</td>
                  <td className="px-3 py-2">{u.name}</td>
                  <td className="px-3 py-2 text-amber-400 uppercase">{u.plan}</td>
                  <td className="px-3 py-2">
                    <select
                      value={u.role}
                      onChange={(e) => handleRoleUpdate(u.id, e.target.value as UserRole)}
                      className="px-2 py-1 bg-neutral-950 border border-neutral-700 rounded text-xs text-white"
                    >
                      {(['admin', 'enterprise', 'ml_engineer', 'compliance_auditor', 'user'] as UserRole[]).map((r) => (
                        <option key={r} value={r}>
                          {r}
                        </option>
                      ))}
                    </select>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      {/* Recent Audit Logs & Redacted Application Logs */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <div className="bg-neutral-900 border border-neutral-800 rounded-xl p-5 space-y-3">
          <h3 className="text-sm font-bold text-white font-mono border-b border-neutral-800 pb-2">
            Security Audit Trail (Latest 15)
          </h3>
          <div className="space-y-1.5 max-h-64 overflow-y-auto text-[11px] font-mono">
            {data.auditLogs.slice(0, 15).map((log) => (
              <div key={log.id} className="p-2 bg-neutral-950 border border-neutral-800/80 rounded flex items-center justify-between gap-2">
                <div className="truncate">
                  <span className="text-amber-400">{log.action}</span>{' '}
                  <span className="text-neutral-400">by {log.actor_email || 'anon'}</span>{' '}
                  <span className="text-neutral-500">({log.resource_type})</span>
                </div>
                <span className={log.outcome === 'success' ? 'text-emerald-400' : 'text-rose-400'}>
                  {log.outcome.toUpperCase()}
                </span>
              </div>
            ))}
          </div>
        </div>

        <div className="bg-neutral-900 border border-neutral-800 rounded-xl p-5 space-y-3">
          <h3 className="text-sm font-bold text-white font-mono border-b border-neutral-800 pb-2">
            Redacted Runtime Logs
          </h3>
          <div className="space-y-1.5 max-h-64 overflow-y-auto text-[11px] font-mono">
            {data.recentLogs.slice(0, 20).map((entry, idx) => (
              <div key={idx} className="p-2 bg-neutral-950 border border-neutral-800/80 rounded text-neutral-300">
                <span className="text-neutral-500">[{entry.timestamp.slice(11, 19)}]</span>{' '}
                <span className={entry.level === 'error' ? 'text-rose-400' : entry.level === 'warn' ? 'text-amber-400' : 'text-emerald-400'}>
                  {entry.level.toUpperCase()}
                </span>{' '}
                <span className="text-neutral-400">[{entry.component || entry.scope || 'core'}]</span> {entry.message}
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
};
