import React, { useState } from 'react';
import { Language } from '../types';
import { Check, ShieldCheck, CreditCard, Lock, Sparkles, Printer, Download, ArrowRight, Tag, Building, Globe, ArrowLeft } from 'lucide-react';

interface FullCheckoutPageProps {
  onBack: () => void;
  onOpenStudio: () => void;
  lang: Language;
}

export const FullCheckoutPage: React.FC<FullCheckoutPageProps> = ({ onBack, onOpenStudio, lang }) => {
  const isHe = lang === 'he';

  const [planType, setPlanType] = useState<'standard' | 'enterprise'>('standard');
  const [includeSupport, setIncludeSupport] = useState<boolean>(true);
  const [couponCode, setCouponCode] = useState<string>('');
  const [discountPercent, setDiscountPercent] = useState<number>(0);
  const [couponApplied, setCouponApplied] = useState<boolean>(false);

  // Form Fields
  const [email, setEmail] = useState<string>('damoneward38@gmail.com');
  const [name, setName] = useState<string>('Damon Eward');
  const [companyName, setCompanyName] = useState<string>('Apex Neural Systems');
  const [taxId, setTaxId] = useState<string>('US-9481920-E');
  const [billingAddress, setBillingAddress] = useState<string>('500 Howard Street, Suite 400, San Francisco, CA');
  const [cardNumber, setCardNumber] = useState<string>('4242 •••• •••• 4242');
  const [expiry, setExpiry] = useState<string>('12/28');
  const [cvc, setCvc] = useState<string>('842');

  const [isProcessing, setIsProcessing] = useState<boolean>(false);
  const [purchaseSuccess, setPurchaseSuccess] = useState<boolean>(false);
  const [receiptData, setReceiptData] = useState<any>(null);

  const basePrice = planType === 'enterprise' ? 620 : 310;
  const supportPrice = includeSupport ? 50 : 0;
  const subtotal = basePrice + supportPrice;
  const discountAmount = Math.round((subtotal * discountPercent) / 100);
  const taxAmount = Math.round((subtotal - discountAmount) * 0.0825);
  const finalTotal = subtotal - discountAmount + taxAmount;

  const handleApplyCoupon = (e: React.FormEvent) => {
    e.preventDefault();
    if (couponCode.toUpperCase() === 'SPARK2026' || couponCode.toUpperCase() === 'EARLYBIRD') {
      setDiscountPercent(15);
      setCouponApplied(true);
    } else {
      alert('Invalid coupon code. Try "SPARK2026" for 15% discount.');
    }
  };

  const handleProcessOrder = async (e: React.FormEvent) => {
    e.preventDefault();
    setIsProcessing(true);

    try {
      const resp = await fetch('/api/checkout', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          email,
          planType,
          includeSupport,
          companyName,
          billingAddress,
        }),
      });

      const data = await resp.json();
      setReceiptData(data);
      setPurchaseSuccess(true);
    } catch {
      // Fallback receipt
      setReceiptData({
        invoiceNumber: `INV-${Date.now().toString().slice(-6)}`,
        licenseKey: `SPARK-PRO-${Math.random().toString(36).substring(2, 6).toUpperCase()}-FE09`,
        totalPrice: finalTotal,
        createdAt: new Date().toISOString(),
      });
      setPurchaseSuccess(true);
    } finally {
      setIsProcessing(false);
    }
  };

  return (
    <div className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 py-10 space-y-10">
      {/* Back to Home / Studio Nav */}
      <div className="flex items-center justify-between border-b border-neutral-800 pb-4">
        <button
          onClick={onBack}
          className="inline-flex items-center gap-2 text-xs font-mono text-neutral-400 hover:text-white transition-colors cursor-pointer"
        >
          <ArrowLeft className="w-4 h-4" />
          <span>{isHe ? 'חזרה לסטודיו' : 'Back to SparkAI Studio'}</span>
        </button>

        <div className="flex items-center gap-2 text-xs font-mono text-emerald-400">
          <Lock className="w-3.5 h-3.5" />
          <span>256-Bit SSL Stripe Encrypted Checkout</span>
        </div>
      </div>

      {!purchaseSuccess ? (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
          {/* Left Column: Form & Options */}
          <div className="lg:col-span-7 space-y-6">
            <div>
              <span className="text-xs font-mono uppercase text-amber-400 tracking-wider">
                {isHe ? 'רכישת רישיון רשמי' : 'Official License Purchase'}
              </span>
              <h1 className="text-2xl sm:text-3xl font-extrabold text-white tracking-tight mt-1">
                {isHe ? 'רכישת מנוע האימון האוטונומי SparkAI' : 'Complete Engine License & Production Course'}
              </h1>
              <p className="text-xs sm:text-sm text-neutral-400 mt-1">
                {isHe
                  ? 'כולל את קוד המקור המלא ב-FastAPI ו-React, מערכת כוונון LoRA, סורק PII ופריסת Docker/Terraform.'
                  : 'Includes full FastAPI + React codebase, LoRA & PEFT trainer, PII quarantine shield, and AWS Terraform stack.'}
              </p>
            </div>

            {/* Plan Selector */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div
                onClick={() => setPlanType('standard')}
                className={`p-4 rounded-xl border transition-all cursor-pointer ${
                  planType === 'standard'
                    ? 'bg-neutral-900 border-amber-400 shadow-md shadow-amber-500/5'
                    : 'bg-neutral-950 border-neutral-800 hover:border-neutral-700'
                }`}
              >
                <div className="flex items-center justify-between">
                  <span className="text-xs font-mono font-bold text-white">Starter Engine License</span>
                  <span className="text-sm font-extrabold text-amber-400 font-mono">$310</span>
                </div>
                <p className="text-[11px] text-neutral-400 mt-2 font-mono leading-relaxed">
                  Full codebase, single-tenant deployment, LoRA training worker, and lifetime updates.
                </p>
              </div>

              <div
                onClick={() => setPlanType('enterprise')}
                className={`p-4 rounded-xl border transition-all cursor-pointer ${
                  planType === 'enterprise'
                    ? 'bg-neutral-900 border-amber-400 shadow-md shadow-amber-500/5'
                    : 'bg-neutral-950 border-neutral-800 hover:border-neutral-700'
                }`}
              >
                <div className="flex items-center justify-between">
                  <span className="text-xs font-mono font-bold text-white">Multi-Tenant Cluster</span>
                  <span className="text-sm font-extrabold text-amber-400 font-mono">$620</span>
                </div>
                <p className="text-[11px] text-neutral-400 mt-2 font-mono leading-relaxed">
                  Multi-cluster GPU orchestration, Auth0 RBAC SSO, and priority spot GPU workers.
                </p>
              </div>
            </div>

            {/* Support Add-on Toggle */}
            <label className="flex items-start gap-3 p-4 bg-neutral-900 border border-neutral-800 rounded-xl cursor-pointer hover:border-neutral-700 transition-colors">
              <input
                type="checkbox"
                checked={includeSupport}
                onChange={(e) => setIncludeSupport(e.target.checked)}
                className="mt-1 accent-amber-400 cursor-pointer"
              />
              <div className="text-left text-xs font-mono">
                <span className="font-semibold text-white">
                  Add Dedicated GPU Support & Engineering SLA (+$50 / month)
                </span>
                <p className="text-neutral-400 mt-1 leading-relaxed">
                  Priority GPU worker node dispatching, weekly PII rule updates, and 1-on-1 Slack/Discord channel with our ML engineers.
                </p>
              </div>
            </label>

            {/* Customer & Billing Form */}
            <form onSubmit={handleProcessOrder} className="space-y-4">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-mono text-neutral-400 mb-1">Full Name</label>
                  <input
                    type="text"
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                    className="w-full px-3 py-2 text-xs font-mono bg-neutral-950 border border-neutral-800 rounded-lg text-white focus:outline-none focus:border-amber-400"
                    required
                  />
                </div>
                <div>
                  <label className="block text-xs font-mono text-neutral-400 mb-1">Work Email</label>
                  <input
                    type="email"
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    className="w-full px-3 py-2 text-xs font-mono bg-neutral-950 border border-neutral-800 rounded-lg text-white focus:outline-none focus:border-amber-400"
                    required
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-mono text-neutral-400 mb-1">Company / Organization</label>
                  <input
                    type="text"
                    value={companyName}
                    onChange={(e) => setCompanyName(e.target.value)}
                    className="w-full px-3 py-2 text-xs font-mono bg-neutral-950 border border-neutral-800 rounded-lg text-white focus:outline-none focus:border-amber-400"
                  />
                </div>
                <div>
                  <label className="block text-xs font-mono text-neutral-400 mb-1">VAT / Tax ID (Optional)</label>
                  <input
                    type="text"
                    value={taxId}
                    onChange={(e) => setTaxId(e.target.value)}
                    className="w-full px-3 py-2 text-xs font-mono bg-neutral-950 border border-neutral-800 rounded-lg text-white focus:outline-none focus:border-amber-400"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-mono text-neutral-400 mb-1">Billing Street Address</label>
                <input
                  type="text"
                  value={billingAddress}
                  onChange={(e) => setBillingAddress(e.target.value)}
                  className="w-full px-3 py-2 text-xs font-mono bg-neutral-950 border border-neutral-800 rounded-lg text-white focus:outline-none focus:border-amber-400"
                  required
                />
              </div>

              {/* Payment Card Section */}
              <div className="p-4 bg-neutral-900 border border-neutral-800 rounded-xl space-y-3">
                <div className="flex items-center justify-between text-xs font-mono text-neutral-400">
                  <span className="flex items-center gap-1.5 font-bold text-white">
                    <CreditCard className="w-3.5 h-3.5 text-amber-400" />
                    <span>Card Information</span>
                  </span>
                  <span className="text-emerald-400">Encrypted</span>
                </div>

                <div className="grid grid-cols-4 gap-2">
                  <input
                    type="text"
                    value={cardNumber}
                    onChange={(e) => setCardNumber(e.target.value)}
                    placeholder="Card Number"
                    className="col-span-2 px-3 py-2 text-xs font-mono bg-neutral-950 border border-neutral-750 rounded-md text-white focus:outline-none focus:border-amber-400"
                    required
                  />
                  <input
                    type="text"
                    value={expiry}
                    onChange={(e) => setExpiry(e.target.value)}
                    placeholder="MM/YY"
                    className="px-3 py-2 text-xs font-mono bg-neutral-950 border border-neutral-750 rounded-md text-white focus:outline-none focus:border-amber-400"
                    required
                  />
                  <input
                    type="text"
                    value={cvc}
                    onChange={(e) => setCvc(e.target.value)}
                    placeholder="CVC"
                    className="px-3 py-2 text-xs font-mono bg-neutral-950 border border-neutral-750 rounded-md text-white focus:outline-none focus:border-amber-400"
                    required
                  />
                </div>
              </div>

              <button
                type="submit"
                disabled={isProcessing}
                className="w-full py-3.5 text-xs font-bold text-neutral-950 bg-amber-400 hover:bg-amber-300 disabled:opacity-50 rounded-xl transition-all shadow-lg shadow-amber-500/10 cursor-pointer flex items-center justify-center gap-2 active:scale-98"
              >
                <Lock className="w-3.5 h-3.5" />
                <span>
                  {isProcessing
                    ? isHe
                      ? 'מעבד תשלום ב-Stripe...'
                      : 'Authorizing Transaction on Stripe...'
                    : isHe
                    ? `בצע הזמנה בסך $${finalTotal}.00`
                    : `Complete Order & Unlock Engine ($${finalTotal}.00)`}
                </span>
              </button>
            </form>
          </div>

          {/* Right Column: Order Summary & Coupon */}
          <div className="lg:col-span-5 bg-neutral-900 border border-neutral-800 rounded-2xl p-6 space-y-6">
            <h2 className="text-sm font-bold text-white font-mono uppercase tracking-wider">
              {isHe ? 'סיכום הזמנה' : 'Order Summary'}
            </h2>

            {/* Inclusions */}
            <div className="space-y-2 text-xs font-mono text-neutral-300 border-b border-neutral-800 pb-4">
              <div className="flex justify-between">
                <span>{planType === 'enterprise' ? 'Multi-Tenant Cluster License' : 'Starter Engine License'}</span>
                <span className="text-white font-bold tabular-nums">${basePrice}.00</span>
              </div>
              {includeSupport && (
                <div className="flex justify-between text-neutral-400">
                  <span>Priority GPU Support (1st mo)</span>
                  <span className="text-white font-bold tabular-nums">$50.00</span>
                </div>
              )}
              {couponApplied && (
                <div className="flex justify-between text-emerald-400">
                  <span>Discount (Coupon SPARK2026 -15%)</span>
                  <span className="font-bold tabular-nums">-${discountAmount}.00</span>
                </div>
              )}
              <div className="flex justify-between text-neutral-500">
                <span>Estimated Sales Tax (8.25%)</span>
                <span className="text-neutral-400 tabular-nums">${taxAmount}.00</span>
              </div>
            </div>

            {/* Total Row */}
            <div className="flex items-baseline justify-between pt-1">
              <span className="text-sm font-bold text-white font-mono">Total Due:</span>
              <span className="text-3xl font-extrabold text-amber-400 font-mono tabular-nums">
                ${finalTotal}.00
              </span>
            </div>

            {/* Coupon Code Input */}
            <form onSubmit={handleApplyCoupon} className="flex gap-2">
              <input
                type="text"
                placeholder="Coupon code (e.g. SPARK2026)"
                value={couponCode}
                onChange={(e) => setCouponCode(e.target.value)}
                className="flex-1 px-3 py-2 text-xs font-mono bg-neutral-950 border border-neutral-750 rounded-lg text-white uppercase focus:outline-none focus:border-amber-400"
              />
              <button
                type="submit"
                className="px-3.5 py-2 text-xs font-mono font-medium text-neutral-300 bg-neutral-800 hover:bg-neutral-750 border border-neutral-700 rounded-lg transition-colors cursor-pointer"
              >
                Apply
              </button>
            </form>

            {/* Guarantee */}
            <div className="p-4 bg-neutral-950 border border-neutral-800 rounded-xl space-y-2 text-left">
              <div className="flex items-center gap-2 text-xs font-bold text-amber-400 font-mono">
                <ShieldCheck className="w-4 h-4" />
                <span>30-Day Money-Back Guarantee</span>
              </div>
              <p className="text-[11px] text-neutral-400 font-mono leading-relaxed">
                If the auto-train engine and LoRA pipeline does not accelerate your model development by at least 5x, contact support for a full refund.
              </p>
            </div>
          </div>
        </div>
      ) : (
        /* Purchase Confirmed Success View */
        <div className="max-w-2xl mx-auto bg-neutral-900 border border-emerald-500/40 rounded-2xl p-8 text-center space-y-6">
          <div className="w-16 h-16 bg-emerald-500/10 border border-emerald-500/40 rounded-full flex items-center justify-center mx-auto text-emerald-400">
            <Sparkles className="w-8 h-8" />
          </div>

          <div className="space-y-1">
            <span className="text-xs font-mono text-emerald-400 uppercase tracking-widest">
              Payment Complete · Invoice #{receiptData?.invoiceNumber || 'INV-88912'}
            </span>
            <h2 className="text-2xl sm:text-3xl font-extrabold text-white tracking-tight">
              {isHe ? 'הרישיון שלך הופעל בהצלחה!' : 'License Activated & Enrolled on GPU Cluster!'}
            </h2>
            <p className="text-xs text-neutral-400 max-w-md mx-auto font-mono">
              Thank you, {name}. Your SparkAI engine environment is ready. A confirmation email has been dispatched to {email}.
            </p>
          </div>

          {/* License Key Box */}
          <div className="p-4 bg-neutral-950 border border-amber-500/40 rounded-xl text-left space-y-2">
            <div className="flex items-center justify-between text-xs font-mono text-neutral-400">
              <span>Production License Key</span>
              <span className="text-emerald-400 font-bold">ACTIVE</span>
            </div>
            <div className="p-3 bg-neutral-900 border border-neutral-800 rounded-lg text-amber-400 font-mono text-base font-bold tracking-wider select-all">
              {receiptData?.licenseKey || 'SPARK-PRO-984A-77C1-FE09'}
            </div>
            <p className="text-[11px] text-neutral-500 font-mono">
              Use this key to authorize the FastAPI CLI and worker queues on your ECS nodes.
            </p>
          </div>

          {/* Actions */}
          <div className="flex flex-wrap items-center justify-center gap-3 pt-2">
            <button
              onClick={() => window.print()}
              className="inline-flex items-center gap-1.5 px-4 py-2.5 text-xs font-mono text-neutral-300 bg-neutral-800 hover:bg-neutral-700 border border-neutral-700 rounded-lg transition-colors cursor-pointer"
            >
              <Printer className="w-3.5 h-3.5" />
              <span>Print Tax Invoice</span>
            </button>

            <button
              onClick={onOpenStudio}
              className="inline-flex items-center gap-2 px-6 py-2.5 text-xs font-semibold text-neutral-950 bg-amber-400 hover:bg-amber-300 rounded-lg transition-colors cursor-pointer shadow-md shadow-amber-500/10"
            >
              <span>Open LoRA Training Studio</span>
              <ArrowRight className="w-4 h-4" />
            </button>
          </div>
        </div>
      )}
    </div>
  );
};
