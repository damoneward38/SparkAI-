import crypto from 'node:crypto';
import { getDb } from '../db/connection.ts';
import { writeStorageObject, readStorageObject, deleteStoragePrefix } from '../storage.ts';
import { writeAuditLog } from '../auth.ts';
import { logEvent } from '../logger.ts';
import type {
  AuthUser,
  DatasetRecord,
  DatasetStatus,
  DatasetValidationSummary,
  DatasetVersionRecord,
  LicenseDetection,
  PIIDetection,
  PipelineEventRecord,
  PipelineStageRecord,
  PrepConfig,
} from '../../types/index.ts';

export const MAX_DATASET_BYTES = 25 * 1024 * 1024; // 25 MB

function luhnCheck(numStr: string): boolean {
  const digits = numStr.replace(/\D/g, '');
  if (digits.length < 13 || digits.length > 19) return false;
  let sum = 0;
  let alt = false;
  for (let i = digits.length - 1; i >= 0; i--) {
    let n = parseInt(digits[i], 10);
    if (alt) {
      n *= 2;
      if (n > 9) n -= 9;
    }
    sum += n;
    alt = !alt;
  }
  return sum % 10 === 0;
}

export function maskSecretPreview(raw: string): string {
  if (raw.length <= 6) return '***';
  return `${raw.slice(0, 3)}***${raw.slice(-2)}`;
}

// RFC-4180 compliant CSV parser
export function parseCsvRecords(content: string): {
  columns: string[];
  rows: Record<string, string>[];
  malformedRows: number;
} {
  const clean = content.replace(/^\uFEFF/, '');
  const records: string[][] = [];
  let currentField = '';
  let currentRow: string[] = [];
  let inQuotes = false;

  for (let i = 0; i < clean.length; i++) {
    const ch = clean[i];
    const next = clean[i + 1];

    if (inQuotes) {
      if (ch === '"' && next === '"') {
        currentField += '"';
        i++;
      } else if (ch === '"') {
        inQuotes = false;
      } else {
        currentField += ch;
      }
    } else {
      if (ch === '"') {
        inQuotes = true;
      } else if (ch === ',') {
        currentRow.push(currentField);
        currentField = '';
      } else if (ch === '\r' && next === '\n') {
        currentRow.push(currentField);
        records.push(currentRow);
        currentRow = [];
        currentField = '';
        i++;
      } else if (ch === '\n' || ch === '\r') {
        currentRow.push(currentField);
        records.push(currentRow);
        currentRow = [];
        currentField = '';
      } else {
        currentField += ch;
      }
    }
  }
  if (currentField.length > 0 || currentRow.length > 0) {
    currentRow.push(currentField);
    records.push(currentRow);
  }

  const nonEmpty = records.filter((r) => r.some((cell) => cell.trim() !== ''));
  if (nonEmpty.length === 0) {
    return { columns: [], rows: [], malformedRows: 0 };
  }

  const columns = nonEmpty[0].map((c, idx) => c.trim() || `col_${idx + 1}`);
  const rows: Record<string, string>[] = [];
  let malformedRows = 0;

  for (let r = 1; r < nonEmpty.length; r++) {
    const vals = nonEmpty[r];
    if (vals.length !== columns.length) {
      malformedRows++;
    }
    const obj: Record<string, string> = {};
    for (let c = 0; c < columns.length; c++) {
      obj[columns[c]] = (vals[c] ?? '').trim();
    }
    rows.push(obj);
  }

  return { columns, rows, malformedRows };
}

export function parseJsonlRecords(content: string): {
  columns: string[];
  rows: Record<string, string>[];
  malformedRows: number;
} {
  const lines = content
    .replace(/^\uFEFF/, '')
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter(Boolean);

  const colSet = new Set<string>();
  const parsedObjs: Record<string, unknown>[] = [];
  let malformedRows = 0;

  for (const line of lines) {
    try {
      const obj = JSON.parse(line);
      if (obj && typeof obj === 'object' && !Array.isArray(obj)) {
        const rec = obj as Record<string, unknown>;
        parsedObjs.push(rec);
        for (const k of Object.keys(rec)) colSet.add(k);
      } else {
        malformedRows++;
      }
    } catch {
      malformedRows++;
    }
  }

  const columns = Array.from(colSet);
  const rows = parsedObjs.map((obj) => {
    const row: Record<string, string> = {};
    for (const col of columns) {
      const val = obj[col];
      row[col] = val === undefined || val === null ? '' : typeof val === 'string' ? val : JSON.stringify(val);
    }
    return row;
  });

  return { columns, rows, malformedRows };
}

export function parseDatasetContent(
  format: 'csv' | 'jsonl' | 'parquet',
  rawBuffer: Buffer
): {
  columns: string[];
  rows: Record<string, string>[];
  validationSummary: DatasetValidationSummary;
  normalizedJsonl: string;
} {
  if (format === 'parquet') {
    const magicStart = rawBuffer.subarray(0, 4).toString('ascii');
    const magicEnd = rawBuffer.length >= 8 ? rawBuffer.subarray(rawBuffer.length - 4).toString('ascii') : '';
    if (magicStart === 'PAR1' && magicEnd === 'PAR1') {
      return {
        columns: ['binary_parquet_container'],
        rows: [],
        validationSummary: {
          encoding: 'binary/parquet',
          totalRows: 0,
          malformedRows: 0,
          duplicateRows: 0,
          emptyCells: 0,
          columns: [],
          parquetNote:
            'Binary PAR1 Parquet header verified. Full row-group decoding requires optional Python PyArrow worker; upload CSV or JSONL for immediate CPU training.',
        },
        normalizedJsonl: '',
      };
    }
    throw new Error('Invalid Parquet file: missing PAR1 magic header/footer. For text datasets, select CSV or JSONL.');
  }

  const text = rawBuffer.toString('utf-8');
  const parsed = format === 'csv' ? parseCsvRecords(text) : parseJsonlRecords(text);
  if (parsed.columns.length === 0 || parsed.rows.length === 0) {
    throw new Error(`No valid structured rows found in ${format.toUpperCase()} payload.`);
  }

  const seenRows = new Set<string>();
  let duplicateRows = 0;
  let emptyCells = 0;

  const columnMetrics = parsed.columns.map((col) => {
    let nonNullCount = 0;
    let totalLen = 0;
    const uniqueVals = new Set<string>();
    for (const r of parsed.rows) {
      const val = r[col] ?? '';
      if (val.trim() !== '') {
        nonNullCount++;
        totalLen += val.length;
        uniqueVals.add(val);
      } else {
        emptyCells++;
      }
    }
    return {
      name: col,
      nonNullCount,
      uniqueCount: uniqueVals.size,
      avgLength: nonNullCount > 0 ? Math.round((totalLen / nonNullCount) * 10) / 10 : 0,
    };
  });

  for (const r of parsed.rows) {
    const sig = JSON.stringify(r);
    if (seenRows.has(sig)) duplicateRows++;
    else seenRows.add(sig);
  }

  const normalizedJsonl = parsed.rows.map((r) => JSON.stringify(r)).join('\n');

  return {
    columns: parsed.columns,
    rows: parsed.rows,
    validationSummary: {
      encoding: 'UTF-8',
      totalRows: parsed.rows.length,
      malformedRows: parsed.malformedRows,
      duplicateRows,
      emptyCells,
      columns: columnMetrics,
    },
    normalizedJsonl,
  };
}

