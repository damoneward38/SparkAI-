/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useEffect, useState } from 'react';
import { TopNav } from './components/TopNav';
import { ThreeHeroScene } from './components/ThreeHeroScene';
import { DatasetManager } from './components/DatasetManager';
import { PIIScannerPanel } from './components/PIIScannerPanel';
import { DataPrepPanel } from './components/DataPrepPanel';
import { TrainingStudio } from './components/TrainingStudio';
import { ModelRegistry } from './components/ModelRegistry';
import { InferencePlayground } from './components/InferencePlayground';
import { ArchitectureDiagram } from './components/ArchitectureDiagram';
import { ComprehensiveTestSuite } from './components/ComprehensiveTestSuite';
import { AdminDashboard } from './components/AdminDashboard';
import { FullCheckoutPage } from './pages/FullCheckoutPage';
import { FullLoginPage } from './pages/FullLoginPage';
import { ApiDocsModal } from './components/ApiDocsModal';
import { PipelineStatus } from './components/PipelineStatus';
import { ErrorBoundary } from './components/ErrorBoundary';
import { apiFetch } from './lib/api';
import { AuthUser, DatasetRecord, DeploymentRecord, Language, ModelRecord } from './types';
import { ArrowRight, Lock, Play, Shield } from 'lucide-react';

