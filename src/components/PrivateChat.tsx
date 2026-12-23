import { useState, useEffect, useRef, useMemo, FormEvent } from "react";
import { useAuth } from "@/contexts/AuthContext";
import { useUiStore } from "@/store/uiStore";
import { rtdb } from "@/lib/firebase";
import { ref, push, onValue, set, serverTimestamp } from "firebase/database";
import { Send, X, MessageCircle } from "lucide-react";
import { format } from "date-fns";
import type { ChatMessage } from "@/types";

export function PrivateChat() {
  const { user, userProfile } = useAuth();
  const { activePrivateChat, setActivePrivateChat } = useUiStore();
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [text, setText] = useState("");
  const scrollRef = useRef<HTMLDivElement>(null);

  const chatId = useMemo(() => {
    if (!userProfile?.uid || !activePrivateChat?.uid) return null;
    const ids = [userProfile.uid, activePrivateChat.uid].sort();
    return `${ids[0]}_${ids[1]}`;
  }, [userProfile?.uid, activePrivateChat?.uid]);

  const chatRef = useMemo(() => {
    if (!chatId) return null;
    return ref(rtdb, `privateChats/${chatId}/messages`);
  }, [chatId]);

  useEffect(() => {
    if (!chatRef) return;
    const unsubscribe = onValue(chatRef, (snapshot) => {
      const value = snapshot.val() as Record<string, Omit<ChatMessage, "id">> | null;
      const nextMessages = Object.entries(value ?? {})
        .map(([id, message]) => ({ id, ...message, timestamp: Number(message.timestamp ?? Date.now()) }))
        .sort((a, b) => a.timestamp - b.timestamp)
        .slice(-50);
      setMessages(nextMessages);
    });
    return unsubscribe;
  }, [chatRef]);

  useEffect(() => {
    if (scrollRef.current) {
      scrollRef.current.scrollTop = scrollRef.current.scrollHeight;
    }
  }, [messages]);

  const sendMessage = async (event: FormEvent<HTMLFormElement>): Promise<void> => {
    event.preventDefault();
    const cleanText = text.trim();
    if (!cleanText || !userProfile?.username || !chatRef || !chatId) return;
    setText("");
    await set(push(chatRef), {
      sender: userProfile.username,
      uid: user?.uid,
      text: cleanText,
      timestamp: serverTimestamp(),
    });
    if (activePrivateChat?.uid) {
      const targetUnreadRef = ref(rtdb, `userPrivateUnread/${activePrivateChat.uid}/${chatId}`);
      set(targetUnreadRef, true);
    }
  };

  useEffect(() => {
    if (!userProfile?.uid || !chatId) return;
    const myUnreadRef = ref(rtdb, `userPrivateUnread/${userProfile.uid}/${chatId}`);
    set(myUnreadRef, null);
  }, [chatId, userProfile?.uid]);

  if (!activePrivateChat) return null;

  return (
    <div
      role="dialog"
      aria-label={`Discussion avec ${activePrivateChat.username}`}
      className="fixed bottom-4 right-4 z-50 flex h-[400px] w-80 max-w-[calc(100vw-2rem)] flex-col overflow-hidden rounded-[1.5rem] border border-cyan-300/30 bg-[#050911]/95 shadow-2xl shadow-black backdrop-blur-xl"
    >
      <div className="flex items-center justify-between border-b border-white/10 bg-white/[0.04] px-4 py-3">
        <div className="flex items-center gap-2">
          <MessageCircle className="h-4 w-4 text-cyan-400" aria-hidden="true" />
          <h3 className="text-sm font-bold text-white">{activePrivateChat.username}</h3>
        </div>
        <button
          type="button"
          onClick={() => setActivePrivateChat(null)}
          className="rounded-lg p-1 text-slate-400 transition hover:bg-white/10 hover:text-white"
          aria-label="Fermer la discussion"
        >
          <X className="h-5 w-5" aria-hidden="true" />
        </button>
      </div>

      <div className="flex-1 overflow-y-auto p-4" ref={scrollRef}>
        {messages.length === 0 ? (
          <div className="flex h-full items-center justify-center text-center text-sm text-slate-400">
            Dites bonjour à {activePrivateChat.username} !
          </div>
        ) : (
          <div className="space-y-4">
            {messages.map((msg) => {
              const isMe = (msg as any).uid ? (msg as any).uid === user?.uid : msg.sender === userProfile?.username;
              const date = typeof msg.timestamp === "number" ? new Date(msg.timestamp) : new Date();

              return (
                <div key={msg.id} className={`flex flex-col ${isMe ? "items-end" : "items-start"}`}>
                  <div className="mb-1 flex items-center gap-2 text-xs">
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

      <form onSubmit={sendMessage} className="border-t border-white/10 bg-white/[0.02] p-3">
        <div className="flex items-center gap-2 rounded-xl border border-white/15 bg-black/50 p-1 focus-within:border-cyan-400/60">
          <input
            type="text"
            value={text}
            onChange={(e) => setText(e.target.value)}
            placeholder="Écrire..."
            aria-label="Message privé"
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
    </div>
  );
}
