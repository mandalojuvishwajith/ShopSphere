import React, { useState } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { motion } from 'framer-motion';
import { AlertCircle, ArrowRight, Lock, Mail, Phone, Shield, User } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { useStore } from '../context/StoreContext';
import { GlassBadge, GlassButton } from '../components/ui/GlassPrimitives';
import { isValidIndianMobile, normalizeIndianMobile } from '../utils/validation';

export const LoginPage: React.FC = () => {
  const { login, register } = useAuth();
  const { showToast } = useStore();
  const navigate = useNavigate();
  const location = useLocation();
  const requestedFrom = (location.state as { from?: string } | null)?.from;

  const [mode, setMode] = useState<'login' | 'register'>('login');
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [phone, setPhone] = useState('+91');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);

    if (mode === 'register') {
      if (name.trim().length < 2) {
        setError('Please enter your full name (minimum 2 characters).');
        return;
      }
      if (!isValidIndianMobile(phone)) {
        setError('Enter a valid 10-digit Indian mobile number with +91.');
        return;
      }
      if (password.length < 8) {
        setError('Password must be at least 8 characters long.');
        return;
      }
      if (password !== confirmPassword) {
        setError('Password and Confirm Password do not match.');
        return;
      }
    }

    setSubmitting(true);
    try {
      if (mode === 'login') {
        const u = await login(email.trim(), password);
        showToast(`Welcome back, ${u.name.split(' ')[0]}`, 'Signed in to ShopSphere India');
        if (u.role === 'admin') {
          navigate('/admin', { replace: true });
        } else {
          const safeTarget =
            requestedFrom && !requestedFrom.startsWith('/admin') ? requestedFrom : '/';
          navigate(safeTarget, { replace: true });
        }
      } else {
        const u = await register({
          name: name.trim(),
          email: email.trim(),
          phone: normalizeIndianMobile(phone),
          password,
          confirmPassword,
        });
        showToast(`Welcome, ${u.name.split(' ')[0]}`, 'Customer account created successfully');
        const safeTarget =
          requestedFrom && !requestedFrom.startsWith('/admin') ? requestedFrom : '/';
        navigate(safeTarget, { replace: true });
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Authentication failed');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="pt-28 sm:pt-36 pb-20 px-4 sm:px-6 max-w-lg mx-auto">
      <motion.div
        initial={{ opacity: 0, y: 16 }}
        animate={{ opacity: 1, y: 0 }}
        className="liquid-glass-elevated rounded-[36px] p-7 sm:p-10 space-y-6"
      >
        <div className="space-y-2 text-center">
          <GlassBadge accent>ShopSphere India Customer Auth</GlassBadge>
          <h1 className="text-2xl sm:text-3xl font-semibold glacier-gradient-text">
            {mode === 'login' ? 'Sign in to ShopSphere' : 'Create Customer Account'}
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
          <div
            role="alert"
            className="p-3.5 rounded-2xl bg-rose-500/10 border border-rose-500/30 flex items-center gap-2.5 text-xs text-rose-700"
          >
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
                minLength={mode === 'register' ? 8 : 1}
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder={mode === 'register' ? 'Minimum 8 characters' : 'Enter your password'}
                className="w-full pl-10 pr-4 py-2.5 rounded-2xl bg-white/85 border border-[#A5D3E8]/70 text-sm text-[#18313F] focus:border-[#24B8B5] focus:outline-none"
              />
            </div>
          </div>

          {mode === 'register' && (
            <div>
              <label className="block text-xs font-semibold text-[#607987] mb-1.5">
                Confirm Password
              </label>
              <div className="relative">
                <Lock className="h-4 w-4 text-[#91A6B2] absolute left-3.5 top-3" />
                <input
                  type="password"
                  required
                  minLength={8}
                  value={confirmPassword}
                  onChange={(e) => setConfirmPassword(e.target.value)}
                  placeholder="Re-enter your password"
                  className="w-full pl-10 pr-4 py-2.5 rounded-2xl bg-white/85 border border-[#A5D3E8]/70 text-sm text-[#18313F] focus:border-[#24B8B5] focus:outline-none"
                />
              </div>
            </div>
          )}

          <GlassButton type="submit" size="lg" className="w-full" disabled={submitting}>
            {submitting
              ? 'Authenticating...'
              : mode === 'login'
              ? 'Sign In'
              : 'Create Customer Account'}
            <ArrowRight className="h-4 w-4" />
          </GlassButton>
        </form>

        <div className="pt-4 border-t border-[#A5D3E8]/45 flex items-center justify-between text-xs text-[#607987]">
          <span>Administrator access?</span>
          <Link
            to="/admin/login"
            className="inline-flex items-center gap-1.5 font-semibold text-[#164D59] hover:text-[#24B8B5] transition-colors"
          >
            <Shield className="h-3.5 w-3.5 text-[#24B8B5]" />
            Admin Portal Sign In →
          </Link>
        </div>
      </motion.div>
    </div>
  );
};
