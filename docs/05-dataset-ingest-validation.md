# 05 · Dataset Ingest & Format Validation

Implemented in `/src/server/services/datasetService.ts`:
- **Size & Path Guard**: Enforces 25 MB max dataset upload and canonicalizes filenames to prevent path traversal.
- **Parsers**:
  - `csv`: Full RFC-4180 parser handling quoted cells, escaped double quotes (`""`), CRLF/LF newlines, duplicate detection, and malformed-row counting.
  - `jsonl`: Line-by-line JSON object validator extracting unified keys and counting invalid lines.
  - `parquet`: Validates the 4-byte `PAR1` binary magic header and stores raw object safely while honestly noting that columnar Parquet decoding requires an external DuckDB/PyArrow worker (cannot silently fake Parquet rows).
- **Templates**: Three built-in compliance/ML test corpuses (`tpl-support-pii`, `tpl-finance-sec`, `tpl-sec-patches`) are explicitly importable via `POST /api/datasets/import-template/:templateId`.
