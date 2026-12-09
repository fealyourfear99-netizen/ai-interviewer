import { formatInr } from '@/lib/money';
import { ModalDialog } from '@/components/ModalDialog';
import { useEffect, useRef, useState } from 'react';
import { Banknote, CheckCircle2, CreditCard, Loader2, QrCode, Tag, X, Zap } from 'lucide-react';
import PillNav from '@/components/reactbits/PillNav';
import PixelCard from '@/components/reactbits/PixelCard';
import type { DurationTier, SubscriptionPlan } from '@/data/roleCatalog';
import { apiFetch } from '@/lib/api';

interface BillingMethodsConfig {
  stripeConfigured?: boolean;
  razorpayConfigured?: boolean;
  upiDirectConfigured?: boolean;
  upiId?: string | null;
  upiName?: string;
  usdToInrRate?: number;
  bankTransferConfigured?: boolean;
  bankDetails?: {
    holder?: string;
    bankName?: string;
    accountNumber?: string;
    ifscOrSwift?: string;
  } | null;
  enabledMethods?: {
    card?: boolean;
    upiDirect?: boolean;
    bankTransfer?: boolean;
    razorpay?: boolean;
  };
}

interface CheckoutModalProps {
  open: boolean;
  mode: 'pay_per_use' | 'subscription';
  quantity: number;
  tier: DurationTier;
  plan?: SubscriptionPlan | null;
  methods: BillingMethodsConfig | null;
  onClose: () => void;
  onCompleted: (message: string) => void;
}

declare global {
  interface Window {
    Razorpay?: new (options: Record<string, unknown>) => { open: () => void };
  }
}

