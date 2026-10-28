import React, { useState } from 'react';
import { Language } from '../types';
import { Terminal, Copy, Check, Code, FileText } from 'lucide-react';

interface ApiDocsModalProps {
  isOpen: boolean;
  onClose: () => void;
  lang: Language;
}

export const ApiDocsModal: React.FC<ApiDocsModalProps> = ({ isOpen, onClose, lang }) => {
  const isHe = lang === 'he';
  const [activeTab, setActiveTab] = useState<'endpoints' | 'python' | 'curl' | 'docker'>('endpoints');
  const [copied, setCopied] = useState<string | null>(null);

  if (!isOpen) return null;

  const handleCopy = (key: string, text: string) => {
    navigator.clipboard.writeText(text);
    setCopied(key);
    setTimeout(() => setCopied(null), 2000);
  };

  const pythonSnippet = `import requests

BASE_URL = "https://api.sparkai.io/v1"
HEADERS = {"Authorization": "Bearer YOUR_SPARKAI_API_KEY"}

# 1. Upload raw dataset
with open("helpdesk_corpus.parquet", "rb") as f:
    resp = requests.post(f"{BASE_URL}/datasets", files={"file": f}, headers=HEADERS)
dataset_id = resp.json()["dataset_id"]
print(f"Ingested Dataset: {dataset_id}")

# 2. Trigger LoRA Fine-Tuning
train_resp = requests.post(f"{BASE_URL}/train/{dataset_id}", headers=HEADERS)
job_id = train_resp.json()["job_id"]
print(f"Dispatched GPU Training Task: {job_id}")

# 3. Query Fine-Tuned Model in Isolated Sandbox
pred_resp = requests.post(
    f"{BASE_URL}/models/{job_id}/predict",
    json={"prompt": "How do I invalidate user session tokens after MFA fail?"},
    headers=HEADERS
)
print("Model Response:", pred_resp.json()["response"])`;

  const curlSnippet = `# 1. Upload Dataset
curl -X POST "https://api.sparkai.io/v1/datasets" \\
  -H "Authorization: Bearer $SPARKAI_KEY" \\
  -F "file=@./customer_qa.parquet"

# 2. Enqueue LoRA Training Job
curl -X POST "https://api.sparkai.io/v1/train/ds-cust-support-v1" \\
  -H "Authorization: Bearer $SPARKAI_KEY" \\
  -H "Content-Type: application/json" \\
  -d '{"base_model": "llama-3-8b", "rank": 16, "epochs": 3}'

# 3. Model Inference Request
curl -X POST "https://api.sparkai.io/v1/models/spark-llama3-support-v1.2/predict" \\
  -H "Authorization: Bearer $SPARKAI_KEY" \\
  -H "Content-Type: application/json" \\
  -d '{"prompt": "SAML assertion expired troubleshooting steps."}'`;

  const dockerSnippet = `FROM python:3.12-slim

# Install system dependencies
RUN apt-get update && apt-get install -y \\
    git curl ca-certificates \\
    && rm -rf /var/lib/apt/lists/*

WORKDIR /app

COPY requirements.txt .
RUN pip install --no-cache-dir -r requirements.txt

COPY src/ ./src
COPY alembic.ini .

EXPOSE 8000

CMD ["uvicorn", "src.main:app", "--host", "0.0.0.0", "--port", "8000"]`;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/80 backdrop-blur-sm overflow-y-auto">
      <div className="w-full max-w-3xl bg-neutral-900 border border-neutral-750 rounded-2xl shadow-2xl p-6 sm:p-8 space-y-6 relative my-8">
        <button
          onClick={onClose}
          className="absolute top-5 right-5 text-neutral-400 hover:text-white text-base cursor-pointer p-1"
        >
          ✕
        </button>

        <div className="border-b border-neutral-800 pb-4">
          <div className="flex items-center gap-2 text-xs font-mono text-amber-400 mb-1">
            <Terminal className="w-3.5 h-3.5" />
            <span>OpenAPI 3.0.3 Contract · SparkAI REST Endpoints</span>
          </div>
          <h2 className="text-xl font-bold text-white tracking-tight">
            {isHe ? 'תיעוד API ומדריך אינטגרציה' : 'API & Developer Integration Reference'}
          </h2>
          <p className="text-xs text-neutral-400 mt-1">
            {isHe
              ? 'נקודות קצה אסינכרוניות להעלאת מאגרים, שיגור משימות אימון LoRA והסקה מבודדת.'
              : 'Execute dataset uploads, trigger LoRA fine-tuning, and stream completions via REST or Python.'}
          </p>
        </div>

        {/* Tab Controls */}
        <div className="flex items-center gap-2 border-b border-neutral-800 pb-2">
          {[
            { id: 'endpoints', label: 'Endpoints Spec' },
            { id: 'python', label: 'Python SDK' },
            { id: 'curl', label: 'cURL Commands' },
            { id: 'docker', label: 'Dockerfile' },
          ].map((tab) => (
            <button
              key={tab.id}
              onClick={() => setActiveTab(tab.id as any)}
              className={`px-3 py-1.5 text-xs font-mono rounded-md transition-colors cursor-pointer ${
                activeTab === tab.id
                  ? 'bg-amber-400 text-neutral-950 font-bold'
                  : 'text-neutral-400 hover:text-white bg-neutral-950'
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>

        {/* Tab Content */}
        {activeTab === 'endpoints' && (
          <div className="space-y-4">
            {[
              {
                method: 'POST',
                path: '/datasets',
                desc: 'Upload and stream raw CSV, Parquet, or JSONL datasets to S3.',
                response: '202 Accepted {"dataset_id": "ds-uuid-string"}',
              },
              {
                method: 'POST',
                path: '/train/{dataset_id}',
                desc: 'Dispatch background LoRA fine-tuning job onto the GPU worker queue.',
                response: '200 OK {"job_id": "rq-job-string", "status": "queued"}',
              },
              {
                method: 'POST',
                path: '/models/{model_id}/predict',
                desc: 'Execute real-time low-latency inference on the trained adapter weights.',
                response: '200 OK {"response": "text string", "latency_ms": 138}',
              },
            ].map((ep, i) => (
              <div key={i} className="p-3.5 bg-neutral-950 border border-neutral-800 rounded-lg space-y-1.5 font-mono text-xs">
                <div className="flex items-center gap-2">
                  <span className="px-2 py-0.5 bg-amber-400/20 text-amber-300 rounded font-bold">
                    {ep.method}
                  </span>
                  <span className="text-white font-bold">{ep.path}</span>
                </div>
                <p className="text-neutral-400">{ep.desc}</p>
                <div className="text-[11px] text-neutral-500 pt-1 border-t border-neutral-900">
                  Response: <span className="text-emerald-400">{ep.response}</span>
                </div>
              </div>
            ))}
          </div>
        )}

        {activeTab === 'python' && (
          <div className="relative">
            <button
              onClick={() => handleCopy('python', pythonSnippet)}
              className="absolute top-3 right-3 flex items-center gap-1 px-2.5 py-1 text-xs font-mono text-neutral-300 bg-neutral-800 hover:bg-neutral-700 border border-neutral-700 rounded cursor-pointer"
            >
              {copied === 'python' ? <Check className="w-3 h-3 text-emerald-400" /> : <Copy className="w-3 h-3" />}
              <span>{copied === 'python' ? 'Copied' : 'Copy'}</span>
            </button>
            <pre className="p-4 bg-neutral-950 border border-neutral-800 rounded-xl text-xs font-mono text-neutral-200 overflow-x-auto leading-relaxed">
              <code>{pythonSnippet}</code>
            </pre>
          </div>
        )}

        {activeTab === 'curl' && (
          <div className="relative">
            <button
              onClick={() => handleCopy('curl', curlSnippet)}
              className="absolute top-3 right-3 flex items-center gap-1 px-2.5 py-1 text-xs font-mono text-neutral-300 bg-neutral-800 hover:bg-neutral-700 border border-neutral-700 rounded cursor-pointer"
            >
              {copied === 'curl' ? <Check className="w-3 h-3 text-emerald-400" /> : <Copy className="w-3 h-3" />}
              <span>{copied === 'curl' ? 'Copied' : 'Copy'}</span>
            </button>
            <pre className="p-4 bg-neutral-950 border border-neutral-800 rounded-xl text-xs font-mono text-neutral-200 overflow-x-auto leading-relaxed">
              <code>{curlSnippet}</code>
            </pre>
          </div>
        )}

        {activeTab === 'docker' && (
          <div className="relative">
            <button
              onClick={() => handleCopy('docker', dockerSnippet)}
              className="absolute top-3 right-3 flex items-center gap-1 px-2.5 py-1 text-xs font-mono text-neutral-300 bg-neutral-800 hover:bg-neutral-700 border border-neutral-700 rounded cursor-pointer"
            >
              {copied === 'docker' ? <Check className="w-3 h-3 text-emerald-400" /> : <Copy className="w-3 h-3" />}
              <span>{copied === 'docker' ? 'Copied' : 'Copy'}</span>
            </button>
            <pre className="p-4 bg-neutral-950 border border-neutral-800 rounded-xl text-xs font-mono text-neutral-200 overflow-x-auto leading-relaxed">
              <code>{dockerSnippet}</code>
            </pre>
          </div>
        )}

        <div className="flex justify-end pt-2">
          <button
            onClick={onClose}
            className="px-4 py-2 text-xs font-semibold text-neutral-950 bg-amber-400 hover:bg-amber-300 rounded-lg transition-colors cursor-pointer"
          >
            {isHe ? 'סגור תיעוד' : 'Close Reference'}
          </button>
        </div>
      </div>
    </div>
  );
};
