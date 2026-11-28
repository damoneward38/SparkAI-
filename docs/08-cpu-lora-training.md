# 08 · CPU LoRA Factorized Training Engine

Implemented in `/src/server/services/trainingEngine.ts`:
- **Eligibility & Limits**: Requires a prepared dataset version containing real `train.jsonl` & `val.jsonl` splits; enforces `MAX_CONCURRENT_TRAINING_JOBS` and prevents duplicate active jobs per dataset.
- **Real Optimization**: Builds a token vocabulary from training pairs, initializes factorized matrices `A[V × rank]` and `B[rank × V]`, computes softmax next-token logits `h = A[tok] · scale` -> `logits = h · B`, evaluates real cross-entropy loss on both train and validation splits, and applies SGD weight updates across configured epochs.
- **Honest Telemetry**: Records real CPU cores, Node process RSS MB, measured tokens/sec, and explicitly reports `CUDA GPU: NOT AVAILABLE` / `EXTERNAL GPU WORKER: NOT CONFIGURED`.
- **Lifecycle**: Supports live cancellation (`POST /api/training/jobs/:id/cancel`), crash recovery on server reboot (`recoverStaleTrainingJobs()` marking interrupted runs `WORKER_LOST`), and retry.
- **Artifact Output**: Writes `adapter_weights.json` to disk with SHA-256 digest and inserts records in `models` and `model_versions`.
