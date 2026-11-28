# SparkAI · זַהַר‑איי

> *“SparkAI – every dataset, every model, one flicker of brilliance.”*

SparkAI (`זַהַר‑איי`) is a full-stack TypeScript web platform combining an interactive Three.js 3D studio with a real persisted dataset-to-model pipeline backed by Express, `node:sqlite`, local disk object storage, scrypt authentication/RBAC, PII/license compliance gates, deterministic train/val/test preparation, CPU LoRA factorized matrix training, model evaluation, isolated local inference, and Stripe / Dev-Test billing.

## Implemented vs. Optional External Integrations

| Capability | Current Runtime Status | Details |
|---|---|---|
| Frontend UI & 3D Studio | Active | React 19, Vite 8, Tailwind CSS v4, Three.js WebGL hero, EN (LTR) / HE (RTL) |
| Persistence & Storage | Active | Native `node:sqlite` (20 migrated tables in WAL mode) + local disk store (`.sparkai-data/`) |
| Auth & RBAC | Active | `scrypt` password hashing, `HttpOnly` sessions, `spk_live_*` hashed API keys, 5 roles |
| Dataset Ingest & PII Gate | Active | RFC-4180 CSV, JSONL, Parquet `PAR1` header validator, PII/Luhn/secret redaction |
| CPU LoRA Trainer | Active | Factorized `A[V×r]·B[r×V]` cross-entropy trainer producing real `adapter_weights.json` + SHA-256 |
| Isolated Local Inference | Active | Runs loaded LoRA artifact weights & domain exemplars locally with zero external egress |
| CUDA GPU / Ollama / AWS S3 / Stripe | Optional / External | Reported honestly as `NOT CONFIGURED` or `NOT AVAILABLE` unless configured via env vars |

## Quick Start

```bash
npm install
npm run lint
npm test
npm run dev
```

Open `http://localhost:3000`, visit **Sign In** to claim the initial Admin workspace (or register a user account), import or upload a dataset, run PII masking, build train/val/test splits, launch a CPU LoRA job, evaluate the registered model, and run isolated inference.

## Documentation Index

See [`/docs`](./docs/01-overview.md) for the complete 15-part engineering specification covering architecture, schema, security, ML training math, billing webhooks, backups, and testing.
