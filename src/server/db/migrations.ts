import { DatabaseSync } from 'node:sqlite';

export interface Migration {
  version: number;
  name: string;
  sql: string;
}

export const MIGRATIONS: Migration[] = [
  {
    version: 1,
    name: 'initial_core_schema',
    sql: `
      CREATE TABLE IF NOT EXISTS schema_migrations (
        version INTEGER PRIMARY KEY,
        name TEXT NOT NULL,
        applied_at TEXT NOT NULL
      );

      CREATE TABLE IF NOT EXISTS roles (
        name TEXT PRIMARY KEY,
        permissions_json TEXT NOT NULL,
        description TEXT NOT NULL
      );

      CREATE TABLE IF NOT EXISTS users (
        id TEXT PRIMARY KEY,
        email TEXT NOT NULL UNIQUE,
        name TEXT NOT NULL,
        password_hash TEXT NOT NULL,
        role TEXT NOT NULL CHECK (role IN ('admin','enterprise','ml_engineer','compliance_auditor','user')),
        plan TEXT NOT NULL DEFAULT 'trial' CHECK (plan IN ('trial','paid','enterprise')),
        organization TEXT NOT NULL DEFAULT 'Personal Workspace',
        license_key TEXT,
        license_mode TEXT,
        is_active INTEGER NOT NULL DEFAULT 1,
        created_at TEXT NOT NULL,
        updated_at TEXT NOT NULL
      );

      CREATE TABLE IF NOT EXISTS sessions (
        id TEXT PRIMARY KEY,
        user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
        token_hash TEXT NOT NULL UNIQUE,
        expires_at TEXT NOT NULL,
        revoked_at TEXT,
        created_at TEXT NOT NULL,
        last_seen_at TEXT NOT NULL,
        ip_address TEXT,
        user_agent TEXT
      );

      CREATE TABLE IF NOT EXISTS password_resets (
        id TEXT PRIMARY KEY,
        user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
        token_hash TEXT NOT NULL UNIQUE,
        expires_at TEXT NOT NULL,
        used_at TEXT,
        created_at TEXT NOT NULL
      );

      CREATE TABLE IF NOT EXISTS api_keys (
        id TEXT PRIMARY KEY,
        user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
        name TEXT NOT NULL,
        key_prefix TEXT NOT NULL,
        key_hash TEXT NOT NULL UNIQUE,
        created_at TEXT NOT NULL,
        last_used_at TEXT,
        revoked_at TEXT
      );

      CREATE TABLE IF NOT EXISTS datasets (
        id TEXT PRIMARY KEY,
        user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
        name TEXT NOT NULL,
        description TEXT NOT NULL DEFAULT '',
        format TEXT NOT NULL CHECK (format IN ('csv','parquet','jsonl')),
        storage_key TEXT NOT NULL,
        sha256 TEXT NOT NULL,
        size_bytes INTEGER NOT NULL,
        row_count INTEGER NOT NULL DEFAULT 0,
        token_count INTEGER NOT NULL DEFAULT 0,
        columns_json TEXT NOT NULL DEFAULT '[]',
        preview_rows_json TEXT NOT NULL DEFAULT '[]',
        validation_summary_json TEXT NOT NULL DEFAULT '{}',
        status TEXT NOT NULL CHECK (status IN ('uploading','validating','quarantined','prep','ready','training','finished','failed','cancelled')),
        sanitized INTEGER NOT NULL DEFAULT 0,
        license_type TEXT NOT NULL DEFAULT 'UNKNOWN',
        license_is_copyleft INTEGER NOT NULL DEFAULT 0,
        license_status TEXT NOT NULL DEFAULT 'unknown',
        license_notes TEXT NOT NULL DEFAULT '',
        released_by TEXT,
        released_reason TEXT,
        created_at TEXT NOT NULL,
        updated_at TEXT NOT NULL,
        heartbeat_at TEXT
      );

      CREATE TABLE IF NOT EXISTS dataset_versions (
        id TEXT PRIMARY KEY,
        dataset_id TEXT NOT NULL REFERENCES datasets(id) ON DELETE CASCADE,
        version_num INTEGER NOT NULL,
        storage_key TEXT NOT NULL,
        sha256 TEXT NOT NULL,
        row_count INTEGER NOT NULL,
        token_count INTEGER NOT NULL,
        prep_config_json TEXT,
        split_summary_json TEXT,
        train_key TEXT,
        val_key TEXT,
        test_key TEXT,
        lineage_parent_version_id TEXT,
        created_at TEXT NOT NULL
      );

      CREATE TABLE IF NOT EXISTS scan_reports (
        id TEXT PRIMARY KEY,
        dataset_id TEXT NOT NULL REFERENCES datasets(id) ON DELETE CASCADE,
        user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
        scan_type TEXT NOT NULL,
        findings_json TEXT NOT NULL,
        rules_applied_json TEXT NOT NULL,
        status TEXT NOT NULL,
        summary_json TEXT NOT NULL,
        created_at TEXT NOT NULL
      );

      CREATE TABLE IF NOT EXISTS processing_jobs (
        id TEXT PRIMARY KEY,
        dataset_id TEXT NOT NULL REFERENCES datasets(id) ON DELETE CASCADE,
        user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
        status TEXT NOT NULL CHECK (status IN ('pending','running','completed','failed')),
        config_json TEXT NOT NULL,
        metrics_json TEXT NOT NULL DEFAULT '{}',
        error_message TEXT,
        created_at TEXT NOT NULL,
        completed_at TEXT
      );

      CREATE TABLE IF NOT EXISTS training_jobs (
        id TEXT PRIMARY KEY,
        user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
        dataset_id TEXT NOT NULL REFERENCES datasets(id) ON DELETE CASCADE,
        dataset_version_id TEXT NOT NULL,
        model_name TEXT NOT NULL,
        base_model TEXT NOT NULL,
        config_json TEXT NOT NULL,
        status TEXT NOT NULL CHECK (status IN ('queued','validating','training','checkpointing','evaluating','completed','failed','cancelled')),
        current_epoch INTEGER NOT NULL DEFAULT 1,
        total_epochs INTEGER NOT NULL DEFAULT 3,
        step INTEGER NOT NULL DEFAULT 0,
        total_steps INTEGER NOT NULL DEFAULT 1,
        train_loss REAL NOT NULL DEFAULT 0,
        val_loss REAL,
        loss_history_json TEXT NOT NULL DEFAULT '[]',
        logs_json TEXT NOT NULL DEFAULT '[]',
        hardware_json TEXT NOT NULL DEFAULT '{}',
        error_code TEXT,
        error_message TEXT,
        model_id TEXT,
        started_at TEXT NOT NULL,
        heartbeat_at TEXT NOT NULL,
        completed_at TEXT,
        cancelled_at TEXT
      );

      CREATE TABLE IF NOT EXISTS models (
        id TEXT PRIMARY KEY,
        user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
        name TEXT NOT NULL,
        version TEXT NOT NULL,
        dataset_id TEXT NOT NULL,
        dataset_name TEXT NOT NULL,
        base_model TEXT NOT NULL,
        training_job_id TEXT,
        storage_key TEXT NOT NULL,
        digest_sha256 TEXT NOT NULL,
        status TEXT NOT NULL CHECK (status IN ('ready','serving','archived')),
        archived INTEGER NOT NULL DEFAULT 0,
        eval_summary_json TEXT NOT NULL DEFAULT '{}',
        created_at TEXT NOT NULL,
        last_used_at TEXT NOT NULL
      );

      CREATE TABLE IF NOT EXISTS model_versions (
        id TEXT PRIMARY KEY,
        model_id TEXT NOT NULL REFERENCES models(id) ON DELETE CASCADE,
        version TEXT NOT NULL,
        storage_key TEXT NOT NULL,
        digest_sha256 TEXT NOT NULL,
        config_json TEXT NOT NULL DEFAULT '{}',
        metrics_json TEXT NOT NULL DEFAULT '{}',
        created_at TEXT NOT NULL
      );

      CREATE TABLE IF NOT EXISTS evaluation_runs (
        id TEXT PRIMARY KEY,
        model_id TEXT NOT NULL REFERENCES models(id) ON DELETE CASCADE,
        user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
        dataset_version_id TEXT,
        status TEXT NOT NULL CHECK (status IN ('running','completed','failed')),
        metrics_json TEXT NOT NULL DEFAULT '{}',
        sample_outputs_json TEXT NOT NULL DEFAULT '[]',
        error_message TEXT,
        created_at TEXT NOT NULL,
        completed_at TEXT
      );

      CREATE TABLE IF NOT EXISTS deployments (
        id TEXT PRIMARY KEY,
        model_id TEXT NOT NULL REFERENCES models(id) ON DELETE CASCADE,
        user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
        version TEXT NOT NULL,
        status TEXT NOT NULL CHECK (status IN ('NOT_DEPLOYED','PREPARING','DEPLOYING','HEALTH_CHECK','ACTIVE','DEGRADED','STOPPED','FAILED')),
        endpoint_path TEXT NOT NULL,
        runtime_backend TEXT NOT NULL CHECK (runtime_backend IN ('local-lora','ollama','gemini')),
        config_json TEXT NOT NULL DEFAULT '{}',
        health_status TEXT NOT NULL DEFAULT 'UNKNOWN',
        last_health_check_at TEXT,
        error_message TEXT,
        created_at TEXT NOT NULL,
        updated_at TEXT NOT NULL
      );

      CREATE TABLE IF NOT EXISTS inference_requests (
        id TEXT PRIMARY KEY,
        model_id TEXT NOT NULL,
        deployment_id TEXT,
        user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
        provider TEXT NOT NULL,
        prompt_preview TEXT NOT NULL,
        response_preview TEXT NOT NULL,
        prompt_tokens INTEGER NOT NULL DEFAULT 0,
        completion_tokens INTEGER NOT NULL DEFAULT 0,
        latency_ms INTEGER NOT NULL DEFAULT 0,
        status TEXT NOT NULL,
        error_message TEXT,
        created_at TEXT NOT NULL
      );

      CREATE TABLE IF NOT EXISTS payments (
        id TEXT PRIMARY KEY,
        user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
        stripe_session_id TEXT UNIQUE,
        stripe_event_id TEXT UNIQUE,
        mode TEXT NOT NULL CHECK (mode IN ('STRIPE_LIVE','STRIPE_TEST','DEV_TEST')),
        plan_type TEXT NOT NULL,
        include_support INTEGER NOT NULL DEFAULT 0,
        coupon_code TEXT,
        amount_cents INTEGER NOT NULL,
        currency TEXT NOT NULL DEFAULT 'usd',
        status TEXT NOT NULL CHECK (status IN ('pending','paid','failed','refunded')),
        invoice_number TEXT NOT NULL UNIQUE,
        company_name TEXT,
        billing_address TEXT,
        tax_id TEXT,
        receipt_json TEXT NOT NULL DEFAULT '{}',
        created_at TEXT NOT NULL,
        updated_at TEXT NOT NULL
      );

      CREATE TABLE IF NOT EXISTS subscriptions (
        id TEXT PRIMARY KEY,
        user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
        stripe_subscription_id TEXT UNIQUE,
        plan_type TEXT NOT NULL,
        status TEXT NOT NULL CHECK (status IN ('active','cancelled','past_due')),
        current_period_end TEXT,
        created_at TEXT NOT NULL,
        updated_at TEXT NOT NULL
      );

      CREATE TABLE IF NOT EXISTS licenses (
        id TEXT PRIMARY KEY,
        user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
        payment_id TEXT REFERENCES payments(id),
        license_key TEXT NOT NULL UNIQUE,
        plan_type TEXT NOT NULL,
        mode TEXT NOT NULL CHECK (mode IN ('STRIPE_VERIFIED','DEV_TEST','ADMIN_GRANT')),
        status TEXT NOT NULL CHECK (status IN ('active','revoked','refunded')),
        issued_at TEXT NOT NULL,
        revoked_at TEXT
      );

      CREATE TABLE IF NOT EXISTS audit_logs (
        id TEXT PRIMARY KEY,
        user_id TEXT,
        actor_email TEXT,
        action TEXT NOT NULL,
        resource_type TEXT NOT NULL,
        resource_id TEXT,
        outcome TEXT NOT NULL,
        details_json TEXT NOT NULL DEFAULT '{}',
        ip_address TEXT,
        request_id TEXT,
        created_at TEXT NOT NULL
      );

      CREATE TABLE IF NOT EXISTS system_backups (
        id TEXT PRIMARY KEY,
        file_path TEXT NOT NULL,
        sha256 TEXT NOT NULL,
        size_bytes INTEGER NOT NULL,
        created_by TEXT NOT NULL,
        created_at TEXT NOT NULL
      );

      CREATE INDEX IF NOT EXISTS idx_sessions_user ON sessions(user_id);
      CREATE INDEX IF NOT EXISTS idx_datasets_user ON datasets(user_id);
      CREATE INDEX IF NOT EXISTS idx_training_jobs_user ON training_jobs(user_id);
      CREATE INDEX IF NOT EXISTS idx_models_user ON models(user_id);
      CREATE INDEX IF NOT EXISTS idx_deployments_model ON deployments(model_id);
      CREATE INDEX IF NOT EXISTS idx_audit_created ON audit_logs(created_at DESC);
    `,
  },
  {
    version: 2,
    name: 'add_pipeline_events_and_dataset_approval',
    sql: `
      ALTER TABLE datasets ADD COLUMN approved_for_training INTEGER NOT NULL DEFAULT 0;
      ALTER TABLE datasets ADD COLUMN approved_by TEXT;
      ALTER TABLE datasets ADD COLUMN approved_at TEXT;
      ALTER TABLE datasets ADD COLUMN approval_notes TEXT;

      ALTER TABLE model_versions ADD COLUMN is_active_version INTEGER NOT NULL DEFAULT 1;
      ALTER TABLE model_versions ADD COLUMN parent_version_id TEXT;

      CREATE TABLE IF NOT EXISTS pipeline_events (
        id TEXT PRIMARY KEY,
        dataset_id TEXT NOT NULL REFERENCES datasets(id) ON DELETE CASCADE,
        user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
        stage TEXT NOT NULL,
        status TEXT NOT NULL CHECK (status IN ('PENDING','RUNNING','COMPLETED','BLOCKED','FAILED','CANCELLED','SKIPPED')),
        message TEXT NOT NULL,
        details_json TEXT NOT NULL DEFAULT '{}',
        created_at TEXT NOT NULL
      );

      CREATE INDEX IF NOT EXISTS idx_pipeline_events_ds ON pipeline_events(dataset_id, created_at DESC);
    `,
  },
];

