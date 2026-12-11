import React, { useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { MessageSquare, Send, Shield, Sparkles, X } from 'lucide-react';
import { apiRequest } from '../../api/client';

interface ChatMessage {
  role: 'user' | 'assistant';
  text: string;
  flagged?: boolean;
  mode?: string;
}

export const SupportWidget: React.FC = () => {
  const [open, setOpen] = useState(false);
  const [input, setInput] = useState('');
  const [orderNumber, setOrderNumber] = useState('');
  const [loading, setLoading] = useState(false);
  const [messages, setMessages] = useState<ChatMessage[]>([
    {
      role: 'assistant',
      text: 'Namaste! I am ShopSphere India AI Support (protected by AutoShield). Ask about INR pricing, pan-India PIN delivery, or your order status.',
    },
  ]);

  const sendMessage = async (e: React.FormEvent) => {
    e.preventDefault();
    const text = input.trim();
    if (!text || loading) return;

    setMessages((prev) => [...prev, { role: 'user', text }]);
    setInput('');
    setLoading(true);
    try {
      const res = await apiRequest<{
        reply: string;
        injectionFlagged: boolean;
        mode: string;
      }>('/api/support/chat', {
        method: 'POST',
        body: JSON.stringify({
          message: text,
          orderNumber: orderNumber.trim() || undefined,
        }),
      });
      setMessages((prev) => [
        ...prev,
        {
          role: 'assistant',
          text: res.reply,
          flagged: res.injectionFlagged,
          mode: res.mode,
        },
      ]);
    } catch (err) {
      setMessages((prev) => [
        ...prev,
        {
          role: 'assistant',
          text:
            err instanceof Error
              ? err.message
              : 'Support service unavailable right now. Please try again.',
        },
      ]);
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="fixed bottom-5 left-5 z-[65]">
      <AnimatePresence>
        {open && (
          <motion.div
            initial={{ opacity: 0, y: 18, scale: 0.95 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 14, scale: 0.95 }}
            transition={{ duration: 0.22 }}
            className="mb-3 w-[340px] sm:w-[380px] liquid-glass-elevated rounded-3xl overflow-hidden flex flex-col max-h-[500px]"
          >
            <div className="px-4 py-3.5 border-b border-[#A5D3E8]/50 flex items-center justify-between bg-white/60">
              <div className="flex items-center gap-2">
                <div className="h-8 w-8 rounded-full bg-[#24B8B5]/15 border border-[#24B8B5]/35 flex items-center justify-center text-[#24B8B5]">
                  <Sparkles className="h-4 w-4" />
                </div>
                <div>
                  <div className="text-xs font-semibold text-[#18313F]">
                    Sphere Support · Workflow 5
                  </div>
                  <div className="text-[10px] text-[#164D59] inline-flex items-center gap-1">
                    <Shield className="h-2.5 w-2.5 text-[#24B8B5]" />
                    AutoShield Prompt Guard Active
                  </div>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setOpen(false)}
                aria-label="Close support chat"
                className="h-7 w-7 rounded-full hover:bg-[#D6EAF5] flex items-center justify-center text-[#607987]"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="px-3.5 py-2 border-b border-[#A5D3E8]/35 bg-[#EDF6FA]/60">
              <input
                value={orderNumber}
                onChange={(e) => setOrderNumber(e.target.value)}
                placeholder="Optional Order ID (e.g. SS-IN-2026-8841)"
                className="w-full px-3 py-1.5 rounded-full bg-white/90 border border-[#A5D3E8]/60 text-[11px] font-mono text-[#18313F] focus:border-[#24B8B5] focus:outline-none"
              />
            </div>

            <div className="flex-1 overflow-y-auto p-3.5 space-y-2.5">
              {messages.map((m, idx) => (
                <div
                  key={idx}
                  className={`flex flex-col ${m.role === 'user' ? 'items-end' : 'items-start'}`}
                >
                  <div
                    className={`max-w-[85%] rounded-2xl px-3.5 py-2 text-xs leading-relaxed ${
                      m.role === 'user'
                        ? 'bg-[#24B8B5] text-white'
                        : m.flagged
                        ? 'bg-amber-50 border border-amber-300 text-amber-900'
                        : 'bg-white/90 border border-[#A5D3E8]/55 text-[#18313F]'
                    }`}
                  >
                    {m.text}
                  </div>
                  {m.mode && (
                    <span className="text-[10px] text-[#91A6B2] mt-0.5 px-1 font-mono">
                      {m.mode}
                    </span>
                  )}
                </div>
              ))}
            </div>

            <form
              onSubmit={sendMessage}
              className="p-3 border-t border-[#A5D3E8]/45 flex items-center gap-2 bg-white/70"
            >
              <input
                value={input}
                onChange={(e) => setInput(e.target.value)}
                placeholder="Ask about Vision X1, UPI, delivery..."
                className="flex-1 px-3.5 py-2 rounded-full bg-white border border-[#A5D3E8]/70 text-xs text-[#18313F] focus:border-[#24B8B5] focus:outline-none"
              />
              <button
                type="submit"
                disabled={loading}
                aria-label="Send support message"
                className="h-8 w-8 rounded-full bg-[#24B8B5] hover:bg-[#1FA5A2] text-white flex items-center justify-center shrink-0 disabled:opacity-50"
              >
                <Send className="h-3.5 w-3.5" />
              </button>
            </form>
          </motion.div>
        )}
      </AnimatePresence>

      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        aria-label="Open AI Customer Support"
        className="inline-flex items-center gap-2 px-4 py-2.5 rounded-full liquid-glass-elevated text-xs font-semibold text-[#164D59] hover:border-[#24B8B5] transition-colors"
      >
        <MessageSquare className="h-4 w-4 text-[#24B8B5]" />
        <span className="hidden sm:inline">AI Support</span>
      </button>
    </div>
  );
};
