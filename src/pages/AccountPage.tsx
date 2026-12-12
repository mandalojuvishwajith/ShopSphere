import React, { useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { Check, LogOut, MapPin, Package, Search, ShieldCheck, Truck, User } from 'lucide-react';
import { apiRequest } from '../api/client';
import { useAuth } from '../context/AuthContext';
import { useStore } from '../context/StoreContext';
import { GlassBadge, GlassButton, SectionHeading } from '../components/ui/GlassPrimitives';
import { OrderRecord } from '../types';
import { formatINR } from '../utils/currency';
import { INDIAN_STATES, isValidIndianMobile, isValidIndianPin } from '../utils/validation';

export const AccountPage: React.FC = () => {
  const { user, defaultAddress, logout, updateProfile, saveAddress } = useAuth();
  const { orders, ordersError, refreshOrders, showToast } = useStore();
  const navigate = useNavigate();

  const [name, setName] = useState(user?.name || '');
  const [phone, setPhone] = useState(user?.phone || '+91');
  const [houseFlat, setHouseFlat] = useState(defaultAddress?.houseFlat || '');
  const [street, setStreet] = useState(defaultAddress?.street || '');
  const [area, setArea] = useState(defaultAddress?.area || '');
  const [city, setCity] = useState(defaultAddress?.city || '');
  const [stateVal, setStateVal] = useState(defaultAddress?.state || 'Karnataka');
  const [pinCode, setPinCode] = useState(defaultAddress?.pinCode || '');
  const [saved, setSaved] = useState(false);
  const [savingProfile, setSavingProfile] = useState(false);

  const [trackQuery, setTrackQuery] = useState('');
  const [trackedOrder, setTrackedOrder] = useState<OrderRecord | null>(null);
  const [trackError, setTrackError] = useState<string | null>(null);
  const [tracking, setTracking] = useState(false);

  useEffect(() => {
    refreshOrders();
  }, [refreshOrders]);

  useEffect(() => {
    if (user) {
      setName(user.name);
      setPhone(user.phone);
    }
    if (defaultAddress) {
      setHouseFlat(defaultAddress.houseFlat);
      setStreet(defaultAddress.street);
      setArea(defaultAddress.area);
      setCity(defaultAddress.city);
      setStateVal(defaultAddress.state);
      setPinCode(defaultAddress.pinCode);
    }
  }, [user, defaultAddress]);

  if (!user) return null;

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!isValidIndianMobile(phone)) {
      showToast('Invalid Mobile', 'Use +91 followed by 10 digits', 'error');
      return;
    }
    setSavingProfile(true);
    try {
      await updateProfile({ name, phone });
      if (houseFlat && street && area && city && pinCode) {
        if (!isValidIndianPin(pinCode)) {
          showToast('Invalid PIN Code', 'Enter a valid 6-digit Indian PIN code', 'error');
          return;
        }
        await saveAddress({
          customerName: name,
          mobile: phone,
          houseFlat,
          street,
          area,
          city,
          state: stateVal,
          pinCode,
          country: 'India',
        });
      }
      setSaved(true);
      showToast('My Profile Saved', 'Updated profile and Indian delivery address');
      window.setTimeout(() => setSaved(false), 2000);
    } catch (err) {
      showToast('Update Failed', err instanceof Error ? err.message : 'Unable to save', 'error');
    } finally {
      setSavingProfile(false);
    }
  };

  const handleTrackDelivery = async (e: React.FormEvent) => {
    e.preventDefault();
    setTrackError(null);
    if (!trackQuery.trim()) return;
    setTracking(true);
    try {
      const res = await apiRequest<{ order: OrderRecord }>(
        `/api/orders/${encodeURIComponent(trackQuery.trim())}`
      );
      setTrackedOrder(res.order);
    } catch (err) {
      setTrackedOrder(null);
      setTrackError(err instanceof Error ? err.message : 'Order not found');
    } finally {
      setTracking(false);
    }
  };

  const handleLogout = async () => {
    await logout();
    showToast('Signed Out', 'Your customer session has ended');
    navigate('/login', { replace: true });
  };

  return (
    <div className="pt-28 sm:pt-32 pb-20 px-4 sm:px-6 lg:px-8 max-w-7xl mx-auto">
      <SectionHeading
        eyebrow="My Profile"
        title={`Welcome back, ${user.name.split(' ')[0]}.`}
        subtitle="Manage your Indian delivery address, Track Delivery status, and view your Purchase History."
        action={
          <GlassButton variant="glass" onClick={handleLogout}>
            <LogOut className="h-4 w-4" />
            Sign Out
          </GlassButton>
        }
      />

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-8">
        {/* Profile & Address Panel */}
        <form
          onSubmit={handleSave}
          className="lg:col-span-5 liquid-glass rounded-3xl p-6 sm:p-8 space-y-5 h-fit"
        >
          <div className="flex items-center gap-3.5 pb-4 border-b border-[#A5D3E8]/45">
            <div className="h-12 w-12 rounded-full bg-[#24B8B5]/15 border border-[#24B8B5]/35 flex items-center justify-center text-[#164D59]">
              <User className="h-5 w-5 text-[#24B8B5]" />
            </div>
            <div>
              <div className="text-base font-semibold text-[#18313F]">{user.name}</div>
              <div className="text-xs text-[#607987]">{user.email}</div>
            </div>
            <GlassBadge accent className="ml-auto">
              {user.role === 'admin' ? 'Admin' : 'Member'}
            </GlassBadge>
          </div>

          <div className="space-y-3.5">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-semibold text-[#607987] mb-1">Full Name</label>
                <input
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  className="w-full px-3.5 py-2.5 rounded-2xl bg-white/85 border border-[#A5D3E8]/60 text-sm text-[#18313F] focus:border-[#24B8B5] focus:outline-none"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-[#607987] mb-1">Mobile (+91)</label>
                <input
                  value={phone}
                  onChange={(e) => setPhone(e.target.value)}
                  className="w-full px-3.5 py-2.5 rounded-2xl bg-white/85 border border-[#A5D3E8]/60 text-sm font-mono text-[#18313F] focus:border-[#24B8B5] focus:outline-none"
                />
              </div>
            </div>

            <div className="pt-2 border-t border-[#A5D3E8]/40 flex items-center gap-2 text-xs font-semibold text-[#164D59]">
              <MapPin className="h-3.5 w-3.5 text-[#24B8B5]" />
              Saved Indian Delivery Address
            </div>

            <input
              value={houseFlat}
              onChange={(e) => setHouseFlat(e.target.value)}
              placeholder="House / Flat No. & Building"
              className="w-full px-3.5 py-2.5 rounded-2xl bg-white/85 border border-[#A5D3E8]/60 text-sm text-[#18313F] focus:border-[#24B8B5] focus:outline-none"
            />
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <input
                value={street}
                onChange={(e) => setStreet(e.target.value)}
                placeholder="Street"
                className="w-full px-3.5 py-2.5 rounded-2xl bg-white/85 border border-[#A5D3E8]/60 text-sm text-[#18313F] focus:border-[#24B8B5] focus:outline-none"
              />
              <input
                value={area}
                onChange={(e) => setArea(e.target.value)}
                placeholder="Area / Locality"
                className="w-full px-3.5 py-2.5 rounded-2xl bg-white/85 border border-[#A5D3E8]/60 text-sm text-[#18313F] focus:border-[#24B8B5] focus:outline-none"
              />
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <input
                value={city}
                onChange={(e) => setCity(e.target.value)}
                placeholder="City"
                className="w-full px-3.5 py-2.5 rounded-2xl bg-white/85 border border-[#A5D3E8]/60 text-sm text-[#18313F] focus:border-[#24B8B5] focus:outline-none"
              />
              <select
                value={stateVal}
                onChange={(e) => setStateVal(e.target.value)}
                className="w-full px-3 py-2.5 rounded-2xl bg-white/85 border border-[#A5D3E8]/60 text-sm text-[#18313F] focus:border-[#24B8B5] focus:outline-none"
              >
                {INDIAN_STATES.map((st) => (
                  <option key={st} value={st}>
                    {st}
                  </option>
                ))}
              </select>
              <input
                value={pinCode}
                onChange={(e) => setPinCode(e.target.value)}
                placeholder="PIN Code"
                maxLength={6}
                className="w-full px-3.5 py-2.5 rounded-2xl bg-white/85 border border-[#A5D3E8]/60 text-sm font-mono text-[#18313F] focus:border-[#24B8B5] focus:outline-none"
              />
            </div>
          </div>

          <GlassButton type="submit" className="w-full" disabled={savingProfile}>
            {savingProfile ? (
              'Saving Profile...'
            ) : saved ? (
              <>
                <Check className="h-4 w-4" />
                Saved Preferences
              </>
            ) : (
              'Update My Profile'
            )}
          </GlassButton>
        </form>

        {/* Right: Track Delivery & Purchase History */}
        <div className="lg:col-span-7 space-y-6">
          {/* Track Delivery Widget */}
          <div className="liquid-glass rounded-3xl p-6 space-y-4">
            <div className="flex items-center gap-2.5 text-base font-semibold text-[#18313F]">
              <Truck className="h-4 w-4 text-[#24B8B5]" />
              Track Delivery
            </div>
            <form onSubmit={handleTrackDelivery} className="flex flex-col sm:flex-row gap-2.5">
              <div className="relative flex-1">
                <Search className="h-4 w-4 text-[#91A6B2] absolute left-3.5 top-3" />
                <input
                  value={trackQuery}
                  onChange={(e) => setTrackQuery(e.target.value)}
                  placeholder="Enter Order ID (e.g. SS-IN-2026-8841)"
                  className="w-full pl-10 pr-4 py-2.5 rounded-full bg-white/90 border border-[#A5D3E8]/70 text-sm font-mono text-[#18313F] focus:border-[#24B8B5] focus:outline-none"
                />
              </div>
              <GlassButton type="submit" disabled={tracking}>
                {tracking ? 'Tracking...' : 'Track Delivery'}
              </GlassButton>
            </form>

            {trackError && <p className="text-xs text-rose-600">{trackError}</p>}
            {trackedOrder && (
              <div className="p-4 rounded-2xl bg-white/85 border border-[#24B8B5]/40 space-y-2">
                <div className="flex items-center justify-between">
                  <span className="text-sm font-semibold font-mono text-[#18313F]">
                    {trackedOrder.orderNumber}
                  </span>
                  <GlassBadge accent>{trackedOrder.status}</GlassBadge>
                </div>
                <div className="text-xs text-[#607987]">
                  Payment: {trackedOrder.paymentMethod} ({trackedOrder.paymentStatus}) · Total:{' '}
                  <span className="font-semibold text-[#18313F]">
                    {formatINR(trackedOrder.total)}
                  </span>
                </div>
                <div className="text-xs text-[#607987]">
                  Destination: {trackedOrder.shippingAddress}
                </div>
              </div>
            )}
          </div>

          <div className="flex items-center justify-between">
            <h2 className="text-xl font-semibold text-[#18313F]">Purchase History</h2>
            <span className="text-xs font-medium text-[#607987]">{orders.length} orders</span>
          </div>

          {ordersError ? (
            <div className="liquid-glass rounded-3xl p-8 text-center space-y-3 border border-rose-500/25">
              <p className="text-sm font-semibold text-rose-700">{ordersError}</p>
              <GlassButton size="sm" onClick={refreshOrders}>
                Retry Orders
              </GlassButton>
            </div>
          ) : orders.length === 0 ? (
            <div className="liquid-glass rounded-3xl p-10 text-center space-y-3">
              <p className="text-base font-semibold text-[#18313F]">No purchases yet</p>
              <p className="text-sm text-[#607987]">
                Explore our hardware catalogue to place your first order.
              </p>
              <GlassButton onClick={() => navigate('/catalog')}>Explore Store</GlassButton>
            </div>
          ) : (
            orders.map((order) => (
              <div key={order.orderNumber} className="liquid-glass rounded-3xl p-6 space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-3 pb-3 border-b border-[#A5D3E8]/40">
                  <div className="flex items-center gap-3">
                    <div className="h-9 w-9 rounded-xl bg-[#EDF6FA] border border-[#A5D3E8]/60 flex items-center justify-center text-[#24B8B5]">
                      <Package className="h-4 w-4" />
                    </div>
                    <div>
                      <div className="text-sm font-semibold text-[#18313F] font-mono">
                        {order.orderNumber}
                      </div>
                      <div className="text-xs text-[#607987]">Placed {order.date}</div>
                    </div>
                  </div>
                  <div className="flex flex-wrap items-center gap-2">
                    <GlassBadge
                      tone={order.paymentStatus === 'Failed' ? 'danger' : 'teal'}
                    >
                      {order.status}
                    </GlassBadge>
                    <GlassBadge
                      tone={
                        order.paymentStatus === 'Successful'
                          ? 'success'
                          : order.paymentStatus === 'Failed'
                          ? 'danger'
                          : 'warning'
                      }
                    >
                      {order.paymentMethod} · {order.paymentStatus}
                    </GlassBadge>
                    <span className="text-base font-semibold text-[#18313F] ml-1">
                      {formatINR(order.total)}
                    </span>
                  </div>
                </div>

                <div className="space-y-3">
                  {order.items.map((item, idx) => (
                    <div key={item.productId + idx} className="flex items-center gap-4">
                      <img
                        src={item.image}
                        alt={item.name}
                        className="h-14 w-14 rounded-xl object-cover bg-[#164D59] border border-white"
                      />
                      <div className="flex-1 min-w-0">
                        <div className="text-sm font-semibold text-[#18313F]">{item.name}</div>
                        <div className="text-xs text-[#607987]">
                          {item.finishName}
                          {item.capacity ? ` · ${item.capacity}` : ''} · Qty {item.quantity}
                        </div>
                      </div>
                      <div className="text-sm font-semibold text-[#164D59]">
                        {formatINR(item.price * item.quantity)}
                      </div>
                    </div>
                  ))}
                </div>

                <div className="pt-3 border-t border-[#A5D3E8]/40 flex flex-wrap items-center justify-between gap-2 text-xs text-[#607987]">
                  <span className="inline-flex items-center gap-1.5">
                    <ShieldCheck className="h-3.5 w-3.5 text-[#24B8B5]" />
                    {order.shippingAddress}
                  </span>
                  <button
                    type="button"
                    onClick={() => setTrackQuery(order.orderNumber)}
                    className="text-[#164D59] font-semibold hover:text-[#24B8B5]"
                  >
                    Track Delivery →
                  </button>
                </div>
              </div>
            ))
          )}

          <div className="text-right">
            <Link to="/catalog" className="text-xs font-semibold text-[#24B8B5] hover:text-[#164D59]">
              Continue Exploring Hardware →
            </Link>
          </div>
        </div>
      </div>
    </div>
  );
};