export function applyMigrations(db: DatabaseSync): number[] {
  db.exec(`
    CREATE TABLE IF NOT EXISTS schema_migrations (
      version INTEGER PRIMARY KEY,
      name TEXT NOT NULL,
      applied_at TEXT NOT NULL
    );
  `);

  const appliedRows = db.prepare('SELECT version FROM schema_migrations').all() as { version: number }[];
  const applied = new Set(appliedRows.map((r) => r.version));
  const newlyApplied: number[] = [];

  for (const mig of MIGRATIONS) {
    if (applied.has(mig.version)) continue;
    db.exec('BEGIN;');
    try {
      db.exec(mig.sql);
      db.prepare('INSERT INTO schema_migrations (version, name, applied_at) VALUES (?, ?, ?)').run(
        mig.version,
        mig.name,
        new Date().toISOString()
      );
      db.exec('COMMIT;');
      newlyApplied.push(mig.version);
    } catch (err) {
      db.exec('ROLLBACK;');
      throw err;
    }
  }

  // Seed static roles catalog idempotently
  const seedRoles = [
    { name: 'admin', permissions: ['*'], description: 'Full platform, user, backup, and cluster administration' },
    { name: 'enterprise', permissions: ['datasets:*', 'train:*', 'models:*', 'deploy:*', 'billing:*'], description: 'Multi-model enterprise subscriber' },
    { name: 'ml_engineer', permissions: ['datasets:*', 'train:*', 'models:*', 'deploy:*'], description: 'Dataset prep, LoRA training, evaluation, and deployment' },
    { name: 'compliance_auditor', permissions: ['datasets:read', 'pii:release', 'audit:read'], description: 'PII redaction, license compliance, and audit inspection' },
    { name: 'user', permissions: ['datasets:own', 'train:own', 'models:own', 'deploy:own', 'billing:own'], description: 'Standard authenticated tenant workspace user' },
  ];
  const insertRole = db.prepare(
    'INSERT OR IGNORE INTO roles (name, permissions_json, description) VALUES (?, ?, ?)'
  );
  for (const r of seedRoles) {
    insertRole.run(r.name, JSON.stringify(r.permissions), r.description);
  }

  return newlyApplied;
}

export const CURRENT_SCHEMA_VERSION = MIGRATIONS[MIGRATIONS.length - 1]?.version ?? 1;