export function scanRowsForPII(
  rows: Record<string, string>[],
  options?: { enabledTypes?: PIIDetection['type'][] }
): PIIDetection[] {
  const enabled = options?.enabledTypes ? new Set(options.enabledTypes) : null;
  const findings: PIIDetection[] = [];
  let counter = 1;

  const rules: {
    type: PIIDetection['type'];
    regex: RegExp;
    masked: string;
    severity: PIIDetection['severity'];
    confidence: number;
    validate?: (m: string) => boolean;
  }[] = [
    {
      type: 'private_key',
      regex: /-----BEGIN (?:RSA |EC |OPENSSH |DSA )?PRIVATE KEY-----/g,
      masked: '[REDACTED_PRIVATE_KEY]',
      severity: 'high',
      confidence: 0.99,
    },
    {
      type: 'api_key',
      regex: /\b(?:sk-[a-zA-Z0-9_-]{16,}|spk_live_[a-zA-Z0-9_-]{12,}|ghp_[a-zA-Z0-9]{20,}|AKIA[0-9A-Z]{16}|AIza[0-9A-Za-z_-]{25,}|xoxb-[0-9A-Za-z-]{16,})\b/g,
      masked: '[REDACTED_API_KEY]',
      severity: 'high',
      confidence: 0.98,
    },
    {
      type: 'password',
      regex: /\b(?:password|passwd|pwd)\s*[:=]\s*['"]?([^\s'",;]{6,})['"]?/gi,
      masked: 'password=[REDACTED_PASSWORD]',
      severity: 'high',
      confidence: 0.9,
    },
    {
      type: 'ssn',
      regex: /\b\d{3}-\d{2}-\d{4}\b/g,
      masked: '[REDACTED_SSN]',
      severity: 'high',
      confidence: 0.94,
    },
    {
      type: 'credit_card',
      regex: /\b(?:\d[ -]*?){13,16}\b/g,
      masked: '[REDACTED_CARD]',
      severity: 'high',
      confidence: 0.92,
      validate: (m) => luhnCheck(m),
    },
    {
      type: 'email',
      regex: /\b[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}\b/g,
      masked: '[REDACTED_EMAIL]',
      severity: 'medium',
      confidence: 0.96,
    },
    {
      type: 'phone',
      regex: /(?:\+?\d{1,3}[-.\s]?)?\(?\d{3}\)?[-.\s]\d{3}[-.\s]\d{4}\b/g,
      masked: '[REDACTED_PHONE]',
      severity: 'medium',
      confidence: 0.85,
    },
    {
      type: 'ip_address',
      regex: /\b(?:(?:25[0-5]|2[0-4][0-9]|[01]?[0-9][0-9]?)\.){3}(?:25[0-5]|2[0-4][0-9]|[01]?[0-9][0-9]?)\b/g,
      masked: '[REDACTED_IP]',
      severity: 'low',
      confidence: 0.88,
      validate: (m) => m !== '0.0.0.0' && m !== '127.0.0.1',
    },
  ];

  rows.forEach((row, rowIndex) => {
    for (const [col, val] of Object.entries(row)) {
      if (!val) continue;
      for (const rule of rules) {
        if (enabled && !enabled.has(rule.type)) continue;
        rule.regex.lastIndex = 0;
        let match: RegExpExecArray | null;
        while ((match = rule.regex.exec(val)) !== null) {
          const rawVal = match[0];
          if (rule.validate && !rule.validate(rawVal)) continue;
          findings.push({
            id: `pii-${counter++}`,
            type: rule.type,
            valuePreview: maskSecretPreview(rawVal),
            masked: rule.masked,
            rowIndex,
            column: col,
            severity: rule.severity,
            confidence: rule.confidence,
          });
          if (findings.length >= 500) return findings;
        }
      }
    }
  });

  return findings;
}

export function applyRedactionToRows(
  rows: Record<string, string>[],
  mode: 'mask' | 'quarantine'
): { sanitizedRows: Record<string, string>[]; redactedCount: number; quarantinedRowCount: number } {
  const patterns: { regex: RegExp; replacement: string; severity: 'high' | 'medium' | 'low'; validate?: (m: string) => boolean }[] = [
    { regex: /-----BEGIN (?:RSA |EC |OPENSSH |DSA )?PRIVATE KEY-----/g, replacement: '[REDACTED_PRIVATE_KEY]', severity: 'high' },
    { regex: /\b(?:sk-[a-zA-Z0-9_-]{16,}|spk_live_[a-zA-Z0-9_-]{12,}|ghp_[a-zA-Z0-9]{20,}|AKIA[0-9A-Z]{16}|AIza[0-9A-Za-z_-]{25,}|xoxb-[0-9A-Za-z-]{16,})\b/g, replacement: '[REDACTED_API_KEY]', severity: 'high' },
    { regex: /\b(?:password|passwd|pwd)\s*[:=]\s*['"]?([^\s'",;]{6,})['"]?/gi, replacement: 'password=[REDACTED_PASSWORD]', severity: 'high' },
    { regex: /\b\d{3}-\d{2}-\d{4}\b/g, replacement: '[REDACTED_SSN]', severity: 'high' },
    { regex: /\b(?:\d[ -]*?){13,16}\b/g, replacement: '[REDACTED_CARD]', severity: 'high', validate: luhnCheck },
    { regex: /\b[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}\b/g, replacement: '[REDACTED_EMAIL]', severity: 'medium' },
    { regex: /(?:\+?\d{1,3}[-.\s]?)?\(?\d{3}\)?[-.\s]\d{3}[-.\s]\d{4}\b/g, replacement: '[REDACTED_PHONE]', severity: 'medium' },
    { regex: /\b(?:(?:25[0-5]|2[0-4][0-9]|[01]?[0-9][0-9]?)\.){3}(?:25[0-5]|2[0-4][0-9]|[01]?[0-9][0-9]?)\b/g, replacement: '[REDACTED_IP]', severity: 'low', validate: (m) => m !== '0.0.0.0' && m !== '127.0.0.1' },
  ];

  let redactedCount = 0;
  let quarantinedRowCount = 0;
  const sanitizedRows: Record<string, string>[] = [];

  for (const row of rows) {
    let hasHighRisk = false;
    const cloned: Record<string, string> = {};
    for (const [col, val] of Object.entries(row)) {
      let updated = val || '';
      for (const pat of patterns) {
        pat.regex.lastIndex = 0;
        updated = updated.replace(pat.regex, (matched) => {
          if (pat.validate && !pat.validate(matched)) return matched;
          if (pat.severity === 'high') hasHighRisk = true;
          redactedCount++;
          return pat.replacement;
        });
      }
      cloned[col] = updated;
    }

    if (mode === 'quarantine' && hasHighRisk) {
      quarantinedRowCount++;
      continue;
    }
    sanitizedRows.push(cloned);
  }

  return { sanitizedRows, redactedCount, quarantinedRowCount };
}

export function inspectLicenseContent(rawText: string, declaredLicense?: string): LicenseDetection {
  const combined = `${declaredLicense || ''}\n${rawText.slice(0, 50000)}`.toLowerCase();

  if (/\bagpl-3\.0|affero general public/i.test(combined)) {
    return {
      detected: true,
      licenseType: 'AGPL-3.0 (Strong Network Copyleft)',
      isCopyleft: true,
      complianceStatus: 'restricted',
      notes: 'Detected AGPL-3.0 identifier. Network-facing model serving may trigger source disclosure obligations; legal review recommended.',
    };
  }
  if (/\bgpl-3\.0|gpl-2\.0|gnu general public license/i.test(combined)) {
    return {
      detected: true,
      licenseType: combined.includes('gpl-3') ? 'GPL-3.0' : 'GPL-2.0',
      isCopyleft: true,
      complianceStatus: 'warning',
      notes: 'Detected GPL copyleft identifier in dataset text/metadata. Review reciprocal obligations before commercial distribution.',
    };
  }
  if (/\bcc-by-nc\b|noncommercial/i.test(combined)) {
    return {
      detected: true,
      licenseType: 'CC-BY-NC (Non-Commercial)',
      isCopyleft: false,
      complianceStatus: 'restricted',
      notes: 'Non-commercial restriction detected. Training commercial endpoints on this dataset is not permitted without explicit rights.',
    };
  }
  if (/\bapache-2\.0|apache license,?\s*version 2\.0/i.test(combined)) {
    return {
      detected: true,
      licenseType: 'Apache-2.0',
      isCopyleft: false,
      complianceStatus: 'compliant',
      notes: 'Detected Apache-2.0 identifier (permissive). Verify upstream provenance before production release.',
    };
  }
  if (/\bmit license\b|\bspdx-license-identifier:\s*mit\b|"upstream_license":\s*"mit"/i.test(combined)) {
    return {
      detected: true,
      licenseType: 'MIT',
      isCopyleft: false,
      complianceStatus: 'compliant',
      notes: 'Detected MIT identifier (permissive). Verify upstream provenance before production release.',
    };
  }
  if (/\bpublic domain\b|\bcc0-1\.0\b|\bsec edgar\b/i.test(combined)) {
    return {
      detected: true,
      licenseType: 'Public Domain / CC0',
      isCopyleft: false,
      complianceStatus: 'compliant',
      notes: 'Detected public-domain / CC0 notice.',
    };
  }
  if (declaredLicense && declaredLicense.trim().toLowerCase() === 'proprietary') {
    return {
      detected: true,
      licenseType: 'Proprietary (User-Declared)',
      isCopyleft: false,
      complianceStatus: 'compliant',
      notes: 'User declared dataset as proprietary internal data. Not an independent legal clearance.',
    };
  }

  return {
    detected: false,
    licenseType: 'UNKNOWN — Manual Review Required',
    isCopyleft: false,
    complianceStatus: 'unknown',
    notes: 'No SPDX or explicit license header detected. Cannot automatically assert commercial clearance; review provenance manually.',
  };
}

