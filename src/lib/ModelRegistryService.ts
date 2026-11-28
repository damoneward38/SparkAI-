import { apiFetch, getInMemoryAuthToken } from './api';
import type { ModelEvalScore, ModelRecord, ModelVersionRecord } from '../types';

export async function listRegistryModels(includeArchived = true): Promise<ModelRecord[]> {
  const res = await apiFetch<{ models: ModelRecord[] }>(`/api/models?includeArchived=${includeArchived}`);
  return res.models;
}

export async function listModelVersions(modelId: string): Promise<ModelVersionRecord[]> {
  const res = await apiFetch<{ versions: ModelVersionRecord[] }>(`/api/models/${modelId}/versions`);
  return res.versions;
}

export async function activateModelVersion(modelId: string, versionId: string): Promise<ModelRecord> {
  const res = await apiFetch<{ model: ModelRecord }>(`/api/models/${modelId}/versions/${versionId}/activate`, {
    method: 'POST',
  });
  return res.model;
}

export async function setModelServingActive(modelId: string, active: boolean): Promise<ModelRecord> {
  const endpoint = active ? `/api/models/${modelId}/activate` : `/api/models/${modelId}/deactivate`;
  const res = await apiFetch<{ model: ModelRecord }>(endpoint, { method: 'POST' });
  return res.model;
}

export async function verifyModelArtifact(modelId: string) {
  return apiFetch<{
    verified: boolean;
    storedSha256: string;
    computedSha256: string | null;
    fileExists: boolean;
  }>(`/api/models/${modelId}/verify`);
}

export async function evaluateRegistryModel(modelId: string) {
  return apiFetch<{
    evalRunId: string;
    model: ModelRecord;
    metrics: ModelEvalScore;
    samples: { prompt: string; expected: string; predictedTokens: string[]; tokenF1: number }[];
  }>(`/api/models/${modelId}/evaluate`, { method: 'POST' });
}

export async function listModelEvaluations(modelId: string) {
  const res = await apiFetch<{
    evaluations: {
      id: string;
      status: string;
      metrics: ModelEvalScore;
      samples: { prompt: string; expected: string; predictedTokens: string[]; tokenF1: number }[];
      createdAt: string;
      completedAt: string | null;
    }[];
  }>(`/api/models/${modelId}/evaluations`);
  return res.evaluations;
}

export async function toggleModelArchive(modelId: string, archived: boolean): Promise<ModelRecord> {
  const res = await apiFetch<{ model: ModelRecord }>(`/api/models/${modelId}/archive`, {
    method: 'POST',
    body: JSON.stringify({ archived }),
  });
  return res.model;
}

export async function downloadModelArtifact(model: ModelRecord): Promise<void> {
  const token = getInMemoryAuthToken();
  const resp = await fetch(`/api/models/${model.id}/download`, {
    credentials: 'include',
    headers: token ? { Authorization: `Bearer ${token}` } : {},
  });
  if (!resp.ok) {
    const d = await resp.json().catch(() => ({}));
    throw new Error(d.error || `Download failed (${resp.status})`);
  }
  const blob = await resp.blob();
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `${model.name}_adapter_weights.json`;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}