export default function App() {
  const [lang, setLang] = useState<Language>('en');
  const [currentTab, setCurrentTab] = useState<string>('3d');
  const [pipelineStep, setPipelineStep] = useState<'datasets' | 'pii' | 'prep' | 'train'>('datasets');

  const [currentUser, setCurrentUser] = useState<AuthUser | null>(null);
  const [authLoaded, setAuthLoaded] = useState(false);

  const [datasets, setDatasets] = useState<DatasetRecord[]>([]);
  const [activeDatasetId, setActiveDatasetId] = useState<string>('');

  const [models, setModels] = useState<ModelRecord[]>([]);
  const [deployments, setDeployments] = useState<DeploymentRecord[]>([]);
  const [activeModelId, setActiveModelId] = useState<string>('');

  const [isApiDocsOpen, setIsApiDocsOpen] = useState<boolean>(false);
  const [diagnosticFilter, setDiagnosticFilter] = useState<'ALL' | 'SYSTEM' | 'PIPELINES' | 'SECURITY'>('ALL');

  const isHe = lang === 'he';
  const activeDataset = datasets.find((d) => d.id === activeDatasetId) || datasets[0];

  const loadWorkspaceData = async () => {
    try {
      const [dsRes, mdlRes, depRes] = await Promise.all([
        apiFetch<{ datasets: DatasetRecord[] }>('/api/datasets'),
        apiFetch<{ models: ModelRecord[] }>('/api/models?includeArchived=true'),
        apiFetch<{ deployments: DeploymentRecord[] }>('/api/deployments'),
      ]);
      setDatasets(dsRes.datasets);
      if (dsRes.datasets.length > 0 && !dsRes.datasets.some((d) => d.id === activeDatasetId)) {
        setActiveDatasetId(dsRes.datasets[0].id);
      }
      setModels(mdlRes.models);
      if (mdlRes.models.length > 0 && !mdlRes.models.some((m) => m.id === activeModelId)) {
        setActiveModelId(mdlRes.models[0].id);
      }
      setDeployments(depRes.deployments);
    } catch {
      // Clear if unauthorized
    }
  };

  const refreshSession = async () => {
    try {
      const res = await apiFetch<{ user: AuthUser }>('/api/auth/me');
      setCurrentUser(res.user);
      await loadWorkspaceData();
    } catch {
      setCurrentUser(null);
      setDatasets([]);
      setModels([]);
      setDeployments([]);
    } finally {
      setAuthLoaded(true);
    }
  };

  useEffect(() => {
    refreshSession();
  }, []);

  const handleAuthChange = (user: AuthUser | null) => {
    setCurrentUser(user);
    if (user) {
      loadWorkspaceData();
    } else {
      setDatasets([]);
      setModels([]);
      setDeployments([]);
      setActiveDatasetId('');
      setActiveModelId('');
    }
  };

  const handleDatasetUpdated = (updated: DatasetRecord) => {
    setDatasets((prev) => {
      const exists = prev.some((d) => d.id === updated.id);
      return exists ? prev.map((d) => (d.id === updated.id ? updated : d)) : [updated, ...prev];
    });
    setActiveDatasetId(updated.id);
  };

  const handleDeleteDataset = (id: string) => {
    setDatasets((prev) => {
      const next = prev.filter((d) => d.id !== id);
      if (activeDatasetId === id) {
        setActiveDatasetId(next[0]?.id || '');
      }
      return next;
    });
  };

  const handleTrainingComplete = (newModel: ModelRecord) => {
    setModels((prev) => {
      const exists = prev.some((m) => m.id === newModel.id);
      return exists ? prev.map((m) => (m.id === newModel.id ? newModel : m)) : [newModel, ...prev];
    });
    setActiveModelId(newModel.id);
  };

  const handleLaunchInference = (modelId: string) => {
    setActiveModelId(modelId);
    setCurrentTab('playground');
  };

  const requiresSignInGate =
    authLoaded &&
    !currentUser &&
    ['pipeline', 'registry', 'playground', 'admin'].includes(currentTab);

  return (
    <ErrorBoundary>
      <div
        dir={isHe ? 'rtl' : 'ltr'}
        className={`min-h-screen bg-neutral-950 text-neutral-100 flex flex-col font-sans ${
          isHe ? 'font-["Heebo",sans-serif]' : 'font-["Plus_Jakarta_Sans",sans-serif]'
        }`}
      >
      <TopNav
        currentTab={currentTab}
        onTabChange={(tab) => setCurrentTab(tab)}
        lang={lang}
        onToggleLang={() => setLang(lang === 'en' ? 'he' : 'en')}
        onOpenCheckout={() => setCurrentTab('checkout')}
        currentUser={currentUser}
      />

      <main className="flex-1">
        {currentTab === '3d' && (
          <div className="space-y-16 pb-20">
            <ThreeHeroScene
              lang={lang}
              onStartCourse={() => setCurrentTab(currentUser ? 'checkout' : 'login')}
            />

            <section className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 space-y-10">
              <div className="text-center max-w-3xl mx-auto space-y-3">
                <span className="text-xs font-mono uppercase text-amber-400 tracking-wider">
                  {isHe ? 'פלטפורמת אימון ואימות מקומית מלאה' : 'Persisted End-to-End ML Engineering Platform'}
                </span>
                <h2 className="text-2xl sm:text-4xl font-extrabold text-white tracking-tight">
                  {isHe
                    ? 'כל מאגר נתונים, כל מודל, ניצוץ אחד של גאונות'
                    : 'Every Dataset, Every Model, One Flicker of Brilliance'}
                </h2>
                <p className="text-sm sm:text-base text-neutral-400 leading-relaxed">
                  {isHe
                    ? 'העלאת נתונים אמיתית, שער PII ורישוי, פיצול Train/Val/Test, אימון CPU LoRA ושמירת משקלים חתומה ב-SHA-256.'
                    : 'Real SQLite-persisted dataset ingestion, PII/secret redaction, reproducible train/val/test preparation, CPU LoRA weight training, SHA-256 model artifacts, and isolated inference.'}
                </p>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
                <div className="md:col-span-2 p-6 sm:p-8 bg-neutral-900/90 border border-neutral-800 rounded-2xl flex flex-col justify-between relative overflow-hidden group">
                  <div className="relative z-10 space-y-3 max-w-lg">
                    <span className="text-xs font-mono text-amber-400 uppercase">
                      01. CPU LoRA Training & Real Artifacts
                    </span>
                    <h3 className="text-xl sm:text-2xl font-bold text-white tracking-tight">
                      {isHe ? 'אימון מתאמי LoRA בזמן אמת' : 'Factorized LoRA Adapter Training'}
                    </h3>
                    <p className="text-xs sm:text-sm text-neutral-400 leading-relaxed">
                      {isHe
                        ? 'מאמן מטריצות A/B על גבי פיצולי JSONL אמיתיים, עוקב אחר train_loss ו-val_loss ויוצר קובץ משקלים חתום.'
                        : 'Trains A[V×r]·B[r×V] factorized matrices against prepared JSONL splits, logs real cross-entropy convergence, and writes SHA-256 artifacts.'}
                    </p>
                    <div className="pt-4 flex items-center gap-3">
                      <button
                        onClick={() => {
                          setCurrentTab('pipeline');
                          setPipelineStep('train');
                        }}
                        className="inline-flex items-center gap-2 px-4 py-2 text-xs font-semibold text-neutral-950 bg-amber-400 hover:bg-amber-300 rounded-lg cursor-pointer"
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

                <div className="p-6 sm:p-8 bg-neutral-900/90 border border-neutral-800 rounded-2xl flex flex-col justify-between space-y-4">
                  <div className="space-y-2">
                    <span className="text-xs font-mono text-emerald-400 uppercase">02. PII & License Shield</span>
                    <h3 className="text-lg font-bold text-white tracking-tight">
                      {isHe ? 'סריקת PII ורישיונות' : 'Automated Safety & License Gate'}
                    </h3>
                    <p className="text-xs text-neutral-400 leading-relaxed">
                      {isHe
                        ? 'זיהוי מפתחות API, כרטיסי אשראי (Luhn), ת.ז ואימיילים עם מיסוך לגרסה חדשה או שחרור מבוקר של מבקר.'
                        : 'Quarantines high-severity secrets & PII, masks or drops contaminated rows into new dataset versions, and audits open-source licenses.'}
                    </p>
                  </div>
                  <div className="pt-2 border-t border-neutral-800 flex items-center justify-between text-xs font-mono text-neutral-400">
                    <span>Audit Logged</span>
                    <button
                      onClick={() => {
                        setCurrentTab('pipeline');
                        setPipelineStep('pii');
                      }}
                      className="text-amber-400 hover:underline cursor-pointer"
                    >
                      {isHe ? 'בדוק סורק' : 'Inspect Gate'} →
                    </button>
                  </div>
                </div>

                <div className="p-6 sm:p-8 bg-neutral-900/90 border border-neutral-800 rounded-2xl flex flex-col justify-between space-y-4">
                  <div className="space-y-2">
                    <span className="text-xs font-mono text-amber-400 uppercase">03. Model Registry & Vault</span>
                    <h3 className="text-lg font-bold text-white tracking-tight">
                      {isHe ? 'מרשם חתום ב-SHA-256' : 'Cryptographic Snapshot Registry'}
                    </h3>
                    <p className="text-xs text-neutral-400 leading-relaxed">
                      {isHe
                        ? 'אימות קבצים בדיסק, הורדת משקלים והרצת הערכת Validation אמיתית.'
                        : 'Disk SHA-256 verification, real weight downloads, validation-split Token F1 evaluation, and deployment controls.'}
                    </p>
                  </div>
                  <div className="pt-2 border-t border-neutral-800 flex items-center justify-between text-xs font-mono text-neutral-400">
                    <span className="tabular-nums">{models.length} Persisted Models</span>
                    <button
                      onClick={() => setCurrentTab('registry')}
                      className="text-amber-400 hover:underline cursor-pointer"
                    >
                      {isHe ? 'צפה במרשם' : 'Explore'} →
                    </button>
                  </div>
                </div>

                <div className="md:col-span-2 p-6 sm:p-8 bg-neutral-900/90 border border-neutral-800 rounded-2xl flex flex-col justify-between relative overflow-hidden group">
                  <div className="relative z-10 space-y-3 max-w-lg">
                    <span className="text-xs font-mono text-sky-400 uppercase">04. Isolated Inference</span>
                    <h3 className="text-xl sm:text-2xl font-bold text-white tracking-tight">
                      {isHe ? 'מגרש הסקה מבודד ושרתי Ollama/Gemini' : 'Local LoRA Weights, Ollama & Opt-In Gemini'}
                    </h3>
                    <p className="text-xs sm:text-sm text-neutral-400 leading-relaxed">
                      {isHe
                        ? 'הסקה מקומית על משקלי LoRA ללא שליחת נתונים החוצה כברירת מחדל, עם חיבור מפורש בלבד לספקים חיצוניים.'
                        : 'Runs trained local adapter weights isolated on the host by default, with SSE streaming and explicit opt-in toggles for external APIs.'}
                    </p>
                    <div className="pt-4 flex items-center gap-3">
                      <button
                        onClick={() => setCurrentTab('playground')}
                        className="inline-flex items-center gap-2 px-4 py-2 text-xs font-semibold text-neutral-950 bg-amber-400 hover:bg-amber-300 rounded-lg cursor-pointer"
                      >
                        <Play className="w-3.5 h-3.5 fill-current" />
                        <span>{isHe ? 'פתח מגרש הסקה' : 'Open Inference Playground'}</span>
                      </button>
                    </div>
                  </div>
                  <div className="mt-6 md:mt-0 md:absolute md:right-0 md:bottom-0 md:w-80 md:h-full opacity-40 group-hover:opacity-60 transition-opacity pointer-events-none">
                    <img
                      src="/src/assets/images/spark_gpu_cluster_1793120370478.jpg"
                      alt="Compute cluster"
                      className="w-full h-full object-cover rounded-xl"
                      referrerPolicy="no-referrer"
                    />
                  </div>
                </div>
              </div>

              <div className="p-8 bg-gradient-to-r from-neutral-900 via-neutral-900 to-amber-950/40 border border-neutral-800 rounded-2xl flex flex-col md:flex-row items-center justify-between gap-6">
                <div className="space-y-2 text-left">
                  <span className="text-xs font-mono text-amber-400 uppercase tracking-widest">
                    {isHe ? 'התחל היום – רישיון מלא' : 'Start Today – Full Platform License'}
                  </span>
                  <h3 className="text-2xl font-bold text-white tracking-tight">
                    {isHe ? '$310 תשלום חד-פעמי + $50 לחודש תמיכה אופציונלית' : '$310 One-Time Course & Engine License'}
                  </h3>
                  <p className="text-xs text-neutral-400 max-w-xl font-mono">
                    {isHe
                      ? 'כולל סביבת הרצה מלאה, תבניות Docker ו-Terraform ואפשרות בדיקה מקומית.'
                      : 'Includes full source codebase, Docker & Terraform cluster templates, Stripe Checkout integration, and Dev Test billing sandbox.'}
                  </p>
                </div>

                <button
                  onClick={() => setCurrentTab('checkout')}
                  className="px-6 py-3.5 text-xs font-bold text-neutral-950 bg-amber-400 hover:bg-amber-300 rounded-xl cursor-pointer whitespace-nowrap"
                >
                  {isHe ? 'עבור לתשלום ($310)' : 'Open Checkout ($310)'}
                </button>
              </div>
            </section>
          </div>
        )}

        {requiresSignInGate && (
          <section className="max-w-xl mx-auto px-4 py-16">
            <div className="bg-neutral-900 border border-neutral-800 rounded-2xl p-8 text-center space-y-4">
              <Lock className="w-10 h-10 text-amber-400 mx-auto" />
              <h2 className="text-xl font-bold text-white">
                {isHe ? 'נדרשת התחברות לסביבת העבודה' : 'Sign In Required for Workspace Resources'}
              </h2>
              <p className="text-xs text-neutral-400 font-mono leading-relaxed">
                Datasets, training jobs, model weights, and inference requests are tenant-scoped and protected by scrypt session & API key authentication. Sign in or claim the initial Admin workspace to continue.
              </p>
              <button
                onClick={() => setCurrentTab('login')}
                className="px-6 py-2.5 text-xs font-semibold text-neutral-950 bg-amber-400 hover:bg-amber-300 rounded-lg cursor-pointer"
              >
                {isHe ? 'עבור לעמוד ההתחברות' : 'Open Sign In / Setup Portal'}
              </button>
            </div>
          </section>
        )}

        {!requiresSignInGate && currentTab === 'pipeline' && (
          <section className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8 space-y-6">
            <PipelineStatus
              dataset={activeDataset}
              activeStep={pipelineStep}
              onJumpToStep={setPipelineStep}
              onJumpToRegistry={() => setCurrentTab('registry')}
              onDatasetRefreshed={handleDatasetUpdated}
              lang={lang}
              refreshTrigger={models.length}
            />

            <div className="grid grid-cols-2 sm:grid-cols-4 gap-1 p-1 bg-neutral-900 border border-neutral-800 rounded-xl max-w-2xl">
              <button
                onClick={() => setPipelineStep('datasets')}
                className={`py-2 text-xs font-mono font-medium rounded-lg cursor-pointer ${
                  pipelineStep === 'datasets' ? 'bg-amber-400 text-neutral-950 font-bold' : 'text-neutral-400 hover:text-white'
                }`}
              >
                1. {isHe ? 'מאגר נתונים' : 'Dataset Ingest'}
              </button>
              <button
                onClick={() => setPipelineStep('pii')}
                className={`py-2 text-xs font-mono font-medium rounded-lg cursor-pointer ${
                  pipelineStep === 'pii' ? 'bg-amber-400 text-neutral-950 font-bold' : 'text-neutral-400 hover:text-white'
                }`}
              >
                2. {isHe ? 'שער PII ורישוי' : 'PII & License'}
              </button>
              <button
                onClick={() => setPipelineStep('prep')}
                className={`py-2 text-xs font-mono font-medium rounded-lg cursor-pointer ${
                  pipelineStep === 'prep' ? 'bg-amber-400 text-neutral-950 font-bold' : 'text-neutral-400 hover:text-white'
                }`}
              >
                3. {isHe ? 'הכנה ופיצול' : 'Prep & Split'}
              </button>
              <button
                onClick={() => setPipelineStep('train')}
                className={`py-2 text-xs font-mono font-medium rounded-lg cursor-pointer ${
                  pipelineStep === 'train' ? 'bg-amber-400 text-neutral-950 font-bold' : 'text-neutral-400 hover:text-white'
                }`}
              >
                4. {isHe ? 'אימון LoRA' : 'CPU LoRA Train'}
              </button>
            </div>

            {pipelineStep === 'datasets' && (
              <DatasetManager
                datasets={datasets}
                activeDatasetId={activeDatasetId}
                onSelectDataset={(id) => setActiveDatasetId(id)}
                onUploadDataset={handleDatasetUpdated}
                onDeleteDataset={handleDeleteDataset}
                onNavigateToPII={(id) => {
                  setActiveDatasetId(id);
                  setPipelineStep('pii');
                }}
                onNavigateToPrep={(id) => {
                  setActiveDatasetId(id);
                  setPipelineStep('prep');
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
                currentUser={currentUser}
                onDatasetUpdated={handleDatasetUpdated}
                onProceedToPrep={(id) => {
                  setActiveDatasetId(id);
                  setPipelineStep('prep');
                }}
                lang={lang}
              />
            )}

            {pipelineStep === 'prep' && (
              <DataPrepPanel
                dataset={activeDataset}
                onDatasetUpdated={handleDatasetUpdated}
                onNavigateToPII={(id) => {
                  setActiveDatasetId(id);
                  setPipelineStep('pii');
                }}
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
                onJobUpdated={loadWorkspaceData}
                onTrainingComplete={handleTrainingComplete}
                onOpenPlayground={handleLaunchInference}
                onNavigateToPrep={(id) => {
                  setActiveDatasetId(id);
                  setPipelineStep('prep');
                }}
                lang={lang}
              />
            )}
          </section>
        )}

        {!requiresSignInGate && currentTab === 'registry' && (
          <section className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8">
            <ModelRegistry
              models={models}
              deployments={deployments}
              activeModelId={activeModelId}
              onSelectModel={(id) => setActiveModelId(id)}
              onModelsChanged={loadWorkspaceData}
              onDeploymentsChanged={loadWorkspaceData}
              onLaunchInference={handleLaunchInference}
              lang={lang}
            />
          </section>
        )}

        {!requiresSignInGate && currentTab === 'playground' && (
          <section className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8">
            <InferencePlayground
              models={models}
              activeModelId={activeModelId}
              onSelectModel={(id) => setActiveModelId(id)}
              lang={lang}
            />
          </section>
        )}

        {currentTab === 'test_suite' && (
          <section className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8 space-y-6">
            <ComprehensiveTestSuite
              lang={lang}
              currentUser={currentUser}
              onNavigateLogin={() => setCurrentTab('login')}
              initialCategory={diagnosticFilter}
            />
          </section>
        )}

        {currentTab === 'architecture' && (
          <section className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8 space-y-6">
            <ArchitectureDiagram
              lang={lang}
              onOpenDiagnostics={(cat) => {
                setDiagnosticFilter(cat || 'ALL');
                setCurrentTab('test_suite');
              }}
            />
          </section>
        )}

        {!requiresSignInGate && currentTab === 'admin' && (
          <section className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8">
            {currentUser?.role === 'admin' ? (
              <AdminDashboard lang={lang} />
            ) : (
              <div className="p-8 bg-neutral-900 border border-neutral-800 rounded-xl text-center text-xs font-mono text-rose-300 flex items-center justify-center gap-2">
                <Shield className="w-4 h-4" />
                <span>Forbidden: Admin role required.</span>
              </div>
            )}
          </section>
        )}

        {currentTab === 'checkout' && (
          <FullCheckoutPage
            onBack={() => setCurrentTab('3d')}
            onOpenStudio={() => {
              setCurrentTab('pipeline');
              setPipelineStep('datasets');
            }}
            onNavigateLogin={() => setCurrentTab('login')}
            onAuthRefresh={refreshSession}
            currentUser={currentUser}
            lang={lang}
          />
        )}

        {currentTab === 'login' && (
          <FullLoginPage
            onBack={() => setCurrentTab('3d')}
            lang={lang}
            currentUser={currentUser}
            onAuthChange={handleAuthChange}
            onNavigateTab={(t) => setCurrentTab(t)}
            datasetCount={datasets.length}
            modelCount={models.length}
          />
        )}
      </main>

      <footer className="border-t border-neutral-800 bg-neutral-950 py-10 mt-16">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 flex flex-col md:flex-row items-center justify-between gap-6 text-xs text-neutral-400 font-mono">
          <div className="flex items-center gap-2">
            <span className="font-bold text-white tracking-tight">SparkAI</span>
            <span className="text-amber-400">זַהַר‑איי</span>
            <span aria-hidden="true">·</span>
            <span>“every dataset, every model, one flicker of brilliance.”</span>
          </div>

          <div className="flex items-center gap-6">
            <button onClick={() => setIsApiDocsOpen(true)} className="hover:text-amber-400 cursor-pointer">
              API Reference
            </button>
            <button onClick={() => setCurrentTab('test_suite')} className="hover:text-amber-400 cursor-pointer">
              Live Diagnostics
            </button>
            <button onClick={() => setCurrentTab('architecture')} className="hover:text-amber-400 cursor-pointer">
              System Architecture
            </button>
            <button onClick={() => setCurrentTab('checkout')} className="hover:text-amber-400 cursor-pointer">
              $310 Engine License
            </button>
          </div>
        </div>
      </footer>

      <ApiDocsModal isOpen={isApiDocsOpen} onClose={() => setIsApiDocsOpen(false)} lang={lang} />
      </div>
    </ErrorBoundary>
  );
}
