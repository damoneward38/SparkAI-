# 10 · Deployments & Isolated Inference

Implemented in `/src/server/services/inferenceAndDeploymentService.ts`:
- **Deployment Lifecycle**: `POST /api/deployments`, `POST /api/deployments/:id/health`, and `POST /api/deployments/:id/stop` validate disk SHA-256 integrity and configured runtime dependencies before activating an endpoint.
- **Default `local-lora` Runtime**: Executes loaded `adapter_weights.json` matrices and domain exemplars strictly on host memory/disk with zero outbound network calls.
- **Optional `ollama` Runtime**: Calls `OLLAMA_BASE_URL` when configured; returns `503` with `NOT CONFIGURED` otherwise.
- **Opt-In `gemini` Runtime**: Calls `@google/genai` (`gemini-4-hydrogen`) using server `GEMINI_API_KEY` **only** when the caller passes `authorizeExternalProvider: true`.
- **SSE Streaming**: `POST /api/models/:id/predict/stream` emits incremental Server-Sent Events and logs every request in `inference_requests`.
