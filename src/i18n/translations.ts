export interface Translations {
  brandHebrew: string;
  brandHebrewPronunciation: string;
  brandHebrewMeaning: string;
  brandEnglish: string;
  brandEnglishPronunciation: string;
  brandEnglishTagline: string;
  nav3DCanvas: string;
  navPipeline: string;
  navRegistry: string;
  navPlayground: string;
  navArchitecture: string;
  navPricing: string;
  navApiDocs: string;
  ctaGetStarted: string;
  ctaStartTraining: string;
  coursePrice: string;
  supportPrice: string;
  heroHeadline: string;
  heroSubtitle: string;
  uploadDatasetTitle: string;
  uploadDatasetSubtitle: string;
  dropzoneText: string;
  piiShieldTitle: string;
  piiShieldSubtitle: string;
  fineTuningTitle: string;
  fineTuningSubtitle: string;
  modelRegistryTitle: string;
  modelRegistrySubtitle: string;
  inferencePlaygroundTitle: string;
  inferencePlaygroundSubtitle: string;
  architectureTitle: string;
  architectureSubtitle: string;
}

export const translations: Record<'en' | 'he', Translations> = {
  en: {
    brandHebrew: 'זַהַר‑איי',
    brandHebrewPronunciation: 'zami‑A‑i',
    brandHebrewMeaning: 'Spark AI – the fire that turns data into intelligence',
    brandEnglish: 'SparkAI',
    brandEnglishPronunciation: '/skɑːrp eɪ aɪ/',
    brandEnglishTagline: 'SparkAI – every dataset, every model, one flicker of brilliance.',
    nav3DCanvas: '3D Spark Studio',
    navPipeline: 'Train & Pipeline',
    navRegistry: 'Model Registry',
    navPlayground: 'Live Inference',
    navArchitecture: 'Architecture',
    navPricing: 'Pricing & Course',
    navApiDocs: 'API Docs',
    ctaGetStarted: 'Start for $310',
    ctaStartTraining: 'Run Auto-Train Engine',
    coursePrice: '$310 One-Time',
    supportPrice: '$50 / month optional support',
    heroHeadline: 'Turn Raw Data into Deployed Intelligence in One Click',
    heroSubtitle: 'A unified platform that auto-trains, validates, and deploys fine-tuned AI models. Built-in PII quarantine, LoRA acceleration, immutable registry, and isolated GPU inference.',
    uploadDatasetTitle: 'One-Click Dataset Upload & Verification',
    uploadDatasetSubtitle: 'Drag & drop your CSV or Parquet files. Automatic schema extraction, token counting, and sample inspection.',
    dropzoneText: 'Drag CSV, Parquet, or JSONL file here, or click to browse',
    piiShieldTitle: 'Automated PII & License Detection',
    piiShieldSubtitle: 'Regex & heuristic safety scanner finds sensitive user identifiers, secret tokens, and copyleft licenses before GPU ingestion.',
    fineTuningTitle: 'Fine-Tuning as a Service (FTaaS)',
    fineTuningSubtitle: 'LoRA & PEFT parameter efficient tuning. 10x cheaper than training from scratch with live telemetry & loss tracking.',
    modelRegistryTitle: 'Model Registry & Cryptographic Versioning',
    modelRegistrySubtitle: 'Immutable snapshots, SHA-256 weight digests, S3 checkpoint paths, and governance audit reports.',
    inferencePlaygroundTitle: 'Safe & Isolated Inference Playground',
    inferencePlaygroundSubtitle: 'Chat with your fine-tuned model in real-time or compare side-by-side with the foundation base model.',
    architectureTitle: 'End-to-End Enterprise System Topology',
    architectureSubtitle: 'Production-ready architecture: FastAPI, Auth0, PostgreSQL, RQ worker queues, AWS S3, and ECS GPU inference.'
  },
  he: {
    brandHebrew: 'זַהַר‑איי',
    brandHebrewPronunciation: 'zami‑A‑i',
    brandHebrewMeaning: 'זַהַר‑איי – האש ההופכת נתונים גולמיים לבינה מלאכותית',
    brandEnglish: 'SparkAI',
    brandEnglishPronunciation: '/skɑːrp eɪ aɪ/',
    brandEnglishTagline: 'זַהַר-איי – כל מאגר נתונים, כל מודל, ניצוץ אחד של גאונות.',
    nav3DCanvas: 'סטודיו ניצוץ תלת-ממד',
    navPipeline: 'אימון וצינור עיבוד',
    navRegistry: 'מרשם מודלים',
    navPlayground: 'הסקה חיה',
    navArchitecture: 'ארכיטקטורה',
    navPricing: 'תמחור וקורס',
    navApiDocs: 'תיעוד API',
    ctaGetStarted: 'התחל ב-$310',
    ctaStartTraining: 'הפעל מנוע אימון אוטונומי',
    coursePrice: '$310 תשלום חד-פעמי',
    supportPrice: '$50 / לחודש תמיכה מורחבת',
    heroHeadline: 'הפיכת נתונים גולמיים למודל בינה מוכן לפריסה בלחיצה אחת',
    heroSubtitle: 'פלטפורמה אחידה המאמנת, מאמתת ופורסת מודלי בינה מכווננים. סריקת PII מובנית, כיוונון LoRA מתקדם, מרשם חתום והסקה מבודדת.',
    uploadDatasetTitle: 'העלאת נתונים ואימות בלחיצה אחת',
    uploadDatasetSubtitle: 'גרור ושחרר קבצי CSV, Parquet או JSONL. חילוץ סכמה אוטומטי, ספירת טוקנים ובדיקת דוגמאות.',
    dropzoneText: 'גרור קובץ נתונים לכאן, או לחץ לבחירה מקומית',
    piiShieldTitle: 'זיהוי PII ובדיקת רישיונות אוטומטית',
    piiShieldSubtitle: 'סורק בטיחות לאיתור נתונים אישיים מזהים, מפתחות API ורישיונות קוד פתוח לפני הזנה למעבדי ה-GPU.',
    fineTuningTitle: 'כוונון עדין כשירות (FTaaS)',
    fineTuningSubtitle: 'אימון LoRA & PEFT חסכוני במשאבים. זול פי 10 מאימון מאפס, עם מעקב אובדן וטלמטריה בזמן אמת.',
    modelRegistryTitle: 'מרשם מודלים וניהול גרסאות מאובטח',
    modelRegistrySubtitle: 'תמונות מצב בלתי ניתנות לשינוי, גיבוב SHA-256, נתיבי S3 ודוחות ביקורת ציות רגולטורי.',
    inferencePlaygroundTitle: 'מגרש בדיקות הסקה מאובטח ומבודד',
    inferencePlaygroundSubtitle: 'שוחח עם המודל המכוונן שלך בזמן אמת והשווה ביצועים מול מודל הבסיס זה לצד זה.',
    architectureTitle: 'טופולוגיית מערכת ארגונית מקצה לקצה',
    architectureSubtitle: 'ארכיטקטורה מבצעית מודרנית: FastAPI, Auth0, PostgreSQL, תורי RQ, אחסון S3 ופריסה על גבי ECS GPU.'
  }
};
