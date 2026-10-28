export type Language = 'en' | 'he';

export type DatasetStatus = 'uploading' | 'validating' | 'prep' | 'training' | 'finished' | 'failed';

export interface PIIDetection {
  id: string;
  type: 'email' | 'ssn' | 'api_key' | 'phone' | 'ip_address' | 'credit_card';
  value: string;
  masked: string;
  rowIndex: number;
  column: string;
  severity: 'high' | 'medium' | 'low';
}

export interface LicenseDetection {
  detected: boolean;
  licenseType: string;
  isCopyleft: boolean;
  complianceStatus: 'compliant' | 'warning' | 'restricted';
  notes: string;
}

export interface DatasetRecord {
  id: string;
  name: string;
  description: string;
  format: 'csv' | 'parquet' | 'jsonl';
  rowCount: number;
  tokenCount: number;
  sizeBytes: number;
  location: string;
  status: DatasetStatus;
  createdAt: string;
  columns: string[];
  previewRows: Record<string, string>[];
  piiFindings: PIIDetection[];
  license: LicenseDetection;
  sanitized: boolean;
}

export interface LoraConfig {
  baseModel: 'llama-3-8b' | 'mistral-7b' | 'phi-3-mini' | 'gemma-2-9b';
  rank: number; // 4, 8, 16, 32, 64
  alpha: number; // 16, 32, 64
  learningRate: number; // 0.0002
  epochs: number; // 1-5
  batchSize: number; // 4, 8, 16
  quantization: '4-bit (QLoRA)' | '8-bit' | 'fp16';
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
  datasetId: string;
  datasetName: string;
  modelName: string;
  loraConfig: LoraConfig;
  status: 'queued' | 'validating' | 'training' | 'checkpointing' | 'evaluating' | 'ready' | 'failed';
  currentEpoch: number;
  totalEpochs: number;
  progressPercent: number;
  currentStep: number;
  totalSteps: number;
  currentLoss: number;
  lossHistory: TrainingLossPoint[];
  gpuTelemetry: {
    workerId: string;
    gpuModel: string;
    vramUsedGb: number;
    vramTotalGb: number;
    utilizationPercent: number;
    temperatureC: number;
    tflops: number;
  };
  logs: string[];
  checkpointS3?: string;
  digestSha256?: string;
  startedAt: string;
  completedAt?: string;
}

export interface ModelRecord {
  id: string;
  name: string;
  version: string;
  datasetId: string;
  datasetName: string;
  baseModel: string;
  checkpointS3: string;
  digestSha256: string;
  status: 'ready' | 'serving' | 'archived';
  evalScore: {
    mmluDelta: string;
    toxicityReduction: string;
    domainAccuracy: string;
    latencyMs: number;
  };
  createdAt: string;
  lastUsedAt: string;
}

export interface InferenceMessage {
  id: string;
  role: 'user' | 'assistant' | 'system';
  content: string;
  timestamp: string;
  tokens?: number;
  latencyMs?: number;
  modelUsed?: string;
}
