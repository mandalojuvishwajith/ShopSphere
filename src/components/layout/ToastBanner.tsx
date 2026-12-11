import React from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { AlertCircle, CheckCircle2 } from 'lucide-react';
import { useStore } from '../../context/StoreContext';

export const ToastBanner: React.FC = () => {
  const { toast } = useStore();

  return (
    <div className="fixed bottom-5 right-5 z-[85] pointer-events-none">
      <AnimatePresence>
        {toast && (
          <motion.div
            key={toast.id}
            initial={{ opacity: 0, y: 18, scale: 0.94 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 10, scale: 0.96 }}
            transition={{ type: 'spring', stiffness: 360, damping: 28 }}
            className="pointer-events-auto liquid-glass-elevated rounded-2xl px-4 py-3 flex items-center gap-3 min-w-[270px] max-w-sm"
          >
            <div
              className={`h-8 w-8 rounded-full flex items-center justify-center shrink-0 border ${
                toast.variant === 'error'
                  ? 'bg-rose-500/12 border-rose-500/35 text-rose-600'
                  : 'bg-[#24B8B5]/15 border-[#24B8B5]/35 text-[#164D59]'
              }`}
            >
              {toast.variant === 'error' ? (
                <AlertCircle className="h-4 w-4" />
              ) : (
                <CheckCircle2 className="h-4 w-4 text-[#24B8B5]" />
              )}
            </div>
            <div>
              <div className="text-sm font-semibold text-[#18313F]">{toast.title}</div>
              {toast.subtitle && (
                <div className="text-xs text-[#607987]">{toast.subtitle}</div>
              )}
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
};
