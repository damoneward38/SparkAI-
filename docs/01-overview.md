# 01 · Platform Overview

SparkAI (`זַהַר‑איי`) guides datasets through an auditable four-stage pipeline:
1. **Dataset Ingest** (`csv`, `jsonl`, and `parquet` header inspection) with automatic SHA-256 checksums.
2. **PII & License Gate** detecting secrets, emails, SSNs, Luhn credit cards, phone numbers, and open-source/copyleft license strings.
3. **Data Preparation** with deduplication, whitespace normalization, missing-value handling, and seeded deterministic `train`/`val`/`test` JSONL splits.
4. **CPU LoRA Training & Registry** producing real serialized `adapter_weights.json` artifacts verified by SHA-256 and testable in the Model Registry and Isolated Inference Playground.

## Bilingual Interface
Supports English (`LTR`) and Hebrew (`RTL`) across navigation, pipeline controls, and workspace views.
