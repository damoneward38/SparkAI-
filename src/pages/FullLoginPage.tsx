import React, { useEffect, useState } from 'react';
import { ApiKeyRecord, AuthUser, Language } from '../types';
import { apiFetch, setInMemoryAuthToken } from '../lib/api';
import {
  ArrowLeft,
  Building,
  Check,
  Copy,
  Key,
  Lock,
  LogOut,
  Plus,
  Shield,
  Sparkles,
  Trash2,
  UserPlus,
} from 'lucide-react';

interface FullLoginPageProps {
  onBack: () => void;
  lang: Language;
  currentUser: AuthUser | null;
  onAuthChange: (user: AuthUser | null) => void;
  onNavigateTab?: (tab: string) => void;
  datasetCount?: number;
  modelCount?: number;
}

export const FullLoginPage: React.FC<FullLoginPageProps> = ({
  onBack,
  lang,
  currentUser,
  onAuthChange,
  onNavigateTab,
  datasetCount = 0,
  modelCount = 0,
}) => {
  const isHe = lang === 'he';

  const [mode, setMode] = useState<'login' | 'register' | 'reset'>('login');
  const [portalTab, setPortalTab] = useState<'account' | 'workspace' | 'billing' | 'keys'>('account');
  const [billingPayments, setBillingPayments] = useState<any[]>([]);
  const [needsAdminSetup, setNeedsAdminSetup] = useState(false);
  const [adminPasscodeRequired, setAdminPasscodeRequired] = useState(false);
  const [loadingBootstrap, setLoadingBootstrap] = useState(true);

  const [emailInput, setEmailInput] = useState('');
  const [passwordInput, setPasswordInput] = useState('');
  const [nameInput, setNameInput] = useState('');
  const [orgInput, setOrgInput] = useState('');
  const [envPasscodeInput, setEnvPasscodeInput] = useState('');

  // Reset password state
  const [resetTokenInput, setResetTokenInput] = useState('');
  const [newPasswordInput, setNewPasswordInput] = useState('');

  const [authError, setAuthError] = useState<string | null>(null);
  const [authNotice, setAuthNotice] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  // Authenticated management state
  const [apiKeys, setApiKeys] = useState<ApiKeyRecord[]>([]);
  const [newKeyName, setNewKeyName] = useState('');
  const [showKeyModal, setShowKeyModal] = useState(false);
  const [newlyCreatedSecret, setNewlyCreatedSecret] = useState<string | null>(null);
  const [copiedSecret, setCopiedSecret] = useState(false);

  const [profileName, setProfileName] = useState(currentUser?.name || '');
  const [profileOrg, setProfileOrg] = useState(currentUser?.organization || '');
  const [deletePassword, setDeletePassword] = useState('');
  const [showDeleteConfirm, setShowDeleteConfirm] = useState(false);

  useEffect(() => {
    setProfileName(currentUser?.name || '');
    setProfileOrg(currentUser?.organization || '');
  }, [currentUser]);

  const loadBootstrapAndKeys = async () => {
    setLoadingBootstrap(true);
    try {
      const boot = await apiFetch<{ needsAdminSetup: boolean; adminPasscodeEnvSet: boolean }>(
        '/api/auth/bootstrap-status'
      );
      setNeedsAdminSetup(boot.needsAdminSetup);
      setAdminPasscodeRequired(boot.adminPasscodeEnvSet);
    } catch {
      // ignore
    } finally {
      setLoadingBootstrap(false);
    }

    if (currentUser) {
      try {
        const [keysRes, billRes] = await Promise.all([
          apiFetch<{ apiKeys: ApiKeyRecord[] }>('/api/auth/api-keys'),
          apiFetch<{ payments: any[] }>('/api/billing/history'),
        ]);
        setApiKeys(keysRes.apiKeys);
        setBillingPayments(billRes.payments || []);
      } catch {
        // ignore
      }
    }
  };

  useEffect(() => {
    loadBootstrapAndKeys();
  }, [currentUser?.id]);

  const handleBootstrapAdmin = async (e: React.FormEvent) => {
    e.preventDefault();
    setAuthError(null);
    setSubmitting(true);
    try {
      const res = await apiFetch<{ token: string; user: AuthUser }>('/api/auth/bootstrap-admin', {
        method: 'POST',
        body: JSON.stringify({
          email: emailInput,
          password: passwordInput,
          name: nameInput,
          organization: orgInput,
          envPasscode: envPasscodeInput || undefined,
        }),
      });
      setInMemoryAuthToken(res.token);
      setNeedsAdminSetup(false);
      onAuthChange(res.user);
      setAuthNotice('Initial Admin account created and signed in.');
    } catch (err: any) {
      setAuthError(err.message || 'Admin setup failed.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleAuthSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setAuthError(null);
    setAuthNotice(null);
    setSubmitting(true);
    try {
      const endpoint = mode === 'register' ? '/api/auth/register' : '/api/auth/login';
      const payload =
        mode === 'register'
          ? { email: emailInput, password: passwordInput, name: nameInput, organization: orgInput }
          : { email: emailInput, password: passwordInput };

      const res = await apiFetch<{ token: string; user: AuthUser }>(endpoint, {
        method: 'POST',
        body: JSON.stringify(payload),
      });
      setInMemoryAuthToken(res.token);
      onAuthChange(res.user);
      setPasswordInput('');
    } catch (err: any) {
      setAuthError(err.message || 'Authentication failed.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleRequestReset = async (e: React.FormEvent) => {
    e.preventDefault();
    setAuthError(null);
    setAuthNotice(null);
    setSubmitting(true);
    try {
      const res = await apiFetch<{ message: string }>('/api/auth/request-reset', {
        method: 'POST',
        body: JSON.stringify({ email: emailInput }),
      });
      setAuthNotice(res.message);
    } catch (err: any) {
      setAuthError(err.message || 'Reset request failed.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleCompleteReset = async (e: React.FormEvent) => {
    e.preventDefault();
    setAuthError(null);
    setSubmitting(true);
    try {
      await apiFetch('/api/auth/reset-password', {
        method: 'POST',
        body: JSON.stringify({ token: resetTokenInput, newPassword: newPasswordInput }),
      });
      setAuthNotice('Password updated. You may now sign in.');
      setMode('login');
      setResetTokenInput('');
      setNewPasswordInput('');
    } catch (err: any) {
      setAuthError(err.message || 'Failed to reset password.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleLogout = async () => {
    try {
      await apiFetch('/api/auth/logout', { method: 'POST' });
    } catch {
      // ignore
    }
    setInMemoryAuthToken(null);
    onAuthChange(null);
    setApiKeys([]);
  };

  const handleUpdateProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    setAuthError(null);
    setAuthNotice(null);
    try {
      const res = await apiFetch<{ user: AuthUser }>('/api/auth/profile', {
        method: 'PATCH',
        body: JSON.stringify({ name: profileName, organization: profileOrg }),
      });
      onAuthChange(res.user);
      setAuthNotice('Profile updated.');
    } catch (err: any) {
      setAuthError(err.message);
    }
  };

  const handleDeleteAccount = async (e: React.FormEvent) => {
    e.preventDefault();
    setAuthError(null);
    try {
      await apiFetch('/api/auth/account', {
        method: 'DELETE',
        body: JSON.stringify({ password: deletePassword }),
      });
      setInMemoryAuthToken(null);
      onAuthChange(null);
      setShowDeleteConfirm(false);
    } catch (err: any) {
      setAuthError(err.message || 'Account deletion failed.');
    }
  };

  const handleCreateApiKey = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newKeyName.trim()) return;
    setAuthError(null);
    try {
      const res = await apiFetch<{ key: ApiKeyRecord & { rawSecretOnce: string } }>('/api/auth/api-keys', {
        method: 'POST',
        body: JSON.stringify({ name: newKeyName }),
      });
      setApiKeys((prev) => [res.key, ...prev]);
      setNewlyCreatedSecret(res.key.rawSecretOnce);
      setNewKeyName('');
      setShowKeyModal(false);
    } catch (err: any) {
      setAuthError(err.message);
    }
  };

  const handleRevokeApiKey = async (keyId: string) => {
    try {
      await apiFetch(`/api/auth/api-keys/${keyId}`, { method: 'DELETE' });
      setApiKeys((prev) => prev.filter((k) => k.id !== keyId));
    } catch (err: any) {
      setAuthError(err.message);
    }
  };

  return (
    <div className="max-w-5xl mx-auto px-4 sm:px-6 lg:px-8 py-10 space-y-8">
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
          <span>SQLite Session + Scrypt Auth & RBAC</span>
        </div>
      </div>

      {authError && (
        <div className="p-3.5 bg-rose-950/60 border border-rose-700/70 rounded-xl text-xs font-mono text-rose-200">
          {authError}
        </div>
      )}

      {authNotice && (
        <div className="p-3.5 bg-emerald-950/50 border border-emerald-700/60 rounded-xl text-xs font-mono text-emerald-200">
          {authNotice}
        </div>
      )}

      {!currentUser ? (
        <div className="max-w-md mx-auto space-y-6">
          {/* First-Run Admin Claim Banner if no admin exists yet */}
          {!loadingBootstrap && needsAdminSetup && (
            <div className="bg-neutral-900 border border-amber-500/50 rounded-2xl p-6 space-y-4">
              <div className="space-y-1">
                <span className="text-xs font-mono uppercase text-amber-400">First-Run Setup</span>
                <h2 className="text-lg font-bold text-white">Claim Initial Admin Account</h2>
                <p className="text-xs text-neutral-400">
                  No administrator account exists in the database yet. Create the primary admin credentials now to lock bootstrap setup.
                </p>
              </div>
              <form onSubmit={handleBootstrapAdmin} className="space-y-3">
                <input
                  type="text"
                  placeholder="Full Name"
                  value={nameInput}
                  onChange={(e) => setNameInput(e.target.value)}
                  className="w-full px-3 py-2 text-xs font-mono bg-neutral-950 border border-neutral-800 rounded-lg text-white focus:outline-none focus:border-amber-400"
                  required
                />
                <input
                  type="text"
                  placeholder="Organization"
                  value={orgInput}
                  onChange={(e) => setOrgInput(e.target.value)}
                  className="w-full px-3 py-2 text-xs font-mono bg-neutral-950 border border-neutral-800 rounded-lg text-white focus:outline-none focus:border-amber-400"
                />
                <input
                  type="email"
                  placeholder="Admin Email"
                  value={emailInput}
                  onChange={(e) => setEmailInput(e.target.value)}
                  className="w-full px-3 py-2 text-xs font-mono bg-neutral-950 border border-neutral-800 rounded-lg text-white focus:outline-none focus:border-amber-400"
                  required
                />
                  <input
                    type="password"
                    placeholder="Password (8-128 characters)"
                    minLength={8}
                    maxLength={128}
                    value={passwordInput}
                    onChange={(e) => setPasswordInput(e.target.value)}
                    className="w-full px-3 py-2 text-xs font-mono bg-neutral-950 border border-neutral-800 rounded-lg text-white focus:outline-none focus:border-amber-400"
                    required
                  />
                  {adminPasscodeRequired && (
                    <input
                      type="password"
                      placeholder="SPARKAI_ADMIN_PASSCODE"
                      value={envPasscodeInput}
                      onChange={(e) => setEnvPasscodeInput(e.target.value)}
                      className="w-full px-3 py-2 text-xs font-mono bg-neutral-950 border border-amber-500/40 rounded-lg text-white focus:outline-none focus:border-amber-400"
                      required
                    />
                  )}
                  <button
                    type="submit"
                    disabled={submitting}
                    className="w-full py-2.5 text-xs font-semibold text-neutral-950 bg-amber-400 hover:bg-amber-300 rounded-lg transition-colors cursor-pointer"
                  >
                    {submitting ? 'Creating Admin...' : 'Claim Admin Workspace'}
                  </button>
                </form>
              </div>
            )}

            {/* Standard Sign In / Register / Password Reset */}
            <div className="bg-neutral-900 border border-neutral-800 rounded-2xl p-6 sm:p-8 space-y-6">
              <div className="flex items-center gap-1 p-1 bg-neutral-950 border border-neutral-800 rounded-lg">
                {(['login', 'register', 'reset'] as const).map((tab) => (
                  <button
                    key={tab}
                    type="button"
                    onClick={() => {
                      setMode(tab);
                      setAuthError(null);
                    }}
                    className={`flex-1 py-1.5 text-xs font-mono rounded-md transition-colors cursor-pointer ${
                      mode === tab ? 'bg-amber-400 text-neutral-950 font-bold' : 'text-neutral-400 hover:text-white'
                    }`}
                  >
                    {tab === 'login' ? 'Sign In' : tab === 'register' ? 'Create Account' : 'Reset Password'}
                  </button>
                ))}
              </div>

              {mode !== 'reset' ? (
                <form onSubmit={handleAuthSubmit} className="space-y-4">
                  {mode === 'register' && (
                    <>
                      <div>
                        <label className="block text-xs font-mono text-neutral-400 mb-1">Full Name</label>
                        <input
                          type="text"
                          value={nameInput}
                          onChange={(e) => setNameInput(e.target.value)}
                          className="w-full px-3 py-2 text-xs font-mono bg-neutral-950 border border-neutral-800 rounded-lg text-white focus:outline-none focus:border-amber-400"
                          required
                        />
                      </div>
                      <div>
                        <label className="block text-xs font-mono text-neutral-400 mb-1">Organization</label>
                        <input
                          type="text"
                          value={orgInput}
                          onChange={(e) => setOrgInput(e.target.value)}
                          className="w-full px-3 py-2 text-xs font-mono bg-neutral-950 border border-neutral-800 rounded-lg text-white focus:outline-none focus:border-amber-400"
                        />
                      </div>
                    </>
                  )}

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
                      minLength={8}
                      maxLength={128}
                      value={passwordInput}
                      onChange={(e) => setPasswordInput(e.target.value)}
                      className="w-full px-3 py-2 text-xs font-mono bg-neutral-950 border border-neutral-800 rounded-lg text-white focus:outline-none focus:border-amber-400"
                      required
                    />
                  </div>

                  <button
                    type="submit"
                    disabled={submitting}
                    className="w-full py-2.5 text-xs font-semibold text-neutral-950 bg-amber-400 hover:bg-amber-300 rounded-lg transition-colors cursor-pointer flex items-center justify-center gap-2"
                  >
                    {mode === 'register' ? <UserPlus className="w-3.5 h-3.5" /> : <Lock className="w-3.5 h-3.5" />}
                    <span>
                      {submitting
                        ? 'Authenticating...'
                        : mode === 'register'
                        ? 'Register Workspace Account'
                        : 'Sign In to Account'}
                    </span>
                  </button>
                </form>
              ) : (
                <div className="space-y-4">
                  <form onSubmit={handleRequestReset} className="space-y-3">
                    <label className="block text-xs font-mono text-neutral-400">Account Email</label>
                    <input
                      type="email"
                      value={emailInput}
                      onChange={(e) => setEmailInput(e.target.value)}
                      className="w-full px-3 py-2 text-xs font-mono bg-neutral-950 border border-neutral-800 rounded-lg text-white focus:outline-none focus:border-amber-400"
                      required
                    />
                    <button
                      type="submit"
                      disabled={submitting}
                      className="w-full py-2 text-xs font-semibold text-white bg-neutral-800 hover:bg-neutral-700 border border-neutral-700 rounded-lg cursor-pointer"
                    >
                      Request Password Reset
                    </button>
                  </form>

                  <form onSubmit={handleCompleteReset} className="space-y-3 pt-3 border-t border-neutral-800">
                    <input
                      type="text"
                      placeholder="Reset Token"
                      value={resetTokenInput}
                      onChange={(e) => setResetTokenInput(e.target.value)}
                      className="w-full px-3 py-2 text-xs font-mono bg-neutral-950 border border-neutral-800 rounded-lg text-white focus:outline-none focus:border-amber-400"
                      required
                    />
                    <input
                      type="password"
                      placeholder="New Password (8-128 chars)"
                      minLength={8}
                      maxLength={128}
                      value={newPasswordInput}
                      onChange={(e) => setNewPasswordInput(e.target.value)}
                      className="w-full px-3 py-2 text-xs font-mono bg-neutral-950 border border-neutral-800 rounded-lg text-white focus:outline-none focus:border-amber-400"
                      required
                    />
                    <button
                      type="submit"
                      disabled={submitting}
                      className="w-full py-2 text-xs font-semibold text-neutral-950 bg-amber-400 hover:bg-amber-300 rounded-lg cursor-pointer"
                    >
                      Set New Password
                    </button>
                  </form>
                </div>
              )}
          </div>
        </div>
      ) : (
        <div className="space-y-6">
          {/* Portal Navigation Tabs */}
          <div className="flex flex-wrap items-center gap-2 border-b border-neutral-800 pb-3">
            {[
              { id: 'account', label: 'Account & Profile' },
              { id: 'workspace', label: 'Workspace Shortcuts' },
              { id: 'billing', label: 'Billing & License' },
              { id: 'keys', label: `API Keys (${apiKeys.length})` },
            ].map((t) => (
              <button
                key={t.id}
                type="button"
                onClick={() => setPortalTab(t.id as typeof portalTab)}
                className={`px-4 py-2 text-xs font-mono font-semibold rounded-lg transition-colors cursor-pointer ${
                  portalTab === t.id
                    ? 'bg-amber-400 text-neutral-950 font-bold'
                    : 'bg-neutral-900 text-neutral-400 hover:text-white border border-neutral-800'
                }`}
              >
                {t.label}
              </button>
            ))}
          </div>

          {portalTab === 'account' && (
            <>
              {/* Profile Card */}
              <div className="p-6 bg-neutral-900 border border-neutral-800 rounded-2xl flex flex-col md:flex-row items-start md:items-center justify-between gap-6">
                <div className="flex items-center gap-4">
                  <div className="w-14 h-14 rounded-2xl bg-amber-400 flex items-center justify-center text-neutral-950 font-bold text-xl shrink-0">
                    {currentUser.name.slice(0, 2).toUpperCase()}
                  </div>
                  <div>
                    <div className="flex items-center gap-2 text-xs font-mono text-neutral-400">
                      <span className="text-amber-400 uppercase font-semibold">{currentUser.role.replace('_', ' ')}</span>
                      <span aria-hidden="true">·</span>
                      <span className="text-emerald-400 uppercase font-semibold">{currentUser.plan} tier</span>
                    </div>
                    <h2 className="text-lg font-bold text-white tracking-tight mt-0.5">{currentUser.name}</h2>
                    <p className="text-xs text-neutral-400 font-mono">{currentUser.email}</p>
                    <div className="flex items-center gap-2 text-xs text-neutral-500 font-mono mt-1">
                      <Building className="w-3.5 h-3.5" />
                      <span>{currentUser.organization}</span>
                    </div>
                  </div>
                </div>

                <div className="flex flex-wrap items-center gap-3">
                  <button
                    onClick={() => setShowDeleteConfirm(!showDeleteConfirm)}
                    className="px-3 py-1.5 text-xs font-mono text-neutral-300 bg-neutral-950 hover:bg-neutral-800 border border-neutral-800 rounded-lg cursor-pointer"
                  >
                    Delete Account
                  </button>
                  <button
                    onClick={handleLogout}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-mono text-rose-300 bg-rose-950/40 hover:bg-rose-900 border border-rose-800 rounded-lg transition-colors cursor-pointer"
                  >
                    <LogOut className="w-3.5 h-3.5" />
                    <span>Sign Out</span>
                  </button>
                </div>
              </div>

              {/* Update Profile Form */}
              <form onSubmit={handleUpdateProfile} className="p-5 bg-neutral-900 border border-neutral-800 rounded-2xl grid grid-cols-1 sm:grid-cols-3 gap-3 items-end">
                <div>
                  <label className="block text-xs font-mono text-neutral-400 mb-1">Display Name</label>
                  <input
                    type="text"
                    value={profileName}
                    onChange={(e) => setProfileName(e.target.value)}
                    className="w-full px-3 py-2 text-xs font-mono bg-neutral-950 border border-neutral-800 rounded-lg text-white focus:outline-none focus:border-amber-400"
                  />
                </div>
                <div>
                  <label className="block text-xs font-mono text-neutral-400 mb-1">Organization</label>
                  <input
                    type="text"
                    value={profileOrg}
                    onChange={(e) => setProfileOrg(e.target.value)}
                    className="w-full px-3 py-2 text-xs font-mono bg-neutral-950 border border-neutral-800 rounded-lg text-white focus:outline-none focus:border-amber-400"
                  />
                </div>
                <button
                  type="submit"
                  className="px-4 py-2 text-xs font-semibold text-neutral-950 bg-amber-400 hover:bg-amber-300 rounded-lg cursor-pointer"
                >
                  Save Profile
                </button>
              </form>

              {showDeleteConfirm && (
                <form onSubmit={handleDeleteAccount} className="p-5 bg-rose-950/30 border border-rose-800 rounded-2xl space-y-3">
                  <p className="text-xs font-mono text-rose-200">
                    Confirm your password to permanently delete your account, datasets, models, and sessions.
                  </p>
                  <div className="flex gap-2">
                    <input
                      type="password"
                      placeholder="Current password"
                      value={deletePassword}
                      onChange={(e) => setDeletePassword(e.target.value)}
                      className="flex-1 px-3 py-2 text-xs font-mono bg-neutral-950 border border-rose-800 rounded-lg text-white"
                      required
                    />
                    <button
                      type="submit"
                      className="px-4 py-2 text-xs font-semibold text-white bg-rose-600 hover:bg-rose-500 rounded-lg cursor-pointer"
                    >
                      Confirm Delete
                    </button>
                  </div>
                </form>
              )}
            </>
          )}

          {portalTab === 'workspace' && (
            <div className="bg-neutral-900 border border-neutral-800 rounded-2xl p-6 space-y-5">
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 font-mono">
                <div className="p-4 bg-neutral-950 border border-neutral-800 rounded-xl">
                  <span className="text-[10px] uppercase text-neutral-500">Persisted Datasets</span>
                  <p className="text-2xl font-bold text-white tabular-nums mt-1">{datasetCount}</p>
                </div>
                <div className="p-4 bg-neutral-950 border border-neutral-800 rounded-xl">
                  <span className="text-[10px] uppercase text-neutral-500">Trained Models in Vault</span>
                  <p className="text-2xl font-bold text-amber-400 tabular-nums mt-1">{modelCount}</p>
                </div>
                <div className="p-4 bg-neutral-950 border border-neutral-800 rounded-xl">
                  <span className="text-[10px] uppercase text-neutral-500">Active API Keys</span>
                  <p className="text-2xl font-bold text-emerald-400 tabular-nums mt-1">{apiKeys.length}</p>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3 font-mono text-xs">
                {[
                  { id: 'pipeline', title: 'Pipeline & Train', desc: '14-stage ingest, PII gate, Stage 8 approval & LoRA training' },
                  { id: 'registry', title: 'Model Registry Vault', desc: 'Snapshots, SHA-256 verification, comparison & deployments' },
                  { id: 'playground', title: 'Inference Panel', desc: 'Local LoRA isolated runs, Ollama probes & SSE streaming' },
                  { id: 'test_suite', title: 'Diagnostics & Test', desc: 'Run all 28 executable System, Pipeline & Security checks' },
                  { id: 'architecture', title: 'Architecture Topology', desc: 'Inspect 19 live nodes & directed data flows' },
                  { id: 'checkout', title: 'License & Checkout ($310)', desc: 'View quotes, Dev Test ledger & Stripe Checkout' },
                ].map((shortcut) => (
                  <button
                    key={shortcut.id}
                    type="button"
                    onClick={() => onNavigateTab?.(shortcut.id)}
                    className="p-4 bg-neutral-950 hover:bg-neutral-950/60 border border-neutral-800 hover:border-amber-400/50 rounded-xl text-left space-y-1 cursor-pointer transition-colors"
                  >
                    <div className="font-bold text-amber-400">{shortcut.title} →</div>
                    <p className="text-[11px] text-neutral-400 leading-relaxed">{shortcut.desc}</p>
                  </button>
                ))}
              </div>
            </div>
          )}

          {portalTab === 'billing' && (
            <div className="space-y-4">
              <div className="p-5 bg-neutral-900 border border-neutral-800 rounded-2xl flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                <div className="space-y-1 text-xs font-mono">
                  <div className="flex items-center gap-2">
                    <Sparkles className="w-4 h-4 text-amber-400" />
                    <span className="text-neutral-400">Active License Key:</span>
                    <span className="text-amber-400 font-bold">
                      {currentUser.licenseKey || 'No paid license active (Trial tier)'}
                    </span>
                  </div>
                  <div className="text-neutral-400">
                    Verification Mode:{' '}
                    <strong className="text-neutral-200">
                      {currentUser.licenseMode === 'STRIPE_VERIFIED'
                        ? 'STRIPE VERIFIED'
                        : currentUser.licenseMode === 'DEV_TEST'
                        ? 'DEV TEST MODE LICENSE'
                        : 'TRIAL'}
                    </strong>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => onNavigateTab?.('checkout')}
                  className="px-4 py-2 text-xs font-bold text-neutral-950 bg-amber-400 hover:bg-amber-300 rounded-lg cursor-pointer shrink-0"
                >
                  Open Billing &amp; Checkout ($310)
                </button>
              </div>

              <div className="bg-neutral-900 border border-neutral-800 rounded-2xl p-5 space-y-3">
                <h3 className="text-sm font-bold text-white font-mono">Invoice &amp; Payment History ({billingPayments.length})</h3>
                {billingPayments.length === 0 ? (
                  <p className="text-xs font-mono text-neutral-500">No invoices recorded for this account yet.</p>
                ) : (
                  <div className="overflow-x-auto border border-neutral-800 rounded-xl">
                    <table className="w-full text-left text-xs font-mono">
                      <thead className="bg-neutral-950 text-neutral-400 uppercase border-b border-neutral-800">
                        <tr>
                          <th className="px-3 py-2">Invoice</th>
                          <th className="px-3 py-2">Mode</th>
                          <th className="px-3 py-2">Plan</th>
                          <th className="px-3 py-2">Amount</th>
                          <th className="px-3 py-2">Status</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-neutral-800 text-neutral-300">
                        {billingPayments.map((p) => (
                          <tr key={p.id}>
                            <td className="px-3 py-2 text-white">{p.invoice_number}</td>
                            <td className="px-3 py-2 text-amber-400">{p.mode}</td>
                            <td className="px-3 py-2 uppercase">{p.plan_type}</td>
                            <td className="px-3 py-2 tabular-nums">${(p.amount_cents / 100).toFixed(2)}</td>
                            <td className="px-3 py-2 uppercase">{p.status}</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}
              </div>
            </div>
          )}

          {portalTab === 'keys' && (
            <div className="space-y-4">
              {newlyCreatedSecret && (
                <div className="p-4 bg-amber-950/30 border border-amber-500/50 rounded-xl space-y-2">
                  <div className="flex items-center justify-between text-xs font-mono text-amber-300">
                    <span>Copy your new API key now — the raw secret is shown only once and stored hashed (SHA-256).</span>
                    <button
                      onClick={() => {
                        navigator.clipboard.writeText(newlyCreatedSecret);
                        setCopiedSecret(true);
                        setTimeout(() => setCopiedSecret(false), 2000);
                      }}
                      className="inline-flex items-center gap-1 px-2.5 py-1 bg-neutral-900 border border-neutral-700 rounded cursor-pointer"
                    >
                      {copiedSecret ? <Check className="w-3 h-3 text-emerald-400" /> : <Copy className="w-3 h-3" />}
                      <span>{copiedSecret ? 'Copied' : 'Copy Secret'}</span>
                    </button>
                  </div>
                  <code className="block p-2.5 bg-neutral-950 border border-neutral-800 rounded text-xs font-mono text-white select-all">
                    {newlyCreatedSecret}
                  </code>
                </div>
              )}

              {/* API Keys Management */}
              <div className="bg-neutral-900 border border-neutral-800 rounded-2xl p-6 space-y-4">
                <div className="flex items-center justify-between border-b border-neutral-800 pb-3">
                  <div>
                    <h3 className="text-sm font-bold text-white font-mono flex items-center gap-2">
                      <Key className="w-4 h-4 text-amber-400" />
                      <span>Programmatic API Keys (Hashed Storage)</span>
                    </h3>
                    <p className="text-xs text-neutral-400 mt-0.5">
                      Bearer tokens for CLI and automated training requests (`Authorization: Bearer spk_live_...`).
                    </p>
                  </div>
                  <button
                    onClick={() => setShowKeyModal(true)}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-neutral-950 bg-amber-400 hover:bg-amber-300 rounded-lg transition-colors cursor-pointer"
                  >
                    <Plus className="w-3.5 h-3.5" />
                    <span>Create Key</span>
                  </button>
                </div>

                {apiKeys.length === 0 ? (
                  <p className="text-xs font-mono text-neutral-500 py-4 text-center">
                    No active API keys. Create one to call `/api/*` programmatically.
                  </p>
                ) : (
                  <div className="overflow-x-auto border border-neutral-800 rounded-xl">
                    <table className="w-full text-left text-xs font-mono">
                      <thead className="bg-neutral-950 text-neutral-400 uppercase border-b border-neutral-800">
                        <tr>
                          <th className="px-4 py-2.5">Key Name</th>
                          <th className="px-4 py-2.5">Prefix</th>
                          <th className="px-4 py-2.5">Created</th>
                          <th className="px-4 py-2.5">Last Used</th>
                          <th className="px-4 py-2.5 text-right">Actions</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-neutral-800 text-neutral-300">
                        {apiKeys.map((k) => (
                          <tr key={k.id}>
                            <td className="px-4 py-3 font-semibold text-white">{k.name}</td>
                            <td className="px-4 py-3 text-amber-400">{k.keyPrefix}••••••••</td>
                            <td className="px-4 py-3 text-neutral-400">{k.createdAt.slice(0, 10)}</td>
                            <td className="px-4 py-3 text-neutral-400">{k.lastUsedAt ? k.lastUsedAt.slice(0, 19) : 'Never'}</td>
                            <td className="px-4 py-3 text-right">
                              <button
                                onClick={() => handleRevokeApiKey(k.id)}
                                className="inline-flex items-center gap-1 px-2 py-1 text-[11px] text-rose-400 hover:text-rose-300 bg-rose-950/40 rounded cursor-pointer"
                              >
                                <Trash2 className="w-3 h-3" />
                                <span>Revoke</span>
                              </button>
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}
              </div>
            </div>
          )}
        </div>
      )}

      {showKeyModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/80">
          <div className="w-full max-w-md bg-neutral-900 border border-neutral-700 rounded-2xl p-6 space-y-4">
            <h3 className="text-sm font-bold text-white font-mono">Create API Key</h3>
            <form onSubmit={handleCreateApiKey} className="space-y-4">
              <div>
                <label className="block text-xs font-mono text-neutral-400 mb-1">Key Name</label>
                <input
                  type="text"
                  placeholder="e.g. CI Ingest Worker"
                  value={newKeyName}
                  onChange={(e) => setNewKeyName(e.target.value)}
                  className="w-full px-3 py-2 text-xs font-mono bg-neutral-950 border border-neutral-800 rounded-lg text-white focus:outline-none focus:border-amber-400"
                  required
                />
              </div>
              <div className="flex justify-end gap-2">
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
