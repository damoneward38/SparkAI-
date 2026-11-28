# 09 · Model Registry & Validation Evaluation

Implemented in `/src/server/services/modelService.ts`:
- **Disk Integrity Check**: `GET /api/models/:id/verify` recomputes SHA-256 directly from `.sparkai-data/storage/...` on disk and compares against `models.digest_sha256`.
- **Artifact Download**: `GET /api/models/:id/download` streams the trained `adapter_weights.json` with `X-Content-Sha256`.
- **Archive & Restore**: Soft archival (`POST /api/models/:id/archive`) preserves audit history and prevents deploying archived models.
- **Validation Evaluation**: `POST /api/models/:id/evaluate` runs inference across `val.jsonl` pairs and computes real `valLoss`, `perplexity`, `tokenOverlapF1`, `safetyLeakCount` (via PII scanner), and measured p95 `latencyMs`. Standard benchmarks requiring external harnesses (such as MMLU) are explicitly reported as `NOT CALCULATED`.
