import React, { useEffect, useState } from 'react';
import { AuthUser, Language } from '../types';
import { apiFetch } from '../lib/api';
import {
  AlertTriangle,
  ArrowLeft,
  ArrowRight,
  CreditCard,
  FlaskConical,
  Lock,
  Printer,
  RotateCcw,
  ShieldCheck,
  Sparkles,
} from 'lucide-react';

interface FullCheckoutPageProps {
  onBack: () => void;
  onOpenStudio: () => void;
  onNavigateLogin: () => void;
  onAuthRefresh: () => void;
  currentUser: AuthUser | null;
  lang: Language;
}

export const FullCheckoutPage: React.FC<FullCheckoutPageProps> = ({
  onBack,
  onOpenStudio,
  onNavigateLogin,
  onAuthRefresh,
  currentUser,
  lang,
}) => {
  const isHe = lang === 'he';

  const [stripeConfigured, setStripeConfigured] = useState(false);
  const [devTestAvailable, setDevTestAvailable] = useState(true);

  const [planType, setPlanType] = useState<'standard' | 'enterprise'>('standard');
  const [includeSupport, setIncludeSupport] = useState<boolean>(false);
  const [couponCode, setCouponCode] = useState<string>('');
  const [appliedCoupon, setAppliedCoupon] = useState<string>('');
  const [quote, setQuote] = useState({
    basePriceUsd: 310,
    supportUsd: 0,
    subtotalUsd: 310,
    couponApplied: null as string | null,
    discountPercent: 0,
    discountUsd: 0,
    taxUsd: 26,
    totalUsd: 336,
  });

  const [companyName, setCompanyName] = useState<string>(currentUser?.organization || '');
  const [taxId, setTaxId] = useState<string>('');
  const [billingAddress, setBillingAddress] = useState<string>('');

  const [isProcessing, setIsProcessing] = useState<boolean>(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [receiptData, setReceiptData] = useState<any>(null);
  const [history, setHistory] = useState<{ payments: any[]; licenses: any[] }>({ payments: [], licenses: [] });

  useEffect(() => {
    apiFetch<{ stripeConfigured: boolean; devTestModeAvailable: boolean }>('/api/billing/status')
      .then((res) => {
        setStripeConfigured(res.stripeConfigured);
        setDevTestAvailable(res.devTestModeAvailable);
      })
      .catch(() => {});
  }, []);

  useEffect(() => {
    apiFetch<{ quote: typeof quote }>('/api/billing/quote', {
      method: 'POST',
      body: JSON.stringify({ planType, includeSupport, couponCode: appliedCoupon }),
    })
      .then((res) => setQuote(res.quote))
      .catch(() => {});
  }, [planType, includeSupport, appliedCoupon]);

  const loadHistory = async () => {
    if (!currentUser) return;
    try {
      const res = await apiFetch<{ payments: any[]; licenses: any[] }>('/api/billing/history');
      setHistory(res);
    } catch {
      // ignore
    }
  };

  useEffect(() => {
    loadHistory();
  }, [currentUser?.id]);

  const handleApplyCoupon = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    const code = couponCode.trim().toUpperCase();
    const res = await apiFetch<{ quote: typeof quote }>('/api/billing/quote', {
      method: 'POST',
      body: JSON.stringify({ planType, includeSupport, couponCode: code }),
    });
    setQuote(res.quote);
    if (res.quote.couponApplied) {
      setAppliedCoupon(res.quote.couponApplied);
    } else {
      setAppliedCoupon('');
      setErrorMsg('Coupon code not recognized (valid codes: SPARK2026, EARLYBIRD).');
    }
  };

  const handleStripeCheckout = async () => {
    if (!currentUser) {
      onNavigateLogin();
      return;
    }
    setIsProcessing(true);
    setErrorMsg(null);
    try {
      const res = await apiFetch<{ checkoutUrl: string }>('/api/billing/checkout-session', {
        method: 'POST',
        body: JSON.stringify({
          planType,
          includeSupport,
          couponCode: appliedCoupon || undefined,
          companyName,
          billingAddress,
          taxId,
        }),
      });
      if (res.checkoutUrl) {
        try {
          const targetUrl = new URL(res.checkoutUrl);
          const isStripeHost =
            targetUrl.protocol === 'https:' &&
            (targetUrl.hostname === 'checkout.stripe.com' || targetUrl.hostname.endsWith('.stripe.com'));
          if (!isStripeHost && targetUrl.origin !== window.location.origin) {
            throw new Error('Blocked unverified checkout redirect target.');
          }
          window.location.assign(targetUrl.toString());
        } catch (navErr: any) {
          setErrorMsg(navErr?.message || 'Invalid checkout redirect URL returned by server.');
        }
      }
    } catch (err: any) {
      setErrorMsg(err?.message || 'Stripe Checkout session failed.');
    } finally {
      setIsProcessing(false);
    }
  };

  const handleDevTestCheckout = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!currentUser) {
      onNavigateLogin();
      return;
    }
    setIsProcessing(true);
    setErrorMsg(null);
    try {
      const data = await apiFetch('/api/billing/dev-test-checkout', {
        method: 'POST',
        body: JSON.stringify({
          planType,
          includeSupport,
          couponCode: appliedCoupon || undefined,
          companyName,
          billingAddress,
          taxId,
        }),
      });
      setReceiptData(data);
      onAuthRefresh();
      loadHistory();
    } catch (err: any) {
      setErrorMsg(err?.message || 'Dev test checkout failed.');
    } finally {
      setIsProcessing(false);
    }
  };

  const handleRefund = async (paymentId: string) => {
    setErrorMsg(null);
    try {
      await apiFetch(`/api/billing/payments/${paymentId}/refund`, { method: 'POST' });
      onAuthRefresh();
      loadHistory();
    } catch (err: any) {
      setErrorMsg(err?.message || 'Refund failed.');
    }
  };

  return (
    <div className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 py-10 space-y-8">
      <div className="flex items-center justify-between border-b border-neutral-800 pb-4">
        <button
          onClick={onBack}
          className="inline-flex items-center gap-2 text-xs font-mono text-neutral-400 hover:text-white cursor-pointer"
        >
          <ArrowLeft className="w-4 h-4" />
          <span>{isHe ? 'חזרה לסטודיו' : 'Back to SparkAI Studio'}</span>
        </button>

        <div className="flex items-center gap-2 text-xs font-mono">
          <Lock className="w-3.5 h-3.5 text-amber-400" />
          <span className={stripeConfigured ? 'text-emerald-400' : 'text-amber-300'}>
            {stripeConfigured
              ? 'Stripe Checkout & Webhook Configured'
              : 'Stripe Live Keys: NOT CONFIGURED (Dev Test Sandbox Available)'}
          </span>
        </div>
      </div>

      {!currentUser && (
        <div className="p-4 bg-amber-950/30 border border-amber-500/40 rounded-xl flex items-center justify-between gap-4 text-xs font-mono text-amber-200">
          <span>Sign in or create an account first so your payment and license belong to your authenticated profile.</span>
          <button
            onClick={onNavigateLogin}
            className="px-4 py-2 bg-amber-400 text-neutral-950 font-bold rounded-lg cursor-pointer shrink-0"
          >
            Sign In / Register
          </button>
        </div>
      )}

      {errorMsg && (
        <div className="p-3.5 bg-rose-950/60 border border-rose-700 rounded-xl text-xs font-mono text-rose-200 flex items-center gap-2">
          <AlertTriangle className="w-4 h-4 text-rose-400 shrink-0" />
          <span>{errorMsg}</span>
        </div>
      )}

      {!receiptData ? (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
          <div className="lg:col-span-7 space-y-6">
            <div>
              <span className="text-xs font-mono uppercase text-amber-400 tracking-wider">Billing & Licensing</span>
              <h1 className="text-2xl sm:text-3xl font-extrabold text-white tracking-tight mt-1">
                {isHe ? 'רכישת רישיון SparkAI' : 'SparkAI Engine License & Support'}
              </h1>
              <p className="text-xs sm:text-sm text-neutral-400 mt-1">
                Server-calculated pricing with real Stripe Checkout session support and an isolated Dev Test billing ledger when Stripe keys are absent.
              </p>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div
                onClick={() => setPlanType('standard')}
                className={`p-4 rounded-xl border transition-all cursor-pointer ${
                  planType === 'standard'
                    ? 'bg-neutral-900 border-amber-400'
                    : 'bg-neutral-950 border-neutral-800 hover:border-neutral-700'
                }`}
              >
                <div className="flex items-center justify-between font-mono">
                  <span className="text-xs font-bold text-white">Starter Engine License</span>
                  <span className="text-sm font-extrabold text-amber-400">$310</span>
                </div>
                <p className="text-[11px] text-neutral-400 mt-2 font-mono">Single-tenant deployment & LoRA pipeline.</p>
              </div>

              <div
                onClick={() => setPlanType('enterprise')}
                className={`p-4 rounded-xl border transition-all cursor-pointer ${
                  planType === 'enterprise'
                    ? 'bg-neutral-900 border-amber-400'
                    : 'bg-neutral-950 border-neutral-800 hover:border-neutral-700'
                }`}
              >
                <div className="flex items-center justify-between font-mono">
                  <span className="text-xs font-bold text-white">Enterprise Multi-Tenant</span>
                  <span className="text-sm font-extrabold text-amber-400">$620</span>
                </div>
                <p className="text-[11px] text-neutral-400 mt-2 font-mono">RBAC governance, cluster templates & SLA.</p>
              </div>
            </div>

            <label className="flex items-start gap-3 p-4 bg-neutral-900 border border-neutral-800 rounded-xl cursor-pointer">
              <input
                type="checkbox"
                checked={includeSupport}
                onChange={(e) => setIncludeSupport(e.target.checked)}
                className="mt-1 accent-amber-400"
              />
              <div className="text-xs font-mono">
                <span className="font-semibold text-white">Optional Support Add-On (+$50 / month)</span>
                <p className="text-neutral-400 mt-1">Priority engineering assistance & PII rule updates.</p>
              </div>
            </label>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs font-mono">
              <div className="p-4 bg-emerald-950/20 border border-emerald-700/40 rounded-xl space-y-1.5">
                <span className="text-[11px] font-bold uppercase text-emerald-400">Included in $310 License</span>
                <ul className="space-y-1 text-neutral-300 list-disc list-inside">
                  <li>Full self-hosted codebase &amp; SQLite runtime</li>
                  <li>14-stage PII, License &amp; Approval pipeline</li>
                  <li>CPU LoRA trainer &amp; SHA-256 Registry Vault</li>
                  <li>Docker Compose, FastAPI &amp; Terraform templates</li>
                </ul>
              </div>
              <div className="p-4 bg-neutral-950 border border-neutral-800 rounded-xl space-y-1.5">
                <span className="text-[11px] font-bold uppercase text-amber-400">Not Included (Self-Supplied)</span>
                <ul className="space-y-1 text-neutral-400 list-disc list-inside">
                  <li>Cloud GPU instances (CUDA / AWS ECS credits)</li>
                  <li>External Gemini / LLM provider API token fees</li>
                  <li>Managed Redis / S3 / RDS cloud hosting fees</li>
                  <li>Stripe live merchant processing fees</li>
                </ul>
              </div>
            </div>

            <form onSubmit={handleDevTestCheckout} className="space-y-4">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-mono text-neutral-400 mb-1">Company / Organization</label>
                  <input
                    type="text"
                    value={companyName}
                    onChange={(e) => setCompanyName(e.target.value)}
                    placeholder="Organization name"
                    className="w-full px-3 py-2 text-xs font-mono bg-neutral-950 border border-neutral-800 rounded-lg text-white"
                  />
                </div>
                <div>
                  <label className="block text-xs font-mono text-neutral-400 mb-1">VAT / Tax ID (Optional)</label>
                  <input
                    type="text"
                    value={taxId}
                    onChange={(e) => setTaxId(e.target.value)}
                    placeholder="Tax ID"
                    className="w-full px-3 py-2 text-xs font-mono bg-neutral-950 border border-neutral-800 rounded-lg text-white"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-mono text-neutral-400 mb-1">Billing Address</label>
                <input
                  type="text"
                  value={billingAddress}
                  onChange={(e) => setBillingAddress(e.target.value)}
                  placeholder="Street, City, Country"
                  className="w-full px-3 py-2 text-xs font-mono bg-neutral-950 border border-neutral-800 rounded-lg text-white"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-2">
                <button
                  type="button"
                  onClick={handleStripeCheckout}
                  disabled={isProcessing || !stripeConfigured || !currentUser}
                  className="py-3 px-4 text-xs font-bold text-neutral-950 bg-amber-400 hover:bg-amber-300 disabled:opacity-40 rounded-xl cursor-pointer flex items-center justify-center gap-2"
                >
                  <CreditCard className="w-4 h-4" />
                  <span>
                    {stripeConfigured
                      ? `Pay $${quote.totalUsd} with Stripe`
                      : 'Stripe Hosted Checkout (Not Configured)'}
                  </span>
                </button>

                {devTestAvailable && (
                  <button
                    type="submit"
                    disabled={isProcessing || !currentUser}
                    className="py-3 px-4 text-xs font-bold text-amber-300 bg-neutral-900 hover:bg-neutral-800 border border-amber-500/50 disabled:opacity-40 rounded-xl cursor-pointer flex items-center justify-center gap-2"
                  >
                    <FlaskConical className="w-4 h-4" />
                    <span>[DEV TEST MODE] Simulate Checkout (${quote.totalUsd})</span>
                  </button>
                )}
              </div>
              <p className="text-[11px] font-mono text-neutral-500">
                Note: Real payments never use client-side card inputs or fabricated licenses. `[DEV TEST MODE]` issues clearly tagged `DEV_TEST` records in SQLite without charging any card.
              </p>
            </form>
          </div>

          <div className="lg:col-span-5 bg-neutral-900 border border-neutral-800 rounded-2xl p-6 space-y-5">
            <h2 className="text-sm font-bold text-white font-mono uppercase">Server-Calculated Quote</h2>

            <div className="space-y-2 text-xs font-mono text-neutral-300 border-b border-neutral-800 pb-4">
              <div className="flex justify-between">
                <span>{planType === 'enterprise' ? 'Enterprise Multi-Tenant' : 'Starter Engine License'}</span>
                <span className="text-white font-bold tabular-nums">${quote.basePriceUsd}.00</span>
              </div>
              {includeSupport && (
                <div className="flex justify-between text-neutral-400">
                  <span>Monthly Support Add-On</span>
                  <span className="text-white font-bold tabular-nums">${quote.supportUsd}.00</span>
                </div>
              )}
              {quote.discountUsd > 0 && (
                <div className="flex justify-between text-emerald-400">
                  <span>Discount ({quote.couponApplied} -{quote.discountPercent}%)</span>
                  <span className="font-bold tabular-nums">-${quote.discountUsd}.00</span>
                </div>
              )}
              <div className="flex justify-between text-neutral-500">
                <span>Estimated Sales Tax (8.25%)</span>
                <span className="text-neutral-400 tabular-nums">${quote.taxUsd}.00</span>
              </div>
            </div>

            <div className="flex items-baseline justify-between">
              <span className="text-sm font-bold text-white font-mono">Total Due:</span>
              <span className="text-3xl font-extrabold text-amber-400 font-mono tabular-nums">${quote.totalUsd}.00</span>
            </div>

            <form onSubmit={handleApplyCoupon} className="flex gap-2">
              <input
                type="text"
                placeholder="Coupon (SPARK2026)"
                value={couponCode}
                onChange={(e) => setCouponCode(e.target.value)}
                className="flex-1 px-3 py-2 text-xs font-mono bg-neutral-950 border border-neutral-700 rounded-lg text-white uppercase"
              />
              <button
                type="submit"
                className="px-3.5 py-2 text-xs font-mono text-neutral-200 bg-neutral-800 border border-neutral-700 rounded-lg cursor-pointer"
              >
                Apply
              </button>
            </form>

            <div className="p-4 bg-neutral-950 border border-neutral-800 rounded-xl space-y-1.5 text-[11px] font-mono text-neutral-400">
              <div className="flex items-center gap-2 font-bold text-amber-400">
                <ShieldCheck className="w-4 h-4" />
                <span>Webhook-Verified Activation</span>
              </div>
              <p>Live licenses are activated only by HMAC-verified `checkout.session.completed` webhooks.</p>
            </div>
          </div>
        </div>
      ) : (
        <div className="max-w-2xl mx-auto bg-neutral-900 border border-amber-500/40 rounded-2xl p-8 text-center space-y-5">
          <Sparkles className="w-10 h-10 text-amber-400 mx-auto" />
          <div className="space-y-1">
            <span className="text-xs font-mono text-amber-400 uppercase tracking-widest">
              {receiptData.mode === 'DEV_TEST' ? 'DEV TEST RECEIPT (NOT A REAL CHARGE)' : 'VERIFIED PAYMENT'} ·{' '}
              {receiptData.invoiceNumber}
            </span>
            <h2 className="text-2xl font-extrabold text-white">Test License Recorded</h2>
            <p className="text-xs text-neutral-400 font-mono">{receiptData.disclaimer}</p>
          </div>
          <div className="p-4 bg-neutral-950 border border-amber-500/40 rounded-xl text-left space-y-1">
            <span className="text-xs font-mono text-neutral-400">License Key (DEV_TEST):</span>
            <div className="p-2.5 bg-neutral-900 border border-neutral-800 rounded text-amber-400 font-mono font-bold select-all">
              {receiptData.licenseKey}
            </div>
          </div>
          <div className="flex justify-center gap-3">
            <button
              onClick={() => window.print()}
              className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-mono text-neutral-300 bg-neutral-800 border border-neutral-700 rounded-lg cursor-pointer"
            >
              <Printer className="w-3.5 h-3.5" />
              <span>Print Receipt</span>
            </button>
            <button
              onClick={onOpenStudio}
              className="inline-flex items-center gap-1.5 px-5 py-2 text-xs font-semibold text-neutral-950 bg-amber-400 rounded-lg cursor-pointer"
            >
              <span>Open Training Studio</span>
              <ArrowRight className="w-4 h-4" />
            </button>
          </div>
        </div>
      )}

      {/* Billing & Invoice History */}
      {currentUser && history.payments.length > 0 && (
        <div className="bg-neutral-900 border border-neutral-800 rounded-xl p-5 space-y-3">
          <h3 className="text-sm font-bold text-white font-mono">Persisted Billing & Refund History</h3>
          <div className="overflow-x-auto border border-neutral-800 rounded-lg">
            <table className="w-full text-left text-xs font-mono">
              <thead className="bg-neutral-950 text-neutral-400 uppercase border-b border-neutral-800">
                <tr>
                  <th className="px-3 py-2">Invoice</th>
                  <th className="px-3 py-2">Mode</th>
                  <th className="px-3 py-2">Plan</th>
                  <th className="px-3 py-2">Amount</th>
                  <th className="px-3 py-2">Status</th>
                  <th className="px-3 py-2 text-right">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-neutral-800 text-neutral-300">
                {history.payments.map((p) => (
                  <tr key={p.id}>
                    <td className="px-3 py-2 text-white">{p.invoice_number}</td>
                    <td className="px-3 py-2 text-amber-400">{p.mode}</td>
                    <td className="px-3 py-2 uppercase">{p.plan_type}</td>
                    <td className="px-3 py-2 tabular-nums">${(p.amount_cents / 100).toFixed(2)}</td>
                    <td className="px-3 py-2 uppercase">{p.status}</td>
                    <td className="px-3 py-2 text-right">
                      {p.status === 'paid' && (
                        <button
                          onClick={() => handleRefund(p.id)}
                          className="inline-flex items-center gap-1 px-2.5 py-1 text-[11px] text-rose-300 bg-rose-950/50 border border-rose-800 rounded cursor-pointer"
                        >
                          <RotateCcw className="w-3 h-3" />
                          <span>Refund & Revoke</span>
                        </button>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </div>
  );
};
