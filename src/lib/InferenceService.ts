import { apiFetch, getInMemoryAuthToken } from './api';
import type { InferenceProviderStatus } from '../types';

export interface InferenceRequestPayload {
  prompt: string;
  systemPrompt?: string;
  temperature?: number;
  maxTokens?: number;
  provider: 'local-lora' | 'ollama' | 'gemini';
  authorizeExternalProvider?: boolean;
  compareBase?: boolean;
}

export async function fetchInferenceProviders(): Promise<InferenceProviderStatus> {
  return apiFetch<InferenceProviderStatus>('/api/inference/providers');
}

export async function fetchInferenceHistory(modelId?: string) {
  const q = modelId ? `?modelId=${encodeURIComponent(modelId)}` : '';
  const res = await apiFetch<{
    history: {
      id: string;
      model_id: string;
      provider: string;
      prompt_preview: string;
      response_preview: string;
      prompt_tokens: number;
      completion_tokens: number;
      latency_ms: number;
      status: string;
      created_at: string;
    }[];
  }>(`/api/inference/history${q}`);
  return res.history || [];
}

export async function runSyncInference(
  modelId: string,
  payload: InferenceRequestPayload,
  signal?: AbortSignal
) {
  return apiFetch<{
    response: string;
    baseResponse?: string;
    provider: string;
    promptTokens: number;
    completionTokens: number;
    latencyMs: number;
  }>(`/api/models/${modelId}/predict`, {
    method: 'POST',
    body: JSON.stringify(payload),
    signal,
  });
}

export async function runStreamingInference(
  modelId: string,
  payload: InferenceRequestPayload,
  signal: AbortSignal,
  handlers: {
    onChunk: (text: string) => void;
    onDone: (meta: {
      provider: string;
      promptTokens: number;
      completionTokens: number;
      latencyMs: number;
      baseResponse?: string;
    }) => void;
  }
): Promise<void> {
  const token = getInMemoryAuthToken();
  const resp = await fetch(`/api/models/${modelId}/predict/stream`, {
    method: 'POST',
    credentials: 'include',
    signal,
    headers: {
      'Content-Type': 'application/json',
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
    },
    body: JSON.stringify(payload),
  });

  if (!resp.ok || !resp.body) {
    const errData = await resp.json().catch(() => ({}));
    throw new Error(errData.error || `Inference failed (${resp.status})`);
  }

  const reader = resp.body.getReader();
  const decoder = new TextDecoder();
  let buffer = '';

  while (true) {
    const { done, value } = await reader.read();
    if (done) break;
    buffer += decoder.decode(value, { stream: true });
    const blocks = buffer.split('\n\n');
    buffer = blocks.pop() || '';
    for (const block of blocks) {
      const line = block.replace(/^data:\s*/, '').trim();
      if (!line) continue;
      const evt = JSON.parse(line);
      if (evt.type === 'chunk') {
        handlers.onChunk(evt.text || '');
      } else if (evt.type === 'done') {
        handlers.onDone(evt);
      }
    }
  }
}
