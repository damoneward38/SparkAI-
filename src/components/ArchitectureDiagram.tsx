import React, { useState } from 'react';
import { Language } from '../types';
import { Server, Database, Cpu, ShieldCheck, HardDrive, Terminal, Layers, ArrowRight, CheckCircle2, Code2, Copy, Check } from 'lucide-react';

interface ArchitectureDiagramProps {
  lang: Language;
}

interface NodeDetail {
  id: string;
  name: string;
  category: 'Front-End' | 'Back-End' | 'Train Pipeline' | 'Inference' | 'Infrastructure';
  summary: string;
  codeSnippet: string;
}

const nodeDetails: Record<string, NodeDetail> = {
  fe: {
    id: 'fe',
    name: 'React SPA & 3D WebGL Canvas',
    category: 'Front-End',
    summary: 'Responsive single page interface running on Vite with Three.js Torus Knot, live loss curves, and isolated playground.',
    codeSnippet: `// React SPA Interface
export function SparkApp() {
  const [pipelineState, setPipelineState] = useState<TrainingJob>();
  // Real-time telemetry, loss curves, and WebGL spark field
  return <ThreeHeroScene onStartCourse={handleCheckout} />;
}`,
  },
  auth: {
    id: 'auth',
    name: 'Auth0 / OIDC Multi-Tenant RBAC',
    category: 'Front-End',
    summary: 'JWT token verification, role-based access control for team training workspaces, and enterprise SSO.',
    codeSnippet: `// Auth0 OIDC JWT verification
async function verifyAuth(req: Request) {
  const token = req.headers.authorization?.split(' ')[1];
  const payload = await jwtVerifier.verify(token);
  return { userId: payload.sub, orgId: payload['https://sparkai.io/org_id'] };
}`,
  },
  stripe: {
    id: 'stripe',
    name: 'Stripe Checkout & Webhook Handler',
    category: 'Front-End',
    summary: 'One-time $310 course/engine license checkout + optional $50/mo support subscription with automated webhook provisioning.',
    codeSnippet: `// Stripe Checkout Session Creation
const session = await stripe.checkout.sessions.create({
  payment_method_types: ['card'],
  line_items: [
    { price: 'price_course_310', quantity: 1 },
    { price: 'price_support_50_mo', quantity: 1 }
  ],
  mode: 'subscription',
  success_url: 'https://sparkai.io/dashboard?session_id={CHECKOUT_SESSION_ID}',
});`,
  },
  api: {
    id: 'api',
    name: 'FastAPI High-Performance Async Backend',
    category: 'Back-End',
    summary: 'Asynchronous Python 3.12 endpoints for dataset multipart streaming, RQ queue worker dispatch, and Ollama proxying.',
    codeSnippet: `@app.post("/train/{dataset_id}")
async def enqueue_train(dataset_id: str, db: Session = Depends(get_db)):
    dataset = db.query(Dataset).filter_by(id=dataset_id).first()
    if not dataset.sanitized:
        raise HTTPException(400, "PII validation required prior to training")
    job_id = train_queue.enqueue(train_job, dataset_id)
    return {"job_id": job_id, "status": "queued"}`,
  },
  pii: {
    id: 'pii',
    name: 'Validator & PII / Secret Sanitizer',
    category: 'Train Pipeline',
    summary: 'Regex and heuristic scanning engine that catches SSNs, API tokens, emails, IPs, and copyleft open-source licenses.',
    codeSnippet: `# Automated PII Sanitizer & Quarantine
EMAIL_REGEX = r'[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\\.[a-zA-Z]{2,}'
SECRET_KEY_REGEX = r'(sk-[a-zA-Z0-9]{20,}|ghp_[a-zA-Z0-9]{20,})'

def sanitize_corpus(raw_text: str) -> Tuple[str, List[Finding]]:
    scrubbed = re.sub(EMAIL_REGEX, '[REDACTED_EMAIL]', raw_text)
    scrubbed = re.sub(SECRET_KEY_REGEX, '[REDACTED_SECRET]', scrubbed)
    return scrubbed`,
  },
  lora: {
    id: 'lora',
    name: 'LoRA / PEFT Training Worker',
    category: 'Train Pipeline',
    summary: 'Parameter-efficient fine-tuning using Low-Rank Adaptation. Injects trainable rank decomposition matrices into attention weights.',
    codeSnippet: `# LoRA PEFT Configuration
from peft import LoraConfig, get_peft_model

lora_config = LoraConfig(
    r=16,
    lora_alpha=32,
    target_modules=["q_proj", "v_proj", "k_proj", "o_proj"],
    lora_dropout=0.05,
    bias="none",
    task_type="CAUSAL_LM"
)
model = get_peft_model(base_model, lora_config)
model.print_trainable_parameters()
# trainable params: 13,631,488 || all params: 8,043,887,616 || trainable%: 0.169%`,
  },
  registry: {
    id: 'registry',
    name: 'Model Registry & Cryptographic Vault',
    category: 'Train Pipeline',
    summary: 'Immutable version control for adapter weights with SHA-256 digests, S3 artifact paths, and governance audit reports.',
    codeSnippet: `CREATE TABLE models (
    id UUID PRIMARY KEY,
    user_id UUID REFERENCES users(id),
    name TEXT NOT NULL,
    checkpoint_s3 TEXT NOT NULL,
    digest_sha256 TEXT NOT NULL,
    status ENUM('queued','training','ready','serving','archived'),
    created_at TIMESTAMP DEFAULT NOW()
);`,
  },
  ecs: {
    id: 'ecs',
    name: 'AWS ECS GPU Workers (NVIDIA A100)',
    category: 'Infrastructure',
    summary: 'Containerized GPU training tasks running on AWS ECS / Fargate with dedicated VRAM, fast S3 mounting, and spot cost optimization.',
    codeSnippet: `resource "aws_ecs_task_definition" "trainer" {
  family                   = "sparkai-trainer"
  requires_compatibilities = ["FARGATE"]
  network_mode             = "awsvpc"
  cpu                      = "2048"
  memory                   = "4096"
  resourceRequirements = [{
    type   = "GPU"
    amount = "1"
  }]
}`,
  },
  s3: {
    id: 's3',
    name: 'AWS S3 Checkpoint & Dataset Storage',
    category: 'Infrastructure',
    summary: 'Durable object storage partitioned by tenant ID holding raw datasets, tarball checkpoints, and safetensors weights.',
    codeSnippet: `s3://sparkai-data-production/
  ├── datasets/{dataset_id}/corpus.parquet
  └── checkpoints/{model_id}/
      ├── adapter_config.json
      ├── adapter_model.safetensors
      └── manifest.sha256`,
  },
};

