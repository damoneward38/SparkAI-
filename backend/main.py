"""
SparkAI Optional External Python/FastAPI Microservice Template.
Note: The primary runnable SparkAI full-stack runtime is the Node.js + Express + node:sqlite server
in /server.ts and /src/server/. This file is provided as an optional companion FastAPI gateway
template for external Python/GPU worker deployments.
"""

from datetime import datetime, timezone
import os
from fastapi import FastAPI, HTTPException
from pydantic import BaseModel

app = FastAPI(title="SparkAI Optional Python Worker API", version="1.0.0")


class HealthResponse(BaseModel):
    status: str
    gpu_worker_configured: bool
    timestamp: str


@app.get("/health", response_model=HealthResponse)
def health_check() -> HealthResponse:
    return HealthResponse(
        status="ok",
        gpu_worker_configured=bool(os.getenv("CUDA_VISIBLE_DEVICES")),
        timestamp=datetime.now(timezone.utc).isoformat(),
    )


@app.post("/train")
def dispatch_gpu_job(dataset_id: str) -> dict:
    if not os.getenv("REDIS_URL"):
        raise HTTPException(
            status_code=503,
            detail="REDIS_URL is NOT CONFIGURED; external RQ GPU worker cannot be queued.",
        )
    return {"dataset_id": dataset_id, "status": "queued"}
