import React, { useEffect, useState } from 'react';
import { Language } from '../types';
import { Check, Copy, Download, RefreshCw, Terminal } from 'lucide-react';

interface ApiDocsModalProps {
  isOpen: boolean;
  onClose: () => void;
  lang: Language;
}

interface OpenApiSpec {
  openapi: string;
  info: { title: string; version: string; description?: string };
  paths: Record<string, Record<string, { summary?: string; tags?: string[] }>>;
}

export const ApiDocsModal: React.FC<ApiDocsModalProps> = ({ isOpen, onClose, lang }) => {
  const isHe = lang === 'he';
  const [activeTab, setActiveTab] = useState<'endpoints' | 'curl' | 'python' | 'docker'>('endpoints');
  const [copied, setCopied] = useState<string | null>(null);
  const [spec, setSpec] = useState<OpenApiSpec | null>(null);
  const [loadingSpec, setLoadingSpec] = useState(false);

  const loadSpec = async () => {
    setLoadingSpec(true);
    try {
      const resp = await fetch('/api/openapi.json');
      if (resp.ok) {
        const data = (await resp.json()) as OpenApiSpec;
        setSpec(data);
      }
    } catch {
      // ignore offline
    } finally {
      setLoadingSpec(false);
    }
  };

  useEffect(() => {
    if (isOpen) {
      loadSpec();
    }
  }, [isOpen]);

  if (!isOpen) return null;

  const handleCopy = (key: string, text: string) => {
    navigator.clipboard.writeText(text);
    setCopied(key);
    setTimeout(() => setCopied(null), 2000);
  };

  const handleDownloadOpenApi = () => {
    if (!spec) return;
    const blob = new Blob([JSON.stringify(spec, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'sparkai-openapi-3.0.3.json';
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
  };

  const curlSnippet = `# 1. Upload CSV or JSONL Dataset (authenticated with Bearer spk_live_... or session cookie)
curl -X POST "http://localhost:3000/api/datasets" \\
  -H "Authorization: Bearer $SPARKAI_API_KEY" \\
  -H "Content-Type: application/json" \\
  -d '{"name":"support.csv","format":"csv","content":"prompt,completion\\nhello,world"}'

# 2. Prepare deterministic train/val/test splits
curl -X POST "http://localhost:3000/api/datasets/$DATASET_ID/prepare" \\
  -H "Authorization: Bearer $SPARKAI_API_KEY" \\
  -H "Content-Type: application/json" \\
  -d '{"trainRatio":0.7,"valRatio":0.15,"testRatio":0.15,"seed":42}'

# 3. Approve Dataset (Stage 8 Explicit Approval Gate)
curl -X POST "http://localhost:3000/api/datasets/$DATASET_ID/approve" \\
  -H "Authorization: Bearer $SPARKAI_API_KEY" \\
  -H "Content-Type: application/json" \\
  -d '{"approved":true,"notes":"Verified splits & clean PII"}'

# 4. Launch CPU LoRA Training Job
curl -X POST "http://localhost:3000/api/training/jobs" \\
  -H "Authorization: Bearer $SPARKAI_API_KEY" \\
  -H "Content-Type: application/json" \\
  -d '{"datasetId":"'$DATASET_ID'","baseModel":"spark-cpu-lora-1m","rank":8,"epochs":4}'

# 5. Run Isolated Local Inference
curl -X POST "http://localhost:3000/api/models/$MODEL_ID/predict" \\
  -H "Authorization: Bearer $SPARKAI_API_KEY" \\
  -H "Content-Type: application/json" \\
  -d '{"prompt":"How do I rotate keys?","provider":"local-lora"}'`;

  const pythonSnippet = `import requests

BASE = "http://localhost:3000/api"
HEADERS = {"Authorization": "Bearer spk_live_YOUR_API_KEY"}

# 1. Create dataset
ds = requests.post(f"{BASE}/datasets", headers=HEADERS, json={
    "name": "domain_qa.csv",
    "format": "csv",
    "content": "prompt,completion\\nHow to audit?,Check /api/admin/overview\\n" * 4,
}).json()["dataset"]

# 2. Prepare splits, explicitly approve Stage 8 gate & start CPU LoRA job
requests.post(f"{BASE}/datasets/{ds['id']}/prepare", headers=HEADERS, json={"seed": 42})
requests.post(f"{BASE}/datasets/{ds['id']}/approve", headers=HEADERS, json={"approved": True})
job = requests.post(f"{BASE}/training/jobs", headers=HEADERS, json={"datasetId": ds["id"]}).json()["job"]`;

  const dockerSnippet = `# Live Node.js + SQLite Full-Stack Container
docker compose up --build

# See Dockerfile & docker-compose.yml in project root,
# plus optional FastAPI/Terraform companion templates in backend/ and infra/.`;

  const liveRoutes: { method: string; path: string; summary: string; tag: string }[] = [];
  if (spec?.paths) {
    for (const [routePath, methods] of Object.entries(spec.paths)) {
      for (const [method, meta] of Object.entries(methods)) {
        liveRoutes.push({
          method: method.toUpperCase(),
          path: routePath,
          summary: meta.summary || '',
          tag: meta.tags?.[0] || 'General',
        });
      }
    }
  }

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/80 overflow-y-auto">
      <div className="w-full max-w-3xl bg-neutral-900 border border-neutral-700 rounded-2xl shadow-2xl p-6 sm:p-8 space-y-6 relative my-8">
        <button
          onClick={onClose}
          className="absolute top-5 right-5 text-neutral-400 hover:text-white text-base cursor-pointer p-1"
        >
          ✕
        </button>

        <div className="border-b border-neutral-800 pb-4 flex flex-col sm:flex-row sm:items-end justify-between gap-3 pr-6">
          <div>
            <div className="flex items-center gap-2 text-xs font-mono text-amber-400 mb-1">
              <Terminal className="w-3.5 h-3.5" />
              <span>
                SparkAI Live OpenAPI {spec?.openapi || '3.0.3'} · {liveRoutes.length} Operations
              </span>
            </div>
            <h2 className="text-xl font-bold text-white tracking-tight">
              {isHe ? 'תיעוד API מעודכן מ-/api/openapi.json' : 'Live OpenAPI 3.0 Reference (/api/openapi.json)'}
            </h2>
          </div>

          {spec && (
            <button
              type="button"
              onClick={handleDownloadOpenApi}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-mono text-neutral-200 bg-neutral-950 hover:bg-neutral-800 border border-neutral-700 rounded-lg cursor-pointer shrink-0"
            >
              <Download className="w-3.5 h-3.5 text-amber-400" />
              <span>Download OpenAPI JSON</span>
            </button>
          )}
        </div>

        <div className="flex items-center gap-2 border-b border-neutral-800 pb-2">
          {[
            { id: 'endpoints', label: `Live OpenAPI (${liveRoutes.length})` },
            { id: 'curl', label: 'cURL' },
            { id: 'python', label: 'Python' },
            { id: 'docker', label: 'Docker' },
          ].map((tab) => (
            <button
              key={tab.id}
              onClick={() => setActiveTab(tab.id as any)}
              className={`px-3 py-1.5 text-xs font-mono rounded-md cursor-pointer ${
                activeTab === tab.id ? 'bg-amber-400 text-neutral-950 font-bold' : 'text-neutral-400 bg-neutral-950'
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>

        {activeTab === 'endpoints' && (
          <div className="space-y-2.5 max-h-96 overflow-y-auto pr-1">
            {loadingSpec && liveRoutes.length === 0 ? (
              <div className="flex items-center gap-2 text-xs font-mono text-neutral-400 py-4">
                <RefreshCw className="w-3.5 h-3.5 animate-spin text-amber-400" />
                <span>Fetching live OpenAPI 3.0 specification from /api/openapi.json...</span>
              </div>
            ) : (
              liveRoutes.map((ep, i) => (
                <div key={`${ep.method}-${ep.path}-${i}`} className="p-3 bg-neutral-950 border border-neutral-800 rounded-lg font-mono text-xs space-y-1">
                  <div className="flex items-center justify-between gap-2 flex-wrap">
                    <div className="flex items-center gap-2 flex-wrap">
                      <span className="px-2 py-0.5 bg-amber-400/20 text-amber-300 rounded font-bold">{ep.method}</span>
                      <span className="text-white font-bold">{ep.path}</span>
                    </div>
                    <span className="text-[10px] text-neutral-500 uppercase">{ep.tag}</span>
                  </div>
                  <p className="text-neutral-400">{ep.summary}</p>
                </div>
              ))
            )}
          </div>
        )}

        {(activeTab === 'curl' || activeTab === 'python' || activeTab === 'docker') && (
          <div className="relative">
            <button
              onClick={() =>
                handleCopy(
                  activeTab,
                  activeTab === 'curl' ? curlSnippet : activeTab === 'python' ? pythonSnippet : dockerSnippet
                )
              }
              className="absolute top-3 right-3 flex items-center gap-1 px-2.5 py-1 text-xs font-mono text-neutral-300 bg-neutral-800 border border-neutral-700 rounded cursor-pointer"
            >
              {copied === activeTab ? <Check className="w-3 h-3 text-emerald-400" /> : <Copy className="w-3 h-3" />}
              <span>{copied === activeTab ? 'Copied' : 'Copy'}</span>
            </button>
            <pre className="p-4 bg-neutral-950 border border-neutral-800 rounded-xl text-xs font-mono text-neutral-200 overflow-x-auto leading-relaxed">
              <code>{activeTab === 'curl' ? curlSnippet : activeTab === 'python' ? pythonSnippet : dockerSnippet}</code>
            </pre>
          </div>
        )}

        <div className="flex justify-end pt-2">
          <button
            onClick={onClose}
            className="px-4 py-2 text-xs font-semibold text-neutral-950 bg-amber-400 hover:bg-amber-300 rounded-lg cursor-pointer"
          >
            {isHe ? 'סגור' : 'Close'}
          </button>
        </div>
      </div>
    </div>
  );
};
