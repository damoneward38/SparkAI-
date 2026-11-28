# 07 · Data Preparation & Reproducible Splits

Implemented in `prepareDataset()` (`/src/server/services/datasetService.ts`):
- Validates that dataset has no unresolved high-severity PII.
- Applies configurable cleaning: missing-value strategy (`fill_empty`, `drop`, `keep`), whitespace normalization, optional lowercasing, and exact-row deduplication.
- Runs a seeded `mulberry32` PRNG shuffle and writes reproducible `all.jsonl`, `train.jsonl`, `val.jsonl`, and `test.jsonl` files under the user's storage prefix.
- Records version lineage (`lineage_parent_version_id`, `prep_config_json`, `split_summary_json`, SHA-256) in `dataset_versions` and `processing_jobs`.
