import React from 'react';
import { Navigate, useLocation, useNavigate } from 'react-router-dom';
import { ShieldAlert } from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { GlassButton } from '../ui/GlassPrimitives';

export const ProtectedRoute: React.FC<{
  children: React.ReactNode;
  requireAdmin?: boolean;
}> = ({ children, requireAdmin = false }) => {
  const { isAuthenticated, isAdmin, loadingAuth } = useAuth();
  const location = useLocation();
  const navigate = useNavigate();

  if (loadingAuth) {
    return (
      <div className="pt-36 pb-20 px-4 max-w-md mx-auto">
        <div className="liquid-glass rounded-3xl p-10 text-center text-sm text-[#607987]">
          Verifying session with FastAPI backend...
        </div>
      </div>
    );
  }

  if (!isAuthenticated) {
    return <Navigate to="/login" state={{ from: location.pathname }} replace />;
  }

  if (requireAdmin && !isAdmin) {
    return (
      <div className="pt-36 pb-20 px-4 max-w-lg mx-auto">
        <div className="liquid-glass-elevated rounded-3xl p-8 text-center space-y-4">
          <div className="mx-auto h-12 w-12 rounded-full bg-rose-500/12 border border-rose-500/30 flex items-center justify-center text-rose-600">
            <ShieldAlert className="h-6 w-6" />
          </div>
          <h1 className="text-xl font-semibold text-[#18313F]">Administrator Role Required</h1>
          <p className="text-sm text-[#607987]">
            This console is restricted to verified backend administrator accounts. Sign in with
            admin credentials to access Operations or AutoShield Lab.
          </p>
          <div className="flex justify-center gap-3 pt-2">
            <GlassButton onClick={() => navigate('/login', { state: { from: location.pathname } })}>
              Switch Account
            </GlassButton>
            <GlassButton variant="glass" onClick={() => navigate('/')}>
              Return Home
            </GlassButton>
          </div>
        </div>
      </div>
    );
  }

  return <>{children}</>;
};
