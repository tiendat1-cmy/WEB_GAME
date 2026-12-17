import React, { useEffect, useRef, useState } from 'react';
import { MessageCircle, Send, X } from 'lucide-react';
import { ChatMessage } from '@sam-loc/shared';

interface ChatPanelProps {
  messages: ChatMessage[];
  myPlayerId: string;
  onSend: (text: string) => void;
}

const QUICK_PHRASES = [
  'Nhanh lên bạn ơi!',
  'Chặt đẹp quá!',
  'Báo Sâm luôn!',
  'Hết bài rồi!',
  'Đánh hay quá!',
];

export const ChatPanel: React.FC<ChatPanelProps> = ({
  messages,
  myPlayerId,
  onSend,
}) => {
  const [open, setOpen] = useState(false);
  const [input, setInput] = useState('');
  const [unread, setUnread] = useState(0);
  const prevLenRef = useRef(messages.length);
  const endRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (messages.length > prevLenRef.current) {
      if (!open) {
        const added = messages.slice(prevLenRef.current).filter((m) => m.senderId !== myPlayerId);
        if (added.length > 0) {
          setUnread((u) => u + added.length);
        }
      }
    }
    prevLenRef.current = messages.length;
  }, [messages, open, myPlayerId]);

  useEffect(() => {
    if (open) {
      setUnread(0);
      endRef.current?.scrollIntoView({ behavior: 'smooth' });
    }
  }, [open, messages]);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = input.trim();
    if (!trimmed) return;
    onSend(trimmed);
    setInput('');
  };

  return (
    <>
      {/* Toggle Button */}
      <button
        type="button"
        onClick={() => setOpen((o) => !o)}
        className="relative flex items-center gap-1.5 px-3 py-2 rounded-xl bg-black/45 hover:bg-black/65 border border-white/15 text-white text-xs sm:text-sm font-medium transition"
      >
        <MessageCircle className="w-4 h-4 text-emerald-300" />
        <span className="hidden sm:inline">Chat</span>
        {unread > 0 && (
          <span className="absolute -top-1.5 -right-1.5 min-w-[18px] h-[18px] px-1 rounded-full bg-rose-500 text-white text-[10px] font-bold flex items-center justify-center">
            {unread}
          </span>
        )}
      </button>

      {/* Drawer */}
      {open && (
        <div className="fixed bottom-4 right-4 z-50 w-[calc(100vw-2rem)] sm:w-80 h-96 max-h-[70vh] rounded-2xl bg-slate-900/95 backdrop-blur-xl border border-emerald-500/30 shadow-2xl flex flex-col overflow-hidden">
          <div className="flex items-center justify-between px-3.5 py-2.5 border-b border-white/10 bg-emerald-950/60">
            <span className="font-semibold text-sm text-emerald-100 flex items-center gap-2">
              <MessageCircle className="w-4 h-4 text-emerald-400" />
              Trò chuyện bàn chơi
            </span>
            <button
              type="button"
              onClick={() => setOpen(false)}
              className="p-1 rounded-lg hover:bg-white/10 text-white/70 hover:text-white"
            >
              <X className="w-4 h-4" />
            </button>
          </div>

          <div className="flex-1 overflow-y-auto p-3 space-y-2 custom-scrollbar text-xs">
            {messages.length === 0 && (
              <p className="text-center text-white/40 py-8">Chưa có tin nhắn nào.</p>
            )}
            {messages.map((m) => {
              if (m.isSystem) {
                return (
                  <div
                    key={m.id}
                    className="text-[11px] text-amber-200/80 bg-amber-500/10 border border-amber-400/15 rounded-lg px-2.5 py-1 text-center"
                  >
                    {m.text}
                  </div>
                );
              }
              const mine = m.senderId === myPlayerId;
              return (
                <div
                  key={m.id}
                  className={`flex flex-col ${mine ? 'items-end' : 'items-start'}`}
                >
                  <span className="text-[10px] text-white/50 mb-0.5 px-1">
                    {mine ? 'Bạn' : m.senderName}
                  </span>
                  <div
                    className={[
                      'max-w-[85%] rounded-xl px-2.5 py-1.5 break-words',
                      mine
                        ? 'bg-emerald-600 text-white rounded-br-sm'
                        : 'bg-white/10 text-slate-100 rounded-bl-sm',
                    ].join(' ')}
                  >
                    {m.text}
                  </div>
                </div>
              );
            })}
            <div ref={endRef} />
          </div>

          {/* Quick phrases */}
          <div className="px-2.5 py-1.5 border-t border-white/10 flex gap-1.5 overflow-x-auto custom-scrollbar">
            {QUICK_PHRASES.map((phrase) => (
              <button
                key={phrase}
                type="button"
                onClick={() => onSend(phrase)}
                className="flex-shrink-0 px-2 py-1 rounded-full bg-white/10 hover:bg-emerald-600/40 text-[11px] text-emerald-100 transition"
              >
                {phrase}
              </button>
            ))}
          </div>

          <form onSubmit={handleSubmit} className="p-2 border-t border-white/10 flex gap-1.5">
            <input
              type="text"
              value={input}
              onChange={(e) => setInput(e.target.value)}
              maxLength={200}
              placeholder="Nhập tin nhắn..."
              className="flex-1 bg-white/10 border border-white/15 rounded-xl px-3 py-1.5 text-xs text-white placeholder-white/40 focus:outline-none focus:border-emerald-400"
            />
            <button
              type="submit"
              className="px-3 py-1.5 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-semibold transition flex items-center justify-center"
            >
              <Send className="w-3.5 h-3.5" />
            </button>
          </form>
        </div>
      )}
    </>
  );
};