export function estimateTokensFromRows(rows: Record<string, string>[]): number {
  let chars = 0;
  for (const r of rows) {
    for (const v of Object.values(r)) chars += v.length + 1;
  }
  return Math.max(1, Math.ceil(chars / 3.8));
}

export function recordPipelineEvent(params: {
  datasetId: string;
  userId: string;
  stage: string;
  status: PipelineEventRecord['status'];
  message: string;
  details?: Record<string, unknown>;
  createdAt?: string;
}): void {
  const db = getDb();
  db.prepare(
    `INSERT INTO pipeline_events (id, dataset_id, user_id, stage, status, message, details_json, created_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?)`
  ).run(
    `pe-${crypto.randomUUID().slice(0, 10)}`,
    params.datasetId,
    params.userId,
    params.stage,
    params.status,
    params.message,
    JSON.stringify(params.details || {}),
    params.createdAt || new Date().toISOString()
  );
}

export function listPipelineEvents(datasetId: string): PipelineEventRecord[] {
  const db = getDb();
  const rows = db
    .prepare('SELECT * FROM pipeline_events WHERE dataset_id = ? ORDER BY created_at DESC LIMIT 100')
    .all(datasetId) as Record<string, unknown>[];
  return rows.map((r) => ({
    id: String(r.id),
    datasetId: String(r.dataset_id),
    userId: String(r.user_id),
    stage: String(r.stage),
    status: r.status as PipelineEventRecord['status'],
    message: String(r.message),
    details: JSON.parse(String(r.details_json || '{}')),
    createdAt: String(r.created_at),
  }));
}

function hydrateDatasetRow(row: Record<string, unknown>, db: ReturnType<typeof getDb>): DatasetRecord {
  const datasetId = String(row.id);
  const latestScan = db
    .prepare('SELECT findings_json FROM scan_reports WHERE dataset_id = ? ORDER BY created_at DESC LIMIT 1')
    .get(datasetId) as { findings_json: string } | undefined;

  const versionsRows = db
    .prepare('SELECT * FROM dataset_versions WHERE dataset_id = ? ORDER BY version_num DESC')
    .all(datasetId) as Record<string, unknown>[];

  const piiFindings: PIIDetection[] = latestScan ? JSON.parse(latestScan.findings_json) : [];
  const versions: DatasetVersionRecord[] = versionsRows.map((v) => ({
    id: String(v.id),
    datasetId: String(v.dataset_id),
    versionNum: Number(v.version_num),
    sha256: String(v.sha256),
    rowCount: Number(v.row_count),
    tokenCount: Number(v.token_count),
    prepConfig: v.prep_config_json ? JSON.parse(String(v.prep_config_json)) : null,
    splitSummary: v.split_summary_json ? JSON.parse(String(v.split_summary_json)) : null,
    lineageParentVersionId: v.lineage_parent_version_id ? String(v.lineage_parent_version_id) : null,
    createdAt: String(v.created_at),
  }));

  return {
    id: datasetId,
    userId: String(row.user_id),
    name: String(row.name),
    description: String(row.description || ''),
    format: row.format as DatasetRecord['format'],
    rowCount: Number(row.row_count),
    tokenCount: Number(row.token_count),
    sizeBytes: Number(row.size_bytes),
    sha256: String(row.sha256),
    location: `local://${row.storage_key}`,
    status: row.status as DatasetStatus,
    createdAt: String(row.created_at),
    updatedAt: String(row.updated_at),
    columns: JSON.parse(String(row.columns_json || '[]')),
    previewRows: JSON.parse(String(row.preview_rows_json || '[]')),
    validationSummary: JSON.parse(String(row.validation_summary_json || '{}')),
    piiFindings,
    license: {
      detected: row.license_status !== 'unknown',
      licenseType: String(row.license_type),
      isCopyleft: Boolean(row.license_is_copyleft),
      complianceStatus: row.license_status as LicenseDetection['complianceStatus'],
      notes: String(row.license_notes || ''),
    },
    sanitized: Boolean(row.sanitized),
    approvedForTraining: Boolean(row.approved_for_training),
    approvedBy: row.approved_by ? String(row.approved_by) : null,
    approvedAt: row.approved_at ? String(row.approved_at) : null,
    approvalNotes: row.approval_notes ? String(row.approval_notes) : null,
    releasedBy: row.released_by ? String(row.released_by) : null,
    releasedReason: row.released_reason ? String(row.released_reason) : null,
    versions,
  };
}

export function listDatasetsForUser(user: AuthUser): DatasetRecord[] {
  const db = getDb();
  const rows =
    user.role === 'admin' || user.role === 'compliance_auditor'
      ? (db.prepare('SELECT * FROM datasets ORDER BY created_at DESC').all() as Record<string, unknown>[])
      : (db
          .prepare('SELECT * FROM datasets WHERE user_id = ? ORDER BY created_at DESC')
          .all(user.id) as Record<string, unknown>[]);
  return rows.map((r) => hydrateDatasetRow(r, db));
}

export function getDatasetById(datasetId: string, user: AuthUser): DatasetRecord | null {
  const db = getDb();
  const row = db.prepare('SELECT * FROM datasets WHERE id = ?').get(datasetId) as Record<string, unknown> | undefined;
  if (!row) return null;
  if (row.user_id !== user.id && user.role !== 'admin' && user.role !== 'compliance_auditor') {
    throw new Error('FORBIDDEN');
  }
  return hydrateDatasetRow(row, db);
}