export const ArchitectureDiagram: React.FC<ArchitectureDiagramProps> = ({ lang }) => {
  const isHe = lang === 'he';
  const [selectedNodeId, setSelectedNodeId] = useState<string>('lora');
  const [copied, setCopied] = useState<boolean>(false);

  const activeNode = nodeDetails[selectedNodeId] || nodeDetails['lora'];

  const handleCopyCode = () => {
    navigator.clipboard.writeText(activeNode.codeSnippet);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  return (
    <div className="space-y-6">
      {/* Top Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-neutral-800 pb-5">
        <div>
          <h2 className="text-xl font-bold text-white tracking-tight">
            {isHe ? 'ארכיטקטורת מערכת מקצה לקצה' : 'Production System Topology & Microservices'}
          </h2>
          <p className="text-sm text-neutral-400 mt-1">
            {isHe
              ? 'איור אינטראקטיבי של זרימת הנתונים: React SPA, שרתי FastAPI, עובדי אימון GPU ב-ECS ואחסון S3.'
              : 'Interactive blueprint mapping dataset ingestion, PII sanitization, LoRA fine-tuning, and Ollama serving.'}
          </p>
        </div>

        <div className="flex items-center gap-2 text-xs font-mono text-neutral-400">
          <span className="w-2 h-2 rounded-full bg-amber-400" />
          <span>Click any block to inspect production code</span>
        </div>
      </div>

      {/* Visual Topology Diagram Flow */}
      <div className="bg-neutral-900 border border-neutral-800 rounded-xl p-6 space-y-6">
        {/* Layer 1: Front-End & Auth */}
        <div>
          <span className="text-xs font-mono uppercase text-neutral-400 mb-3 block">
            Layer 1: Client Front-End & Billing
          </span>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            {[
              { id: 'fe', title: 'React SPA / Three.js', desc: 'UI & 3D Spark Canvas', icon: Layers },
              { id: 'auth', title: 'Auth0 / OIDC', desc: 'RBAC & Tenant Keys', icon: ShieldCheck },
              { id: 'stripe', title: 'Stripe Checkout', desc: '$310 + $50/mo Webhook', icon: CheckCircle2 },
            ].map((item) => (
              <button
                key={item.id}
                onClick={() => setSelectedNodeId(item.id)}
                className={`p-3.5 rounded-lg border text-left transition-all cursor-pointer ${
                  selectedNodeId === item.id
                    ? 'bg-amber-400/10 border-amber-400 text-amber-300 shadow-sm'
                    : 'bg-neutral-950 border-neutral-800 text-neutral-300 hover:border-neutral-700'
                }`}
              >
                <div className="flex items-center justify-between">
                  <span className="text-xs font-bold font-mono">{item.title}</span>
                  <item.icon className="w-3.5 h-3.5 opacity-60" />
                </div>
                <p className="text-xs text-neutral-500 mt-1 font-mono">{item.desc}</p>
              </button>
            ))}
          </div>
        </div>

        {/* Downward Connector */}
        <div className="flex justify-center -my-2 text-neutral-600">
          <ArrowRight className="w-4 h-4 rotate-90" />
        </div>

        {/* Layer 2: Async Backend */}
        <div>
          <span className="text-xs font-mono uppercase text-neutral-400 mb-3 block">
            Layer 2: Async Python API & Orchestration
          </span>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <button
              onClick={() => setSelectedNodeId('api')}
              className={`p-3.5 rounded-lg border text-left transition-all cursor-pointer ${
                selectedNodeId === 'api'
                  ? 'bg-amber-400/10 border-amber-400 text-amber-300'
                  : 'bg-neutral-950 border-neutral-800 text-neutral-300 hover:border-neutral-700'
              }`}
            >
              <div className="flex items-center justify-between">
                <span className="text-xs font-bold font-mono">FastAPI Core Service</span>
                <Server className="w-3.5 h-3.5 opacity-60" />
              </div>
              <p className="text-xs text-neutral-500 mt-1 font-mono">Async endpoints, RQ dispatch, model proxies</p>
            </button>

            <button
              onClick={() => setSelectedNodeId('pii')}
              className={`p-3.5 rounded-lg border text-left transition-all cursor-pointer ${
                selectedNodeId === 'pii'
                  ? 'bg-amber-400/10 border-amber-400 text-amber-300'
                  : 'bg-neutral-950 border-neutral-800 text-neutral-300 hover:border-neutral-700'
              }`}
            >
              <div className="flex items-center justify-between">
                <span className="text-xs font-bold font-mono">PII & License Gate</span>
                <ShieldCheck className="w-3.5 h-3.5 opacity-60" />
              </div>
              <p className="text-xs text-neutral-500 mt-1 font-mono">Pre-proc regex, copyleft detection, dedup</p>
            </button>
          </div>
        </div>

        {/* Downward Connector */}
        <div className="flex justify-center -my-2 text-neutral-600">
          <ArrowRight className="w-4 h-4 rotate-90" />
        </div>

        {/* Layer 3: Training & Model Serving */}
        <div>
          <span className="text-xs font-mono uppercase text-neutral-400 mb-3 block">
            Layer 3: Fine-Tuning & Weights Registry
          </span>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <button
              onClick={() => setSelectedNodeId('lora')}
              className={`p-3.5 rounded-lg border text-left transition-all cursor-pointer ${
                selectedNodeId === 'lora'
                  ? 'bg-amber-400/10 border-amber-400 text-amber-300'
                  : 'bg-neutral-950 border-neutral-800 text-neutral-300 hover:border-neutral-700'
              }`}
            >
              <div className="flex items-center justify-between">
                <span className="text-xs font-bold font-mono">LoRA / PEFT GPU Engine</span>
                <Cpu className="w-3.5 h-3.5 opacity-60" />
              </div>
              <p className="text-xs text-neutral-500 mt-1 font-mono">Rank decomposition, checkpointing, loss logs</p>
            </button>

            <button
              onClick={() => setSelectedNodeId('registry')}
              className={`p-3.5 rounded-lg border text-left transition-all cursor-pointer ${
                selectedNodeId === 'registry'
                  ? 'bg-amber-400/10 border-amber-400 text-amber-300'
                  : 'bg-neutral-950 border-neutral-800 text-neutral-300 hover:border-neutral-700'
              }`}
            >
              <div className="flex items-center justify-between">
                <span className="text-xs font-bold font-mono">Model Registry Vault</span>
                <Database className="w-3.5 h-3.5 opacity-60" />
              </div>
              <p className="text-xs text-neutral-500 mt-1 font-mono">Immutable snapshots, SHA-256 digests, eval checks</p>
            </button>
          </div>
        </div>

        {/* Downward Connector */}
        <div className="flex justify-center -my-2 text-neutral-600">
          <ArrowRight className="w-4 h-4 rotate-90" />
        </div>

        {/* Layer 4: Infrastructure */}
        <div>
          <span className="text-xs font-mono uppercase text-neutral-400 mb-3 block">
            Layer 4: Cloud Infrastructure & Storage
          </span>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <button
              onClick={() => setSelectedNodeId('ecs')}
              className={`p-3.5 rounded-lg border text-left transition-all cursor-pointer ${
                selectedNodeId === 'ecs'
                  ? 'bg-amber-400/10 border-amber-400 text-amber-300'
                  : 'bg-neutral-950 border-neutral-800 text-neutral-300 hover:border-neutral-700'
              }`}
            >
              <div className="flex items-center justify-between">
                <span className="text-xs font-bold font-mono">AWS ECS GPU Tasks</span>
                <Terminal className="w-3.5 h-3.5 opacity-60" />
              </div>
              <p className="text-xs text-neutral-500 mt-1 font-mono">Containerized NVIDIA CUDA runtime</p>
            </button>

            <button
              onClick={() => setSelectedNodeId('s3')}
              className={`p-3.5 rounded-lg border text-left transition-all cursor-pointer ${
                selectedNodeId === 's3'
                  ? 'bg-amber-400/10 border-amber-400 text-amber-300'
                  : 'bg-neutral-950 border-neutral-800 text-neutral-300 hover:border-neutral-700'
              }`}
            >
              <div className="flex items-center justify-between">
                <span className="text-xs font-bold font-mono">Amazon S3 Object Store</span>
                <HardDrive className="w-3.5 h-3.5 opacity-60" />
              </div>
              <p className="text-xs text-neutral-500 mt-1 font-mono">Raw datasets, checkpoints, weights safetensors</p>
            </button>
          </div>
        </div>
      </div>

      {/* Selected Node Code & Specification Viewer */}
      <div className="bg-neutral-950 border border-neutral-800 rounded-xl p-5 space-y-3">
        <div className="flex items-center justify-between border-b border-neutral-800 pb-3">
          <div>
            <span className="text-[10px] font-mono uppercase text-amber-400">
              {activeNode.category} Component
            </span>
            <h3 className="text-sm font-bold text-white font-mono">{activeNode.name}</h3>
            <p className="text-xs text-neutral-400 mt-0.5">{activeNode.summary}</p>
          </div>

          <button
            onClick={handleCopyCode}
            className="flex items-center gap-1.5 px-3 py-1.5 text-xs font-mono text-neutral-300 hover:text-white bg-neutral-900 border border-neutral-700 rounded-md transition-colors cursor-pointer"
          >
            {copied ? <Check className="w-3.5 h-3.5 text-emerald-400" /> : <Copy className="w-3.5 h-3.5" />}
            <span>{copied ? 'Copied' : 'Copy'}</span>
          </button>
        </div>

        <pre className="p-4 bg-neutral-900/80 border border-neutral-800/80 rounded-lg text-xs font-mono text-neutral-200 overflow-x-auto leading-relaxed">
          <code>{activeNode.codeSnippet}</code>
        </pre>
      </div>
    </div>
  );
};
