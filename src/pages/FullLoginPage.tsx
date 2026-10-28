import React, { useState } from 'react';
import { Language } from '../types';
import { Lock, Shield, Key, Check, Copy, Trash2, Plus, ArrowLeft, LogOut, Sparkles, Building, UserCheck } from 'lucide-react';

interface AuthUser {
  id: string;
  name: string;
  email: string;
  role: 'admin' | 'ml_engineer' | 'compliance_auditor';
  plan: 'trial' | 'paid' | 'enterprise';
  organization: string;
  apiKeys: { id: string; name: string; key: string; createdAt: string; lastUsed: string }[];
  licenseKey?: string;
}

interface FullLoginPageProps {
  onBack: () => void;
  lang: Language;
}

export const FullLoginPage: React.FC<FullLoginPageProps> = ({ onBack, lang }) => {
  const isHe = lang === 'he';

  const [isLoggedIn, setIsLoggedIn] = useState<boolean>(true);
  const [emailInput, setEmailInput] = useState<string>('damoneward38@gmail.com');
  const [passwordInput, setPasswordInput] = useState<string>('••••••••••••');
  const [selectedRole, setSelectedRole] = useState<'admin' | 'ml_engineer' | 'compliance_auditor'>('admin');
  const [newKeyName, setNewKeyName] = useState<string>('');
  const [showKeyModal, setShowKeyModal] = useState<boolean>(false);
  const [copiedKey, setCopiedKey] = useState<string | null>(null);

  const [user, setUser] = useState<AuthUser>({
    id: 'usr-spark-01',
    name: 'Damon Eward',
    email: 'damoneward38@gmail.com',
    role: 'admin',
    plan: 'enterprise',
    organization: 'Apex Neural Labs Inc.',
    apiKeys: [
      {
        id: 'key-1',
        name: 'Production Ingest Key',
        key: 'spk_live_948a2bc91039daef78921b33',
        createdAt: '2026-10-20',
        lastUsed: 'Just now',
      },
      {
        id: 'key-2',
        name: 'CI/CD GitHub Actions Worker',
        key: 'spk_live_1120cd84aa11099238bc1788',
        createdAt: '2026-10-24',
        lastUsed: '2 hours ago',
      },
    ],
    licenseKey: 'SPARK-PRO-984A-77C1-FE09',
  });

  const handleLoginSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setUser((prev) => ({
      ...prev,
      email: emailInput,
      name: emailInput.split('@')[0],
      role: selectedRole,
    }));
    setIsLoggedIn(true);
  };

  const handleQuickSwitch = (
    email: string,
    name: string,
    role: 'admin' | 'ml_engineer' | 'compliance_auditor',
    org: string
  ) => {
    setUser((prev) => ({
      ...prev,
      email,
      name,
      role,
      organization: org,
    }));
    setEmailInput(email);
    setSelectedRole(role);
    setIsLoggedIn(true);
  };

  const handleCreateApiKey = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newKeyName.trim()) return;

    const newKey = {
      id: `key-${Date.now()}`,
      name: newKeyName,
      key: `spk_live_${Math.random().toString(36).substring(2, 14)}${Math.random().toString(36).substring(2, 14)}`,
      createdAt: new Date().toISOString().slice(0, 10),
      lastUsed: 'Never',
    };

    setUser((prev) => ({
      ...prev,
      apiKeys: [newKey, ...prev.apiKeys],
    }));
    setNewKeyName('');
    setShowKeyModal(false);
  };

  const handleRevokeApiKey = (keyId: string) => {
    setUser((prev) => ({
      ...prev,
      apiKeys: prev.apiKeys.filter((k) => k.id !== keyId),
    }));
  };

  const handleCopyKey = (keyVal: string) => {
    navigator.clipboard.writeText(keyVal);
    setCopiedKey(keyVal);
    setTimeout(() => setCopiedKey(null), 2000);
  };

  return (
    <div className="max-w-5xl mx-auto px-4 sm:px-6 lg:px-8 py-10 space-y-8">
      {/* Top Navigation */}
      <div className="flex items-center justify-between border-b border-neutral-800 pb-4">
        <button
          onClick={onBack}
          className="inline-flex items-center gap-2 text-xs font-mono text-neutral-400 hover:text-white transition-colors cursor-pointer"
        >
          <ArrowLeft className="w-4 h-4" />
          <span>{isHe ? 'חזרה לסטודיו' : 'Back to SparkAI Studio'}</span>
        </button>

        <div className="flex items-center gap-2 text-xs font-mono text-neutral-400">
          <Shield className="w-3.5 h-3.5 text-amber-400" />
          <span>Auth0 / OIDC Identity Provider</span>
        </div>
      </div>

      {!isLoggedIn ? (
        /* Sign-in Form */
        <div className="max-w-md mx-auto bg-neutral-900 border border-neutral-800 rounded-2xl p-6 sm:p-8 space-y-6">
          <div className="text-center space-y-2">
            <span className="text-xs font-mono uppercase text-amber-400 tracking-wider">
              Identity & Access Management
            </span>
            <h1 className="text-2xl font-bold text-white tracking-tight">
              {isHe ? 'התחברות ל-SparkAI' : 'Sign in to SparkAI'}
            </h1>
            <p className="text-xs text-neutral-400">
              {isHe ? 'גישה לפלטפורמת האימון, מפתחות ה-API ומרשם המודלים' : 'Access LoRA workers, API keys, and model registry'}
            </p>
          </div>

          {/* Quick SSO Buttons */}
          <div className="space-y-2">
            <button
              onClick={() => handleQuickSwitch('damoneward38@gmail.com', 'Damon Eward', 'admin', 'Apex Neural Labs Inc.')}
              className="w-full py-2.5 px-3 text-xs font-mono text-neutral-200 bg-neutral-950 hover:bg-neutral-850 border border-neutral-800 rounded-xl transition-colors cursor-pointer flex items-center justify-center gap-2"
            >
              <span>Continue as Damon Eward (Admin)</span>
            </button>
            <button
              onClick={() => handleQuickSwitch('sarah.turing@apexneural.io', 'Sarah Turing', 'ml_engineer', 'Apex Neural Labs')}
              className="w-full py-2.5 px-3 text-xs font-mono text-neutral-300 bg-neutral-950 hover:bg-neutral-850 border border-neutral-800 rounded-xl transition-colors cursor-pointer flex items-center justify-center gap-2"
            >
              <span>Continue as Sarah Turing (ML Engineer)</span>
            </button>
          </div>

          <div className="relative flex py-2 items-center">
            <div className="flex-grow border-t border-neutral-800"></div>
            <span className="flex-shrink mx-4 text-xs font-mono text-neutral-500 uppercase">Or sign in with email</span>
            <div className="flex-grow border-t border-neutral-800"></div>
          </div>

          <form onSubmit={handleLoginSubmit} className="space-y-4">
            <div>
              <label className="block text-xs font-mono text-neutral-400 mb-1">Email Address</label>
              <input
                type="email"
                value={emailInput}
                onChange={(e) => setEmailInput(e.target.value)}
                className="w-full px-3 py-2 text-xs font-mono bg-neutral-950 border border-neutral-800 rounded-lg text-white focus:outline-none focus:border-amber-400"
                required
              />
            </div>

            <div>
              <label className="block text-xs font-mono text-neutral-400 mb-1">Password</label>
              <input
                type="password"
                value={passwordInput}
                onChange={(e) => setPasswordInput(e.target.value)}
                className="w-full px-3 py-2 text-xs font-mono bg-neutral-950 border border-neutral-800 rounded-lg text-white focus:outline-none focus:border-amber-400"
                required
              />
            </div>

            <div>
              <label className="block text-xs font-mono text-neutral-400 mb-1">RBAC Role Context</label>
              <select
                value={selectedRole}
                onChange={(e) => setSelectedRole(e.target.value as any)}
                className="w-full px-3 py-2 text-xs font-mono bg-neutral-950 border border-neutral-800 rounded-lg text-white focus:outline-none focus:border-amber-400"
              >
                <option value="admin">Administrator (Full Access)</option>
                <option value="ml_engineer">ML Engineer (Train & Deploy)</option>
                <option value="compliance_auditor">Compliance Auditor (PII & Licenses)</option>
              </select>
            </div>

            <button
              type="submit"
              className="w-full py-2.5 text-xs font-semibold text-neutral-950 bg-amber-400 hover:bg-amber-300 rounded-lg transition-colors cursor-pointer"
            >
              Sign In to Account
            </button>
          </form>
        </div>
      ) : (
        /* Authenticated User Dashboard */
        <div className="space-y-6">
          {/* User Profile Card */}
          <div className="p-6 bg-neutral-900 border border-neutral-800 rounded-2xl flex flex-col md:flex-row items-start md:items-center justify-between gap-6">
            <div className="flex items-center gap-4">
              <div className="w-14 h-14 rounded-2xl bg-gradient-to-br from-amber-400 to-amber-600 flex items-center justify-center text-neutral-950 font-bold text-xl">
                {user.name.slice(0, 2).toUpperCase()}
              </div>
              <div>
                <div className="flex items-center gap-2">
                  <h2 className="text-lg font-bold text-white tracking-tight">{user.name}</h2>
                  <span className="text-[10px] font-mono font-semibold px-2 py-0.5 rounded bg-amber-400/20 text-amber-300 uppercase">
                    {user.role.replace('_', ' ')}
                  </span>
                </div>
                <p className="text-xs text-neutral-400 font-mono mt-0.5">{user.email}</p>
                <div className="flex items-center gap-2 text-xs text-neutral-500 font-mono mt-1">
                  <Building className="w-3.5 h-3.5" />
                  <span>{user.organization}</span>
                  <span aria-hidden="true">·</span>
                  <span className="text-emerald-400 uppercase font-semibold">{user.plan} tier</span>
                </div>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-3">
              <button
                onClick={() => handleQuickSwitch('sarah.turing@apexneural.io', 'Sarah Turing', 'ml_engineer', 'Apex Neural Labs')}
                className="px-3 py-1.5 text-xs font-mono text-neutral-300 bg-neutral-950 hover:bg-neutral-800 border border-neutral-800 rounded-lg transition-colors cursor-pointer"
              >
                Switch to ML Engineer
              </button>
              <button
                onClick={() => setIsLoggedIn(false)}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-mono text-rose-300 bg-rose-950/40 hover:bg-rose-900 border border-rose-800 rounded-lg transition-colors cursor-pointer"
              >
                <LogOut className="w-3.5 h-3.5" />
                <span>Sign Out</span>
              </button>
            </div>
          </div>

          {/* License Status Strip */}
          <div className="p-4 bg-neutral-950 border border-amber-500/30 rounded-xl flex flex-col sm:flex-row items-center justify-between gap-3">
            <div className="flex items-center gap-2 text-xs font-mono">
              <Sparkles className="w-4 h-4 text-amber-400" />
              <span className="text-neutral-400">Cluster License Key:</span>
              <span className="text-amber-400 font-bold">{user.licenseKey || 'SPARK-PRO-984A-77C1-FE09'}</span>
            </div>
            <span className="text-xs font-mono text-emerald-400 font-semibold">
              ● PROVISIONED & ENROLLED
            </span>
          </div>

          {/* API Keys Management */}
          <div className="bg-neutral-900 border border-neutral-800 rounded-2xl p-6 space-y-4">
            <div className="flex items-center justify-between border-b border-neutral-800 pb-3">
              <div>
                <h3 className="text-sm font-bold text-white font-mono flex items-center gap-2">
                  <Key className="w-4 h-4 text-amber-400" />
                  <span>Programmatic API Access Keys</span>
                </h3>
                <p className="text-xs text-neutral-400 mt-0.5">
                  Bearer tokens used to authenticate CLI, Python scripts, and automated training pipelines.
                </p>
              </div>

              <button
                onClick={() => setShowKeyModal(true)}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-neutral-950 bg-amber-400 hover:bg-amber-300 rounded-lg transition-colors cursor-pointer"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>Create New Key</span>
              </button>
            </div>

            {/* Keys Table */}
            <div className="overflow-x-auto border border-neutral-800 rounded-xl">
              <table className="w-full text-left text-xs font-mono">
                <thead className="bg-neutral-950 text-neutral-400 uppercase border-b border-neutral-800">
                  <tr>
                    <th className="px-4 py-2.5">Key Name</th>
                    <th className="px-4 py-2.5">Token Secret</th>
                    <th className="px-4 py-2.5">Created</th>
                    <th className="px-4 py-2.5">Last Used</th>
                    <th className="px-4 py-2.5 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-neutral-800 text-neutral-300">
                  {user.apiKeys.map((k) => (
                    <tr key={k.id} className="hover:bg-neutral-850">
                      <td className="px-4 py-3 font-semibold text-white">{k.name}</td>
                      <td className="px-4 py-3 text-amber-400">
                        <code>{k.key.slice(0, 12)}••••••••••••</code>
                      </td>
                      <td className="px-4 py-3 text-neutral-400">{k.createdAt}</td>
                      <td className="px-4 py-3 text-neutral-400">{k.lastUsed}</td>
                      <td className="px-4 py-3 text-right space-x-2">
                        <button
                          onClick={() => handleCopyKey(k.key)}
                          className="px-2 py-1 text-[11px] text-neutral-300 hover:text-white bg-neutral-800 rounded cursor-pointer"
                        >
                          {copiedKey === k.key ? 'Copied' : 'Copy'}
                        </button>
                        <button
                          onClick={() => handleRevokeApiKey(k.id)}
                          className="px-2 py-1 text-[11px] text-rose-400 hover:text-rose-300 bg-rose-950/40 rounded cursor-pointer"
                        >
                          Revoke
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {/* Create Key Modal */}
      {showKeyModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/80 backdrop-blur-sm">
          <div className="w-full max-w-md bg-neutral-900 border border-neutral-750 rounded-2xl p-6 space-y-4">
            <h3 className="text-sm font-bold text-white font-mono">Create New Production API Key</h3>
            <form onSubmit={handleCreateApiKey} className="space-y-4">
              <div>
                <label className="block text-xs font-mono text-neutral-400 mb-1">Key Description Name</label>
                <input
                  type="text"
                  placeholder="e.g. AWS Lambda Ingest Worker"
                  value={newKeyName}
                  onChange={(e) => setNewKeyName(e.target.value)}
                  className="w-full px-3 py-2 text-xs font-mono bg-neutral-950 border border-neutral-800 rounded-lg text-white focus:outline-none focus:border-amber-400"
                  required
                />
              </div>

              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setShowKeyModal(false)}
                  className="px-3 py-1.5 text-xs font-mono text-neutral-400 hover:text-white cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="px-4 py-1.5 text-xs font-semibold text-neutral-950 bg-amber-400 hover:bg-amber-300 rounded-lg cursor-pointer"
                >
                  Generate Key
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
