import React, { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { motion } from 'framer-motion';
import {
  AlertCircle,
  CheckCircle2,
  CreditCard,
  Info,
  Lock,
  ShieldCheck,
  Smartphone,
  Truck,
  Wallet,
} from 'lucide-react';
import { apiRequest } from '../api/client';
import { useAuth } from '../context/AuthContext';
import { useStore } from '../context/StoreContext';
import { GlassBadge, GlassButton, SectionHeading } from '../components/ui/GlassPrimitives';
import { AutomationExecution, IndianPaymentMethod, OrderRecord } from '../types';
import { formatINR } from '../utils/currency';
import {
  INDIAN_STATES,
  isValidIndianMobile,
  isValidIndianPin,
  isValidUpiId,
  normalizeIndianMobile,
} from '../utils/validation';

export const CheckoutPage: React.FC = () => {
  const { user, defaultAddress } = useAuth();
  const { bag, products, bagSubtotal, placeOrder, showToast, refreshOrders } = useStore();
  const navigate = useNavigate();

  const [customerName, setCustomerName] = useState(defaultAddress?.customerName || user?.name || '');
  const [mobile, setMobile] = useState(defaultAddress?.mobile || user?.phone || '+91');
  const [houseFlat, setHouseFlat] = useState(defaultAddress?.houseFlat || '');
  const [street, setStreet] = useState(defaultAddress?.street || '');
  const [area, setArea] = useState(defaultAddress?.area || '');
  const [city, setCity] = useState(defaultAddress?.city || '');
  const [stateVal, setStateVal] = useState(defaultAddress?.state || 'Karnataka');
  const [pinCode, setPinCode] = useState(defaultAddress?.pinCode || '');
  const [country] = useState('India');

  const [shippingTier, setShippingTier] = useState<'express' | 'priority'>('express');
  const [paymentMethod, setPaymentMethod] = useState<IndianPaymentMethod>('UPI');
  const [upiId, setUpiId] = useState('aarav@okicici');
  const [cardNumber, setCardNumber] = useState('4242 4242 4242 4821');
  const [expiry, setExpiry] = useState('09/29');
  const [cvc, setCvc] = useState('842');
  const [simulateOutcome, setSimulateOutcome] = useState<'auto' | 'fail'>('auto');

  const [formError, setFormError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [orderResult, setOrderResult] = useState<{
    order: OrderRecord;
    paymentStatus: string;
    transactionRef: string;
    automations: AutomationExecution[];
  } | null>(null);

  useEffect(() => {
    if (defaultAddress) {
      setCustomerName(defaultAddress.customerName);
      setMobile(defaultAddress.mobile);
      setHouseFlat(defaultAddress.houseFlat);
      setStreet(defaultAddress.street);
      setArea(defaultAddress.area);
      setCity(defaultAddress.city);
      setStateVal(defaultAddress.state);
      setPinCode(defaultAddress.pinCode);
    } else if (user) {
      setCustomerName((prev) => prev || user.name);
      setMobile((prev) => (prev === '+91' ? user.phone : prev));
    }
  }, [defaultAddress, user]);

  const shippingFee = shippingTier === 'priority' ? 299 : 0;
  const gstAmount = Math.round(bagSubtotal * 0.18);
  const grandTotal = bagSubtotal + shippingFee + gstAmount;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormError(null);

    if (bag.length === 0) return;

    if (!isValidIndianMobile(mobile)) {
      setFormError('Enter a valid Indian mobile number (+91 followed by 10 digits).');
      return;
    }
    if (!isValidIndianPin(pinCode)) {
      setFormError('Enter a valid 6-digit Indian PIN Code (e.g. 560038).');
      return;
    }
    if (paymentMethod === 'UPI' && !isValidUpiId(upiId)) {
      setFormError('Enter a valid UPI ID (e.g. name@oksbi).');
      return;
    }

    setSubmitting(true);
    try {
      const last4 = cardNumber.replace(/\D/g, '').slice(-4) || '4821';
      const idempotencyKey = `web-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
      const res = await placeOrder({
        address: {
          customerName: customerName.trim(),
          mobile: normalizeIndianMobile(mobile),
          houseFlat: houseFlat.trim(),
          street: street.trim(),
          area: area.trim(),
          city: city.trim(),
          state: stateVal,
          pinCode: pinCode.trim(),
          country,
        },
        shippingTier,
        paymentMethod,
        upiId: paymentMethod === 'UPI' ? upiId.trim() : undefined,
        cardLast4: paymentMethod === 'DEBIT_CARD' || paymentMethod === 'CREDIT_CARD' ? last4 : undefined,
        simulateOutcome,
        idempotencyKey,
      });

      setOrderResult({
        order: res.order,
        paymentStatus: res.payment.status,
        transactionRef: res.payment.transactionRef,
        automations: res.automations || [],
      });
    } catch (err) {
      setFormError(err instanceof Error ? err.message : 'Unable to place order');
    } finally {
      setSubmitting(false);
    }
  };

  const handleRetryPayment = async () => {
    if (!orderResult) return;
    setSubmitting(true);
    try {
      const res = await apiRequest<{
        order: OrderRecord;
        payment: { status: string; transactionRef: string };
        automation: AutomationExecution;
      }>(`/api/orders/${orderResult.order.orderNumber}/pay`, {
        method: 'POST',
        body: JSON.stringify({
          paymentMethod: 'UPI',
          upiId: 'aarav@okicici',
          simulateOutcome: 'auto',
        }),
      });
      await refreshOrders();
      setOrderResult((prev) =>
        prev
          ? {
              order: res.order,
              paymentStatus: res.payment.status,
              transactionRef: res.payment.transactionRef,
              automations: [res.automation, ...prev.automations],
            }
          : null
      );
      showToast('Simulated Payment Succeeded', `Order ${res.order.orderNumber} confirmed`);
    } catch (err) {
      showToast('Retry Failed', err instanceof Error ? err.message : 'Error', 'error');
    } finally {
      setSubmitting(false);
    }
  };

  if (orderResult) {
    const failed = orderResult.paymentStatus === 'Failed';
    return (
      <div className="pt-28 sm:pt-36 pb-20 px-4 sm:px-6 max-w-2xl mx-auto">
        <motion.div
          initial={{ opacity: 0, scale: 0.96 }}
          animate={{ opacity: 1, scale: 1 }}
          className="liquid-glass-elevated rounded-[36px] p-8 sm:p-12 text-center space-y-6"
        >
          <div
            className={`mx-auto h-16 w-16 rounded-full border flex items-center justify-center ${
              failed
                ? 'bg-rose-500/12 border-rose-500/35 text-rose-600'
                : 'bg-[#24B8B5]/15 border-[#24B8B5]/40 text-[#24B8B5]'
            }`}
          >
            {failed ? <AlertCircle className="h-8 w-8" /> : <CheckCircle2 className="h-8 w-8" />}
          </div>

          <GlassBadge tone={failed ? 'danger' : 'teal'}>
            Simulated Payment: {orderResult.paymentStatus}
          </GlassBadge>

          <h1 className="text-3xl font-semibold glacier-gradient-text">
            {failed
              ? 'Simulated payment declined.'
              : `Thank you, ${customerName.split(' ')[0]}.`}
          </h1>

          <p className="text-sm sm:text-base text-[#607987] leading-relaxed">
            Order <span className="font-mono font-semibold text-[#18313F]">{orderResult.order.orderNumber}</span>{' '}
            ({formatINR(orderResult.order.total)}) · Ref{' '}
            <span className="font-mono text-[#164D59]">{orderResult.transactionRef}</span>.
          </p>

          {/* Real n8n execution readout */}
          {orderResult.automations.length > 0 && (
            <div className="text-left p-4 rounded-2xl bg-white/85 border border-[#A5D3E8]/55 space-y-2">
              <div className="text-xs font-semibold uppercase tracking-wider text-[#164D59]">
                n8n Workflow Dispatch Status
              </div>
              {orderResult.automations.map((ex) => (
                <div key={ex.id} className="flex items-center justify-between text-xs">
                  <span className="text-[#18313F] font-medium">{ex.workflowName}</span>
                  <span
                    className={`font-mono font-semibold ${
                      ex.status === 'success'
                        ? 'text-emerald-700'
                        : ex.status === 'failed'
                        ? 'text-rose-600'
                        : 'text-amber-600'
                    }`}
                  >
                    {ex.status} {ex.n8nExecutionId ? `(${ex.n8nExecutionId})` : '(n8n offline)'}
                  </span>
                </div>
              ))}
            </div>
          )}

          <div className="flex flex-wrap justify-center gap-3 pt-2">
            {failed && (
              <GlassButton onClick={handleRetryPayment} disabled={submitting}>
                Retry Simulated UPI Payment
              </GlassButton>
            )}
            <GlassButton onClick={() => navigate('/account')}>View My Orders</GlassButton>
            <GlassButton variant="glass" onClick={() => navigate('/catalog')}>
              Explore More
            </GlassButton>
          </div>
        </motion.div>
      </div>
    );
  }

  return (
    <div className="pt-28 sm:pt-32 pb-20 px-4 sm:px-6 lg:px-8 max-w-7xl mx-auto">
      <SectionHeading
        eyebrow="Place Order · India"
        title="Complete your Indian delivery & simulated payment."
        subtitle="Backend-validated inventory, 18% GST invoice breakdown, and simulated demonstration payments."
      />

      {bag.length === 0 ? (
        <div className="liquid-glass rounded-3xl p-12 text-center space-y-4">
          <p className="text-lg font-semibold text-[#18313F]">Your bag is currently empty.</p>
          <GlassButton onClick={() => navigate('/catalog')}>Explore Store</GlassButton>
        </div>
      ) : (
        <form onSubmit={handleSubmit} className="grid grid-cols-1 lg:grid-cols-12 gap-8">
          {/* Left Form */}
          <div className="lg:col-span-7 space-y-6">
            {formError && (
              <div className="p-4 rounded-2xl bg-rose-500/10 border border-rose-500/30 flex items-center gap-2.5 text-sm text-rose-700">
                <AlertCircle className="h-4 w-4 shrink-0" />
                <span>{formError}</span>
              </div>
            )}

            {/* Indian Address Section */}
            <div className="liquid-glass rounded-3xl p-6 sm:p-8 space-y-5">
              <div className="flex items-center gap-2.5 text-base font-semibold text-[#18313F]">
                <Truck className="h-4 w-4 text-[#24B8B5]" />
                1. Indian Delivery Address
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-semibold text-[#607987] mb-1.5">
                    Customer Name *
                  </label>
                  <input
                    required
                    value={customerName}
                    onChange={(e) => setCustomerName(e.target.value)}
                    placeholder="Aarav Sharma"
                    className="w-full px-4 py-2.5 rounded-2xl bg-white/85 border border-[#A5D3E8]/70 text-sm text-[#18313F] focus:border-[#24B8B5] focus:outline-none"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-[#607987] mb-1.5">
                    Mobile Number (+91) *
                  </label>
                  <input
                    required
                    value={mobile}
                    onChange={(e) => setMobile(e.target.value)}
                    placeholder="+919820145678"
                    className="w-full px-4 py-2.5 rounded-2xl bg-white/85 border border-[#A5D3E8]/70 text-sm font-mono text-[#18313F] focus:border-[#24B8B5] focus:outline-none"
                  />
                </div>
                <div className="sm:col-span-2">
                  <label className="block text-xs font-semibold text-[#607987] mb-1.5">
                    House / Flat Number & Building *
                  </label>
                  <input
                    required
                    value={houseFlat}
                    onChange={(e) => setHouseFlat(e.target.value)}
                    placeholder="Flat 904, Skyview Towers"
                    className="w-full px-4 py-2.5 rounded-2xl bg-white/85 border border-[#A5D3E8]/70 text-sm text-[#18313F] focus:border-[#24B8B5] focus:outline-none"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-[#607987] mb-1.5">
                    Street *
                  </label>
                  <input
                    required
                    value={street}
                    onChange={(e) => setStreet(e.target.value)}
                    placeholder="100 Feet Road"
                    className="w-full px-4 py-2.5 rounded-2xl bg-white/85 border border-[#A5D3E8]/70 text-sm text-[#18313F] focus:border-[#24B8B5] focus:outline-none"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-[#607987] mb-1.5">
                    Area / Locality *
                  </label>
                  <input
                    required
                    value={area}
                    onChange={(e) => setArea(e.target.value)}
                    placeholder="Indiranagar"
                    className="w-full px-4 py-2.5 rounded-2xl bg-white/85 border border-[#A5D3E8]/70 text-sm text-[#18313F] focus:border-[#24B8B5] focus:outline-none"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-[#607987] mb-1.5">City *</label>
                  <input
                    required
                    value={city}
                    onChange={(e) => setCity(e.target.value)}
                    placeholder="Bengaluru"
                    className="w-full px-4 py-2.5 rounded-2xl bg-white/85 border border-[#A5D3E8]/70 text-sm text-[#18313F] focus:border-[#24B8B5] focus:outline-none"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-[#607987] mb-1.5">
                    State *
                  </label>
                  <select
                    value={stateVal}
                    onChange={(e) => setStateVal(e.target.value)}
                    className="w-full px-4 py-2.5 rounded-2xl bg-white/85 border border-[#A5D3E8]/70 text-sm text-[#18313F] focus:border-[#24B8B5] focus:outline-none"
                  >
                    {INDIAN_STATES.map((st) => (
                      <option key={st} value={st}>
                        {st}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-semibold text-[#607987] mb-1.5">
                    PIN Code *
                  </label>
                  <input
                    required
                    maxLength={6}
                    value={pinCode}
                    onChange={(e) => setPinCode(e.target.value)}
                    placeholder="560038"
                    className="w-full px-4 py-2.5 rounded-2xl bg-white/85 border border-[#A5D3E8]/70 text-sm font-mono text-[#18313F] focus:border-[#24B8B5] focus:outline-none"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-[#607987] mb-1.5">
                    Country
                  </label>
                  <input
                    readOnly
                    value={country}
                    className="w-full px-4 py-2.5 rounded-2xl bg-[#EDF6FA] border border-[#A5D3E8]/50 text-sm text-[#607987]"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-2">
                <button
                  type="button"
                  onClick={() => setShippingTier('express')}
                  className={`p-4 rounded-2xl border text-left transition-all ${
                    shippingTier === 'express'
                      ? 'bg-[#24B8B5]/12 border-[#24B8B5]'
                      : 'bg-white/75 border-[#A5D3E8]/60'
                  }`}
                >
                  <div className="flex justify-between text-sm font-semibold text-[#18313F]">
                    <span>Studio Air Courier</span>
                    <span className="text-[#24B8B5]">Free</span>
                  </div>
                  <div className="text-xs text-[#607987] mt-1">2–3 business days pan-India</div>
                </button>
                <button
                  type="button"
                  onClick={() => setShippingTier('priority')}
                  className={`p-4 rounded-2xl border text-left transition-all ${
                    shippingTier === 'priority'
                      ? 'bg-[#24B8B5]/12 border-[#24B8B5]'
                      : 'bg-white/75 border-[#A5D3E8]/60'
                  }`}
                >
                  <div className="flex justify-between text-sm font-semibold text-[#18313F]">
                    <span>Next-Morning Priority</span>
                    <span>{formatINR(299)}</span>
                  </div>
                  <div className="text-xs text-[#607987] mt-1">Metro express before 11 AM</div>
                </button>
              </div>
            </div>

            {/* Simulated Indian Payment Methods */}
            <div className="liquid-glass rounded-3xl p-6 sm:p-8 space-y-5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2.5 text-base font-semibold text-[#18313F]">
                  <CreditCard className="h-4 w-4 text-[#24B8B5]" />
                  2. Simulated Indian Payment Method
                </div>
                <GlassBadge tone="teal">
                  <Lock className="h-3 w-3" />
                  Simulated Demo Only
                </GlassBadge>
              </div>

              <div className="p-3.5 rounded-2xl bg-[#D6EAF5]/65 border border-[#A5D3E8] flex items-start gap-2.5 text-xs text-[#164D59]">
                <Info className="h-4 w-4 text-[#24B8B5] shrink-0 mt-0.5" />
                <span>
                  Demonstration mode only — no real bank gateway is connected. Payment state
                  (Successful / Pending / Failed) is determined by the FastAPI backend.
                </span>
              </div>

              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
                {[
                  { id: 'UPI' as const, label: 'UPI', icon: Smartphone },
                  { id: 'DEBIT_CARD' as const, label: 'Debit Card', icon: CreditCard },
                  { id: 'CREDIT_CARD' as const, label: 'Credit Card', icon: CreditCard },
                  { id: 'COD' as const, label: 'Cash on Delivery', icon: Wallet },
                ].map((m) => {
                  const Icon = m.icon;
                  const active = paymentMethod === m.id;
                  return (
                    <button
                      key={m.id}
                      type="button"
                      onClick={() => setPaymentMethod(m.id)}
                      className={`p-3 rounded-2xl border text-left transition-all flex flex-col gap-1.5 ${
                        active
                          ? 'bg-[#24B8B5]/14 border-[#24B8B5] text-[#164D59]'
                          : 'bg-white/80 border-[#A5D3E8]/60 text-[#607987]'
                      }`}
                    >
                      <Icon className={`h-4 w-4 ${active ? 'text-[#24B8B5]' : ''}`} />
                      <span className="text-xs font-semibold">{m.label}</span>
                    </button>
                  );
                })}
              </div>

              {paymentMethod === 'UPI' && (
                <div>
                  <label className="block text-xs font-semibold text-[#607987] mb-1.5">
                    Simulated UPI ID
                  </label>
                  <input
                    required
                    value={upiId}
                    onChange={(e) => setUpiId(e.target.value)}
                    placeholder="name@okicici (use @fail to test failure)"
                    className="w-full px-4 py-2.5 rounded-2xl bg-white/85 border border-[#A5D3E8]/70 text-sm font-mono text-[#18313F] focus:border-[#24B8B5] focus:outline-none"
                  />
                </div>
              )}

              {(paymentMethod === 'DEBIT_CARD' || paymentMethod === 'CREDIT_CARD') && (
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div className="sm:col-span-2">
                    <label className="block text-xs font-semibold text-[#607987] mb-1.5">
                      Simulated Card Number
                    </label>
                    <input
                      required
                      value={cardNumber}
                      onChange={(e) => setCardNumber(e.target.value)}
                      className="w-full px-4 py-2.5 rounded-2xl bg-white/85 border border-[#A5D3E8]/70 text-sm font-mono text-[#18313F] focus:border-[#24B8B5] focus:outline-none"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-[#607987] mb-1.5">
                      Expiry
                    </label>
                    <input
                      required
                      value={expiry}
                      onChange={(e) => setExpiry(e.target.value)}
                      className="w-full px-4 py-2.5 rounded-2xl bg-white/85 border border-[#A5D3E8]/70 text-sm font-mono text-[#18313F] focus:border-[#24B8B5] focus:outline-none"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-[#607987] mb-1.5">CVV</label>
                    <input
                      required
                      value={cvc}
                      onChange={(e) => setCvc(e.target.value)}
                      className="w-full px-4 py-2.5 rounded-2xl bg-white/85 border border-[#A5D3E8]/70 text-sm font-mono text-[#18313F] focus:border-[#24B8B5] focus:outline-none"
                    />
                  </div>
                </div>
              )}

              {paymentMethod === 'COD' && (
                <p className="text-xs text-[#607987]">
                  Cash on Delivery records simulated payment status as <strong>Pending</strong> until
                  courier settlement.
                </p>
              )}

              <div className="flex items-center justify-between pt-2 border-t border-[#A5D3E8]/40 text-xs">
                <span className="text-[#607987] font-medium">Simulation Outcome Control</span>
                <div className="inline-flex p-1 rounded-full bg-[#EDF6FA] border border-[#A5D3E8]/50">
                  <button
                    type="button"
                    onClick={() => setSimulateOutcome('auto')}
                    className={`px-3 py-1 rounded-full font-semibold ${
                      simulateOutcome === 'auto' ? 'bg-[#24B8B5] text-white' : 'text-[#607987]'
                    }`}
                  >
                    Normal
                  </button>
                  <button
                    type="button"
                    onClick={() => setSimulateOutcome('fail')}
                    className={`px-3 py-1 rounded-full font-semibold ${
                      simulateOutcome === 'fail' ? 'bg-rose-600 text-white' : 'text-[#607987]'
                    }`}
                  >
                    Test Payment Failure
                  </button>
                </div>
              </div>
            </div>
          </div>

          {/* Right Summary */}
          <div className="lg:col-span-5">
            <div className="liquid-glass-elevated rounded-3xl p-6 sm:p-8 space-y-5 lg:sticky lg:top-28">
              <h2 className="text-lg font-semibold text-[#18313F]">Order Summary (INR)</h2>
              <div className="space-y-3.5 max-h-72 overflow-y-auto pr-1">
                {bag.map((item) => {
                  const prod = item.product || products.find((p) => p.id === item.productId);
                  if (!prod) return null;
                  const fin = prod.finishes.find((f) => f.id === item.finishId);
                  return (
                    <div
                      key={`${item.productId}-${item.finishId}-${item.capacity ?? ''}`}
                      className="flex items-center gap-3.5"
                    >
                      <img
                        src={prod.heroImage}
                        alt={prod.name}
                        className="h-14 w-14 rounded-xl object-cover bg-[#164D59] border border-white"
                      />
                      <div className="flex-1 min-w-0">
                        <div className="text-sm font-semibold text-[#18313F] truncate">
                          {prod.name}
                        </div>
                        <div className="text-xs text-[#607987]">
                          {fin?.name}
                          {item.capacity ? ` · ${item.capacity}` : ''} · ×{item.quantity}
                        </div>
                      </div>
                      <div className="text-sm font-semibold text-[#164D59]">
                        {formatINR(prod.price * item.quantity)}
                      </div>
                    </div>
                  );
                })}
              </div>

              <div className="pt-4 border-t border-[#A5D3E8]/45 space-y-2 text-sm">
                <div className="flex justify-between text-[#607987]">
                  <span>Subtotal</span>
                  <span>{formatINR(bagSubtotal)}</span>
                </div>
                <div className="flex justify-between text-[#607987]">
                  <span>Delivery</span>
                  <span>{shippingFee === 0 ? 'Complimentary' : formatINR(shippingFee)}</span>
                </div>
                <div className="flex justify-between text-[#607987]">
                  <span>GST (18%)</span>
                  <span>{formatINR(gstAmount)}</span>
                </div>
                <div className="flex justify-between text-lg font-semibold text-[#18313F] pt-2 border-t border-[#A5D3E8]/45">
                  <span>Total Payable</span>
                  <span>{formatINR(grandTotal)}</span>
                </div>
              </div>

              <GlassButton type="submit" size="lg" className="w-full" disabled={submitting}>
                {submitting ? 'Processing Simulated Order...' : `Place Order · ${formatINR(grandTotal)}`}
              </GlassButton>

              <div className="flex items-center justify-center gap-2 text-xs text-[#607987]">
                <ShieldCheck className="h-4 w-4 text-[#24B8B5]" />
                Atomic SQLite stock lock & 30-day studio trial
              </div>
            </div>
          </div>
        </form>
      )}
    </div>
  );
};
