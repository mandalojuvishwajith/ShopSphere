import React, { useState } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import { motion } from 'framer-motion';
import { AlertCircle, ArrowRight, KeyRound, Lock, Mail, Phone, Shield, User } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { useStore } from '../context/StoreContext';
import { GlassBadge, GlassButton } from '../components/ui/GlassPrimitives';
import { isValidIndianMobile, normalizeIndianMobile } from '../utils/validation';

export const LoginPage: React.FC = () => {
  const { login, register } = useAuth();
  const { showToast } = useStore();
  const navigate = useNavigate();
  const location = useLocation();
  const redirectTo = (location.state as { from?: string } | null)?.from || '/account';

  const [mode, setMode] = useState<'login' | 'register'>('login');
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [phone, setPhone] = useState('+91');
  const [password, setPassword] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);

    if (mode === 'register' && !isValidIndianMobile(phone)) {
      setError('Enter a valid 10-digit Indian mobile number with +91.');
      return;
    }

    setSubmitting(true);
    try {
      if (mode === 'login') {
        const u = await login(email.trim(), password);
        showToast(`Welcome back, ${u.name.split(' ')[0]}`, 'Signed in to ShopSphere India');
      } else {
        const u = await register({
          name: name.trim(),
          email: email.trim(),
          phone: normalizeIndianMobile(phone),
          password,
        });
        showToast(`Welcome, ${u.name.split(' ')[0]}`, 'Account created successfully');
      }
      navigate(redirectTo, { replace: true });
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Authentication failed');
    } finally {
      setSubmitting(false);
    }
  };

  const quickFill = (demoEmail: string, demoPass: string) => {
    setMode('login');
    setEmail(demoEmail);
    setPassword(demoPass);
    setError(null);
  };

  return (
    <div className="pt-28 sm:pt-36 pb-20 px-4 sm:px-6 max-w-lg mx-auto">
      <motion.div
        initial={{ opacity: 0, y: 16 }}
        animate={{ opacity: 1, y: 0 }}
        className="liquid-glass-elevated rounded-[36px] p-7 sm:p-10 space-y-6"
      >
        <div className="space-y-2 text-center">
          <GlassBadge accent>ShopSphere India Auth</GlassBadge>
          <h1 className="text-2xl sm:text-3xl font-semibold glacier-gradient-text">
            {mode === 'login' ? 'Sign in to My Profile' : 'Create Customer Profile'}
          </h1>
          <p className="text-xs sm:text-sm text-[#607987]">
            {mode === 'login'
              ? 'Access your synced Bag, Favourites, and Purchase History.'
              : 'Register with your Indian +91 mobile number for verified delivery.'}
          </p>
        </div>

        {/* Mode Toggle */}
        <div className="grid grid-cols-2 p-1 rounded-full bg-[#EDF6FA] border border-[#A5D3E8]/60">
          <button
            type="button"
            onClick={() => {
              setMode('login');
              setError(null);
            }}
            className={`py-2 rounded-full text-xs font-semibold transition-colors ${
              mode === 'login' ? 'bg-[#24B8B5] text-white shadow-sm' : 'text-[#607987]'
            }`}
          >
            Sign In
          </button>
          <button
            type="button"
            onClick={() => {
              setMode('register');
              setError(null);
            }}
            className={`py-2 rounded-full text-xs font-semibold transition-colors ${
              mode === 'register' ? 'bg-[#24B8B5] text-white shadow-sm' : 'text-[#607987]'
            }`}
          >
            Register
          </button>
        </div>

        {error && (
          <div className="p-3.5 rounded-2xl bg-rose-500/10 border border-rose-500/30 flex items-center gap-2.5 text-xs text-rose-700">
            <AlertCircle className="h-4 w-4 shrink-0" />
            <span>{error}</span>
          </div>
        )}

        <form onSubmit={handleSubmit} className="space-y-4">
          {mode === 'register' && (
            <>
              <div>
                <label className="block text-xs font-semibold text-[#607987] mb-1.5">
                  Full Name
                </label>
                <div className="relative">
                  <User className="h-4 w-4 text-[#91A6B2] absolute left-3.5 top-3" />
                  <input
                    required
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                    placeholder="Aarav Sharma"
                    className="w-full pl-10 pr-4 py-2.5 rounded-2xl bg-white/85 border border-[#A5D3E8]/70 text-sm text-[#18313F] focus:border-[#24B8B5] focus:outline-none"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-[#607987] mb-1.5">
                  Indian Mobile Number (+91)
                </label>
                <div className="relative">
                  <Phone className="h-4 w-4 text-[#91A6B2] absolute left-3.5 top-3" />
                  <input
                    required
                    value={phone}
                    onChange={(e) => setPhone(e.target.value)}
                    placeholder="+919820145678"
                    className="w-full pl-10 pr-4 py-2.5 rounded-2xl bg-white/85 border border-[#A5D3E8]/70 text-sm font-mono text-[#18313F] focus:border-[#24B8B5] focus:outline-none"
                  />
                </div>
              </div>
            </>
          )}

          <div>
            <label className="block text-xs font-semibold text-[#607987] mb-1.5">Email</label>
            <div className="relative">
              <Mail className="h-4 w-4 text-[#91A6B2] absolute left-3.5 top-3" />
              <input
                type="email"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="you@example.in"
                className="w-full pl-10 pr-4 py-2.5 rounded-2xl bg-white/85 border border-[#A5D3E8]/70 text-sm text-[#18313F] focus:border-[#24B8B5] focus:outline-none"
              />
            </div>
          </div>

          <div>
            <label className="block text-xs font-semibold text-[#607987] mb-1.5">Password</label>
            <div className="relative">
              <Lock className="h-4 w-4 text-[#91A6B2] absolute left-3.5 top-3" />
              <input
                type="password"
                required
                minLength={8}
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="Minimum 8 characters"
                className="w-full pl-10 pr-4 py-2.5 rounded-2xl bg-white/85 border border-[#A5D3E8]/70 text-sm text-[#18313F] focus:border-[#24B8B5] focus:outline-none"
              />
            </div>
          </div>

          <GlassButton type="submit" size="lg" className="w-full" disabled={submitting}>
            {submitting
              ? 'Authenticating...'
              : mode === 'login'
              ? 'Sign In'
              : 'Create Profile'}
            <ArrowRight className="h-4 w-4" />
          </GlassButton>
        </form>

        {/* Demo Quick Fill */}
        <div className="pt-4 border-t border-[#A5D3E8]/45 space-y-2.5">
          <div className="text-[11px] font-semibold uppercase tracking-wider text-[#607987] flex items-center gap-1.5">
            <KeyRound className="h-3.5 w-3.5 text-[#24B8B5]" />
            Hackathon Demo Accounts
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
            <button
              type="button"
              onClick={() => quickFill('aarav.sharma@shopsphere.in', 'SphereCust#2026')}
              className="p-2.5 rounded-2xl bg-white/80 hover:bg-[#D6EAF5]/60 border border-[#A5D3E8]/60 text-left transition-colors"
            >
              <div className="text-xs font-semibold text-[#18313F]">Demo Customer</div>
              <div className="text-[11px] text-[#607987] font-mono truncate">
                aarav.sharma@shopsphere.in
              </div>
            </button>
            <button
              type="button"
              onClick={() => quickFill('admin@shopsphere.in', 'SphereAdmin#2026')}
              className="p-2.5 rounded-2xl bg-[#24B8B5]/10 hover:bg-[#24B8B5]/18 border border-[#24B8B5]/35 text-left transition-colors"
            >
              <div className="text-xs font-semibold text-[#164D59] inline-flex items-center gap-1">
                <Shield className="h-3 w-3 text-[#24B8B5]" />
                Demo Admin
              </div>
              <div className="text-[11px] text-[#607987] font-mono truncate">
                admin@shopsphere.in
              </div>
            </button>
          </div>
        </div>
      </motion.div>
    </div>
  );
};
