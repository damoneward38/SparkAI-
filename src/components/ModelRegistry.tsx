import React, { useState } from 'react';
import { DeploymentRecord, Language, ModelRecord } from '../types';
import { apiFetch } from '../lib/api';
import {
  downloadModelArtifact,
  evaluateRegistryModel,
  setModelServingActive,
  toggleModelArchive,
  verifyModelArtifact,
} from '../lib/ModelRegistryService';
import { Box, CheckCircle2 } from 'lucide-react';
import { ModelDetails } from './ModelDetails';
import { ModelVersionHistory } from './ModelVersionHistory';
import { ModelComparison } from './ModelComparison';
import { ModelIntegrityPanel } from './ModelIntegrityPanel';

interface ModelRegistryProps {
  models: ModelRecord[];
  deployments: DeploymentRecord[];
  activeModelId: string;
  onSelectModel: (modelId: string) => void;
  onModelsChanged: () => void;
  onDeploymentsChanged: () => void;
  onLaunchInference: (modelId: string) => void;
  lang: Language;
}

export const ModelRegistry: React.FC<ModelRegistryProps> = ({
  models,
  deployments,
  activeModelId,
  onSelectModel,
  onModelsChanged,
  onDeploymentsChanged,
  onLaunchInference,
  lang,
}) => {
  const isHe = lang === 'he';
  const selectedModel = models.find((m) => m.id === activeModelId) || models[0] || null;
  const [vaultTab, setVaultTab] = useState<'overview' | 'versions' | 'compare' | 'integrity'>('overview');
  const [busyAction, setBusyAction] = useState<string | null>(null);
  const [statusNotice, setStatusNotice] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const activeDepForSelected = selectedModel
    ? deployments.find((d) => d.modelId === selectedModel.id && d.status === 'ACTIVE')
    : undefined;

  const handleVerifyIntegrity = async (model: ModelRecord) => {
    setBusyAction('verify');
    setErrorMsg(null);
    setStatusNotice(null);
    try {
      const res = await verifyModelArtifact(model.id);
      setStatusNotice(
        res.verified
          ? `SHA-256 verified against local disk artifact (${res.computedSha256?.slice(0, 22)}…).`
          : `Integrity check FAILED (fileExists=${res.fileExists}).`
      );
    } catch (err: any) {
      setErrorMsg(err?.message || 'Verification failed.');
    } finally {
      setBusyAction(null);
    }
  };

  const handleDownloadArtifact = async (model: ModelRecord) => {
    setBusyAction('download');
    setErrorMsg(null);
    try {
      await downloadModelArtifact(model);
      setStatusNotice(`Downloaded trained weights artifact (${model.name}_adapter_weights.json).`);
    } catch (err: any) {
      setErrorMsg(err?.message || 'Download failed.');
    } finally {
      setBusyAction(null);
    }
  };

  const handleRunEvaluation = async (model: ModelRecord) => {
    setBusyAction('evaluate');
    setErrorMsg(null);
    setStatusNotice(null);
    try {
      const res = await evaluateRegistryModel(model.id);
      setStatusNotice(
        `Evaluation run ${res.evalRunId} completed: Val Loss=${res.metrics.valLoss}, Token-F1=${res.metrics.tokenOverlapF1}, PII leaks=${res.metrics.safetyLeakCount}.`
      );
      onModelsChanged();
    } catch (err: any) {
      setErrorMsg(err?.message || 'Evaluation failed.');
    } finally {
      setBusyAction(null);
    }
  };

  const handleDeploy = async (model: ModelRecord) => {
    setBusyAction('deploy-local-lora');
    setErrorMsg(null);
    setStatusNotice(null);
    try {
      const res = await apiFetch<{ deployment: DeploymentRecord }>('/api/deployments', {
        method: 'POST',
        body: JSON.stringify({ modelId: model.id, runtimeBackend: 'local-lora' }),
      });
      setStatusNotice(`Deployment ${res.deployment.id} ACTIVE on ${res.deployment.endpointPath}.`);
      onModelsChanged();
      onDeploymentsChanged();
    } catch (err: any) {
      setErrorMsg(err?.message || 'Deployment failed.');
    } finally {
      setBusyAction(null);
    }
  };

  const handleStopDeployment = async (deploymentId: string) => {
    setBusyAction('stop');
    setErrorMsg(null);
    try {
      await apiFetch(`/api/deployments/${deploymentId}/stop`, { method: 'POST' });
      setStatusNotice(`Deployment ${deploymentId} stopped.`);
      onModelsChanged();
      onDeploymentsChanged();
    } catch (err: any) {
      setErrorMsg(err?.message || 'Stop failed.');
    } finally {
      setBusyAction(null);
    }
  };

  const handleHealthCheck = async (deploymentId: string) => {
    setBusyAction('health');
    setErrorMsg(null);
    try {
      const res = await apiFetch<{ deployment: DeploymentRecord }>(`/api/deployments/${deploymentId}/health`, {
        method: 'POST',
      });
      setStatusNotice(`Health probe ${deploymentId}: ${res.deployment.healthStatus} (${res.deployment.status}).`);
      onDeploymentsChanged();
    } catch (err: any) {
      setErrorMsg(err?.message || 'Health check failed.');
    } finally {
      setBusyAction(null);
    }
  };

  const handleToggleServingActive = async (model: ModelRecord) => {
    setBusyAction('serving-toggle');
    setErrorMsg(null);
    setStatusNotice(null);
    try {
      const nextActive = model.status !== 'serving';
      await setModelServingActive(model.id, nextActive);
      setStatusNotice(
        nextActive ? `${model.name} activated for serving.` : `${model.name} deactivated (ready on disk).`
      );
      onModelsChanged();
      onDeploymentsChanged();
    } catch (err: any) {
      setErrorMsg(err?.message || 'Serving state update failed.');
    } finally {
      setBusyAction(null);
    }
  };

  const handleToggleArchive = async (model: ModelRecord) => {
    setBusyAction('archive');
    setErrorMsg(null);
    try {
      await toggleModelArchive(model.id, !model.archived);
      setStatusNotice(model.archived ? `Restored ${model.name}.` : `Archived ${model.name}.`);
      onModelsChanged();
    } catch (err: any) {
      setErrorMsg(err?.message || 'Archive action failed.');
    } finally {
      setBusyAction(null);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-neutral-800 pb-5">
        <div>
          <h2 className="text-xl font-bold text-white tracking-tight">
            {isHe ? 'כספת המודלים: מרשם, גרסאות, אימות ופריסה' : 'Model Registry Vault, Versioning & Lifecycle'}
          </h2>
          <p className="text-sm text-neutral-400 mt-1">
            {isHe
              ? 'ניהול גרסאות עם Rollback, השוואת מודלים, אימות SHA-256 מול הדיסק, ופריסה מבודדת.'
              : 'Immutable snapshots with rollback, side-by-side comparison, cryptographic SHA-256 verification, and isolated endpoint lifecycle.'}
          </p>
        </div>

        <span className="text-xs font-mono text-neutral-400">
          {models.length} {isHe ? 'מודלים רשומים' : 'registered models'}
        </span>
      </div>

      {errorMsg && (
        <div className="p-3 bg-rose-950/60 border border-rose-700 rounded-xl text-xs font-mono text-rose-200">
          {errorMsg}
        </div>
      )}

      {statusNotice && (
        <div className="p-3 bg-emerald-950/40 border border-emerald-700/60 rounded-xl text-xs font-mono text-emerald-200 flex items-center gap-2">
          <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" />
          <span>{statusNotice}</span>
        </div>
      )}

      {models.length === 0 ? (
        <div className="p-10 bg-neutral-900/60 border border-neutral-800 rounded-xl text-center space-y-2">
          <Box className="w-10 h-10 text-neutral-600 mx-auto" />
          <h3 className="text-sm font-bold text-white font-mono">No Trained Models in Vault Yet</h3>
          <p className="text-xs text-neutral-400 font-mono max-w-md mx-auto">
            Complete the Pipeline &amp; Train stages (Ingest → PII Gate → Prep &amp; Stage 8 Approval → CPU LoRA Training) to register your first signed model.
          </p>
        </div>
      ) : (
        <>
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            {models.map((model) => {
              const isSelected = selectedModel?.id === model.id;
              const isServing = model.status === 'serving';

              return (
                <div
                  key={model.id}
                  onClick={() => {
                    onSelectModel(model.id);
                    setStatusNotice(null);
                    setErrorMsg(null);
                  }}
                  className={`p-5 rounded-xl border transition-all cursor-pointer text-left ${
                    isSelected
                      ? 'bg-neutral-900 border-amber-500/60 shadow-lg shadow-amber-500/5'
                      : 'bg-neutral-900/60 border-neutral-800 hover:border-neutral-700'
                  }`}
                >
                  <div className="flex items-start justify-between gap-2">
                    <span className="font-mono text-xs text-neutral-400">v{model.version}</span>
                    <span
                      className={`text-xs font-mono font-semibold ${
                        isServing ? 'text-emerald-400' : model.archived ? 'text-neutral-500' : 'text-amber-400'
                      }`}
                    >
                      {isServing ? 'ACTIVE SERVING' : model.archived ? 'ARCHIVED' : 'READY ON DISK'}
                    </span>
                  </div>
                  <h3 className="text-sm font-bold text-white mt-2 truncate font-mono">{model.name}</h3>
                  <div className="mt-2 space-y-1 text-xs text-neutral-400 font-mono">
                    <p className="truncate">Base: {model.baseModel}</p>
                    <p className="truncate text-neutral-500">Dataset: {model.datasetName}</p>
                  </div>
                  <div className="mt-4 pt-3 border-t border-neutral-800/80 flex items-center justify-between text-xs font-mono">
                    <span className="text-amber-400">{model.evalScore.domainAccuracy || 'Pending Eval'}</span>
                    <span className="text-neutral-500 tabular-nums">
                      {model.evalScore.latencyMs != null ? `${model.evalScore.latencyMs}ms` : '—'}
                    </span>
                  </div>
                </div>
              );
            })}
          </div>

          {selectedModel && (
            <div className="bg-neutral-900 border border-neutral-800 rounded-xl p-6 space-y-6">
              {/* Vault Sub-navigation */}
              <div className="flex flex-wrap items-center gap-2 border-b border-neutral-800 pb-3">
                {[
                  { id: 'overview', label: 'Overview & Deploy' },
                  { id: 'versions', label: 'Version History & Rollback' },
                  { id: 'compare', label: 'Compare Models' },
                  { id: 'integrity', label: 'Integrity & Eval' },
                ].map((t) => (
                  <button
                    key={t.id}
                    type="button"
                    onClick={() => setVaultTab(t.id as typeof vaultTab)}
                    className={`px-3.5 py-1.5 text-xs font-mono font-semibold rounded-lg transition-colors cursor-pointer ${
                      vaultTab === t.id
                        ? 'bg-amber-400 text-neutral-950 font-bold'
                        : 'bg-neutral-950 text-neutral-400 hover:text-white border border-neutral-800'
                    }`}
                  >
                    {t.label}
                  </button>
                ))}
              </div>

              {vaultTab === 'overview' && (
                <ModelDetails
                  model={selectedModel}
                  activeDeployment={activeDepForSelected}
                  busyAction={busyAction}
                  onVerify={handleVerifyIntegrity}
                  onDownload={handleDownloadArtifact}
                  onEvaluate={handleRunEvaluation}
                  onDeployLocal={handleDeploy}
                  onHealthCheck={handleHealthCheck}
                  onStopDeployment={handleStopDeployment}
                  onToggleServingActive={handleToggleServingActive}
                  onToggleArchive={handleToggleArchive}
                  onLaunchInference={onLaunchInference}
                />
              )}

              {vaultTab === 'versions' && (
                <ModelVersionHistory
                  model={selectedModel}
                  onModelUpdated={() => {
                    onModelsChanged();
                    onDeploymentsChanged();
                  }}
                />
              )}

              {vaultTab === 'compare' && (
                <ModelComparison models={models} defaultModelId={selectedModel.id} />
              )}

              {vaultTab === 'integrity' && (
                <ModelIntegrityPanel
                  model={selectedModel}
                  onModelUpdated={onModelsChanged}
                />
              )}
            </div>
          )}
        </>
      )}
    </div>
  );
};