export function CheckoutModal({
  open,
  mode,
  quantity,
  tier,
  plan,
  methods,
  onClose,
  onCompleted,
}: CheckoutModalProps) {
  const [payTab, setPayTab] = useState<'card' | 'upi' | 'bank'>('card');
  const [couponInput, setCouponInput] = useState('');
  const [appliedCoupon, setAppliedCoupon] = useState<{
    valid?: boolean;
    code?: string;
    label?: string;
    discountPercent?: number;
    discountUsd?: number;
    finalAmountUsd?: number;
  } | null>(null);
  const [couponMsg, setCouponMsg] = useState('');
  const [activeOrderId, setActiveOrderId] = useState('');
  const [upiPayload, setUpiPayload] = useState<{
    orderId: string;
    amountUsd: number;
    amountInr: number;
    qrDataUrl?: string | null;
    upiDeepLink?: string | null;
    upiId?: string | null;
  } | null>(null);
  const [bankPayload, setBankPayload] = useState<{
    orderId: string;
    amountUsd: number;
    amountInr: number;
    bankDetails?: BillingMethodsConfig['bankDetails'];
  } | null>(null);
  const [utrValue, setUtrValue] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  const pollerRef = useRef<number | null>(null);

  const stopPoller = () => {
    if (pollerRef.current) {
      window.clearInterval(pollerRef.current);
      pollerRef.current = null;
    }
  };

  useEffect(() => {
    if (!open) {
      stopPoller();
      return;
    }
    setError('');
    setCouponMsg('');
    setAppliedCoupon(null);
    setActiveOrderId('');
    setUpiPayload(null);
    setBankPayload(null);
    setUtrValue('');
    const em = methods?.enabledMethods;
    if (em?.card === false && em?.upiDirect !== false) setPayTab('upi');
    else if (em?.card === false && em?.bankTransfer !== false) setPayTab('bank');
    else setPayTab('card');
    return () => stopPoller();
  }, [open, methods]);

  if (!open) return null;

  const freeBonus = mode === 'pay_per_use' ? Math.floor(quantity / 10) : 0;
  const billedQty = Math.max(1, quantity - freeBonus);
  const baseUsd =
    mode === 'pay_per_use' ? +(billedQty * tier.priceUsd).toFixed(2) : Number(plan?.priceUsd || 0);
  const discountUsd =
    appliedCoupon?.valid
      ? appliedCoupon.discountPercent && appliedCoupon.discountPercent > 0
        ? +(baseUsd * (appliedCoupon.discountPercent / 100)).toFixed(2)
        : Math.min(baseUsd, Number(appliedCoupon.discountUsd || 0))
      : 0;
  const finalUsd = +Math.max(0, baseUsd - discountUsd).toFixed(2);
  const rate = methods?.usdToInrRate || 85;
  const finalInr = +(finalUsd * rate).toFixed(2);

  const buildPayload = (gateway: string) =>
    mode === 'pay_per_use'
      ? {
          type: 'pay_per_use',
          quantity,
          minutes: tier.minutes,
          gateway,
          expectedAmountInr: finalInr,
          couponCode: appliedCoupon?.valid ? appliedCoupon.code : undefined,
        }
      : {
          type: 'subscription',
          planId: plan?.id,
          gateway,
          expectedAmountInr: finalInr,
          couponCode: appliedCoupon?.valid ? appliedCoupon.code : undefined,
        };

  const startPoller = (orderId: string) => {
    stopPoller();
    pollerRef.current = window.setInterval(async () => {
      try {
        const res = await apiFetch<{ isPaid?: boolean; status?: string }>(
          `/billing/order/${encodeURIComponent(orderId)}/status`,
        );
        if (res.isPaid || res.status === 'paid') {
          stopPoller();
          onCompleted('Payment detected and credits added.');
          onClose();
        }
      } catch {
        // Ignore poll ticks while awaiting transfer
      }
    }, 2500);
  };

  const applyCoupon = async () => {
    setError('');
    setCouponMsg('');
    const code = couponInput.trim().toUpperCase();
    if (!code) {
      setAppliedCoupon(null);
      return;
    }
    try {
      const res = await apiFetch<{
        valid?: boolean;
        code?: string;
        label?: string;
        discountPercent?: number;
        discountUsd?: number;
        finalAmountUsd?: number;
      }>('/billing/coupon/validate', {
        method: 'POST',
        body: JSON.stringify({ ...buildPayload('stripe'), code }),
      });
      setAppliedCoupon(res);
      setCouponMsg(`Coupon ${res.code || code} applied.`);
    } catch (err) {
      setAppliedCoupon(null);
      setError(err instanceof Error ? err.message : 'Invalid coupon code.');
    }
  };

  const handleCardCheckout = async () => {
    setBusy(true);
    setError('');
    try {
      const order = await apiFetch<{
        orderId: string;
        paidImmediately?: boolean;
        provider?: string;
        checkoutUrl?: string;
        message?: string;
      }>('/billing/order', {
        method: 'POST',
        body: JSON.stringify(buildPayload('stripe')),
      });
      if (order.paidImmediately) {
        onCompleted(order.message || 'Credits credited immediately.');
        onClose();
        return;
      }
      if (order.provider === 'stripe' && order.checkoutUrl?.startsWith('http')) {
        window.location.href = order.checkoutUrl;
        return;
      }
      const conf = await apiFetch<{ message?: string }>(
        `/billing/order/${encodeURIComponent(order.orderId)}/confirm`,
        { method: 'POST' },
      );
      onCompleted(conf.message || 'Payment confirmed and credits updated.');
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Checkout failed.');
    } finally {
      setBusy(false);
    }
  };

  const handleUpiStart = async () => {
    setBusy(true);
    setError('');
    try {
      const useRazorpay = Boolean(methods?.razorpayConfigured && !methods?.upiDirectConfigured);
      const res = await apiFetch<{
        orderId: string;
        paidImmediately?: boolean;
        provider?: string;
        providerSession?: { keyId?: string; razorpayOrderId?: string };
        amountUsd: number;
        amountInr: number;
        qrDataUrl?: string | null;
        upiDeepLink?: string | null;
        upiId?: string | null;
        message?: string;
      }>('/billing/order', {
        method: 'POST',
        body: JSON.stringify(buildPayload(useRazorpay ? 'razorpay' : 'upi_direct')),
      });

      if (res.paidImmediately) {
        onCompleted(res.message || 'Coupon applied! Credits added.');
        onClose();
        return;
      }

      if (res.provider === 'razorpay' && res.providerSession?.razorpayOrderId) {
        if (!window.Razorpay) {
          await new Promise<void>((resolve, reject) => {
            const s = document.createElement('script');
            s.src = 'https://checkout.razorpay.com/v1/checkout.js';
            s.onload = () => resolve();
            s.onerror = () => reject(new Error('Failed to load Razorpay Checkout.'));
            document.head.appendChild(s);
          });
        }
        const Rzp = window.Razorpay!;
        const rzp = new Rzp({
          key: res.providerSession.keyId,
          order_id: res.providerSession.razorpayOrderId,
          currency: 'INR',
          amount: Math.round(res.amountInr * 100),
          name: 'RoundOne AI',
          description: `Order ${res.orderId}`,
          handler: async (rzpResp: Record<string, unknown>) => {
            await apiFetch(`/billing/order/${encodeURIComponent(res.orderId)}/verify-razorpay`, {
              method: 'POST',
              body: JSON.stringify(rzpResp),
            });
            onCompleted('Razorpay / UPI payment verified and credited.');
            onClose();
          },
        });
        rzp.open();
        return;
      }

      setActiveOrderId(res.orderId);
      setUpiPayload({
        orderId: res.orderId,
        amountUsd: res.amountUsd,
        amountInr: res.amountInr,
        qrDataUrl: res.qrDataUrl,
        upiDeepLink: res.upiDeepLink,
        upiId: res.upiId,
      });
      startPoller(res.orderId);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to start UPI order.');
    } finally {
      setBusy(false);
    }
  };

  const handleBankStart = async () => {
    setBusy(true);
    setError('');
    try {
      const res = await apiFetch<{
        orderId: string;
        paidImmediately?: boolean;
        amountUsd: number;
        amountInr: number;
        bankDetails?: BillingMethodsConfig['bankDetails'];
        message?: string;
      }>('/billing/order', {
        method: 'POST',
        body: JSON.stringify(buildPayload('bank_transfer')),
      });
      if (res.paidImmediately) {
        onCompleted(res.message || 'Credits added.');
        onClose();
        return;
      }
      setActiveOrderId(res.orderId);
      setBankPayload({
        orderId: res.orderId,
        amountUsd: res.amountUsd,
        amountInr: res.amountInr,
        bankDetails: res.bankDetails,
      });
      startPoller(res.orderId);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to start bank transfer.');
    } finally {
      setBusy(false);
    }
  };

  const handleAutoDetect = async () => {
    if (!activeOrderId) return;
    setBusy(true);
    setError('');
    try {
      const res = await apiFetch<{ message?: string }>(
        `/billing/order/${encodeURIComponent(activeOrderId)}/auto-detect`,
        { method: 'POST' },
      );
      stopPoller();
      onCompleted(res.message || 'Payment verified and unlocked.');
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Payment not detected yet.');
    } finally {
      setBusy(false);
    }
  };

  const handleSubmitUtr = async () => {
    if (!activeOrderId || !utrValue.trim()) return;
    setBusy(true);
    setError('');
    try {
      const res = await apiFetch<{ status?: string; paidImmediately?: boolean; message?: string }>(
        `/billing/order/${encodeURIComponent(activeOrderId)}/submit-utr`,
        {
          method: 'POST',
          body: JSON.stringify({
            utrNumber: utrValue.trim(),
            utr: utrValue.trim(),
            paymentMethod: payTab === 'bank' ? 'bank_transfer' : 'upi_direct',
          }),
        },
      );
      stopPoller();
      onCompleted(res.message || 'UTR verified / recorded cleanly.');
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'UTR submission failed.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <ModalDialog
      onCloseRequest={onClose}
      aria-label="Workspace checkout"
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4"
    >
      <div className="max-h-[90vh] w-full max-w-[600px] overflow-y-auto rounded-[14px] border border-[var(--border-strong)] bg-[var(--surface)] p-6">
        <div className="flex items-start justify-between gap-3">
          <div>
            <p className="font-mono text-[11px] uppercase text-[var(--accent)]">
              Workspace Checkout
            </p>
            <h2 className="mt-1 font-display text-[28px] leading-none text-[var(--text)]">
              {mode === 'pay_per_use'
                ? `${quantity} Interviews (${tier.label})`
                : `${plan?.label || 'Subscription'} Plan`}
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close checkout"
            className="inline-flex h-[34px] w-[34px] items-center justify-center rounded-[8px] border border-[var(--border)] bg-[var(--bg)]"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Quote Summary */}
        <PixelCard
          fluid
          variant="vermilion"
          trigger="always"
          origin="pointer"
          pixelSize={2.2}
          gap={6}
          speed={24}
          opacity={0.3}
          fade={0.84}
          glow={0.32}
          radius={12}
          noFocus
          className="mt-4 space-y-1.5 p-4 text-[13px]"
        >
          <div className="flex justify-between">
            <span className="text-[var(--muted)]">Base total</span>
            <span className="font-mono">{formatInr(baseUsd * rate)}</span>
          </div>
          {freeBonus > 0 && (
            <div className="flex justify-between" style={{ color: 'var(--status-green-text)' }}>
              <span>Bulk bonus (Buy 10 + 1 Free)</span>
              <span className="font-mono">+{freeBonus} FREE</span>
            </div>
          )}
          {discountUsd > 0 && (
            <div className="flex justify-between" style={{ color: 'var(--status-green-text)' }}>
              <span>Coupon ({appliedCoupon?.code})</span>
              <span className="font-mono">-{formatInr(discountUsd * rate)}</span>
            </div>
          )}
          <div className="flex justify-between border-t border-[var(--border)] pt-2 font-semibold">
            <span>Total due</span>
            <span className="font-mono">
              {formatInr(finalInr)}
            </span>
          </div>
        </PixelCard>

        {/* Coupon Row */}
        <div className="mt-4 flex gap-2">
          <div className="relative flex-1">
            <Tag className="pointer-events-none absolute top-1/2 left-3 h-3.5 w-3.5 -translate-y-1/2 text-[var(--muted)]" />
            <input
              type="text"
              value={couponInput}
              onChange={(e) => setCouponInput(e.target.value)}
              placeholder="Promo / coupon code"
              className="h-[38px] w-full rounded-[8px] border border-[var(--border)] bg-[var(--bg)] pr-3 pl-8 font-mono text-[12px] uppercase"
            />
          </div>
          <button
            type="button"
            onClick={applyCoupon}
            className="r1-btn-secondary h-[38px] px-4 text-[12px]"
          >
            Apply
          </button>
        </div>
        {couponMsg && (
          <p className="mt-1.5 font-mono text-[11px]" style={{ color: 'var(--status-green-text)' }}>
            {couponMsg}
          </p>
        )}
        {error && (
          <p className="mt-2 font-mono text-[12px]" style={{ color: 'var(--status-red-text)' }}>
            {error}
          </p>
        )}

        {/* Payment Method Tabs */}
        <div className="mt-5 border-b border-[var(--border)] pb-3">
          <PillNav
            tabs
            layout="joined"
            size="sm"
            surface="solid"
            itemStyle="text"
            hoverEffect="glide"
            indicator="pill"
            accent
            intro={false}
            collapse="auto"
            ariaLabel="Checkout payment method"
            activeValue={payTab}
            items={[
              ...((methods?.enabledMethods?.card ?? true)
                ? [
                    {
                      value: 'card',
                      label: 'Card / Stripe',
                      icon: <CreditCard className="h-3.5 w-3.5" aria-hidden="true" />,
                    },
                  ]
                : []),
              ...((methods?.enabledMethods?.upiDirect ?? true)
                ? [
                    {
                      value: 'upi',
                      label: 'Direct UPI / QR',
                      icon: <QrCode className="h-3.5 w-3.5" aria-hidden="true" />,
                    },
                  ]
                : []),
              ...((methods?.enabledMethods?.bankTransfer ?? true)
                ? [
                    {
                      value: 'bank',
                      label: 'Bank Transfer',
                      icon: <Banknote className="h-3.5 w-3.5" aria-hidden="true" />,
                    },
                  ]
                : []),
            ]}
            onValueChange={(nextMethod) => setPayTab(nextMethod as typeof payTab)}
          />
        </div>

        {/* Panel */}
        <div className="mt-4">
          {payTab === 'card' && (
            <div className="space-y-3">
              <p className="text-[13px] text-[var(--muted)]">
                {methods?.stripeConfigured
                  ? 'Redirects to hosted Stripe Checkout supporting Cards, Apple Pay, and Google Pay.'
                  : 'Instant sandbox checkout enabled for local evaluation.'}
              </p>
              <button
                type="button"
                disabled={busy}
                onClick={handleCardCheckout}
                className="r1-btn-primary w-full"
              >
                {busy ? <Loader2 className="h-4 w-4 animate-spin" /> : <CheckCircle2 className="h-4 w-4" />}
                {busy ? 'Processing...' : `Pay ${formatInr(finalInr)} now`}
              </button>
            </div>
          )}

          {payTab === 'upi' && (
            <div className="space-y-4">
              {!upiPayload ? (
                <button
                  type="button"
                  disabled={busy}
                  onClick={handleUpiStart}
                  className="r1-btn-primary w-full"
                >
                  <QrCode className="h-4 w-4" />
                  {busy ? 'Creating UPI Order...' : `Generate 0%-Fee UPI QR (₹${finalInr})`}
                </button>
              ) : (
                <PixelCard
                  fluid
                  variant="emerald"
                  trigger="always"
                  origin="pointer"
                  pixelSize={2.2}
                  gap={7}
                  speed={22}
                  opacity={0.28}
                  fade={0.86}
                  glow={0.25}
                  radius={12}
                  noFocus
                  className="space-y-3 p-4 text-center"
                >
                  <p className="font-mono text-[12px] font-semibold">
                    Pay {formatInr(upiPayload.amountInr)}
                  </p>
                  {upiPayload.qrDataUrl && (
                    <img
                      src={upiPayload.qrDataUrl}
                      alt="UPI QR Code"
                      className="mx-auto h-44 w-44 rounded-[8px] border border-[var(--border)] bg-white p-1.5"
                    />
                  )}
                  {upiPayload.upiId && (
                    <p className="font-mono text-[12px] text-[var(--muted)]">
                      UPI ID: <strong className="text-[var(--text)]">{upiPayload.upiId}</strong>
                    </p>
                  )}
                  {upiPayload.upiDeepLink && (
                    <a
                      href={upiPayload.upiDeepLink}
                      className="r1-btn-secondary inline-flex text-[12px] no-underline"
                    >
                      Open UPI App
                    </a>
                  )}
                  <button
                    type="button"
                    disabled={busy}
                    onClick={handleAutoDetect}
                    className="r1-btn-secondary w-full text-[12px]"
                  >
                    <Zap className="h-3.5 w-3.5 text-[var(--accent)]" />
                    I Have Paid — Auto-Detect &amp; Unlock
                  </button>
                  <div className="flex gap-2 border-t border-[var(--border)] pt-3">
                    <input
                      type="text"
                      value={utrValue}
                      onChange={(e) => setUtrValue(e.target.value)}
                      placeholder="12-digit UTR number"
                      className="h-[36px] flex-1 rounded-[8px] border border-[var(--border)] bg-[var(--surface)] px-3 font-mono text-[12px]"
                    />
                    <button
                      type="button"
                      disabled={busy || !utrValue.trim()}
                      onClick={handleSubmitUtr}
                      className="r1-btn-primary h-[36px] px-4 text-[12px]"
                    >
                      Verify UTR
                    </button>
                  </div>
                </PixelCard>
              )}
            </div>
          )}

          {payTab === 'bank' && (
            <div className="space-y-4">
              {!bankPayload ? (
                <button
                  type="button"
                  disabled={busy}
                  onClick={handleBankStart}
                  className="r1-btn-primary w-full"
                >
                  <Banknote className="h-4 w-4" />
                  {busy ? 'Locking order...' : `Lock Order & Show Bank Details (₹${finalInr})`}
                </button>
              ) : (
                <PixelCard
                  fluid
                  variant="vermilion"
                  trigger="always"
                  origin="pointer"
                  pixelSize={2.2}
                  gap={7}
                  speed={22}
                  opacity={0.28}
                  fade={0.86}
                  glow={0.25}
                  radius={12}
                  noFocus
                  className="space-y-3 p-4 text-[13px]"
                >
                  {bankPayload.bankDetails ? (
                    <div className="space-y-1 font-mono text-[12px]">
                      <div>Account: {bankPayload.bankDetails.holder || 'Merchant'}</div>
                      <div>Bank: {bankPayload.bankDetails.bankName || 'N/A'}</div>
                      <div>Account No: {bankPayload.bankDetails.accountNumber}</div>
                      <div>IFSC / SWIFT: {bankPayload.bankDetails.ifscOrSwift}</div>
                      <div className="text-[var(--muted)]">Ref: {bankPayload.orderId}</div>
                    </div>
                  ) : (
                    <p className="font-mono text-[12px] text-[var(--muted)]">
                      Order locked: {bankPayload.orderId} (₹{bankPayload.amountInr.toFixed(2)})
                    </p>
                  )}
                  <button
                    type="button"
                    disabled={busy}
                    onClick={handleAutoDetect}
                    className="r1-btn-secondary w-full text-[12px]"
                  >
                    <Zap className="h-3.5 w-3.5 text-[var(--accent)]" />
                    I Have Transferred — Auto-Detect
                  </button>
                  <div className="flex gap-2 border-t border-[var(--border)] pt-3">
                    <input
                      type="text"
                      value={utrValue}
                      onChange={(e) => setUtrValue(e.target.value)}
                      placeholder="UTR / Bank Reference ID"
                      className="h-[36px] flex-1 rounded-[8px] border border-[var(--border)] bg-[var(--surface)] px-3 font-mono text-[12px]"
                    />
                    <button
                      type="button"
                      disabled={busy || !utrValue.trim()}
                      onClick={handleSubmitUtr}
                      className="r1-btn-primary h-[36px] px-4 text-[12px]"
                    >
                      Submit Ref
                    </button>
                  </div>
                </PixelCard>
              )}
            </div>
          )}
        </div>
      </div>
    </ModalDialog>
  );
}
