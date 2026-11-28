import React from 'react';
import { Language } from '../types';
import { ArrowRight, Check } from 'lucide-react';

interface PricingSectionProps {
  isOpen: boolean;
  onClose: () => void;
  onProceedToCheckout: () => void;
  lang: Language;
}

export const PricingSection: React.FC<PricingSectionProps> = ({
  isOpen,
  onClose,
  onProceedToCheckout,
  lang,
}) => {
  if (!isOpen) return null;
  const isHe = lang === 'he';

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/80 overflow-y-auto">
      <div className="w-full max-w-xl bg-neutral-900 border border-neutral-700 rounded-2xl shadow-2xl p-6 sm:p-8 space-y-6 relative">
        <button
          onClick={onClose}
          className="absolute top-5 right-5 text-neutral-400 hover:text-white text-base cursor-pointer p-1"
        >
          ✕
        </button>

        <div className="text-center space-y-2 border-b border-neutral-800 pb-5">
          <span className="text-xs font-mono uppercase text-amber-400 tracking-wider">
            {isHe ? 'רישיון מנוע SparkAI' : 'SparkAI Engine License'}
          </span>
          <h2 className="text-2xl font-extrabold text-white tracking-tight">
            $310 One-Time + Optional $50/mo Support
          </h2>
        </div>

        <div className="space-y-2 text-xs font-mono text-neutral-300">
          <div className="flex items-center gap-2">
            <Check className="w-4 h-4 text-amber-400 shrink-0" />
            <span>Persisted SQLite + local disk CPU LoRA fine-tuning engine</span>
          </div>
          <div className="flex items-center gap-2">
            <Check className="w-4 h-4 text-amber-400 shrink-0" />
            <span>PII & license gate, SHA-256 artifact registry & isolated inference</span>
          </div>
          <div className="flex items-center gap-2">
            <Check className="w-4 h-4 text-amber-400 shrink-0" />
            <span>Docker Compose, FastAPI &amp; Terraform deployment templates</span>
          </div>
          <p className="pt-2 text-[11px] text-neutral-500">
            Excludes external cloud GPU credits, external Gemini API tokens, and third-party hosting bills.
          </p>
        </div>

        <div className="flex justify-end gap-3 pt-2 border-t border-neutral-800">
          <button
            onClick={onClose}
            className="px-4 py-2 text-xs font-mono text-neutral-400 hover:text-white cursor-pointer"
          >
            Close
          </button>
          <button
            onClick={() => {
              onClose();
              onProceedToCheckout();
            }}
            className="inline-flex items-center gap-2 px-5 py-2.5 text-xs font-semibold text-neutral-950 bg-amber-400 hover:bg-amber-300 rounded-lg cursor-pointer"
          >
            <span>Open Full Checkout</span>
            <ArrowRight className="w-4 h-4" />
          </button>
        </div>
      </div>
    </div>
  );
};
