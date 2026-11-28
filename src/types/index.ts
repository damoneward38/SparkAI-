export type Language = 'en' | 'he';

export type UserRole = 'admin' | 'enterprise' | 'ml_engineer' | 'compliance_auditor' | 'user';
export type PlanTier = 'trial' | 'paid' | 'enterprise';

export interface AuthUser {
  id: string;
  name: string;
  email: string;
  role: UserRole;
  plan: PlanTier;
  organization: string;
  licenseKey?: string | null;
  licenseMode?: 'STRIPE_VERIFIED' | 'DEV_TEST' | null;
  createdAt: string;
}

export interface ApiKeyRecord {
  id: string;
  name: string;
  keyPrefix: string;
  createdAt: string;
  lastUsedAt: string | null;
  revokedAt: string | null;
}

export type DatasetStatus =
  | 'uploading'
  | 'validating'
  | 'quarantined'
  | 'prep'
  | 'ready'
  | 'training'
  | 'finished'
  | 'failed'
  | 'cancelled';

export interface PIIDetection {
  id: string;
  type: 'email' | 'ssn' | 'api_key' | 'phone' | 'ip_address' | 'credit_card' | 'private_key' | 'password';
  valuePreview: string;
  masked: string;
  rowIndex: number;
  column: string;
  severity: 'high' | 'medium' | 'low';
  confidence: number;
}

export interface LicenseDetection {
  detected: boolean;
  licenseType: string;
  isCopyleft: boolean;
  complianceStatus: 'compliant' | 'warning' | 'unknown' | 'restricted';
  notes: string;
}

export interface DatasetValidationSummary {
  encoding: string;
  totalRows: number;
  malformedRows: number;
  duplicateRows: number;
  emptyCells: number;
  columns: { name: string; nonNullCount: number; uniqueCount: number; avgLength: number }[];
  parquetNote?: string;
}

export interface DatasetVersionRecord {
  id: string;
  datasetId: string;
  versionNum: number;
  sha256: string;
  rowCount: number;
  tokenCount: number;
  prepConfig?: PrepConfig | null;
  splitSummary?: { trainCount: number; valCount: number; testCount: number } | null;
  lineageParentVersionId?: string | null;
  createdAt: string;
}

export interface PipelineEventRecord {
  id: string;
  datasetId: string;
  userId: string;
  stage: string;
  status: 'PENDING' | 'RUNNING' | 'COMPLETED' | 'BLOCKED' | 'FAILED' | 'CANCELLED' | 'SKIPPED';
  message: string;
  details?: Record<string, unknown>;
  createdAt: string;
}

export interface PipelineStageRecord {
  stageNumber: number;
  key:
    | 'upload'
    | 'file_validation'
    | 'schema_detection'
    | 'pii_scanning'
    | 'license_inspection'
    | 'quarantine_masking'
    | 'preprocessing'
    | 'dataset_approval'
    | 'model_selection'
    | 'training_config'
    | 'training_execution'
    | 'evaluation'
    | 'checkpoint_creation'
    | 'model_registration';
  label: string;
  status: 'COMPLETED' | 'RUNNING' | 'PENDING' | 'BLOCKED' | 'FAILED' | 'CANCELLED' | 'ACTION_REQUIRED';
  progressPercent: number;
  timestamp: string | null;
  summary: string;
  logs: string[];
  errorMessage?: string | null;
  retryable: boolean;
  cancellable: boolean;
  uiStep: 'datasets' | 'pii' | 'prep' | 'train' | 'registry';
}

export interface DatasetRecord {
  id: string;
  userId?: string;
  name: string;
  description: string;
  format: 'csv' | 'parquet' | 'jsonl';
  rowCount: number;
  tokenCount: number;
  sizeBytes: number;
  sha256?: string;
  location: string;
  status: DatasetStatus;
  createdAt: string;
  updatedAt?: string;
  columns: string[];
  previewRows: Record<string, string>[];
  piiFindings: PIIDetection[];
  license: LicenseDetection;
  validationSummary?: DatasetValidationSummary;
  sanitized: boolean;
  approvedForTraining: boolean;
  approvedBy?: string | null;
  approvedAt?: string | null;
  approvalNotes?: string | null;
  releasedBy?: string | null;
  releasedReason?: string | null;
  versions?: DatasetVersionRecord[];
  pipelineStages?: PipelineStageRecord[];
  isDemoSample?: boolean;
}

export interface PrepConfig {
  deduplicate: boolean;
  normalizeWhitespace: boolean;
  lowercaseText: boolean;
  missingValueStrategy: 'drop' | 'fill_empty' | 'keep';
  trainRatio: number;
  valRatio: number;
  testRatio: number;
  seed: number;
  promptColumn?: string;
  responseColumn?: string;
}

export interface LoraConfig {
  baseModel: 'llama-3-8b' | 'mistral-7b' | 'phi-3-mini' | 'gemma-2-9b' | 'spark-cpu-lora-1m';
  rank: number;
  alpha: number;
  learningRate: number;
  epochs: number;
  batchSize: number;
  quantization: '4-bit (QLoRA)' | '8-bit' | 'fp16' | 'fp32-cpu';
  targetModules: string[];
}

export interface TrainingLossPoint {
  step: number;
  epoch: number;
  loss: number;
  evalLoss?: number;
  learningRate: number;
  tokensPerSec: number;
}

