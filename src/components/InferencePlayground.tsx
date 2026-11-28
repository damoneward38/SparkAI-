import React, { useEffect, useRef, useState } from 'react';
import { InferenceMessage, InferenceProviderStatus, Language, ModelRecord } from '../types';
import {
  fetchInferenceHistory,
  fetchInferenceProviders,
  runStreamingInference,
  runSyncInference,
} from '../lib/InferenceService';
import { AlertTriangle, Sparkles } from 'lucide-react';
import { ModelSelector } from './ModelSelector';
import { PromptEditor } from './PromptEditor';
import { InferenceComparison } from './InferenceComparison';
import { InferenceHistory, InferenceHistoryItem } from './InferenceHistory';

interface InferencePlaygroundProps {
  models: ModelRecord[];
  activeModelId: string;
  onSelectModel: (id: string) => void;
  lang: Language;
}

export const InferencePlayground: React.FC<InferencePlaygroundProps> = ({
  models,
  activeModelId,
  onSelectModel,
  lang,
}) => {
  const isHe = lang === 'he';
  const activeModel = models.find((m) => m.id === activeModelId) || models[0] || null;

  const [provider, setProvider] = useState<'local-lora' | 'ollama' | 'gemini'>('local-lora');
  const [providerStatus, setProviderStatus] = useState<InferenceProviderStatus | null>(null);
  const [loadingProviders, setLoadingProviders] = useState(false);

  const [authorizeGemini, setAuthorizeGemini] = useState<boolean>(false);
  const [useStreaming, setUseStreaming] = useState<boolean>(true);
  const [compareMode, setCompareMode] = useState<boolean>(false);
  const [temperature, setTemperature] = useState<number>(0.7);
  const [maxTokens, setMaxTokens] = useState<number>(256);
  const [systemPrompt, setSystemPrompt] = useState<string>(
    'You are a domain assistant executing verified adapter weights.'
  );

  const [inputPrompt, setInputPrompt] = useState<string>('');
  const [isLoading, setIsLoading] = useState<boolean>(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [messages, setMessages] = useState<InferenceMessage[]>([]);
  const [baseMessages, setBaseMessages] = useState<InferenceMessage[]>([]);
  const [historyRows, setHistoryRows] = useState<InferenceHistoryItem[]>([]);
  const abortControllerRef = useRef<AbortController | null>(null);

  const probeProviders = async () => {
    setLoadingProviders(true);
    try {
      const status = await fetchInferenceProviders();
      setProviderStatus(status);
    } catch {
      // ignore if signed out
    } finally {
      setLoadingProviders(false);
    }
  };

  const loadHistory = async (modelId?: string) => {
    if (!modelId) return;
    try {
      const rows = await fetchInferenceHistory(modelId);
      setHistoryRows(rows);
    } catch {
      // ignore
    }
  };

  useEffect(() => {
    probeProviders();
    return () => {
      abortControllerRef.current?.abort();
    };
  }, []);

  useEffect(() => {
    if (activeModel) {
      setMessages([
        {
          id: `init-${activeModel.id}`,
          role: 'assistant',
          content: `Loaded trained LoRA artifact ${activeModel.name} (${activeModel.digestSha256.slice(0, 18)}…). Select Local LoRA Weights for 100% isolated local execution, or explicitly choose Ollama / Gemini.`,
          timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
          modelUsed: activeModel.name,
        },
      ]);
      loadHistory(activeModel.id);
    }
  }, [activeModel?.id]);

  if (!activeModel) {
    return (
      <div className="bg-neutral-900 border border-neutral-800 rounded-xl p-10 text-center space-y-2">
        <Sparkles className="w-8 h-8 text-neutral-600 mx-auto" />
        <h3 className="text-sm font-bold text-white font-mono">No Trained Model Available for Inference</h3>
        <p className="text-xs text-neutral-400 font-mono">
          Train an approved dataset in the Pipeline &amp; Train view first so real model weights exist on disk.
        </p>
      </div>
    );
  }

  const handleStopGeneration = () => {
    if (abortControllerRef.current) {
      abortControllerRef.current.abort();
      abortControllerRef.current = null;
      setIsLoading(false);
      setErrorMsg('Generation aborted by user.');
    }
  };

  const handleSend = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!inputPrompt.trim() || isLoading) return;
    if (provider === 'gemini' && !authorizeGemini) {
      setErrorMsg('Please explicitly check "Authorize sending prompt to external Gemini API" before choosing Gemini.');
      return;
    }

    const userText = inputPrompt.trim();
    setInputPrompt('');
    setErrorMsg(null);

    const ts = new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
    const userMsg: InferenceMessage = { id: `usr-${Date.now()}`, role: 'user', content: userText, timestamp: ts };
    setMessages((prev) => [...prev, userMsg]);
    if (compareMode) setBaseMessages((prev) => [...prev, userMsg]);

    const controller = new AbortController();
    abortControllerRef.current = controller;
    setIsLoading(true);

    try {
      const payload = {
        prompt: userText,
        systemPrompt,
        temperature,
        maxTokens,
        provider,
        authorizeExternalProvider: provider === 'gemini' ? authorizeGemini : false,
        compareBase: compareMode,
      };

      if (useStreaming) {
        const msgId = `ast-${Date.now()}`;
        setMessages((prev) => [
          ...prev,
          { id: msgId, role: 'assistant', content: '', timestamp: ts, modelUsed: activeModel.name, provider },
        ]);

        await runStreamingInference(activeModel.id, payload, controller.signal, {
          onChunk: (text) => {
            setMessages((prev) =>
              prev.map((m) => (m.id === msgId ? { ...m, content: m.content + text } : m))
            );
          },
          onDone: (evt) => {
            setMessages((prev) =>
              prev.map((m) =>
                m.id === msgId
                  ? {
                      ...m,
                      latencyMs: evt.latencyMs,
                      tokens: evt.completionTokens,
                      provider: evt.provider,
                    }
                  : m
              )
            );
            if (compareMode && evt.baseResponse) {
              setBaseMessages((prev) => [
                ...prev,
                {
                  id: `base-${Date.now()}`,
                  role: 'assistant',
                  content: evt.baseResponse!,
                  timestamp: ts,
                  modelUsed: activeModel.baseModel,
                },
              ]);
            }
          },
        });
      } else {
        const data = await runSyncInference(activeModel.id, payload, controller.signal);
        setMessages((prev) => [
          ...prev,
          {
            id: `ast-${Date.now()}`,
            role: 'assistant',
            content: data.response,
            timestamp: ts,
            tokens: data.completionTokens,
            latencyMs: data.latencyMs,
            modelUsed: activeModel.name,
            provider: data.provider,
          },
        ]);
        if (compareMode && data.baseResponse) {
          setBaseMessages((prev) => [
            ...prev,
            {
              id: `base-${Date.now()}`,
              role: 'assistant',
              content: data.baseResponse!,
              timestamp: ts,
              modelUsed: activeModel.baseModel,
            },
          ]);
        }
      }

      loadHistory(activeModel.id);
    } catch (err: any) {
      if (err?.name !== 'AbortError') {
        setErrorMsg(err?.message || 'Inference call failed.');
      }
    } finally {
      abortControllerRef.current = null;
      setIsLoading(false);
    }
  };

  return (
    <div className="space-y-6">
      <div className="space-y-4 border-b border-neutral-800 pb-5">
        <div>
          <h2 className="text-xl font-bold text-white tracking-tight">
            {isHe ? 'לוח הסקה מבודד ובדיקות מודל' : 'Isolated Inference & Streaming Panel'}
          </h2>
          <p className="text-sm text-neutral-400 mt-1">
            {isHe
              ? 'הרצה ישירה על משקלי ה-LoRA שנשמרו בדיסק, או חיבור מפורש ל-Ollama / Gemini ללא החלפה שקטה.'
              : 'Executes loaded local LoRA weights with no external data leakage by default; Ollama/Gemini require explicit selection with zero silent fallbacks.'}
          </p>
        </div>

        <ModelSelector
          models={models}
          activeModel={activeModel}
          onSelectModel={onSelectModel}
          provider={provider}
          onChangeProvider={setProvider}
          providerStatus={providerStatus}
          loadingProviders={loadingProviders}
          onRefreshProviders={probeProviders}
          compareMode={compareMode}
          onToggleCompare={() => setCompareMode(!compareMode)}
        />
      </div>

      {errorMsg && (
        <div className="p-3 bg-rose-950/60 border border-rose-700 rounded-xl text-xs font-mono text-rose-200 flex items-center gap-2">
          <AlertTriangle className="w-4 h-4 text-rose-400 shrink-0" />
          <span>{errorMsg}</span>
        </div>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <div className="lg:col-span-9 space-y-4">
          <InferenceComparison
            activeModel={activeModel}
            provider={provider}
            compareMode={compareMode}
            isLoading={isLoading}
            messages={messages}
            baseMessages={baseMessages}
          />

          <PromptEditor
            prompt={inputPrompt}
            onChangePrompt={setInputPrompt}
            systemPrompt={systemPrompt}
            onChangeSystemPrompt={setSystemPrompt}
            temperature={temperature}
            onChangeTemperature={setTemperature}
            maxTokens={maxTokens}
            onChangeMaxTokens={setMaxTokens}
            useStreaming={useStreaming}
            onChangeStreaming={setUseStreaming}
            provider={provider}
            authorizeGemini={authorizeGemini}
            onChangeAuthorizeGemini={setAuthorizeGemini}
            isLoading={isLoading}
            isHe={isHe}
            onSubmit={handleSend}
            onStopGeneration={handleStopGeneration}
          />
        </div>

        <div className="lg:col-span-3">
          <InferenceHistory
            historyRows={historyRows}
            onReusePrompt={(text) => setInputPrompt(text)}
          />
        </div>
      </div>
    </div>
  );
};
