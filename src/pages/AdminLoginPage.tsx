import React, { useEffect, useState } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { motion } from 'framer-motion';
import { AlertCircle, ArrowRight, Lock, Mail, ShieldCheck } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { useStore } from '../context/StoreContext';
import { GlassBadge, GlassButton } from '../components/ui/GlassPrimitives';

export const AdminLoginPage: React.FC = () => {
  const { loginAdmin, isAdmin, loadingAdminAuth } = useAuth();
  const { showToast } = useStore();
  const navigate = useNavigate();
  const location = useLocation();
  const from = (location.state as { from?: string } | null)?.from;

  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    if (!loadingAdminAuth && isAdmin) {
      navigate(from && from.startsWith('/admin') ? from : '/admin', { replace: true });
    }
  }, [isAdmin, loadingAdminAuth, navigate, from]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setSubmitting(true);
    try {
      const admin = await loginAdmin(email.trim(), password);
      showToast('Administrator Authenticated', `Signed in as ${admin.name}`);
      navigate(from && from.startsWith('/admin') ? from : '/admin', { replace: true });
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Administrator authentication failed');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="pt-28 sm:pt-36 pb-20 px-4 sm:px-6 max-w-lg mx-auto">
      <motion.div
        initial={{ opacity: 0, y: 16 }}
        animate={{ opacity: 1, y: 0 }}
        className="liquid-glass-elevated rounded-[36px] p-7 sm:p-10 space-y-6 border border-[#24B8B5]/35"
      >
        <div className="space-y-2 text-center">
          <div className="mx-auto h-12 w-12 rounded-2xl bg-[#24B8B5]/15 border border-[#24B8B5]/35 flex items-center justify-center text-[#164D59] mb-2">
            <ShieldCheck className="h-6 w-6 text-[#24B8B5]" />
          </div>
          <GlassBadge accent>Restricted Operations Portal</GlassBadge>
          <h1 className="text-2xl sm:text-3xl font-semibold glacier-gradient-text">
            Administrator Sign In
          </h1>
          <p className="text-xs sm:text-sm text-[#607987]">
            Verified ADMIN credentials required. Customer accounts are blocked from this console.
          </p>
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
          <div>
            <label className="block text-xs font-semibold text-[#607987] mb-1.5">
              Administrator Email
            </label>
            <div className="relative">
              <Mail className="h-4 w-4 text-[#91A6B2] absolute left-3.5 top-3" />
              <input
                type="email"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="admin@shopsphere.in"
                className="w-full pl-10 pr-4 py-2.5 rounded-2xl bg-white/85 border border-[#A5D3E8]/70 text-sm text-[#18313F] focus:border-[#24B8B5] focus:outline-none"
              />
            </div>
          </div>

          <div>
            <label className="block text-xs font-semibold text-[#607987] mb-1.5">
              Password
            </label>
            <div className="relative">
              <Lock className="h-4 w-4 text-[#91A6B2] absolute left-3.5 top-3" />
              <input
                type="password"
                required
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="Enter administrator password"
                className="w-full pl-10 pr-4 py-2.5 rounded-2xl bg-white/85 border border-[#A5D3E8]/70 text-sm text-[#18313F] focus:border-[#24B8B5] focus:outline-none"
              />
            </div>
          </div>

          <GlassButton type="submit" size="lg" className="w-full" disabled={submitting}>
            {submitting ? 'Verifying Admin Session...' : 'Enter Admin Console'}
            <ArrowRight className="h-4 w-4" />
          </GlassButton>
        </form>

        <div className="pt-4 border-t border-[#A5D3E8]/45 flex items-center justify-between text-xs text-[#607987]">
          <Link to="/" className="hover:text-[#18313F] transition-colors">
            ← Back to Storefront
          </Link>
          <Link
            to="/login"
            className="font-semibold text-[#164D59] hover:text-[#24B8B5] transition-colors"
          >
            Customer Sign In
          </Link>
        </div>
      </motion.div>
    </div>
  );
};
