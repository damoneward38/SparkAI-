import React, { useState, useEffect, useRef } from 'react';
import { DatasetRecord, LoraConfig, TrainingJob, Language, ModelRecord } from '../types';
import { Cpu, Play, Square, CheckCircle2, Terminal, HardDrive, Zap, TrendingDown, ArrowRight } from 'lucide-react';

interface TrainingStudioProps {
  dataset: DatasetRecord;
  onTrainingComplete: (newModel: ModelRecord) => void;
  onOpenPlayground: (modelId: string) => void;
  lang: Language;
}

export const TrainingStudio: React.FC<TrainingStudioProps> = ({
  dataset,
  onTrainingComplete,
  onOpenPlayground,
  lang,
}) => {
  const isHe = lang === 'he';

  // LoRA Hyperparameter state
  const [baseModel, setBaseModel] = useState<LoraConfig['baseModel']>('llama-3-8b');
  const [rank, setRank] = useState<number>(16);
  const [alpha, setAlpha] = useState<number>(32);
  const [learningRate, setLearningRate] = useState<number>(0.0002);
  const [epochs, setEpochs] = useState<number>(3);
  const [batchSize, setBatchSize] = useState<number>(8);
  const [quantization, setQuantization] = useState<LoraConfig['quantization']>('4-bit (QLoRA)');

  // Job Execution State
  const [isTraining, setIsTraining] = useState<boolean>(false);
  const [isFinished, setIsFinished] = useState<boolean>(false);
  const [currentStep, setCurrentStep] = useState<number>(0);
  const [totalSteps] = useState<number>(900);
  const [currentEpoch, setCurrentEpoch] = useState<number>(1);
  const [lossData, setLossData] = useState<{ step: number; loss: number }[]>([]);
  const [logs, setLogs] = useState<string[]>([]);
  const [completedModelRecord, setCompletedModelRecord] = useState<ModelRecord | null>(null);

  const logsEndRef = useRef<HTMLDivElement>(null);

  // Auto-scroll terminal logs
  useEffect(() => {
    logsEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [logs]);

  // Training simulation loop
  useEffect(() => {
    let interval: NodeJS.Timeout;

    if (isTraining && currentStep < totalSteps) {
      interval = setInterval(() => {
        setCurrentStep((prev) => {
          const next = prev + 15;
          const progressRatio = next / totalSteps;
          const currentEp = Math.min(epochs, Math.floor(progressRatio * epochs) + 1);
          setCurrentEpoch(currentEp);

          // Synthetic exponential decay loss with realistic stochastic flutter
          const baseDecay = 2.45 * Math.exp(-progressRatio * 2.3);
          const noise = (Math.random() - 0.5) * 0.08;
          const currentLossVal = Math.max(0.28, +(baseDecay + 0.35 + noise).toFixed(4));

          setLossData((prevLoss) => [...prevLoss, { step: next, loss: currentLossVal }]);

          // Append contextual logs at milestones
          if (next === 15) {
            setLogs((l) => [
              ...l,
              `[${new Date().toISOString().slice(11, 19)}] [SPARK-INFRA] Worker ecs-gpu-node-09 claimed job. Mount: ${dataset.location}`,
              `[${new Date().toISOString().slice(11, 19)}] [PEFT] Attached LoRA adapter (r=${rank}, alpha=${alpha}) to ${baseModel.toUpperCase()}`,
            ]);
          } else if (next % 150 === 0) {
            setLogs((l) => [
              ...l,
              `[${new Date().toISOString().slice(11, 19)}] [EPOCH ${currentEp}/${epochs}] Step ${next}/${totalSteps} | Loss: ${currentLossVal} | Throughput: 1,480 tok/s | VRAM: 38.4 GB`,
            ]);
          }

          if (next >= totalSteps) {
            setIsTraining(false);
            setIsFinished(true);

            const modelId = `mdl-${baseModel.replace(/[^a-zA-Z0-9]/g, '')}-${Date.now().toString().slice(-4)}`;
            const modelName = `spark-${baseModel}-${dataset.name.replace(/\.[^/.]+$/, '').slice(0, 12)}-v1`;

            const finishedRecord: ModelRecord = {
              id: modelId,
              name: modelName,
              version: '1.0.0',
              datasetId: dataset.id,
              datasetName: dataset.name,
              baseModel:
                baseModel === 'llama-3-8b'
                  ? 'Meta-Llama-3-8B-Instruct'
                  : baseModel === 'mistral-7b'
                  ? 'Mistral-7B-Instruct-v0.3'
                  : baseModel === 'phi-3-mini'
                  ? 'Microsoft-Phi-3-Mini-4k'
                  : 'Google-Gemma-2-9B',
              checkpointS3: `s3://sparkai-checkpoints/${modelName}/adapter_model.safetensors`,
              digestSha256: `sha256:${Math.random().toString(36).substring(2, 15)}${Math.random().toString(36).substring(2, 15)}`,
              status: 'ready',
              evalScore: {
                mmluDelta: '+8.9% Knowledge Elev',
                toxicityReduction: '-96.4% Shield Pass',
                domainAccuracy: '96.8% In-Domain Acc',
                latencyMs: 135,
              },
              createdAt: new Date().toISOString().replace('T', ' ').slice(0, 19),
              lastUsedAt: new Date().toISOString().replace('T', ' ').slice(0, 19),
            };

            setCompletedModelRecord(finishedRecord);
            onTrainingComplete(finishedRecord);

            setLogs((l) => [
              ...l,
              `[${new Date().toISOString().slice(11, 19)}] [CHECKPOINT] Checkpoint serialized -> ${finishedRecord.checkpointS3}`,
              `[${new Date().toISOString().slice(11, 19)}] [EVAL] Automated safety tests passed: 96.8% accuracy, 0 toxic regressions.`,
              `[${new Date().toISOString().slice(11, 19)}] [REGISTRY] Registered new immutable model weights: ${modelName}`,
            ]);
          }

          return next;
        });
      }, 180);
    }

    return () => clearInterval(interval);
  }, [isTraining, currentStep, totalSteps, epochs, baseModel, dataset, rank, alpha, onTrainingComplete]);

  const handleStartTraining = () => {
    setIsTraining(true);
    setIsFinished(false);
    setCurrentStep(0);
    setLossData([]);
    setLogs([
      `[${new Date().toISOString().slice(11, 19)}] [SPARK-BOOT] Initializing Fine-Tuning as a Service (FTaaS)...`,
      `[${new Date().toISOString().slice(11, 19)}] [VALIDATION] PII scan verified: ${dataset.sanitized ? 'Sanitized' : 'Direct Pass'}`,
      `[${new Date().toISOString().slice(11, 19)}] [GPU] Requesting 1x NVIDIA A100-SXM4-80GB on AWS ECS Cluster...`,
    ]);
  };

  const handleStopTraining = () => {
    setIsTraining(false);
    setLogs((l) => [...l, `[${new Date().toISOString().slice(11, 19)}] [ABORT] Worker halted by user.`]);
  };

  // SVG Chart Dimensions
  const chartW = 560;
  const chartH = 160;
  const maxLoss = 3.0;
  const minLoss = 0.0;

  const getPointsString = () => {
    if (lossData.length === 0) return '';
    return lossData
      .map((pt, i) => {
        const x = (pt.step / totalSteps) * chartW;
        const y = chartH - ((pt.loss - minLoss) / (maxLoss - minLoss)) * chartH;
        return `${x},${y}`;
      })
      .join(' ');
  };

  return (
    <div className="space-y-6">
      {/* Top Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-neutral-800 pb-5">
        <div>
          <div className="flex items-center gap-2 text-xs font-mono text-neutral-400">
            <span>{dataset.name}</span>
            <span aria-hidden="true">·</span>
            <span className="text-amber-400">{(dataset.tokenCount / 1000000).toFixed(2)}M Tokens</span>
          </div>
          <h2 className="text-xl font-bold text-white tracking-tight mt-1">
            {isHe ? 'סטודיו כוונון עדין LoRA / PEFT' : 'Fine-Tuning as a Service (FTaaS) Studio'}
          </h2>
          <p className="text-sm text-neutral-400 mt-1">
            {isHe
              ? 'אימון מתאמי LoRA קלי-משקל על גבי כרטיסי GPU ייעודיים. חסכון של פי 10 בעלויות עם טלמטריה מלאה.'
              : 'Configure parameter-efficient LoRA weights. Stream live loss curves, GPU memory, and checkpoint generation.'}
          </p>
        </div>

        {/* Training Action Button */}
        <div>
          {!isTraining ? (
            <button
              onClick={handleStartTraining}
              disabled={isTraining}
              className="inline-flex items-center gap-2 px-5 py-2.5 text-xs font-semibold text-neutral-950 bg-amber-400 hover:bg-amber-300 rounded-lg shadow-md shadow-amber-500/10 transition-all cursor-pointer whitespace-nowrap active:scale-95"
            >
              <Play className="w-4 h-4 fill-current" />
              <span>{isFinished ? (isHe ? 'אימון מחדש' : 'Retrain Model') : (isHe ? 'הפעל אימון LoRA' : 'Launch LoRA Training Job')}</span>
            </button>
          ) : (
            <button
              onClick={handleStopTraining}
              className="inline-flex items-center gap-2 px-5 py-2.5 text-xs font-semibold text-rose-300 bg-rose-950/80 hover:bg-rose-900 border border-rose-700 rounded-lg transition-colors cursor-pointer whitespace-nowrap"
            >
              <Square className="w-4 h-4 fill-current" />
              <span>{isHe ? 'עצור אימון' : 'Halt Worker'}</span>
            </button>
          )}
        </div>
      </div>

      {/* Main Grid: Left = LoRA Config Form, Right = Live Telemetry & Graph */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        {/* Left Column: Hyperparameters */}
        <div className="lg:col-span-5 bg-neutral-900 border border-neutral-800 rounded-xl p-5 space-y-4">
          <div className="flex items-center justify-between border-b border-neutral-800 pb-3">
            <h3 className="text-sm font-bold text-white font-mono flex items-center gap-2">
              <Cpu className="w-4 h-4 text-amber-400" />
              <span>{isHe ? 'הגדרות מתאם LoRA' : 'LoRA Hyperparameters'}</span>
            </h3>
            <span className="text-xs text-neutral-500 font-mono">PEFT v0.12</span>
          </div>

          {/* Foundation Model Choice */}
          <div>
            <label className="block text-xs font-mono text-neutral-400 mb-1">
              {isHe ? 'מודל בסיס (Foundation Base)' : 'Base Foundation Model'}
            </label>
            <select
              value={baseModel}
              onChange={(e) => setBaseModel(e.target.value as LoraConfig['baseModel'])}
              disabled={isTraining}
              className="w-full px-3 py-2 text-xs font-mono bg-neutral-950 border border-neutral-700 rounded-lg text-white focus:outline-none focus:border-amber-400"
            >
              <option value="llama-3-8b">Meta-Llama-3-8B-Instruct (8.0B)</option>
              <option value="mistral-7b">Mistral-7B-Instruct-v0.3 (7.2B)</option>
              <option value="phi-3-mini">Microsoft-Phi-3-Mini-4k (3.8B)</option>
              <option value="gemma-2-9b">Google-Gemma-2-9B-It (9.2B)</option>
            </select>
          </div>

          {/* LoRA Rank r & Alpha */}
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-mono text-neutral-400 mb-1">
                {isHe ? 'LoRA Rank (r)' : 'LoRA Rank (r)'}
              </label>
              <select
                value={rank}
                onChange={(e) => setRank(Number(e.target.value))}
                disabled={isTraining}
                className="w-full px-3 py-2 text-xs font-mono bg-neutral-950 border border-neutral-700 rounded-lg text-white focus:outline-none focus:border-amber-400"
              >
                <option value={4}>r = 4 (Minimal)</option>
                <option value={8}>r = 8 (Fast)</option>
                <option value={16}>r = 16 (Balanced)</option>
                <option value={32}>r = 32 (Deep)</option>
                <option value={64}>r = 64 (Dense)</option>
              </select>
            </div>
            <div>
              <label className="block text-xs font-mono text-neutral-400 mb-1">
                {isHe ? 'LoRA Alpha (α)' : 'LoRA Alpha (α)'}
              </label>
              <select
                value={alpha}
                onChange={(e) => setAlpha(Number(e.target.value))}
                disabled={isTraining}
                className="w-full px-3 py-2 text-xs font-mono bg-neutral-950 border border-neutral-700 rounded-lg text-white focus:outline-none focus:border-amber-400"
              >
                <option value={16}>α = 16</option>
                <option value={32}>α = 32 (Standard 2x)</option>
                <option value={64}>α = 64</option>
              </select>
            </div>
          </div>

          {/* Epochs & Batch Size */}
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-mono text-neutral-400 mb-1">
                {isHe ? 'תקופות אימון (Epochs)' : 'Epochs'}
              </label>
              <select
                value={epochs}
                onChange={(e) => setEpochs(Number(e.target.value))}
                disabled={isTraining}
                className="w-full px-3 py-2 text-xs font-mono bg-neutral-950 border border-neutral-700 rounded-lg text-white focus:outline-none focus:border-amber-400"
              >
                <option value={1}>1 Epoch</option>
                <option value={2}>2 Epochs</option>
                <option value={3}>3 Epochs (Optimal)</option>
                <option value={5}>5 Epochs</option>
              </select>
            </div>
            <div>
              <label className="block text-xs font-mono text-neutral-400 mb-1">
                {isHe ? 'גודל אצווה (Batch Size)' : 'Batch Size'}
              </label>
              <select
                value={batchSize}
                onChange={(e) => setBatchSize(Number(e.target.value))}
                disabled={isTraining}
                className="w-full px-3 py-2 text-xs font-mono bg-neutral-950 border border-neutral-700 rounded-lg text-white focus:outline-none focus:border-amber-400"
              >
                <option value={4}>4 per GPU</option>
                <option value={8}>8 per GPU</option>
                <option value={16}>16 per GPU</option>
              </select>
            </div>
          </div>

          {/* Quantization & Target Modules */}
          <div>
            <label className="block text-xs font-mono text-neutral-400 mb-1">
              {isHe ? 'קוונטיזציה (Quantization)' : 'Quantization Mode'}
            </label>
            <div className="grid grid-cols-3 gap-2">
              {(['4-bit (QLoRA)', '8-bit', 'fp16'] as const).map((q) => (
                <button
                  key={q}
                  type="button"
                  onClick={() => setQuantization(q)}
                  disabled={isTraining}
                  className={`py-1.5 text-xs font-mono rounded-lg border transition-colors cursor-pointer ${
                    quantization === q
                      ? 'bg-amber-400/20 text-amber-300 border-amber-400/50'
                      : 'bg-neutral-950 text-neutral-400 border-neutral-800 hover:border-neutral-700'
                  }`}
                >
                  {q}
                </button>
              ))}
            </div>
          </div>

          <div className="pt-2 text-xs font-mono text-neutral-500 border-t border-neutral-800">
            <span>Target Modules: </span>
            <span className="text-neutral-400">q_proj, v_proj, k_proj, o_proj</span>
          </div>
        </div>

        {/* Right Column: Live Monitor & Loss Graph */}
        <div className="lg:col-span-7 space-y-4">
          {/* Telemetry Strip */}
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-left">
            <div className="p-3 bg-neutral-900 border border-neutral-800 rounded-xl">
              <span className="text-xs text-neutral-500 font-mono uppercase">{isHe ? 'התקדמות' : 'Progress'}</span>
              <p className="text-lg font-bold text-white font-mono tabular-nums">
                {Math.round((currentStep / totalSteps) * 100)}%
              </p>
              <span className="text-xs text-neutral-400 font-mono">
                {currentStep}/{totalSteps} steps
              </span>
            </div>

            <div className="p-3 bg-neutral-900 border border-neutral-800 rounded-xl">
              <span className="text-xs text-neutral-500 font-mono uppercase">{isHe ? 'ערך אובדן (Loss)' : 'Current Loss'}</span>
              <p className="text-lg font-bold text-amber-400 font-mono tabular-nums">
                {lossData.length > 0 ? lossData[lossData.length - 1].loss.toFixed(4) : '2.4500'}
              </p>
              <span className="text-xs text-emerald-400 font-mono flex items-center gap-1">
                <TrendingDown className="w-3 h-3" />
                <span>Converging</span>
              </span>
            </div>

            <div className="p-3 bg-neutral-900 border border-neutral-800 rounded-xl">
              <span className="text-xs text-neutral-500 font-mono uppercase">{isHe ? 'זיכרון VRAM' : 'GPU VRAM'}</span>
              <p className="text-lg font-bold text-white font-mono tabular-nums">
                {isTraining ? '38.4 GB' : '0.0 GB'}
              </p>
              <span className="text-xs text-neutral-400 font-mono">/ 80.0 GB SXM4</span>
            </div>

            <div className="p-3 bg-neutral-900 border border-neutral-800 rounded-xl">
              <span className="text-xs text-neutral-500 font-mono uppercase">{isHe ? 'מהירות עיבוד' : 'Throughput'}</span>
              <p className="text-lg font-bold text-white font-mono tabular-nums">
                {isTraining ? '1,480' : '0'} <span className="text-xs font-normal text-neutral-400">tok/s</span>
              </p>
              <span className="text-xs text-neutral-400 font-mono">284 TFLOPS</span>
            </div>
          </div>

          {/* Dynamic SVG Loss Chart */}
          <div className="bg-neutral-900 border border-neutral-800 rounded-xl p-4">
            <div className="flex items-center justify-between mb-2">
              <h4 className="text-xs font-mono uppercase text-neutral-400">
                {isHe ? 'עקומת דעיכת אובדן אימון (Training Loss Curve)' : 'Training Loss Convergence Curve'}
              </h4>
              <span className="text-xs font-mono text-neutral-500">
                Epoch {currentEpoch} of {epochs}
              </span>
            </div>

            <div className="w-full bg-neutral-950 border border-neutral-800/80 rounded-lg p-2 h-44 relative flex items-center justify-center">
              {lossData.length > 0 ? (
                <svg
                  viewBox={`0 0 ${chartW} ${chartH}`}
                  className="w-full h-full overflow-visible"
                  preserveAspectRatio="none"
                >
                  {/* Grid lines */}
                  <line x1="0" y1={chartH * 0.25} x2={chartW} y2={chartH * 0.25} stroke="#27272a" strokeDasharray="4" />
                  <line x1="0" y1={chartH * 0.5} x2={chartW} y2={chartH * 0.5} stroke="#27272a" strokeDasharray="4" />
                  <line x1="0" y1={chartH * 0.75} x2={chartW} y2={chartH * 0.75} stroke="#27272a" strokeDasharray="4" />

                  {/* Polyline */}
                  <polyline
                    fill="none"
                    stroke="#f59e0b"
                    strokeWidth="2.5"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    points={getPointsString()}
                  />
                </svg>
              ) : (
                <div className="text-center text-xs font-mono text-neutral-500">
                  {isHe
                    ? 'לחץ על "הפעל אימון LoRA" לצפייה בעקומת האובדן בזמן אמת'
                    : 'Click "Launch LoRA Training Job" to view real-time loss convergence'}
                </div>
              )}
            </div>
          </div>

          {/* Worker Terminal Console */}
          <div className="bg-neutral-950 border border-neutral-800 rounded-xl p-4">
            <div className="flex items-center justify-between border-b border-neutral-800 pb-2 mb-2">
              <div className="flex items-center gap-2 text-xs font-mono text-neutral-400">
                <Terminal className="w-3.5 h-3.5 text-amber-400" />
                <span>ECS Worker Console · task/spark-trainer-a100</span>
              </div>
              <span className="text-xs font-mono text-neutral-500">us-east-1</span>
            </div>

            <div className="h-32 overflow-y-auto space-y-1 text-xs font-mono text-neutral-300">
              {logs.map((log, i) => (
                <div key={i} className="leading-relaxed">
                  {log.includes('[ERROR]') ? (
                    <span className="text-rose-400">{log}</span>
                  ) : log.includes('[CHECKPOINT]') ? (
                    <span className="text-emerald-400 font-semibold">{log}</span>
                  ) : log.includes('[PEFT]') ? (
                    <span className="text-amber-400">{log}</span>
                  ) : (
                    log
                  )}
                </div>
              ))}
              <div ref={logsEndRef} />
            </div>
          </div>

          {/* Completion Card */}
          {isFinished && completedModelRecord && (
            <div className="p-4 bg-emerald-950/40 border border-emerald-600/40 rounded-xl flex flex-col sm:flex-row items-center justify-between gap-3">
              <div className="flex items-center gap-3">
                <CheckCircle2 className="w-6 h-6 text-emerald-400 shrink-0" />
                <div>
                  <h4 className="text-sm font-bold text-white font-mono">
                    {completedModelRecord.name}
                  </h4>
                  <p className="text-xs text-neutral-300 mt-0.5 font-mono">
                    {isHe ? 'המודל חתום, מאומת ונשמר במרשם המודלים' : 'Model weights verified, signed and ready for inference.'}
                  </p>
                </div>
              </div>

              <button
                onClick={() => onOpenPlayground(completedModelRecord.id)}
                className="inline-flex items-center gap-2 px-4 py-2 text-xs font-semibold text-neutral-950 bg-amber-400 hover:bg-amber-300 rounded-lg shadow-sm transition-colors cursor-pointer whitespace-nowrap"
              >
                <span>{isHe ? 'בדוק בהסקה חיה' : 'Test in Live Playground'}</span>
                <ArrowRight className="w-3.5 h-3.5" />
              </button>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
