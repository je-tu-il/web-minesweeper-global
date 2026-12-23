import { useState, useEffect, useRef, useMemo, FormEvent } from "react";
import { onValue, push, ref, serverTimestamp, set } from "firebase/database";
import { Send, Globe } from "lucide-react";
import { format } from "date-fns";
import { rtdb } from "@/lib/firebase";
import { sendChatMessage } from "@/lib/chat";
import { useAuth } from "@/contexts/AuthContext";
import type { ChatMessage } from "@/types";

export function GlobalChat() {
  const { user, userProfile, refreshProfile } = useAuth();
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [text, setText] = useState("");
  const scrollRef = useRef<HTMLDivElement>(null);

  const chatRef = useMemo(() => ref(rtdb, `globalChat`), []);

  useEffect(() => {
    if (!user) return;
    const unsubscribe = onValue(chatRef, (snapshot) => {
      const value = snapshot.val() as Record<string, Omit<ChatMessage, "id">> | null;
      const nextMessages = Object.entries(value ?? {})
        .map(([id, message]) => {
          const ts = typeof message.timestamp === "number" ? message.timestamp : Date.now();
          return { id, ...message, timestamp: ts };
        })
        .sort((a, b) => a.timestamp - b.timestamp)
        .slice(-50);
      setMessages(nextMessages);
    });
    return unsubscribe;
  }, [chatRef, user]);

  useEffect(() => {
    if (scrollRef.current) {
      scrollRef.current.scrollTop = scrollRef.current.scrollHeight;
    }
  }, [messages]);

  const sendMessage = async (event: FormEvent<HTMLFormElement>): Promise<void> => {
    event.preventDefault();
    const cleanText = text.trim();
    if (!cleanText || !userProfile?.username) return;
    setText("");

    await sendChatMessage(chatRef, userProfile, cleanText, refreshProfile);
  };

  if (!user || !userProfile) {
    return (
      <section className="tactical-panel flex h-full flex-col rounded-[1.5rem] p-4">
        <div className="mb-3 flex items-center gap-2">
          <Globe className="h-4 w-4 text-cyan-400" aria-hidden="true" />
          <p className="text-xs font-bold uppercase tracking-[0.25em] text-cyan-200">Global Chat</p>
        </div>
        <div className="flex flex-1 items-center justify-center rounded-2xl border border-dashed border-white/15 p-4 text-center text-sm text-slate-400">
          Connectez-vous pour participer au chat global.
        </div>
      </section>
    );
  }

  return (
    <section className="tactical-panel flex h-full flex-col overflow-hidden rounded-[1.5rem]">
      <div className="flex items-center gap-2 border-b border-white/[0.08] bg-white/[0.02] px-5 py-3">
        <Globe className="h-4 w-4 text-cyan-400" aria-hidden="true" />
        <h3 className="text-xs font-bold uppercase tracking-widest text-cyan-200">Global Chat</h3>
      </div>

      <div className="flex-1 overflow-y-auto p-4" ref={scrollRef}>
        {messages.length === 0 ? (
          <div className="flex h-full items-center justify-center text-center text-sm text-slate-400">
            Aucun message. Soyez le premier !
          </div>
        ) : (
          <div className="space-y-4">
            {messages.map((msg) => {
              const isMe = msg.sender === userProfile.username;
              const date = new Date(msg.timestamp);

              return (
                <div key={msg.id} className={`flex flex-col ${isMe ? "items-end" : "items-start"}`}>
                  <div className="mb-1 flex items-center gap-2 text-xs">
                    <span className={`font-bold ${isMe ? "text-cyan-300" : "text-amber-300"}`}>
                      {msg.sender}
                    </span>
                    <span className="font-mono text-slate-400">{format(date, "HH:mm")}</span>
                  </div>
                  <div
                    className={`rounded-2xl px-4 py-2 text-sm ${
                      isMe ? "rounded-tr-sm bg-cyan-500/20 text-cyan-100" : "rounded-tl-sm bg-white/[0.08] text-slate-100"
                    }`}
                    style={{ wordBreak: "break-word" }}
                  >
                    {msg.text}
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>

      <form onSubmit={sendMessage} className="border-t border-white/[0.08] bg-white/[0.02] p-3">
        <div className="flex items-center gap-2 rounded-xl border border-white/15 bg-black/50 p-1 focus-within:border-cyan-400/60">
          <input
            type="text"
            value={text}
            onChange={(e) => setText(e.target.value)}
            placeholder="Écrire un message..."
            aria-label="Écrire un message dans le chat global"
            className="w-full bg-transparent px-3 py-1.5 text-sm text-white placeholder:text-slate-400 focus:outline-none"
            maxLength={200}
          />
          <button
            type="submit"
            disabled={!text.trim()}
            aria-label="Envoyer"
            className="grid h-8 w-8 shrink-0 place-items-center rounded-lg bg-cyan-400/20 text-cyan-200 transition hover:bg-cyan-400/35 disabled:opacity-40"
          >
            <Send className="h-4 w-4" aria-hidden="true" />
          </button>
        </div>
      </form>
    </section>
  );
}
