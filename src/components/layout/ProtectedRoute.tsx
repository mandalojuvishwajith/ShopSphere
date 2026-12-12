import React, { useEffect } from 'react';
import { Navigate, useLocation, useNavigate } from 'react-router-dom';
import { ShieldAlert } from 'lucide-react';
import { getAdminToken } from '../../api/client';
import { useAuth } from '../../context/AuthContext';
import { GlassButton } from '../ui/GlassPrimitives';

export const ProtectedRoute: React.FC<{
  children: React.ReactNode;
  requireAdmin?: boolean;
}> = ({ children, requireAdmin = false }) => {
  const {
    isAuthenticated,
    isAdmin,
    loadingAuth,
    loadingAdminAuth,
    refreshAdminMe,
  } = useAuth();
  const location = useLocation();
  const navigate = useNavigate();

  // Guard against browser Back-Forward cache / popstate exposing protected admin view after logout
  useEffect(() => {
    if (!requireAdmin) return;
    const verifyOnNav = () => {
      if (!getAdminToken()) {
        navigate('/admin/login', { replace: true });
      } else {
        refreshAdminMe();
      }
    };
    window.addEventListener('pageshow', verifyOnNav);
    window.addEventListener('popstate', verifyOnNav);
    return () => {
      window.removeEventListener('pageshow', verifyOnNav);
      window.removeEventListener('popstate', verifyOnNav);
    };
  }, [requireAdmin, navigate, refreshAdminMe]);

  if (requireAdmin) {
    if (loadingAdminAuth) {
      return (
        <div className="pt-36 pb-20 px-4 max-w-md mx-auto">
          <div className="liquid-glass rounded-3xl p-10 text-center text-sm text-[#607987]">
            Verifying administrator session...
          </div>
        </div>
      );
    }

    if (!isAdmin || !getAdminToken()) {
      if (isAuthenticated) {
        return (
          <div className="pt-36 pb-20 px-4 max-w-lg mx-auto">
            <div className="liquid-glass-elevated rounded-3xl p-8 text-center space-y-4">
              <div className="mx-auto h-12 w-12 rounded-full bg-rose-500/12 border border-rose-500/30 flex items-center justify-center text-rose-600">
                <ShieldAlert className="h-6 w-6" />
              </div>
              <h1 className="text-xl font-semibold text-[#18313F]">
                Administrator Access Blocked
              </h1>
              <p className="text-sm text-[#607987]">
                Customer accounts cannot access the ShopSphere Administrator Console or AutoShield
                Lab. Sign in on the Admin Portal with an administrator account.
              </p>
              <div className="flex justify-center gap-3 pt-2">
                <GlassButton
                  onClick={() =>
                    navigate('/admin/login', { state: { from: location.pathname } })
                  }
                >
                  Admin Sign In
                </GlassButton>
                <GlassButton variant="glass" onClick={() => navigate('/')}>
                  Customer Homepage
                </GlassButton>
              </div>
            </div>
          </div>
        );
      }

      return <Navigate to="/admin/login" state={{ from: location.pathname }} replace />;
    }

    return <>{children}</>;
  }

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

  return <>{children}</>;
};