export function ingestDataset(params: {
  user: AuthUser;
  name: string;
  description?: string;
  format: 'csv' | 'jsonl' | 'parquet';
  rawBuffer: Buffer;
  declaredLicense?: string;
  requestId?: string;
}): DatasetRecord {
  const { user, format, rawBuffer, declaredLicense, requestId } = params;
  if (rawBuffer.length === 0) throw new Error('Uploaded dataset file is empty.');
  if (rawBuffer.length > MAX_DATASET_BYTES) {
    throw new Error(`Dataset exceeds max allowed size of ${MAX_DATASET_BYTES / (1024 * 1024)} MB.`);
  }

  const sanitizedName = params.name.replace(/[^a-zA-Z0-9._-]/g, '_').slice(0, 120) || `dataset.${format}`;
  const datasetId = `ds-${crypto.randomUUID().slice(0, 12)}`;
  const now = new Date().toISOString();

  const parsed = parseDatasetContent(format, rawBuffer);
  const rawKey = `datasets/${user.id}/${datasetId}/v1_raw_${sanitizedName}`;
  const storedRaw = writeStorageObject(rawKey, rawBuffer);

  // Store normalized JSONL working copy when text-based
  const workingKey =
    parsed.normalizedJsonl.length > 0
      ? `datasets/${user.id}/${datasetId}/v1_records.jsonl`
      : rawKey;
  if (parsed.normalizedJsonl.length > 0) {
    writeStorageObject(workingKey, parsed.normalizedJsonl);
  }

  const piiFindings = scanRowsForPII(parsed.rows);
  const license = inspectLicenseContent(rawBuffer.toString('utf-8'), declaredLicense);
  const hasHighPii = piiFindings.some((f) => f.severity === 'high');
  const initialStatus: DatasetStatus =
    format === 'parquet' ? 'failed' : hasHighPii ? 'quarantined' : 'prep';

  const tokenCount = parsed.rows.length > 0 ? estimateTokensFromRows(parsed.rows) : 0;
  const db = getDb();

  db.exec('BEGIN;');
  try {
    db.prepare(
      `INSERT INTO datasets (
        id, user_id, name, description, format, storage_key, sha256, size_bytes,
        row_count, token_count, columns_json, preview_rows_json, validation_summary_json,
        status, sanitized, license_type, license_is_copyleft, license_status, license_notes,
        created_at, updated_at, heartbeat_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
    ).run(
      datasetId,
      user.id,
      sanitizedName,
      params.description || `Uploaded ${format.toUpperCase()} dataset`,
      format,
      workingKey,
      storedRaw.sha256,
      storedRaw.sizeBytes,
      parsed.rows.length,
      tokenCount,
      JSON.stringify(parsed.columns),
      JSON.stringify(parsed.rows.slice(0, 12)),
      JSON.stringify(parsed.validationSummary),
      initialStatus,
      piiFindings.length === 0 ? 1 : 0,
      license.licenseType,
      license.isCopyleft ? 1 : 0,
      license.complianceStatus,
      license.notes,
      now,
      now,
      now
    );

    const versionId = `dsv-${crypto.randomUUID().slice(0, 10)}`;
    db.prepare(
      `INSERT INTO dataset_versions (
        id, dataset_id, version_num, storage_key, sha256, row_count, token_count, created_at
      ) VALUES (?, ?, 1, ?, ?, ?, ?, ?)`
    ).run(versionId, datasetId, workingKey, storedRaw.sha256, parsed.rows.length, tokenCount, now);

    db.prepare(
      `INSERT INTO scan_reports (
        id, dataset_id, user_id, scan_type, findings_json, rules_applied_json, status, summary_json, created_at
      ) VALUES (?, ?, ?, 'ingest_pii_and_license', ?, ?, ?, ?, ?)`
    ).run(
      `scan-${crypto.randomUUID().slice(0, 10)}`,
      datasetId,
      user.id,
      JSON.stringify(piiFindings),
      JSON.stringify(['private_key', 'api_key', 'password', 'ssn', 'credit_card', 'email', 'phone', 'ip_address']),
      hasHighPii ? 'quarantined' : piiFindings.length > 0 ? 'warning' : 'clean',
      JSON.stringify({ totalFindings: piiFindings.length, highRisk: piiFindings.filter((f) => f.severity === 'high').length }),
      now
    );

    db.exec('COMMIT;');
  } catch (err) {
    db.exec('ROLLBACK;');
    throw err;
  }

  // Record explicit per-stage pipeline audit events (upload never auto-approves training)
  recordPipelineEvent({
    datasetId,
    userId: user.id,
    stage: 'upload',
    status: 'COMPLETED',
    message: `Uploaded ${sanitizedName} (${storedRaw.sizeBytes} bytes, sha256:${storedRaw.sha256.slice(0, 12)})`,
    details: { format, sizeBytes: storedRaw.sizeBytes, sha256: storedRaw.sha256 },
    createdAt: now,
  });
  recordPipelineEvent({
    datasetId,
    userId: user.id,
    stage: 'file_validation',
    status: format === 'parquet' ? 'FAILED' : 'COMPLETED',
    message:
      format === 'parquet'
        ? 'Binary PAR1 Parquet verified; row decoding requires optional PyArrow worker.'
        : `Validated ${format.toUpperCase()} UTF-8 payload (${parsed.rows.length} rows, ${parsed.validationSummary.malformedRows} malformed).`,
    createdAt: now,
  });
  recordPipelineEvent({
    datasetId,
    userId: user.id,
    stage: 'schema_detection',
    status: parsed.columns.length > 0 ? 'COMPLETED' : 'FAILED',
    message: `Detected ${parsed.columns.length} columns: ${parsed.columns.slice(0, 6).join(', ')}`,
    createdAt: now,
  });
  recordPipelineEvent({
    datasetId,
    userId: user.id,
    stage: 'pii_scanning',
    status: hasHighPii ? 'BLOCKED' : 'COMPLETED',
    message: `PII scan found ${piiFindings.length} item(s) (${piiFindings.filter((f) => f.severity === 'high').length} high severity).`,
    createdAt: now,
  });
  recordPipelineEvent({
    datasetId,
    userId: user.id,
    stage: 'license_inspection',
    status: license.complianceStatus === 'restricted' ? 'BLOCKED' : 'COMPLETED',
    message: `License status: ${license.licenseType} (${license.complianceStatus}).`,
    createdAt: now,
  });
  recordPipelineEvent({
    datasetId,
    userId: user.id,
    stage: 'quarantine_masking',
    status: hasHighPii ? 'BLOCKED' : 'COMPLETED',
    message: hasHighPii
      ? 'Dataset quarantined pending PII masking, row removal, or compliance release.'
      : 'No high-severity PII quarantine blockers.',
    createdAt: now,
  });
  recordPipelineEvent({
    datasetId,
    userId: user.id,
    stage: 'dataset_approval',
    status: 'PENDING',
    message: 'Explicit dataset training approval required in Stage 8 after preparation.',
    createdAt: now,
  });

  writeAuditLog({
    userId: user.id,
    actorEmail: user.email,
    action: 'dataset_uploaded',
    resourceType: 'dataset',
    resourceId: datasetId,
    outcome: 'success',
    details: { name: sanitizedName, format, rows: parsed.rows.length, piiCount: piiFindings.length },
    requestId,
  });

  logEvent('info', 'datasets', `Dataset ingested: ${datasetId} (${parsed.rows.length} rows, ${piiFindings.length} PII findings)`, undefined, requestId);
  return getDatasetById(datasetId, user)!;
}

export function revalidateDataset(datasetId: string, user: AuthUser, requestId?: string): DatasetRecord {
  const ds = getDatasetById(datasetId, user);
  if (!ds) throw new Error('Dataset not found');

  const db = getDb();
  const latestVer = db
    .prepare('SELECT * FROM dataset_versions WHERE dataset_id = ? ORDER BY version_num DESC LIMIT 1')
    .get(datasetId) as Record<string, unknown> | undefined;
  if (!latestVer) throw new Error('Dataset version not found');

  const rawBuffer = readStorageObject(String(latestVer.storage_key));
  const now = new Date().toISOString();

  if (ds.format === 'parquet' && Number(latestVer.version_num) === 1 && !String(latestVer.storage_key).endsWith('.jsonl')) {
    const parsed = parseDatasetContent('parquet', rawBuffer);
    db.prepare(`UPDATE datasets SET validation_summary_json = ?, updated_at = ? WHERE id = ?`).run(
      JSON.stringify(parsed.validationSummary),
      now,
      datasetId
    );
    recordPipelineEvent({
      datasetId,
      userId: user.id,
      stage: 'file_validation',
      status: 'FAILED',
      message: parsed.validationSummary.parquetNote || 'Parquet container validated.',
      createdAt: now,
    });
    return getDatasetById(datasetId, user)!;
  }

  const parsed = parseDatasetContent('jsonl', rawBuffer);
  const tokenCount = estimateTokensFromRows(parsed.rows);
  db.prepare(
    `UPDATE datasets SET columns_json = ?, preview_rows_json = ?, validation_summary_json = ?, row_count = ?, token_count = ?, updated_at = ? WHERE id = ?`
  ).run(
    JSON.stringify(parsed.columns),
    JSON.stringify(parsed.rows.slice(0, 12)),
    JSON.stringify(parsed.validationSummary),
    parsed.rows.length,
    tokenCount,
    now,
    datasetId
  );

  recordPipelineEvent({
    datasetId,
    userId: user.id,
    stage: 'file_validation',
    status: 'COMPLETED',
    message: `Re-validated v${latestVer.version_num}: ${parsed.rows.length} rows, ${parsed.validationSummary.malformedRows} malformed, ${parsed.validationSummary.duplicateRows} duplicates.`,
    createdAt: now,
  });
  recordPipelineEvent({
    datasetId,
    userId: user.id,
    stage: 'schema_detection',
    status: 'COMPLETED',
    message: `Schema verified (${parsed.columns.length} columns).`,
    createdAt: now,
  });

  writeAuditLog({
    userId: user.id,
    actorEmail: user.email,
    action: 'dataset_revalidated',
    resourceType: 'dataset',
    resourceId: datasetId,
    outcome: 'success',
    details: { rows: parsed.rows.length, columns: parsed.columns.length },
    requestId,
  });

  return getDatasetById(datasetId, user)!;
}

export function sanitizeDataset(params: {
  datasetId: string;
  user: AuthUser;
  mode: 'mask' | 'quarantine';
  requestId?: string;
}): DatasetRecord {
  const { datasetId, user, mode, requestId } = params;
  const ds = getDatasetById(datasetId, user);
  if (!ds) throw new Error('Dataset not found');

  const db = getDb();
  const latestVer = db
    .prepare('SELECT * FROM dataset_versions WHERE dataset_id = ? ORDER BY version_num DESC LIMIT 1')
    .get(datasetId) as Record<string, unknown>;
  if (!latestVer) throw new Error('Dataset version not found');

  const rawContent = readStorageObject(String(latestVer.storage_key)).toString('utf-8');
  const parsed = parseJsonlRecords(rawContent);
  const { sanitizedRows, redactedCount, quarantinedRowCount } = applyRedactionToRows(parsed.rows, mode);

  if (sanitizedRows.length === 0) {
    throw new Error('All rows were quarantined leaving 0 rows. Use Mask mode instead or inspect source rows.');
  }

  const nextVerNum = Number(latestVer.version_num) + 1;
  const newKey = `datasets/${ds.userId}/${datasetId}/v${nextVerNum}_sanitized.jsonl`;
  const newJsonl = sanitizedRows.map((r) => JSON.stringify(r)).join('\n');
  const stored = writeStorageObject(newKey, newJsonl);
  const remainingFindings = scanRowsForPII(sanitizedRows);
  const tokenCount = estimateTokensFromRows(sanitizedRows);
  const now = new Date().toISOString();

  db.exec('BEGIN;');
  try {
    db.prepare(
      `INSERT INTO dataset_versions (
        id, dataset_id, version_num, storage_key, sha256, row_count, token_count,
        lineage_parent_version_id, created_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`
    ).run(
      `dsv-${crypto.randomUUID().slice(0, 10)}`,
      datasetId,
      nextVerNum,
      newKey,
      stored.sha256,
      sanitizedRows.length,
      tokenCount,
      String(latestVer.id),
      now
    );

    db.prepare(
      `INSERT INTO scan_reports (
        id, dataset_id, user_id, scan_type, findings_json, rules_applied_json, status, summary_json, created_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`
    ).run(
      `scan-${crypto.randomUUID().slice(0, 10)}`,
      datasetId,
      user.id,
      `sanitize_${mode}`,
      JSON.stringify(remainingFindings),
      JSON.stringify(['all_pii_rules']),
      remainingFindings.length === 0 ? 'clean' : 'warning',
      JSON.stringify({ redactedCount, quarantinedRowCount, remaining: remainingFindings.length }),
      now
    );

    db.prepare(
      `UPDATE datasets SET storage_key = ?, sha256 = ?, row_count = ?, token_count = ?,
       preview_rows_json = ?, sanitized = 1, status = 'prep', updated_at = ? WHERE id = ?`
    ).run(
      newKey,
      stored.sha256,
      sanitizedRows.length,
      tokenCount,
      JSON.stringify(sanitizedRows.slice(0, 12)),
      now,
      datasetId
    );
    db.exec('COMMIT;');
  } catch (err) {
    db.exec('ROLLBACK;');
    throw err;
  }

  recordPipelineEvent({
    datasetId,
    userId: user.id,
    stage: 'quarantine_masking',
    status: 'COMPLETED',
    message: `Sanitization (${mode}) produced v${nextVerNum}: ${redactedCount} redacted, ${quarantinedRowCount} dropped, ${remainingFindings.length} remaining.`,
    details: { mode, redactedCount, quarantinedRowCount, nextVerNum },
    createdAt: now,
  });

  writeAuditLog({
    userId: user.id,
    actorEmail: user.email,
    action: `dataset_sanitized_${mode}`,
    resourceType: 'dataset',
    resourceId: datasetId,
    outcome: 'success',
    details: { redactedCount, quarantinedRowCount, remainingFindings: remainingFindings.length },
    requestId,
  });

  return getDatasetById(datasetId, user)!;
}

export function releaseQuarantinedDataset(params: {
  datasetId: string;
  user: AuthUser;
  reason: string;
  requestId?: string;
}): DatasetRecord {
  const { datasetId, user, reason, requestId } = params;
  if (user.role !== 'admin' && user.role !== 'compliance_auditor') {
    throw new Error('FORBIDDEN_ROLE');
  }
  if (!reason || reason.trim().length < 5) {
    throw new Error('Compliance release reason (min 5 chars) is required.');
  }
  const ds = getDatasetById(datasetId, user);
  if (!ds) throw new Error('Dataset not found');

  const db = getDb();
  const now = new Date().toISOString();
  db.prepare(
    `UPDATE datasets SET status = 'prep', sanitized = 1, released_by = ?, released_reason = ?, updated_at = ? WHERE id = ?`
  ).run(user.email, reason.trim(), now, datasetId);

  recordPipelineEvent({
    datasetId,
    userId: user.id,
    stage: 'quarantine_masking',
    status: 'COMPLETED',
    message: `Compliance auditor (${user.email}) released quarantine: ${reason.trim()}`,
    createdAt: now,
  });

  writeAuditLog({
    userId: user.id,
    actorEmail: user.email,
    action: 'dataset_quarantine_released',
    resourceType: 'dataset',
    resourceId: datasetId,
    outcome: 'success',
    details: { reason: reason.trim() },
    requestId,
  });

  return getDatasetById(datasetId, user)!;
}

// Seeded deterministic PRNG for reproducible train/val/test splits
function mulberry32(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function prepareDataset(params: {
  datasetId: string;
  user: AuthUser;
  config: PrepConfig;
  requestId?: string;
}): { dataset: DatasetRecord; version: DatasetVersionRecord; jobId: string } {
  const { datasetId, user, config, requestId } = params;
  const ds = getDatasetById(datasetId, user);
  if (!ds) throw new Error('Dataset not found');
  if (!ds.sanitized && ds.piiFindings.some((f) => f.severity === 'high')) {
    throw new Error('Dataset has unresolved high-severity PII. Sanitize or compliance-release before preparation.');
  }

  const ratioSum = config.trainRatio + config.valRatio + config.testRatio;
  if (Math.abs(ratioSum - 1.0) > 0.02) {
    throw new Error('Train/Validation/Test ratios must sum to 1.0.');
  }

  const db = getDb();
  const latestVer = db
    .prepare('SELECT * FROM dataset_versions WHERE dataset_id = ? ORDER BY version_num DESC LIMIT 1')
    .get(datasetId) as Record<string, unknown>;
  if (!latestVer) throw new Error('Dataset version not found');

  const jobId = `prep-${crypto.randomUUID().slice(0, 10)}`;
  const now = new Date().toISOString();

  db.prepare(
    `INSERT INTO processing_jobs (id, dataset_id, user_id, status, config_json, created_at)
     VALUES (?, ?, ?, 'running', ?, ?)`
  ).run(jobId, datasetId, user.id, JSON.stringify(config), now);

  try {
    const rawContent = readStorageObject(String(latestVer.storage_key)).toString('utf-8');
    const parsed = parseJsonlRecords(rawContent);
    let rows = parsed.rows;

    // 1. Missing values strategy
    if (config.missingValueStrategy === 'drop') {
      rows = rows.filter((r) => Object.values(r).every((v) => v.trim() !== ''));
    } else if (config.missingValueStrategy === 'fill_empty') {
      rows = rows.map((r) => {
        const out: Record<string, string> = {};
        for (const [k, v] of Object.entries(r)) out[k] = v.trim() === '' ? 'N/A' : v;
        return out;
      });
    }

    // 2. Normalization
    rows = rows.map((r) => {
      const out: Record<string, string> = {};
      for (const [k, v] of Object.entries(r)) {
        let s = v;
        if (config.normalizeWhitespace) s = s.replace(/\s+/g, ' ').trim();
        if (config.lowercaseText) s = s.toLowerCase();
        out[k] = s;
      }
      return out;
    });

    // 3. Deduplication
    if (config.deduplicate) {
      const seen = new Set<string>();
      rows = rows.filter((r) => {
        const key = JSON.stringify(r);
        if (seen.has(key)) return false;
        seen.add(key);
        return true;
      });
    }

    if (rows.length < 3) {
      throw new Error('At least 3 valid rows are required after cleaning to produce train/val/test splits.');
    }

    // 4. Deterministic shuffle & split
    const rng = mulberry32(config.seed || 42);
    const shuffled = [...rows];
    for (let i = shuffled.length - 1; i > 0; i--) {
      const j = Math.floor(rng() * (i + 1));
      [shuffled[i], shuffled[j]] = [shuffled[j], shuffled[i]];
    }

    const trainCount = Math.max(1, Math.round(shuffled.length * config.trainRatio));
    const valCount = Math.max(1, Math.min(shuffled.length - trainCount - 1, Math.round(shuffled.length * config.valRatio)));
    const trainRows = shuffled.slice(0, trainCount);
    const valRows = shuffled.slice(trainCount, trainCount + valCount);
    const testRows = shuffled.slice(trainCount + valCount);

    // Format into standardized prompt/completion JSONL for training
    const cols = ds.columns;
    const promptCol = config.promptColumn || cols.find((c) => /prompt|question|instruction|input|vulnerable|risk|ticket/i.test(c)) || cols[0];
    const responseCol =
      config.responseColumn ||
      cols.find((c) => c !== promptCol && /response|answer|completion|resolution|patched|sentiment|notes|output/i.test(c)) ||
      cols[Math.min(1, cols.length - 1)];

    const toPairLines = (subset: Record<string, string>[]) =>
      subset
        .map((r) => {
          const prompt = r[promptCol] || Object.values(r)[0] || '';
          const completion = r[responseCol] || Object.values(r).slice(1).join(' | ') || prompt;
          return JSON.stringify({ prompt, completion, raw: r });
        })
        .join('\n');

    const nextVerNum = Number(latestVer.version_num) + 1;
    const basePrefix = `datasets/${ds.userId}/${datasetId}/v${nextVerNum}_prepared`;
    const mergedKey = `${basePrefix}/all.jsonl`;
    const trainKey = `${basePrefix}/train.jsonl`;
    const valKey = `${basePrefix}/val.jsonl`;
    const testKey = `${basePrefix}/test.jsonl`;

    const storedAll = writeStorageObject(mergedKey, rows.map((r) => JSON.stringify(r)).join('\n'));
    writeStorageObject(trainKey, toPairLines(trainRows));
    writeStorageObject(valKey, toPairLines(valRows));
    writeStorageObject(testKey, toPairLines(testRows.length > 0 ? testRows : valRows));

    const splitSummary = {
      trainCount: trainRows.length,
      valCount: valRows.length,
      testCount: testRows.length > 0 ? testRows.length : valRows.length,
      promptColumn: promptCol,
      responseColumn: responseCol,
    };

    const versionId = `dsv-${crypto.randomUUID().slice(0, 10)}`;
    const tokenCount = estimateTokensFromRows(rows);
    const doneAt = new Date().toISOString();

    db.exec('BEGIN;');
    try {
      db.prepare(
        `INSERT INTO dataset_versions (
          id, dataset_id, version_num, storage_key, sha256, row_count, token_count,
          prep_config_json, split_summary_json, train_key, val_key, test_key, lineage_parent_version_id, created_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
      ).run(
        versionId,
        datasetId,
        nextVerNum,
        mergedKey,
        storedAll.sha256,
        rows.length,
        tokenCount,
        JSON.stringify(config),
        JSON.stringify(splitSummary),
        trainKey,
        valKey,
        testKey,
        String(latestVer.id),
        doneAt
      );

      db.prepare(
        `UPDATE processing_jobs SET status = 'completed', metrics_json = ?, completed_at = ? WHERE id = ?`
      ).run(JSON.stringify(splitSummary), doneAt, jobId);

      db.prepare(
        `UPDATE datasets SET status = 'ready', row_count = ?, token_count = ?, preview_rows_json = ?,
         approved_for_training = 0, approved_by = NULL, approved_at = NULL, updated_at = ? WHERE id = ?`
      ).run(rows.length, tokenCount, JSON.stringify(rows.slice(0, 12)), doneAt, datasetId);

      db.exec('COMMIT;');
    } catch (err) {
      db.exec('ROLLBACK;');
      throw err;
    }

    recordPipelineEvent({
      datasetId,
      userId: user.id,
      stage: 'preprocessing',
      status: 'COMPLETED',
      message: `Prepared v${nextVerNum}: train=${splitSummary.trainCount}, val=${splitSummary.valCount}, test=${splitSummary.testCount} (seed=${config.seed}).`,
      details: splitSummary,
      createdAt: doneAt,
    });
    recordPipelineEvent({
      datasetId,
      userId: user.id,
      stage: 'dataset_approval',
      status: 'PENDING',
      message: `Prepared v${nextVerNum} is ready for explicit training approval (Stage 8).`,
      createdAt: doneAt,
    });

    writeAuditLog({
      userId: user.id,
      actorEmail: user.email,
      action: 'dataset_prepared',
      resourceType: 'dataset',
      resourceId: datasetId,
      outcome: 'success',
      details: splitSummary,
      requestId,
    });

    const updated = getDatasetById(datasetId, user)!;
    const version = updated.versions!.find((v) => v.id === versionId)!;
    return { dataset: updated, version, jobId };
  } catch (err: any) {
    const failAt = new Date().toISOString();
    db.prepare(`UPDATE processing_jobs SET status = 'failed', error_message = ?, completed_at = ? WHERE id = ?`).run(
      err?.message || 'Preparation failed',
      failAt,
      jobId
    );
    recordPipelineEvent({
      datasetId,
      userId: user.id,
      stage: 'preprocessing',
      status: 'FAILED',
      message: err?.message || 'Preparation failed',
      createdAt: failAt,
    });
    throw err;
  }
}

export function approveDatasetForTraining(params: {
  datasetId: string;
  user: AuthUser;
  approved: boolean;
  notes?: string;
  requestId?: string;
}): DatasetRecord {
  const { datasetId, user, approved, notes, requestId } = params;
  const ds = getDatasetById(datasetId, user);
  if (!ds) throw new Error('Dataset not found');

  const db = getDb();
  const now = new Date().toISOString();

  if (approved) {
    if (ds.format === 'parquet') {
      throw new Error('Parquet dataset rows cannot be trained directly in CPU mode; upload CSV or JSONL first.');
    }
    const hasHighPii = !ds.sanitized && ds.piiFindings.some((f) => f.severity === 'high');
    if (hasHighPii) {
      throw new Error('Cannot approve dataset with unresolved high-severity PII. Mask, quarantine, or release PII first.');
    }
    const prepVer = db
      .prepare(
        `SELECT id, version_num FROM dataset_versions WHERE dataset_id = ? AND train_key IS NOT NULL AND val_key IS NOT NULL
         ORDER BY version_num DESC LIMIT 1`
      )
      .get(datasetId) as { id: string; version_num: number } | undefined;
    if (!prepVer) {
      throw new Error('Cannot approve dataset before Stage 7 Data Preprocessing builds train/val/test splits.');
    }

    db.prepare(
      `UPDATE datasets SET approved_for_training = 1, approved_by = ?, approved_at = ?, approval_notes = ?, updated_at = ? WHERE id = ?`
    ).run(user.email, now, (notes || 'Reviewed and approved for training').trim().slice(0, 300), now, datasetId);

    recordPipelineEvent({
      datasetId,
      userId: user.id,
      stage: 'dataset_approval',
      status: 'COMPLETED',
      message: `Approved for training by ${user.email} on prepared v${prepVer.version_num}.`,
      details: { versionId: prepVer.id, notes: notes || null },
      createdAt: now,
    });
  } else {
    db.prepare(
      `UPDATE datasets SET approved_for_training = 0, approved_by = NULL, approved_at = NULL, approval_notes = ?, updated_at = ? WHERE id = ?`
    ).run((notes || 'Approval revoked').trim().slice(0, 300), now, datasetId);

    recordPipelineEvent({
      datasetId,
      userId: user.id,
      stage: 'dataset_approval',
      status: 'BLOCKED',
      message: `Training approval revoked by ${user.email}.`,
      createdAt: now,
    });
  }

  writeAuditLog({
    userId: user.id,
    actorEmail: user.email,
    action: approved ? 'dataset_approved_for_training' : 'dataset_approval_revoked',
    resourceType: 'dataset',
    resourceId: datasetId,
    outcome: 'success',
    details: { approved, notes: notes || null },
    requestId,
  });

  return getDatasetById(datasetId, user)!;
}

export function getDatasetPipelineStatus(
  datasetId: string,
  user: AuthUser
): { dataset: DatasetRecord; stages: PipelineStageRecord[]; events: PipelineEventRecord[] } {
  const ds = getDatasetById(datasetId, user);
  if (!ds) throw new Error('Dataset not found');

  const db = getDb();
  const events = listPipelineEvents(datasetId);
  const scanRow = db
    .prepare('SELECT created_at, status FROM scan_reports WHERE dataset_id = ? ORDER BY created_at DESC LIMIT 1')
    .get(datasetId) as { created_at: string; status: string } | undefined;
  const prepRow = db
    .prepare('SELECT * FROM processing_jobs WHERE dataset_id = ? ORDER BY created_at DESC LIMIT 1')
    .get(datasetId) as Record<string, unknown> | undefined;
  const trainJob = db
    .prepare('SELECT * FROM training_jobs WHERE dataset_id = ? ORDER BY started_at DESC LIMIT 1')
    .get(datasetId) as Record<string, unknown> | undefined;
  const evalRow = trainJob?.model_id
    ? (db
        .prepare('SELECT * FROM evaluation_runs WHERE model_id = ? ORDER BY created_at DESC LIMIT 1')
        .get(String(trainJob.model_id)) as Record<string, unknown> | undefined)
    : undefined;
  const modelRow = trainJob?.model_id
    ? (db.prepare('SELECT * FROM models WHERE id = ?').get(String(trainJob.model_id)) as Record<string, unknown> | undefined)
    : undefined;

  const eventsByStage = (key: string) =>
    events
      .filter((e) => e.stage === key)
      .slice(0, 5)
      .map((e) => `[${e.createdAt.slice(11, 19)}] [${e.status}] ${e.message}`);

  const hasHighPii = !ds.sanitized && ds.piiFindings.some((f) => f.severity === 'high');
  const prepCompleted = Boolean(ds.versions?.some((v) => Boolean(v.splitSummary)));
  const trainStatus = trainJob ? String(trainJob.status) : null;
  const trainLogs: string[] = trainJob ? JSON.parse(String(trainJob.logs_json || '[]')) : [];
  const totalSteps = trainJob ? Math.max(1, Number(trainJob.total_steps)) : 1;
  const step = trainJob ? Number(trainJob.step) : 0;
  const trainProgress = trainStatus === 'completed' ? 100 : Math.min(99, Math.round((step / totalSteps) * 100));

  const stages: PipelineStageRecord[] = [
    {
      stageNumber: 1,
      key: 'upload',
      label: '1. Dataset Upload',
      status: 'COMPLETED',
      progressPercent: 100,
      timestamp: ds.createdAt,
      summary: `${ds.name} (${(ds.sizeBytes / 1024).toFixed(1)} KB, sha256:${(ds.sha256 || '').slice(0, 10)})`,
      logs: eventsByStage('upload'),
      retryable: false,
      cancellable: false,
      uiStep: 'datasets',
    },
    {
      stageNumber: 2,
      key: 'file_validation',
      label: '2. File Validation',
      status: ds.format === 'parquet' || ds.status === 'failed' ? 'FAILED' : 'COMPLETED',
      progressPercent: ds.format === 'parquet' ? 0 : 100,
      timestamp: ds.updatedAt || ds.createdAt,
      summary:
        ds.format === 'parquet'
          ? ds.validationSummary?.parquetNote || 'Parquet container only (needs PyArrow)'
          : `${ds.validationSummary?.encoding || 'UTF-8'} · ${ds.rowCount} rows · ${ds.validationSummary?.malformedRows || 0} malformed`,
      logs: eventsByStage('file_validation'),
      errorMessage: ds.format === 'parquet' ? ds.validationSummary?.parquetNote : null,
      retryable: true,
      cancellable: false,
      uiStep: 'datasets',
    },
    {
      stageNumber: 3,
      key: 'schema_detection',
      label: '3. Schema Detection',
      status: ds.columns.length > 0 && ds.format !== 'parquet' ? 'COMPLETED' : 'FAILED',
      progressPercent: ds.columns.length > 0 ? 100 : 0,
      timestamp: ds.updatedAt || ds.createdAt,
      summary: `${ds.columns.length} column(s): ${ds.columns.slice(0, 5).join(', ')}`,
      logs: eventsByStage('schema_detection'),
      retryable: true,
      cancellable: false,
      uiStep: 'datasets',
    },
    {
      stageNumber: 4,
      key: 'pii_scanning',
      label: '4. PII Scanning',
      status: scanRow ? 'COMPLETED' : 'PENDING',
      progressPercent: scanRow ? 100 : 0,
      timestamp: scanRow?.created_at || null,
      summary: `${ds.piiFindings.length} finding(s) detected (${ds.piiFindings.filter((f) => f.severity === 'high').length} high)`,
      logs: eventsByStage('pii_scanning'),
      retryable: true,
      cancellable: false,
      uiStep: 'pii',
    },
    {
      stageNumber: 5,
      key: 'license_inspection',
      label: '5. License Inspection',
      status: ds.license.complianceStatus === 'restricted' ? 'ACTION_REQUIRED' : 'COMPLETED',
      progressPercent: 100,
      timestamp: ds.updatedAt || ds.createdAt,
      summary: `${ds.license.licenseType} (${ds.license.complianceStatus.toUpperCase()})`,
      logs: eventsByStage('license_inspection'),
      retryable: true,
      cancellable: false,
      uiStep: 'pii',
    },
    {
      stageNumber: 6,
      key: 'quarantine_masking',
      label: '6. Quarantine & Masking',
      status: hasHighPii ? 'BLOCKED' : 'COMPLETED',
      progressPercent: hasHighPii ? 0 : 100,
      timestamp: ds.updatedAt || ds.createdAt,
      summary: hasHighPii
        ? 'Quarantined: mask PII, drop flagged rows, or audit-release'
        : ds.releasedBy
        ? `Released by ${ds.releasedBy}`
        : ds.sanitized
        ? 'Redacted / verified clean'
        : 'Clean',
      logs: eventsByStage('quarantine_masking'),
      errorMessage: hasHighPii ? 'High-severity PII blocks preparation & training.' : null,
      retryable: false,
      cancellable: false,
      uiStep: 'pii',
    },
    {
      stageNumber: 7,
      key: 'preprocessing',
      label: '7. Data Preprocessing',
      status: prepCompleted
        ? 'COMPLETED'
        : prepRow?.status === 'failed'
        ? 'FAILED'
        : hasHighPii
        ? 'BLOCKED'
        : 'PENDING',
      progressPercent: prepCompleted ? 100 : 0,
      timestamp: prepRow?.completed_at ? String(prepRow.completed_at) : null,
      summary: prepCompleted
        ? `Built train/val/test JSONL splits (v${ds.versions?.find((v) => v.splitSummary)?.versionNum || '?'})`
        : 'Configure deduplication, normalization & deterministic splits',
      logs: eventsByStage('preprocessing'),
      errorMessage: prepRow?.error_message ? String(prepRow.error_message) : null,
      retryable: true,
      cancellable: false,
      uiStep: 'prep',
    },
    {
      stageNumber: 8,
      key: 'dataset_approval',
      label: '8. Dataset Approval Gate',
      status: ds.approvedForTraining
        ? 'COMPLETED'
        : prepCompleted && !hasHighPii
        ? 'ACTION_REQUIRED'
        : 'BLOCKED',
      progressPercent: ds.approvedForTraining ? 100 : 0,
      timestamp: ds.approvedAt || null,
      summary: ds.approvedForTraining
        ? `Approved by ${ds.approvedBy || 'user'}`
        : 'Upload & prep do not auto-approve; explicit sign-off required before training',
      logs: eventsByStage('dataset_approval'),
      retryable: false,
      cancellable: false,
      uiStep: 'prep',
    },
    {
      stageNumber: 9,
      key: 'model_selection',
      label: '9. Model Selection',
      status: trainJob ? 'COMPLETED' : ds.approvedForTraining ? 'PENDING' : 'BLOCKED',
      progressPercent: trainJob ? 100 : 0,
      timestamp: trainJob ? String(trainJob.started_at) : null,
      summary: trainJob ? `Base profile: ${trainJob.base_model}` : 'Select CPU LoRA or adapter target profile',
      logs: [],
      retryable: false,
      cancellable: false,
      uiStep: 'train',
    },
    {
      stageNumber: 10,
      key: 'training_config',
      label: '10. Training Configuration',
      status: trainJob ? 'COMPLETED' : ds.approvedForTraining ? 'PENDING' : 'BLOCKED',
      progressPercent: trainJob ? 100 : 0,
      timestamp: trainJob ? String(trainJob.started_at) : null,
      summary: trainJob
        ? (() => {
            const cfg = JSON.parse(String(trainJob.config_json || '{}'));
            return `rank=${cfg.rank}, alpha=${cfg.alpha}, epochs=${cfg.epochs}, lr=${cfg.learningRate}`;
          })()
        : 'Configure LoRA rank, alpha, epochs, batch size, learning rate',
      logs: [],
      retryable: false,
      cancellable: false,
      uiStep: 'train',
    },
    {
      stageNumber: 11,
      key: 'training_execution',
      label: '11. Training Execution',
      status:
        trainStatus === 'completed'
          ? 'COMPLETED'
          : trainStatus === 'failed'
          ? 'FAILED'
          : trainStatus === 'cancelled'
          ? 'CANCELLED'
          : trainStatus
          ? 'RUNNING'
          : ds.approvedForTraining
          ? 'PENDING'
          : 'BLOCKED',
      progressPercent: trainJob ? trainProgress : 0,
      timestamp: trainJob ? String(trainJob.completed_at || trainJob.heartbeat_at || trainJob.started_at) : null,
      summary: trainJob
        ? `${trainStatus?.toUpperCase()} · step ${step}/${totalSteps} · train_loss=${Number(trainJob.train_loss).toFixed(4)}`
        : 'Awaiting training launch',
      logs: trainLogs.slice(-8),
      errorMessage: trainJob?.error_message ? String(trainJob.error_message) : null,
      retryable: trainStatus === 'failed' || trainStatus === 'cancelled',
      cancellable: ['queued', 'validating', 'training', 'checkpointing', 'evaluating'].includes(trainStatus || ''),
      uiStep: 'train',
    },
    {
      stageNumber: 12,
      key: 'evaluation',
      label: '12. Evaluation',
      status:
        evalRow?.status === 'completed'
          ? 'COMPLETED'
          : trainStatus === 'completed'
          ? 'ACTION_REQUIRED'
          : 'PENDING',
      progressPercent: evalRow?.status === 'completed' ? 100 : trainStatus === 'completed' ? 50 : 0,
      timestamp: evalRow?.completed_at ? String(evalRow.completed_at) : null,
      summary: evalRow
        ? `Val evaluation ${evalRow.status} (${evalRow.id})`
        : trainJob?.val_loss != null
        ? `Epoch val_loss=${Number(trainJob.val_loss).toFixed(4)} (run Token-F1 eval in Registry)`
        : 'Pending validation split evaluation',
      logs: [],
      retryable: Boolean(modelRow),
      cancellable: false,
      uiStep: 'registry',
    },
    {
      stageNumber: 13,
      key: 'checkpoint_creation',
      label: '13. Checkpoint Creation',
      status: modelRow ? 'COMPLETED' : trainStatus === 'failed' ? 'FAILED' : 'PENDING',
      progressPercent: modelRow ? 100 : 0,
      timestamp: modelRow ? String(modelRow.created_at) : null,
      summary: modelRow
        ? `local://${modelRow.storage_key} (${String(modelRow.digest_sha256).slice(0, 18)}…)`
        : 'Writes adapter_weights.json + SHA-256 digest',
      logs: eventsByStage('checkpoint_creation'),
      retryable: false,
      cancellable: false,
      uiStep: 'registry',
    },
    {
      stageNumber: 14,
      key: 'model_registration',
      label: '14. Model Registration',
      status: modelRow ? 'COMPLETED' : 'PENDING',
      progressPercent: modelRow ? 100 : 0,
      timestamp: modelRow ? String(modelRow.created_at) : null,
      summary: modelRow ? `${modelRow.name} v${modelRow.version} (${modelRow.status})` : 'Pending checkpoint registration',
      logs: eventsByStage('model_registration'),
      retryable: false,
      cancellable: false,
      uiStep: 'registry',
    },
  ];

  return { dataset: ds, stages, events };
}

export function deleteDataset(datasetId: string, user: AuthUser, requestId?: string): void {
  const ds = getDatasetById(datasetId, user);
  if (!ds) throw new Error('Dataset not found');
  if (ds.userId !== user.id && user.role !== 'admin') {
    throw new Error('FORBIDDEN');
  }
  const db = getDb();
  db.prepare('DELETE FROM datasets WHERE id = ?').run(datasetId);
  deleteStoragePrefix(`datasets/${ds.userId}/${datasetId}`);
  writeAuditLog({
    userId: user.id,
    actorEmail: user.email,
    action: 'dataset_deleted',
    resourceType: 'dataset',
    resourceId: datasetId,
    outcome: 'success',
    requestId,
  });
}

// Built-in realistic compliance-test CSV/JSONL files that users can explicitly import into their real workspace
export function getBuiltInImportTemplates(): { id: string; name: string; format: 'csv' | 'jsonl'; description: string; content: string; declaredLicense?: string }[] {
  return [
    {
      id: 'tpl-support-pii',
      name: 'saas_support_tickets_with_pii.csv',
      format: 'csv',
      description: 'Support resolution tickets containing test PII (emails, API key, SSN) to verify real PII quarantine & redaction.',
      declaredLicense: 'Apache-2.0',
      content: [
        'ticket_id,user_prompt,agent_resolution,category,raw_contact_email',
        'TCK-101,"SSO SAML integration returns Invalid Assertion from Okta. Contact david.miller@acme-corp.com","Verify X.509 signing certificate fingerprint in Okta Admin matches config/saml.xml.",Authentication,david.miller@acme-corp.com',
        'TCK-102,"Webhook timeout firing invoice.paid to 192.168.1.45:8443","Add egress NAT allowlist rule and ensure endpoint replies HTTP 200 within 5s.",Billing,finance-ops@fintech.io',
        'TCK-103,"Rotate leaked API key sk-live-94a8bc9281ff0092ac91 for service user 4812","Create overlapping secondary key, update env vars, then revoke legacy sk-live key.",Security,secops@cloudscale.net',
        'TCK-104,"Update billing tax ID for SSN reference 451-22-9901","Collect signed W-9 verification form before modifying enterprise tax metadata.",Compliance,billing@enterpriseco.org',
        'TCK-105,"How to configure OIDC role mapping for ml_engineer group","Map id_token custom claim roles to SparkAI RBAC group ml_engineer.",Authentication,iam@acme-corp.com',
        'TCK-106,"Slow dataset upload throughput over multipart endpoint","Increase client chunk window to 4MB and verify TLS keepalive is active.",Ingestion,infra@cloudscale.net',
        'TCK-107,"How to enable automated PII masking before training","Run POST /api/datasets/:id/sanitize with mode=mask prior to preparation.",Compliance,privacy@fintech.io',
        'TCK-108,"Model verification SHA-256 mismatch error","Re-run training checkpoint export or restore weights from verified backup archive.",Registry,mlops@enterpriseco.org',
      ].join('\n'),
    },
    {
      id: 'tpl-finance-sec',
      name: 'quant_financial_risk_sec.csv',
      format: 'csv',
      description: 'Clean public-domain SEC 10-K filing risk snippets ready for direct data prep and CPU LoRA adapter training.',
      declaredLicense: 'Public Domain',
      content: [
        'ticker,filing_period,risk_item,sentiment_label,analyst_notes',
        'NVDA,Q3-2026,"Demand for accelerated compute clusters exceeds foundry packaging lead times.","Bullish Expansionary","Supply constraints sustained; pricing elasticity intact."',
        'AAPL,Q3-2026,"Tariff revisions may affect Southeast Asian assembly margins.","Moderate Headwind","Supply chain diversification to India mitigates direct exposure."',
        'MSFT,Q2-2026,"Hyperscaler capex in liquid cooling and energy PPAs rose 28% YoY.","Strategic Investment","Recurring cloud backlog offsets near-term depreciation."',
        'AMD,Q3-2026,"Data center GPU memory bandwidth allocations tightening across HBM3e.","Expansionary","Second-source memory qualification stabilizes Q4 deliveries."',
        'AMZN,Q3-2026,"Custom silicon Inferentia deployments reduced inference power per token.","Constructive","Margin expansion visible in managed AI inference workloads."',
        'GOOG,Q3-2026,"Grid interconnection queues delay regional data center commissioning.","Watchful","Co-located solar and battery storage agreements mitigate delays."',
        'TSM,Q3-2026,"Advanced node lithography utilization remains above 94% capacity.","Bullish","CoWoS packaging expansion remains on schedule for H2."',
        'AVGO,Q3-2026,"Custom AI ASIC tape-outs accelerated across three cloud customers.","Positive","Networking switch backlog supports multi-quarter visibility."',
      ].join('\n'),
    },
    {
      id: 'tpl-sec-patches',
      name: 'devops_security_patches.jsonl',
      format: 'jsonl',
      description: 'JSONL security patch dataset containing a GPL-3.0 identifier to verify license warning detection.',
      content: [
        JSON.stringify({ cve_id: 'CVE-2026-2819', vulnerable_code: 'memcpy(buf, user_input, len); // missing bounds check', patched_diff: 'size_t safe = strnlen(user_input, MAX_BOUND); calloc(safe + 1, 1);', severity: 'CRITICAL', upstream_license: 'GPL-3.0-only' }),
        JSON.stringify({ cve_id: 'CVE-2026-3104', vulnerable_code: 'if (auth.startsWith("Bearer")) allow();', patched_diff: 'verify_sha256_session_token(auth);', severity: 'HIGH', upstream_license: 'MIT' }),
        JSON.stringify({ cve_id: 'CVE-2026-3310', vulnerable_code: 'path.join(root, req.query.file)', patched_diff: 'if (!resolved.startsWith(root + path.sep)) throw Error("Traversal");', severity: 'HIGH', upstream_license: 'Apache-2.0' }),
        JSON.stringify({ cve_id: 'CVE-2026-3522', vulnerable_code: 'db.exec("SELECT * FROM users WHERE email=\'" + email + "\'")', patched_diff: 'db.prepare("SELECT * FROM users WHERE email = ?").get(email);', severity: 'CRITICAL', upstream_license: 'MIT' }),
        JSON.stringify({ cve_id: 'CVE-2026-3709', vulnerable_code: 'console.log(req.headers)', patched_diff: 'logger.info(redactSecrets(req.headers))', severity: 'MEDIUM', upstream_license: 'Apache-2.0' }),
        JSON.stringify({ cve_id: 'CVE-2026-3890', vulnerable_code: 'crypto.createHash("md5").update(pw)', patched_diff: 'crypto.scryptSync(pw, randomSalt, 64)', severity: 'HIGH', upstream_license: 'MIT' }),
      ].join('\n'),
    },
  ];
}
