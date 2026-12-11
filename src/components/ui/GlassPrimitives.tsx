import React from 'react';
import { motion, HTMLMotionProps } from 'framer-motion';
import clsx from 'clsx';

interface GlassPanelProps extends HTMLMotionProps<'div'> {
  variant?: 'default' | 'elevated' | 'subtle' | 'card';
  sheen?: boolean;
}

export const GlassPanel: React.FC<GlassPanelProps> = ({
  variant = 'default',
  sheen = false,
  className,
  children,
  ...rest
}) => {
  const variantClass = {
    default: 'liquid-glass',
    elevated: 'liquid-glass-elevated',
    subtle: 'liquid-glass-subtle',
    card: 'liquid-glass-card',
  }[variant];

  return (
    <motion.div
      className={clsx(
        variantClass,
        sheen && 'liquid-specular-sheen',
        'rounded-3xl',
        className
      )}
      {...rest}
    >
      {children}
    </motion.div>
  );
};

interface GlassButtonProps extends React.ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: 'primary' | 'glass' | 'ghost' | 'danger';
  size?: 'sm' | 'md' | 'lg';
}

export const GlassButton: React.FC<GlassButtonProps> = ({
  variant = 'primary',
  size = 'md',
  className,
  children,
  ...props
}) => {
  const sizeClass = {
    sm: 'px-4 py-2 text-xs',
    md: 'px-5 py-2.5 text-sm',
    lg: 'px-7 py-3.5 text-base',
  }[size];

  const variantClass = {
    primary:
      'bg-[#24B8B5] hover:bg-[#1FA5A2] text-white shadow-[0_10px_28px_rgba(36,184,181,0.32),inset_0_1px_0_rgba(255,255,255,0.45)] border border-[#1FA5A2]',
    glass:
      'liquid-glass-subtle hover:bg-white/85 text-[#18313F] border border-white/75 hover:border-[#A5D3E8]',
    ghost:
      'bg-transparent hover:bg-[#D6EAF5]/50 text-[#607987] hover:text-[#18313F] border border-transparent',
    danger:
      'bg-rose-600 hover:bg-rose-700 text-white shadow-[0_8px_22px_rgba(225,29,72,0.25)] border border-rose-500',
  }[variant];

  return (
    <motion.button
      whileHover={{ scale: 1.02 }}
      whileTap={{ scale: 0.97 }}
      transition={{ type: 'spring', stiffness: 420, damping: 28 }}
      className={clsx(
        'inline-flex items-center justify-center gap-2 rounded-full font-medium tracking-tight transition-colors duration-200 disabled:opacity-45 disabled:pointer-events-none',
        sizeClass,
        variantClass,
        className
      )}
      {...(props as HTMLMotionProps<'button'>)}
    >
      {children}
    </motion.button>
  );
};

export const GlassBadge: React.FC<{
  children: React.ReactNode;
  accent?: boolean;
  tone?: 'default' | 'teal' | 'success' | 'warning' | 'danger';
  className?: string;
}> = ({ children, accent = false, tone, className }) => {
  const resolvedTone = tone || (accent ? 'teal' : 'default');
  const toneClass = {
    default: 'bg-white/75 border-[#A5D3E8]/65 text-[#607987]',
    teal: 'bg-[#24B8B5]/12 border-[#24B8B5]/35 text-[#164D59]',
    success: 'bg-emerald-500/12 border-emerald-500/30 text-emerald-800',
    warning: 'bg-amber-500/12 border-amber-500/30 text-amber-800',
    danger: 'bg-rose-500/12 border-rose-500/30 text-rose-800',
  }[resolvedTone];

  return (
    <span
      className={clsx(
        'inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-[11px] font-semibold tracking-wide uppercase border',
        toneClass,
        className
      )}
    >
      {children}
    </span>
  );
};

export const SectionHeading: React.FC<{
  eyebrow: string;
  title: string;
  subtitle?: string;
  action?: React.ReactNode;
}> = ({ eyebrow, title, subtitle, action }) => (
  <div className="flex flex-col md:flex-row md:items-end justify-between gap-6 mb-10 md:mb-12">
    <div className="max-w-2xl">
      <div className="inline-flex items-center gap-2 text-xs font-semibold tracking-[0.18em] uppercase text-[#24B8B5] mb-3">
        <span className="h-1.5 w-1.5 rounded-full bg-[#24B8B5]" />
        {eyebrow}
      </div>
      <h2 className="text-3xl sm:text-4xl lg:text-[42px] font-semibold tracking-tight leading-[1.12] glacier-gradient-text">
        {title}
      </h2>
      {subtitle && (
        <p className="mt-3 text-base sm:text-lg text-[#607987] leading-relaxed font-normal">
          {subtitle}
        </p>
      )}
    </div>
    {action && <div className="shrink-0">{action}</div>}
  </div>
);
