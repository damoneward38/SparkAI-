/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useState } from 'react';
import { TopNav } from './components/TopNav';
import { ThreeHeroScene } from './components/ThreeHeroScene';
import { DatasetManager } from './components/DatasetManager';
import { PIIScannerPanel } from './components/PIIScannerPanel';
import { TrainingStudio } from './components/TrainingStudio';
import { ModelRegistry } from './components/ModelRegistry';
import { InferencePlayground } from './components/InferencePlayground';
import { ArchitectureDiagram } from './components/ArchitectureDiagram';
import { ComprehensiveTestSuite } from './components/ComprehensiveTestSuite';
import { FullCheckoutPage } from './pages/FullCheckoutPage';
import { FullLoginPage } from './pages/FullLoginPage';
import { ApiDocsModal } from './components/ApiDocsModal';
import { initialSampleDatasets } from './data/sampleDatasets';
import { initialModels } from './data/sampleModels';
import { DatasetRecord, ModelRecord, Language, PIIDetection } from './types';
import { translations } from './i18n/translations';
import { ArrowRight, Database, ShieldCheck, Cpu, Box, Play, CheckCircle2, Terminal, Code2, Globe } from 'lucide-react';

export default function App() {
  const [lang, setLang] = useState<Language>('en');
  const [currentTab, setCurrentTab] = useState<string>('3d');
  const [pipelineStep, setPipelineStep] = useState<'datasets' | 'pii' | 'train'>('datasets');

  // Datasets State
  const [datasets, setDatasets] = useState<DatasetRecord[]>(initialSampleDatasets);
  const [activeDatasetId, setActiveDatasetId] = useState<string>(initialSampleDatasets[0]?.id || '');

  // Models State
  const [models, setModels] = useState<ModelRecord[]>(initialModels);
  const [activeModelId, setActiveModelId] = useState<string>(initialModels[0]?.id || '');

  // Modal State
  const [isApiDocsOpen, setIsApiDocsOpen] = useState<boolean>(false);

  const t = translations[lang];
  const isHe = lang === 'he';

  const activeDataset = datasets.find((d) => d.id === activeDatasetId) || datasets[0];

  const handleUploadDataset = (newDs: DatasetRecord) => {
    setDatasets((prev) => [newDs, ...prev]);
    setActiveDatasetId(newDs.id);
  };

  const handleSanitizeDataset = (
    datasetId: string,
    updatedFindings: PIIDetection[],
    sanitizedRows: Record<string, string>[]
  ) => {
    setDatasets((prev) =>
      prev.map((d) =>
        d.id === datasetId
          ? {
              ...d,
              piiFindings: updatedFindings,
              previewRows: sanitizedRows,
              sanitized: true,
              status: 'prep',
            }
          : d
      )
    );
  };

  const handleTrainingComplete = (newModel: ModelRecord) => {
    setModels((prev) => [newModel, ...prev]);
    setActiveModelId(newModel.id);
  };

  const handleToggleServing = (modelId: string) => {
    setModels((prev) =>
      prev.map((m) =>
        m.id === modelId
          ? { ...m, status: m.status === 'serving' ? 'ready' : 'serving' }
          : m
      )
    );
  };

  const handleLaunchInference = (modelId: string) => {
    setActiveModelId(modelId);
    setCurrentTab('playground');
  };

  return (
    <div
      dir={isHe ? 'rtl' : 'ltr'}
      className={`min-h-screen bg-neutral-950 text-neutral-100 flex flex-col font-sans ${
        isHe ? 'font-["Heebo",sans-serif]' : 'font-["Plus_Jakarta_Sans",sans-serif]'
      }`}
    >
      {/* 3-Zone Top Navigation Contract */}
      <TopNav
        currentTab={currentTab}
        onTabChange={(tab) => setCurrentTab(tab)}
        lang={lang}
        onToggleLang={() => setLang(lang === 'en' ? 'he' : 'en')}
        onOpenCheckout={() => setCurrentTab('checkout')}
      />

      {/* Main View Router */}
      <main className="flex-1">
        {/* VIEW 1: 3D Spark Studio & Landing Page */}
        {currentTab === '3d' && (
          <div className="space-y-16 pb-20">
            {/* Interactive Three.js 3D Viewport with Collapsible Dock */}
            <ThreeHeroScene
              lang={lang}
              onStartCourse={() => setCurrentTab('checkout')}
            />

            {/* Core Capabilities Section (Asymmetric Bento Grid) */}
            <section className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 space-y-10">
              <div className="text-center max-w-3xl mx-auto space-y-3">
                <span className="text-xs font-mono uppercase text-amber-400 tracking-wider">
                  {isHe ? 'יכולות ליבה וארכיטקטורה' : 'Enterprise Capabilities'}
                </span>
                <h2 className="text-2xl sm:text-4xl font-extrabold text-white tracking-tight">
                  {isHe
                    ? 'כל מאגר נתונים, כל מודל, ניצוץ אחד של גאונות'
                    : 'Every Dataset, Every Model, One Flicker of Brilliance'}
                </h2>
                <p className="text-sm sm:text-base text-neutral-400 leading-relaxed">
                  {isHe
                    ? 'פלטפורמה המאחדת אימות נתונים, סריקת PII, כוונון עדין של LoRA, שמירת משקלים קריפטוגרפית והסקה מבודדת.'
                    : 'A unified platform that auto-trains, validates, and deploys fine-tuned AI models. Built-in PII quarantine, LoRA acceleration, and safe inference.'}
                </p>
              </div>

              {/* Bento Grid */}
              <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
                {/* Bento Card 1: FTaaS (Col-span 2) */}
                <div className="md:col-span-2 p-6 sm:p-8 bg-neutral-900/90 border border-neutral-800 rounded-2xl flex flex-col justify-between relative overflow-hidden group">
                  <div className="relative z-10 space-y-3 max-w-lg">
                    <span className="text-xs font-mono text-amber-400 uppercase">
                      01. Fine-Tuning as a Service (FTaaS)
                    </span>
                    <h3 className="text-xl sm:text-2xl font-bold text-white tracking-tight">
                      {isHe ? 'כוונון עדין LoRA ו-PEFT על כרטיסי GPU ייעודיים' : 'LoRA & PEFT Accelerated Fine-Tuning'}
                    </h3>
                    <p className="text-xs sm:text-sm text-neutral-400 leading-relaxed">
                      {isHe
                        ? 'אימון מתאמי משקלים קלי-משקל פי 10 זול יותר מאימון מאפס. תמיכה ב-Llama-3, Mistral, Phi-3 ו-Gemma-2 עם קוונטיזציית QLoRA ב-4 ביט.'
                        : 'Injects low-rank trainable decomposition matrices into transformer layers. 10x cheaper than training from scratch with full VRAM, TFLOPS, and loss telemetry.'}
                    </p>

                    <div className="pt-4 flex items-center gap-3">
                      <button
                        onClick={() => {
                          setCurrentTab('pipeline');
                          setPipelineStep('train');
                        }}
                        className="inline-flex items-center gap-2 px-4 py-2 text-xs font-semibold text-neutral-950 bg-amber-400 hover:bg-amber-300 rounded-lg transition-colors cursor-pointer"
                      >
                        <span>{isHe ? 'פתח סטודיו אימון' : 'Launch Training Studio'}</span>
                        <ArrowRight className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>

                  <div className="mt-6 md:mt-0 md:absolute md:right-0 md:bottom-0 md:w-80 md:h-full opacity-40 group-hover:opacity-60 transition-opacity pointer-events-none">
                    <img
                      src="/src/assets/images/spark_neural_fire_1793120369203.jpg"
                      alt="Neural spark cluster"
                      className="w-full h-full object-cover rounded-xl"
                      referrerPolicy="no-referrer"
                    />
                  </div>
                </div>

                {/* Bento Card 2: PII Scanner */}
                <div className="p-6 sm:p-8 bg-neutral-900/90 border border-neutral-800 rounded-2xl flex flex-col justify-between space-y-4">
                  <div className="space-y-2">
                    <span className="text-xs font-mono text-emerald-400 uppercase">
                      02. PII & License Shield
                    </span>
                    <h3 className="text-lg font-bold text-white tracking-tight">
                      {isHe ? 'סריקת PII ורישיונות קוד פתוח' : 'Automated Safety & License Gate'}
                    </h3>
                    <p className="text-xs text-neutral-400 leading-relaxed">
                      {isHe
                        ? 'סורק ביטויים רגולטורי לזיהוי אימיילים, מספרי ת.ז, מפתחות API ורישיונות Copyleft (כגון GPL-3.0) עם מיסוך אוטומטי.'
                        : 'Regex & heuristic safety prober quarantines emails, SSNs, and API credentials while enforcing commercial copyleft compliance.'}
                    </p>
                  </div>

                  <div className="pt-2 border-t border-neutral-800 flex items-center justify-between text-xs font-mono text-neutral-400">
                    <span>GDPR & HIPAA</span>
                    <button
                      onClick={() => {
                        setCurrentTab('pipeline');
                        setPipelineStep('pii');
                      }}
                      className="text-amber-400 hover:underline cursor-pointer"
                    >
                      {isHe ? 'בדוק סורק' : 'Inspect'} →
                    </button>
                  </div>
                </div>

                {/* Bento Card 3: Model Registry Vault */}
                <div className="p-6 sm:p-8 bg-neutral-900/90 border border-neutral-800 rounded-2xl flex flex-col justify-between space-y-4">
                  <div className="space-y-2">
                    <span className="text-xs font-mono text-amber-400 uppercase">
                      03. Model Registry & Vault
                    </span>
                    <h3 className="text-lg font-bold text-white tracking-tight">
                      {isHe ? 'מרשם חתום ב-SHA-256' : 'Cryptographic Snapshot Registry'}
                    </h3>
                    <p className="text-xs text-neutral-400 leading-relaxed">
                      {isHe
                        ? 'כל מתאם נשמר עם חתימה דיגיטלית בלתי ניתנת לשינוי, מטא-דאטה מאומת ונתיבי אחסון מאובטחים ב-AWS S3.'
                        : 'Audit-ready model governance with immutable SHA-256 weight digests, S3 tarball archives, and benchmark reports.'}
                    </p>
                  </div>

                  <div className="pt-2 border-t border-neutral-800 flex items-center justify-between text-xs font-mono text-neutral-400">
                    <span className="tabular-nums">{models.length} Active Models</span>
                    <button
                      onClick={() => setCurrentTab('registry')}
                      className="text-amber-400 hover:underline cursor-pointer"
                    >
                      {isHe ? 'צפה במרשם' : 'Explore'} →
                    </button>
                  </div>
                </div>

                {/* Bento Card 4: Safe Isolated Inference (Col-span 2) */}
                <div className="md:col-span-2 p-6 sm:p-8 bg-neutral-900/90 border border-neutral-800 rounded-2xl flex flex-col justify-between relative overflow-hidden group">
                  <div className="relative z-10 space-y-3 max-w-lg">
                    <span className="text-xs font-mono text-sky-400 uppercase">
                      04. Zero Data Leakage Inference
                    </span>
                    <h3 className="text-xl sm:text-2xl font-bold text-white tracking-tight">
                      {isHe ? 'מגרש הסקה מבודד ושרתי Ollama ייעודיים' : 'Isolated Ollama & GPU Inference Sandbox'}
                    </h3>
                    <p className="text-xs sm:text-sm text-neutral-400 leading-relaxed">
                      {isHe
                        ? 'כל מודל מוגש במכולת שרת נפרדת ללא זליגת נתונים בין לקוחות. השוואת תוצאות בזמן אמת מול מודל הבסיס הלא-מכוונן.'
                        : 'Dedicated Ollama worker per model prevents cross-talk. Live side-by-side prompt evaluation against the raw foundation base.'}
                    </p>

                    <div className="pt-4 flex items-center gap-3">
                      <button
                        onClick={() => setCurrentTab('playground')}
                        className="inline-flex items-center gap-2 px-4 py-2 text-xs font-semibold text-neutral-950 bg-amber-400 hover:bg-amber-300 rounded-lg transition-colors cursor-pointer"
                      >
                        <Play className="w-3.5 h-3.5 fill-current" />
                        <span>{isHe ? 'התחל שיחה במגרש ההסקה' : 'Open Inference Playground'}</span>
                      </button>
                    </div>
                  </div>

                  <div className="mt-6 md:mt-0 md:absolute md:right-0 md:bottom-0 md:w-80 md:h-full opacity-40 group-hover:opacity-60 transition-opacity pointer-events-none">
                    <img
                      src="/src/assets/images/spark_gpu_cluster_1793120370478.jpg"
                      alt="GPU cluster"
                      className="w-full h-full object-cover rounded-xl"
                      referrerPolicy="no-referrer"
                    />
                  </div>
                </div>
              </div>

              {/* Pricing & Course Callout Banner */}
              <div className="p-8 bg-gradient-to-r from-neutral-900 via-neutral-900 to-amber-950/40 border border-neutral-800 rounded-2xl flex flex-col md:flex-row items-center justify-between gap-6">
                <div className="space-y-2 text-left">
                  <span className="text-xs font-mono text-amber-400 uppercase tracking-widest">
                    {isHe ? 'התחל היום – קורס ומנוע מלא' : 'Start Today – Get Your Own Auto-Train Engine'}
                  </span>
                  <h3 className="text-2xl font-bold text-white tracking-tight">
                    {isHe ? '$310 תשלום חד-פעמי עבור קוד המקור המלא' : '$310 One-Time Course & Full Engine License'}
                  </h3>
                  <p className="text-xs text-neutral-400 max-w-xl font-mono">
                    {isHe
                      ? 'כולל קוד FastAPI, תסריטי דוקר ו-Terraform ל-AWS, סטודיו תלת-ממדי ומערכת כוונון LoRA מוכנה לייצור. אפשרות לתמיכה מורחבת ב-$50 לחודש.'
                      : 'Includes full FastAPI + React source code, Docker & Terraform recipes, 3D WebGL scenes, and production PEFT LoRA pipelines. Optional $50/mo support.'}
                  </p>
                </div>

                <button
                  onClick={() => setCurrentTab('checkout')}
                  className="px-6 py-3.5 text-xs font-bold text-neutral-950 bg-amber-400 hover:bg-amber-300 rounded-xl transition-all shadow-lg shadow-amber-500/10 cursor-pointer whitespace-nowrap active:scale-95"
                >
                  {isHe ? 'הירשם עכשיו ב-$310' : 'Sign Up for $310 · Instant License'}
                </button>
              </div>
            </section>
          </div>
        )}

        {/* VIEW 2: Pipeline & Train Subgraph */}
        {currentTab === 'pipeline' && (
          <section className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8 space-y-6">
            {/* Step Sub-Navigator */}
            <div className="flex items-center gap-1 p-1 bg-neutral-900 border border-neutral-800 rounded-xl max-w-lg">
              <button
                onClick={() => setPipelineStep('datasets')}
                className={`flex-1 py-2 text-xs font-mono font-medium rounded-lg transition-colors cursor-pointer ${
                  pipelineStep === 'datasets'
                    ? 'bg-amber-400 text-neutral-950 font-bold'
                    : 'text-neutral-400 hover:text-white'
                }`}
              >
                1. {isHe ? 'מאגר נתונים' : 'Dataset Ingest'}
              </button>
              <button
                onClick={() => setPipelineStep('pii')}
                className={`flex-1 py-2 text-xs font-mono font-medium rounded-lg transition-colors cursor-pointer ${
                  pipelineStep === 'pii'
                    ? 'bg-amber-400 text-neutral-950 font-bold'
                    : 'text-neutral-400 hover:text-white'
                }`}
              >
                2. {isHe ? 'שער PII ורישוי' : 'PII & License'}
              </button>
              <button
                onClick={() => setPipelineStep('train')}
                className={`flex-1 py-2 text-xs font-mono font-medium rounded-lg transition-colors cursor-pointer ${
                  pipelineStep === 'train'
                    ? 'bg-amber-400 text-neutral-950 font-bold'
                    : 'text-neutral-400 hover:text-white'
                }`}
              >
                3. {isHe ? 'סטודיו LoRA' : 'LoRA Studio'}
              </button>
            </div>

            {/* Sub-Step Renderers */}
            {pipelineStep === 'datasets' && (
              <DatasetManager
                datasets={datasets}
                activeDatasetId={activeDatasetId}
                onSelectDataset={(id) => setActiveDatasetId(id)}
                onUploadDataset={handleUploadDataset}
                onNavigateToPII={(id) => {
                  setActiveDatasetId(id);
                  setPipelineStep('pii');
                }}
                onNavigateToTrain={(id) => {
                  setActiveDatasetId(id);
                  setPipelineStep('train');
                }}
                lang={lang}
              />
            )}

            {pipelineStep === 'pii' && (
              <PIIScannerPanel
                dataset={activeDataset}
                onSanitizeDataset={handleSanitizeDataset}
                onProceedToTrain={(id) => {
                  setActiveDatasetId(id);
                  setPipelineStep('train');
                }}
                lang={lang}
              />
            )}

            {pipelineStep === 'train' && (
              <TrainingStudio
                dataset={activeDataset}
                onTrainingComplete={handleTrainingComplete}
                onOpenPlayground={handleLaunchInference}
                lang={lang}
              />
            )}
          </section>
        )}

        {/* VIEW 3: Model Registry Vault */}
        {currentTab === 'registry' && (
          <section className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8">
            <ModelRegistry
              models={models}
              activeModelId={activeModelId}
              onSelectModel={(id) => setActiveModelId(id)}
              onLaunchInference={handleLaunchInference}
              onToggleServing={handleToggleServing}
              lang={lang}
            />
          </section>
        )}

        {/* VIEW 4: Inference Playground */}
        {currentTab === 'playground' && (
          <section className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8">
            <InferencePlayground
              models={models}
              activeModelId={activeModelId}
              onSelectModel={(id) => setActiveModelId(id)}
              lang={lang}
            />
          </section>
        )}

        {/* VIEW 5: System Diagnostics & Live Test Suite */}
        {currentTab === 'test_suite' && (
          <section className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8 space-y-6">
            <ComprehensiveTestSuite lang={lang} />
          </section>
        )}

        {/* VIEW 6: System Architecture & Topology */}
        {currentTab === 'architecture' && (
          <section className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8 space-y-6">
            <ArchitectureDiagram lang={lang} />
          </section>
        )}

        {/* VIEW 7: Full Checkout Page */}
        {currentTab === 'checkout' && (
          <FullCheckoutPage
            onBack={() => setCurrentTab('3d')}
            onOpenStudio={() => {
              setCurrentTab('pipeline');
              setPipelineStep('train');
            }}
            lang={lang}
          />
        )}

        {/* VIEW 8: Full Auth0 Login Portal */}
        {currentTab === 'login' && (
          <FullLoginPage
            onBack={() => setCurrentTab('3d')}
            lang={lang}
          />
        )}
      </main>

      {/* Quiet, Compliant Footer */}
      <footer className="border-t border-neutral-800 bg-neutral-950 py-10 mt-16">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 flex flex-col md:flex-row items-center justify-between gap-6 text-xs text-neutral-400 font-mono">
          <div className="flex items-center gap-2">
            <span className="font-bold text-white tracking-tight">SparkAI</span>
            <span className="text-amber-400">זַהַר‑איי</span>
            <span aria-hidden="true">·</span>
            <span>“every dataset, every model, one flicker of brilliance.”</span>
          </div>

          <div className="flex items-center gap-6">
            <button
              onClick={() => setIsApiDocsOpen(true)}
              className="hover:text-amber-400 transition-colors cursor-pointer"
            >
              OpenAPI 3.0 Specs
            </button>
            <button
              onClick={() => setCurrentTab('test_suite')}
              className="hover:text-amber-400 transition-colors cursor-pointer"
            >
              System Test Suite
            </button>
            <button
              onClick={() => setCurrentTab('architecture')}
              className="hover:text-amber-400 transition-colors cursor-pointer"
            >
              System Topology
            </button>
            <button
              onClick={() => setCurrentTab('checkout')}
              className="hover:text-amber-400 transition-colors cursor-pointer"
            >
              $310 Engine License
            </button>
          </div>
        </div>
      </footer>

      {/* OpenAPI 3.0 Reference Modal */}
      <ApiDocsModal
        isOpen={isApiDocsOpen}
        onClose={() => setIsApiDocsOpen(false)}
        lang={lang}
      />
    </div>
  );
}