export interface TrainingJob {
  id: string;
  userId?: string;
  datasetId: string;
  datasetVersionId?: string;
  datasetName: string;
  modelName: string;
  baseModel?: string;
  loraConfig: LoraConfig;
  status: 'queued' | 'validating' | 'training' | 'checkpointing' | 'evaluating' | 'ready' | 'completed' | 'failed' | 'cancelled';
  currentEpoch: number;
  totalEpochs: number;
  progressPercent: number;
  currentStep: number;
  totalSteps: number;
  currentLoss: number;
  valLoss?: number | null;
  lossHistory: TrainingLossPoint[];
  hardwareTelemetry: {
    workerId: string;
    accelerator: string;
    cpuCores: number;
    processRssMb: number;
    tokensPerSec: number;
    gpuAvailable: boolean;
    externalGpuWorkerStatus: string;
  };
  logs: string[];
  checkpointPath?: string;
  digestSha256?: string;
  modelId?: string;
  errorCode?: string | null;
  errorMessage?: string | null;
  startedAt: string;
  heartbeatAt?: string;
  completedAt?: string;
}

export interface ModelEvalScore {
  valLoss: number | null;
  perplexity: number | null;
  tokenOverlapF1: number | null;
  safetyLeakCount: number | null;
  latencyMs: number | null;
  mmluDelta: string;
  toxicityCheck: string;
  domainAccuracy: string;
  evaluatedAt?: string;
}

export interface ModelVersionRecord {
  id: string;
  modelId: string;
  version: string;
  checkpointPath: string;
  digestSha256: string;
  isActiveVersion: boolean;
  config: Partial<LoraConfig> & Record<string, unknown>;
  metrics: Record<string, unknown>;
  createdAt: string;
}

export interface ModelRecord {
  id: string;
  userId?: string;
  name: string;
  version: string;
  datasetId: string;
  datasetName: string;
  datasetSha256?: string | null;
  baseModel: string;
  trainingJobId?: string;
  loraConfig?: LoraConfig | null;
  checkpointPath: string;
  digestSha256: string;
  status: 'ready' | 'serving' | 'archived';
  archived?: boolean;
  evalScore: ModelEvalScore;
  versions?: ModelVersionRecord[];
  createdAt: string;
  lastUsedAt: string;
  isDemoSample?: boolean;
}

export interface DeploymentRecord {
  id: string;
  modelId: string;
  modelName?: string;
  userId: string;
  version: string;
  status: 'NOT_DEPLOYED' | 'PREPARING' | 'DEPLOYING' | 'HEALTH_CHECK' | 'ACTIVE' | 'DEGRADED' | 'STOPPED' | 'FAILED';
  endpointPath: string;
  runtimeBackend: 'local-lora' | 'ollama' | 'gemini';
  healthStatus: 'HEALTHY' | 'UNHEALTHY' | 'UNKNOWN';
  lastHealthCheckAt?: string | null;
  errorMessage?: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface InferenceMessage {
  id: string;
  role: 'user' | 'assistant' | 'system';
  content: string;
  timestamp: string;
  tokens?: number;
  latencyMs?: number;
  modelUsed?: string;
  provider?: string;
  error?: string;
}

export interface InferenceProviderStatus {
  localLora: {
    status: 'HEALTHY';
    details: string;
  };
  ollama: {
    configured: boolean;
    reachable: boolean;
    status: 'HEALTHY' | 'NOT CONFIGURED' | 'UNREACHABLE';
    baseUrl: string | null;
    models: { name: string; sizeBytes?: number; modifiedAt?: string }[];
    error?: string;
  };
  gemini: {
    configured: boolean;
    status: 'CONFIGURED_OPT_IN' | 'NOT CONFIGURED';
    requiresExplicitConsent: true;
  };
}

export interface SystemServiceStatus {
  name: string;
  status: 'HEALTHY' | 'DEGRADED' | 'NOT CONFIGURED' | 'NOT AVAILABLE' | 'UNREACHABLE';
  details: string;
}

export interface DiagnosticTestItem {
  id: string;
  category: 'SYSTEM' | 'PIPELINES' | 'SECURITY';
  name: string;
  endpoint: string;
  status: 'PASS' | 'FAIL' | 'NOT_CONFIGURED' | 'INFO';
  durationMs: number;
  timestamp: string;
  details: string;
  logs: string[];
}

export interface DiagnosticReport {
  timestamp: string;
  summary: {
    total: number;
    passed: number;
    failed: number;
    notConfigured: number;
    info: number;
  };
  systemServices: SystemServiceStatus[];
  tests: DiagnosticTestItem[];
}

export interface ArchitectureNodeRecord {
  id: string;
  name: string;
  layer: 'frontend' | 'gateway' | 'data' | 'ml' | 'serving' | 'ops';
  status: 'HEALTHY' | 'DEGRADED' | 'NOT CONFIGURED' | 'NOT AVAILABLE' | 'UNREACHABLE';
  purpose: string;
  dependencies: string[];
  configSummary: Record<string, string | number | boolean | null>;
  diagnosticCategory?: 'SYSTEM' | 'PIPELINES' | 'SECURITY';
  codeHint?: string;
}

export interface ArchitectureEdgeRecord {
  from: string;
  to: string;
  label: string;
}

export interface ArchitectureTopology {
  generatedAt: string;
  runtimeMode: string;
  nodes: ArchitectureNodeRecord[];
  edges: ArchitectureEdgeRecord[];
}

export interface StudioPreferences {
  theme: 'amber' | 'cyan' | 'solar';
  wireframe: boolean;
  autoRotate: boolean;
  controlsOpen: boolean;
}

