# 06 · PII & Open-Source License Compliance Gate

Implemented in `/src/server/services/datasetService.ts`:
- **Detected PII & Secret Patterns**:
  - High severity: `private_key` (PEM headers), `api_key` (`sk-...`, `ghp_...`, `AKIA...`), `password`, `ssn`, Luhn-validated `credit_card`.
  - Medium severity: `email`, `phone`, `ip_address`.
- **Quarantine Enforcement**: Datasets with unresolved high-severity findings enter `quarantined` status and cannot be prepared or trained until masked/quarantined or released by an `admin`/`compliance_auditor` with a logged justification.
- **Redacted Storage Safety**: Findings tables display masked previews (`valuePreview`) only; sanitization creates a new version (`v2+`) while keeping immutable raw `v1` in protected storage.
- **License Scanner**: Flags `AGPL`/`GPL` copyleft (`warning`), `CC-BY-NC` (`restricted`), `Apache-2.0`/`MIT`/`CC0`/`Proprietary` (`compliant`), or `UNKNOWN — Manual Review Required` (`unknown`) without fabricating legal clearance.
