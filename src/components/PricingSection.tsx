import React, { useState } from 'react';
import { Language } from '../types';
import { Check, ShieldCheck, Zap, CreditCard, Lock, Sparkles, Printer, Download } from 'lucide-react';

interface PricingSectionProps {
  isOpen: boolean;
  onClose: () => void;
  lang: Language;
}

export const PricingSection: React.FC<PricingSectionProps> = ({ isOpen, onClose, lang }) => {
  const isHe = lang === 'he';

  const [includeSupport, setIncludeSupport] = useState<boolean>(true);
  const [email, setEmail] = useState<string>('alex.chen@enterprise.io');
  const [cardNumber, setCardNumber] = useState<string>('4242 •••• •••• 4242');
  const [isProcessing, setIsProcessing] = useState<boolean>(false);
  const [purchaseSuccess, setPurchaseSuccess] = useState<boolean>(false);
  const [licenseKey, setLicenseKey] = useState<string>('');

  const totalPrice = 310 + (includeSupport ? 50 : 0);

  const handleCheckout = (e: React.FormEvent) => {
    e.preventDefault();
    setIsProcessing(true);

    setTimeout(() => {
      const generatedKey = `SPARK-${Math.random().toString(36).substring(2, 6).toUpperCase()}-${Math.random().toString(36).substring(2, 6).toUpperCase()}-${Math.random().toString(36).substring(2, 6).toUpperCase()}`;
      setLicenseKey(generatedKey);
      setIsProcessing(false);
      setPurchaseSuccess(true);
    }, 1200);
  };

  const handlePrint = () => {
    window.print();
  };

  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/80 backdrop-blur-sm overflow-y-auto">
      <div className="w-full max-w-2xl bg-neutral-900 border border-neutral-750 rounded-2xl shadow-2xl p-6 sm:p-8 space-y-6 relative my-8">
        {/* Close Button */}
        <button
          onClick={onClose}
          className="absolute top-5 right-5 text-neutral-400 hover:text-white text-base cursor-pointer p-1"
        >
          ✕
        </button>

        {!purchaseSuccess ? (
          <div>
            {/* Header */}
            <div className="text-center space-y-2 border-b border-neutral-800 pb-5">
              <span className="text-xs font-mono uppercase text-amber-400 tracking-wider">
                {isHe ? 'רישיון מנוע מלא + קורס מעשי' : 'Engine License & Production Course'}
              </span>
              <h2 className="text-2xl sm:text-3xl font-extrabold text-white tracking-tight">
                {isHe ? 'התחל היום עם זַהַר-איי (SparkAI)' : 'Turn Raw Data into Fine-Tuned AI Power'}
              </h2>
              <p className="text-xs sm:text-sm text-neutral-400 max-w-lg mx-auto">
                {isHe
                  ? 'ללא קוד מסובך, ללא הסתבכות עם GPU – רק $310 שמעניקים לך מודל משלך, סטודיו 3D ומגרש הסקה מבודד.'
                  : 'No manual GPU hassle. A $310 course and license that hands you your own auto-train engine, 3D demo, and 24/7 inference playground.'}
              </p>
            </div>

            {/* Inclusions List */}
            <div className="py-4 space-y-2 text-xs font-mono text-neutral-300">
              <div className="flex items-center gap-2">
                <Check className="w-4 h-4 text-amber-400 shrink-0" />
                <span>1-Hour Fine-Tune Engine – Parameter-efficient LoRA & PEFT runtime</span>
              </div>
              <div className="flex items-center gap-2">
                <Check className="w-4 h-4 text-amber-400 shrink-0" />
                <span>Built-in PII & Open-Source Copyleft License scanner with auto-masking</span>
              </div>
              <div className="flex items-center gap-2">
                <Check className="w-4 h-4 text-amber-400 shrink-0" />
                <span>Cryptographic Model Registry with SHA-256 weight verification & S3 vault</span>
              </div>
              <div className="flex items-center gap-2">
                <Check className="w-4 h-4 text-amber-400 shrink-0" />
                <span>Docker, Terraform AWS ECS, and FastAPI backend complete codebase</span>
              </div>
            </div>

            {/* Checkout Form */}
            <form onSubmit={handleCheckout} className="space-y-4 pt-4 border-t border-neutral-800">
              {/* Add-on Checkbox */}
              <label className="flex items-start gap-3 p-3 bg-neutral-950 border border-neutral-800 rounded-xl cursor-pointer hover:border-neutral-700 transition-colors">
                <input
                  type="checkbox"
                  checked={includeSupport}
                  onChange={(e) => setIncludeSupport(e.target.checked)}
                  className="mt-0.5 accent-amber-400 cursor-pointer"
                />
                <div className="text-left text-xs">
                  <span className="font-semibold text-white font-mono">
                    {isHe ? 'הוסף חבילת תמיכה מורחבת (+$50 לחודש)' : 'Add Dedicated Cloud Support (+$50 / month)'}
                  </span>
                  <p className="text-neutral-400 mt-0.5 font-mono">
                    {isHe
                      ? 'הקצאת שרתי GPU עדיפותיים, סיוע בהתאמת היפר-פרמטרים וערוץ ישיר עם מהנדסי ML.'
                      : 'Priority GPU worker allocation on AWS, weekly PII rule updates, and direct engineering channel.'}
                  </p>
                </div>
              </label>

              {/* Email */}
              <div>
                <label className="block text-xs font-mono text-neutral-400 mb-1">
                  {isHe ? 'כתובת דוא"ל לרישיון' : 'Licensee Email'}
                </label>
                <input
                  type="email"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  className="w-full px-3 py-2 text-xs font-mono bg-neutral-950 border border-neutral-700 rounded-lg text-white focus:outline-none focus:border-amber-400"
                  required
                />
              </div>

              {/* Mock Stripe Payment Card */}
              <div className="p-3 bg-neutral-950 border border-neutral-800 rounded-xl space-y-2">
                <div className="flex items-center justify-between text-xs font-mono text-neutral-400">
                  <span className="flex items-center gap-1.5">
                    <CreditCard className="w-3.5 h-3.5 text-amber-400" />
                    <span>Card Information</span>
                  </span>
                  <span className="text-neutral-500">Stripe 256-bit Encrypted</span>
                </div>
                <div className="grid grid-cols-3 gap-2">
                  <input
                    type="text"
                    value={cardNumber}
                    onChange={(e) => setCardNumber(e.target.value)}
                    className="col-span-2 px-3 py-1.5 text-xs font-mono bg-neutral-900 border border-neutral-750 rounded-md text-white focus:outline-none focus:border-amber-400"
                    placeholder="Card Number"
                    required
                  />
                  <input
                    type="text"
                    defaultValue="10/29"
                    className="px-2 py-1.5 text-xs font-mono bg-neutral-900 border border-neutral-750 rounded-md text-white focus:outline-none focus:border-amber-400"
                    placeholder="MM/YY"
                    required
                  />
                </div>
              </div>

              {/* Total & Action */}
              <div className="pt-2 flex items-center justify-between">
                <div>
                  <span className="text-xs text-neutral-500 font-mono block">Total Due:</span>
                  <span className="text-2xl font-extrabold text-amber-400 font-mono tabular-nums">
                    ${totalPrice}.00
                  </span>
                </div>

                <button
                  type="submit"
                  disabled={isProcessing}
                  className="px-6 py-3 text-xs font-bold text-neutral-950 bg-amber-400 hover:bg-amber-300 disabled:opacity-50 rounded-xl transition-all cursor-pointer shadow-lg shadow-amber-500/10 whitespace-nowrap active:scale-95 flex items-center gap-2"
                >
                  <Lock className="w-3.5 h-3.5" />
                  <span>
                    {isProcessing
                      ? isHe
                        ? 'מעבד עסקה...'
                        : 'Authorizing Card...'
                      : isHe
                      ? `בצע תשלום ($${totalPrice})`
                      : `Pay $${totalPrice}.00 & Access Engine`}
                  </span>
                </button>
              </div>
            </form>
          </div>
        ) : (
          /* Success Receipt Card */
          <div className="space-y-6 text-center py-4">
            <div className="w-14 h-14 bg-emerald-500/10 border border-emerald-500/40 rounded-full flex items-center justify-center mx-auto text-emerald-400">
              <Sparkles className="w-7 h-7" />
            </div>

            <div className="space-y-1">
              <span className="text-xs font-mono text-emerald-400 uppercase tracking-widest">
                Payment Confirmed · Receipt #SPK-{Date.now().toString().slice(-6)}
              </span>
              <h3 className="text-2xl font-bold text-white tracking-tight">
                {isHe ? 'ברוך הבא ל-SparkAI (זַהַר-איי)' : 'Welcome to SparkAI! License Active.'}
              </h3>
              <p className="text-xs text-neutral-400 max-w-md mx-auto">
                {isHe
                  ? 'הרישיון שלך הונפק בהצלחה. הקוד והסביבה מוכנים לפריסה מיידית.'
                  : 'Your automated fine-tuning engine license has been generated and enrolled on the cluster.'}
              </p>
            </div>

            {/* Generated License Key Box */}
            <div className="p-4 bg-neutral-950 border border-amber-500/40 rounded-xl text-left space-y-2">
              <div className="flex items-center justify-between text-xs font-mono text-neutral-400">
                <span>Enterprise License Key</span>
                <span className="text-emerald-400">ACTIVATED</span>
              </div>
              <div className="p-2.5 bg-neutral-900 border border-neutral-800 rounded-lg text-amber-400 font-mono text-sm tracking-wider font-bold select-all">
                {licenseKey}
              </div>
              <p className="text-[11px] text-neutral-500 font-mono">
                Store this key in your <code className="text-neutral-300">.env</code> as <code className="text-neutral-300">SPARKAI_LICENSE_KEY</code>.
              </p>
            </div>

            {/* Action Buttons */}
            <div className="flex items-center justify-center gap-3 pt-2">
              <button
                onClick={handlePrint}
                className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-mono text-neutral-300 bg-neutral-800 hover:bg-neutral-700 border border-neutral-700 rounded-lg transition-colors cursor-pointer"
              >
                <Printer className="w-3.5 h-3.5" />
                <span>{isHe ? 'הדפס קבלה' : 'Print Invoice'}</span>
              </button>

              <button
                onClick={onClose}
                className="inline-flex items-center gap-1.5 px-6 py-2 text-xs font-semibold text-neutral-950 bg-amber-400 hover:bg-amber-300 rounded-lg transition-colors cursor-pointer"
              >
                <span>{isHe ? 'המשך לפלטפורמה' : 'Open Auto-Train Studio'}</span>
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
};
