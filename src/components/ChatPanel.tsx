import { useState, useEffect, useRef, useMemo, FormEvent } from "react";
import { onValue, onChildAdded, query, limitToLast, ref } from "firebase/database";
import { rtdb } from "@/lib/firebase";
import { useAuth } from "@/contexts/AuthContext";
import { getUserProfile } from "@/lib/firestore";
import { sendChatMessage, sendPrivateMessage, markPrivateRead, privateChatId, type ChatSummary } from "@/lib/chat";
import { RoomChat } from "@/components/RoomChat";
import { useUiStore } from "@/store/uiStore";
import type { ChatMessage, UserProfile } from "@/types";
import {
  MessageCircle,
  X,
  ArrowLeft,
  Send,
  Globe,
  Hash,
  Users as UsersIcon,
} from "lucide-react";
import { Link } from "react-router-dom";
import { toast } from "sonner";

interface ChatPanelProps {
  roomId: string | null;
}

function GlobalChatInline() {
  const { user, userProfile, refreshProfile } = useAuth();
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [text, setText] = useState("");
  const scrollRef = useRef<HTMLDivElement>(null);

  const chatRef = useMemo(() => ref(rtdb, "globalChat"), []);

  useEffect(() => {
    if (!user) return;
    const unsubscribe = onValue(chatRef, (snapshot) => {
      const value = snapshot.val() as Record<string, Omit<ChatMessage, "id">> | null;
      const msgs = Object.entries(value ?? {})
        .map(([id, m]) => {
          const ts = typeof m.timestamp === "number" ? m.timestamp : Date.now();
          return { id, ...m, timestamp: ts };
        })
        .sort((a, b) => a.timestamp - b.timestamp)
        .slice(-80);
      setMessages(msgs);
    });
    return unsubscribe;
  }, [chatRef, user]);

  useEffect(() => {
    if (scrollRef.current) scrollRef.current.scrollTop = scrollRef.current.scrollHeight;
  }, [messages]);

  const sendMessage = async (e: FormEvent) => {
    e.preventDefault();
    const clean = text.trim();
    if (!clean || !userProfile?.username) return;
    setText("");
    await sendChatMessage(chatRef, userProfile, clean, refreshProfile);
  };

  if (!user || !userProfile) {
    return (
      <div className="flex flex-1 items-center justify-center text-sm text-slate-400">
        Connectez-vous pour chatter.
      </div>
    );
  }

  return (
    <div className="flex flex-1 flex-col overflow-hidden">
      <div ref={scrollRef} className="flex-1 space-y-2 overflow-y-auto p-3">
        {messages.length === 0 ? (
          <p className="py-6 text-center text-xs text-slate-400">Pas encore de messages…</p>
        ) : (
          messages.map((msg) => {
            const isMe = msg.sender === userProfile.username;
            return (
              <div key={msg.id} className={`flex flex-col ${isMe ? "items-end" : "items-start"}`}>
                <Link to={"/profile/" + (msg as any).uid} className="mb-0.5 px-1 text-[11px] font-medium text-slate-400 hover:text-cyan-300 hover:underline">
                  {msg.sender}
                </Link>
                <div
                  className={`max-w-[85%] break-words rounded-xl px-3 py-1.5 text-sm ${
                    isMe ? "bg-cyan-500/20 text-cyan-100" : "bg-white/[0.08] text-slate-100"
                  }`}
                >
                  {msg.text}
                </div>
              </div>
            );
          })
        )}
      </div>

      <form onSubmit={sendMessage} className="flex gap-2 border-t border-white/[0.08] px-3 py-2.5">
        <input
          value={text}
          onChange={(e) => setText(e.target.value)}
          placeholder="Message global…"
          aria-label="Écrire un message dans le chat global"
          maxLength={250}
          className="min-w-0 flex-1 rounded-xl border border-white/15 bg-slate-950/80 px-3 py-2 text-sm text-white outline-none transition focus:border-cyan-300/60"
        />
        <button
          type="submit"
          disabled={!text.trim()}
          aria-label="Envoyer le message"
          className="rounded-xl bg-cyan-300 px-3 text-slate-950 transition hover:bg-cyan-200 disabled:opacity-30"
        >
          <Send className="h-4 w-4" aria-hidden="true" />
        </button>
      </form>
    </div>
  );
}

function PrivateChatInline({ targetUser }: { targetUser: { uid: string; username: string } }) {
  const { user, userProfile, refreshProfile } = useAuth();
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [text, setText] = useState("");
  const scrollRef = useRef<HTMLDivElement>(null);

  const chatId = useMemo(() => {
    if (!userProfile?.uid || !targetUser.uid) return null;
    return [userProfile.uid, targetUser.uid].sort().join("_");
  }, [userProfile?.uid, targetUser.uid]);

  const chatRef = useMemo(() => {
    if (!chatId) return null;
    return ref(rtdb, `privateChats/${chatId}/messages`);
  }, [chatId]);

  useEffect(() => {
    if (!chatRef || !user) return;
    const unsubscribe = onValue(chatRef, (snapshot) => {
      const value = snapshot.val() as Record<string, Omit<ChatMessage, "id">> | null;
      const msgs = Object.entries(value ?? {})
        .map(([id, m]) => {
          const ts = typeof m.timestamp === "number" ? m.timestamp : Date.now();
          return { id, ...m, timestamp: ts };
        })
        .sort((a, b) => a.timestamp - b.timestamp)
        .slice(-80);
      setMessages(msgs);
    });
    return unsubscribe;
  }, [chatRef, user]);

  useEffect(() => {
    if (scrollRef.current) scrollRef.current.scrollTop = scrollRef.current.scrollHeight;
  }, [messages]);

  const sendMessage = async (e: FormEvent) => {
    e.preventDefault();
    const clean = text.trim();
    if (!clean || !userProfile?.username || !chatRef || !chatId) return;
    setText("");
    await sendPrivateMessage(userProfile, targetUser, clean, refreshProfile);
  };

  // Ouvrir la conversation = la marquer comme lue
  useEffect(() => {
    if (!userProfile?.uid || !chatId) return;
    markPrivateRead(userProfile.uid, chatId);
  }, [chatId, userProfile?.uid, messages.length]);

  return (
    <div className="flex h-full flex-col">
      <div ref={scrollRef} className="flex-1 space-y-3 overflow-y-auto p-4">
        {messages.length === 0 && (
          <p className="mt-4 text-center text-xs text-slate-400">Aucun message. Dites bonjour !</p>
        )}
        {messages.map((m) => {
          const isMe = (m as any).uid === user?.uid;
          return (
            <div key={m.id} className={`flex flex-col ${isMe ? "items-end" : "items-start"}`}>
              <div
                className={`max-w-[85%] rounded-2xl px-4 py-2 text-[13px] leading-relaxed ${
                  isMe ? "rounded-tr-sm bg-cyan-500/20 text-cyan-100" : "rounded-tl-sm bg-white/10 text-slate-100"
                }`}
                style={{ wordBreak: "break-word" }}
              >
                {m.text}
              </div>
              <span className="mt-1 font-mono text-[10px] text-slate-400">
                {new Date(m.timestamp).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })}
              </span>
            </div>
          );
        })}
      </div>

      <form onSubmit={sendMessage} className="flex items-center gap-2 border-t border-white/10 bg-white/[0.02] p-3">
        <input
          type="text"
          value={text}
          onChange={(e) => setText(e.target.value)}
          placeholder={`Message @${targetUser.username}…`}
          aria-label={`Message privé à ${targetUser.username}`}
          maxLength={250}
          className="min-w-0 flex-1 rounded-xl border border-white/15 bg-slate-950/80 px-3 py-2 text-sm text-white outline-none transition focus:border-cyan-300/60"
        />
        <button
          type="submit"
          disabled={!text.trim()}
          aria-label="Envoyer le message privé"
          className="flex h-9 items-center justify-center rounded-xl bg-cyan-300 px-3 text-slate-950 transition hover:bg-cyan-200 disabled:opacity-30"
        >
          <Send className="h-4 w-4" aria-hidden="true" />
        </button>
      </form>
    </div>
  );
}

function FriendSuggestionRow({ uid, hasUnread, onClick }: { uid: string; hasUnread?: boolean; onClick: () => void }) {
  const [profile, setProfile] = useState<UserProfile | null>(null);

  useEffect(() => {
    getUserProfile(uid).then(setProfile);
  }, [uid]);

  if (!profile) return null;

  const initial = (profile.username || "?")[0].toUpperCase();

  return (
    <button
      type="button"
      onClick={onClick}
      className="flex w-full items-center gap-2.5 rounded-xl px-3 py-2.5 text-left transition hover:bg-white/[0.06]"
    >
      <div className="grid h-8 w-8 shrink-0 place-items-center overflow-hidden rounded-full bg-gradient-to-br from-cyan-400 to-blue-500 text-xs font-bold text-slate-950">
        {profile.avatarUrl ? (
          <img src={profile.avatarUrl} alt="" className="h-full w-full object-cover" />
        ) : (
          initial
        )}
      </div>
      <div className="min-w-0 flex-1">
        <span className="block truncate text-sm font-medium text-slate-100">{profile.username}</span>
        <span className="text-[11px] text-slate-400">Envoyer un message</span>
      </div>
      {hasUnread && (
        <span
          className="h-2.5 w-2.5 rounded-full bg-cyan-400 shadow-[0_0_8px_rgba(34,211,238,0.8)]"
          aria-label="Message non lu"
        />
      )}
    </button>
  );
}

function ConversationItem({ icon, label, sublabel, color, onClick }: {
  icon: React.ReactNode;
  label: string;
  sublabel: string;
  color: string;
  onClick: () => void;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      className="flex w-full items-center gap-3 rounded-2xl border border-white/[0.08] bg-white/[0.03] px-4 py-3 text-left transition hover:border-white/20 hover:bg-white/[0.07]"
    >
      <div className={`grid h-10 w-10 shrink-0 place-items-center rounded-xl ${color}`}>
        {icon}
      </div>
      <div className="min-w-0 flex-1">
        <span className="block text-sm font-semibold text-white">{label}</span>
        <span className="text-[11px] text-slate-400">{sublabel}</span>
      </div>
    </button>
  );
}

export function ChatPanel({ roomId }: ChatPanelProps) {
  const { userProfile } = useAuth();
  const { isChatOpen, setIsChatOpen, chatView, setChatView, activePrivateChat, setActivePrivateChat, unreadCount, incrementUnreadCount } = useUiStore();
  const [chats, setChats] = useState<ChatSummary[]>([]);
  const seenTs = useRef<Record<string, number> | null>(null);
  const openRef = useRef({ isOpen: isChatOpen, view: chatView, with: activePrivateChat?.uid });
  openRef.current = { isOpen: isChatOpen, view: chatView, with: activePrivateChat?.uid };

  // Conversations privées (triées par message le plus récent) + notification sur la conversation concernée
  useEffect(() => {
    if (!userProfile?.uid) return;
    seenTs.current = null;
    return onValue(ref(rtdb, `userChats/${userProfile.uid}`), (snap) => {
      const val = (snap.val() || {}) as Record<string, Omit<ChatSummary, "chatId">>;
      const list = Object.entries(val)
        .map(([chatId, c]) => ({ chatId, ...c, lastTs: typeof c.lastTs === "number" ? c.lastTs : Date.now() }))
        .sort((x, y) => y.lastTs - x.lastTs);
      const first = seenTs.current === null;
      const seen = seenTs.current || {};
      for (const c of list) {
        const isNew = !first && c.unread && c.lastFrom !== userProfile.uid && c.lastTs > (seen[c.chatId] ?? 0);
        const viewing = openRef.current.isOpen && openRef.current.view === "private" && openRef.current.with === c.withUid;
        if (isNew && viewing) markPrivateRead(userProfile.uid, c.chatId);
        else if (isNew) {
          toast(`💬 ${c.withName}`, {
            description: c.lastText,
            action: { label: "Ouvrir", onClick: () => { setActivePrivateChat({ uid: c.withUid, username: c.withName }); setIsChatOpen(true); setChatView("private"); } },
          });
        }
      }
      seenTs.current = Object.fromEntries(list.map((c) => [c.chatId, c.lastTs]));
      setChats(list);
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [userProfile?.uid]);
  const hasUnread = chats.some((c) => c.unread);
  const unreadMap = Object.fromEntries(chats.map((c) => [c.chatId, c.unread]));

  const isOpen = isChatOpen;
  const setIsOpen = setIsChatOpen;
  const activeView = chatView;
  const setActiveView = (v: typeof chatView) => setChatView(v);

  useEffect(() => {
    let initialLoad = true;
    const globalRef = query(ref(rtdb, "globalChat"), limitToLast(1));
    const unsub = onChildAdded(globalRef, () => {
      if (initialLoad) {
        initialLoad = false;
        return;
      }
      incrementUnreadCount();
    });
    return unsub;
  }, [incrementUnreadCount]);

  useEffect(() => {
    if (!roomId) return;
    let initialLoad = true;
    const roomRef = query(ref(rtdb, `rooms/${roomId}/chat`), limitToLast(1));
    const unsub = onChildAdded(roomRef, () => {
      if (initialLoad) {
        initialLoad = false;
        return;
      }
      incrementUnreadCount();
    });
    return unsub;
  }, [roomId, incrementUnreadCount]);

  useEffect(() => {
    if (activePrivateChat) {
      setIsOpen(true);
      setActiveView("private");
    }
  }, [activePrivateChat]);

  // Amis sans conversation encore ouverte (les conversations existantes sont listées au-dessus, triées par date)
  const withChat = new Set(chats.map((c) => c.withUid));
  const following = (userProfile?.following ?? []).filter((uid) => !withChat.has(uid));

  const handleBack = () => {
    setActiveView("list");
    if (activeView === "private") setActivePrivateChat(null);
  };

  return (
    <>
      <button
        type="button"
        onClick={() => setIsOpen(!isOpen)}
        className="fixed right-0 top-1/2 z-40 -translate-y-1/2 rounded-l-xl border-y border-l border-cyan-300/30 bg-slate-950/90 p-3 text-cyan-200 shadow-[0_0_24px_rgba(34,211,238,0.18)] backdrop-blur transition hover:bg-cyan-300/20 hover:pl-4"
        title="Ouvrir le chat"
        aria-label={isOpen ? "Fermer le chat" : "Ouvrir le chat"}
        aria-expanded={isOpen}
      >
        <MessageCircle className="h-5 w-5" aria-hidden="true" />
        {(unreadCount > 0 || hasUnread) && !isOpen && (
          <span className="absolute -top-2 -left-2 flex h-5 min-w-5 items-center justify-center rounded-full border-2 border-[#050911] bg-red-500 px-1 text-[10px] font-bold text-white shadow-lg">
            {unreadCount > 0 ? (unreadCount > 99 ? "99+" : unreadCount) : "!"}
          </span>
        )}
      </button>

      <aside
        aria-label="Panneau de messagerie"
        className={`fixed right-14 sm:right-16 top-1/2 z-50 flex h-[560px] max-h-[82vh] w-80 max-w-[calc(100vw-4.25rem)] -translate-y-1/2 flex-col rounded-2xl border border-white/15 bg-[#070f1e]/95 shadow-2xl shadow-cyan-950/30 backdrop-blur-xl transition-all duration-300 ease-out ${
          isOpen ? "translate-x-0 opacity-100" : "pointer-events-none translate-x-8 opacity-0"
        }`}
      >
        <div className="flex items-center justify-between border-b border-white/[0.08] px-4 py-3">
          {activeView !== "list" ? (
            <button
              type="button"
              onClick={handleBack}
              className="rounded-lg p-1 text-slate-400 transition hover:bg-white/10 hover:text-white"
              aria-label="Retour à la liste des discussions"
            >
              <ArrowLeft className="h-5 w-5" aria-hidden="true" />
            </button>
          ) : (
            <div className="w-7" />
          )}
          <h2 className="text-xs font-bold uppercase tracking-[0.2em] text-cyan-200">
            {activeView === "global"
              ? "Chat Global"
              : activeView === "room"
              ? "Chat Room"
              : activeView === "private"
              ? activePrivateChat?.username || "Message"
              : "Messages"}
          </h2>
          <button
            type="button"
            onClick={() => {
              setIsOpen(false);
              setActiveView("list");
            }}
            className="rounded-lg p-1 text-slate-400 transition hover:bg-white/10 hover:text-white"
            aria-label="Fermer le panneau de chat"
          >
            <X className="h-4 w-4" aria-hidden="true" />
          </button>
        </div>

        <div className="flex flex-1 flex-col overflow-hidden">
          {activeView === "list" && (
            <div className="flex-1 space-y-2 overflow-y-auto p-3">
              <div className="space-y-1.5">
                <ConversationItem
                  icon={<Globe className="h-5 w-5 text-cyan-400" aria-hidden="true" />}
                  label="Chat Global"
                  sublabel="Discuter avec tous les joueurs"
                  color="bg-cyan-400/15"
                  onClick={() => setActiveView("global")}
                />
                {roomId && (
                  <ConversationItem
                    icon={<Hash className="h-5 w-5 text-amber-400" aria-hidden="true" />}
                    label="Chat Room"
                    sublabel="Discuter avec les joueurs de la room"
                    color="bg-amber-400/15"
                    onClick={() => setActiveView("room")}
                  />
                )}
              </div>

              {chats.length > 0 && (
                <div className="mt-4">
                  <div className="mb-2 flex items-center gap-1.5 px-1">
                    <MessageCircle className="h-3.5 w-3.5 text-slate-400" aria-hidden="true" />
                    <span className="text-[11px] font-bold uppercase tracking-[0.15em] text-slate-400">Conversations</span>
                  </div>
                  <div className="space-y-0.5">
                    {chats.map((c) => (
                      <button
                        key={c.chatId}
                        type="button"
                        onClick={() => { setActivePrivateChat({ uid: c.withUid, username: c.withName }); setActiveView("private"); }}
                        className={`flex w-full items-center gap-2.5 rounded-xl px-3 py-2.5 text-left transition hover:bg-white/[0.06] ${c.unread ? "bg-cyan-400/[0.07]" : ""}`}
                      >
                        <div className="grid h-8 w-8 shrink-0 place-items-center rounded-full bg-gradient-to-br from-cyan-400 to-blue-500 text-xs font-bold text-slate-950">
                          {(c.withName || "?")[0].toUpperCase()}
                        </div>
                        <div className="min-w-0 flex-1">
                          <span className={`block truncate text-sm ${c.unread ? "font-bold text-white" : "font-medium text-slate-100"}`}>{c.withName}</span>
                          <span className="block truncate text-[11px] text-slate-400">{c.lastFrom === userProfile?.uid ? "Vous : " : ""}{c.lastText}</span>
                        </div>
                        <span className="shrink-0 font-mono text-[10px] text-slate-500">
                          {new Date(c.lastTs).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })}
                        </span>
                        {c.unread && <span className="h-2.5 w-2.5 shrink-0 rounded-full bg-cyan-400 shadow-[0_0_8px_rgba(34,211,238,0.8)]" aria-label="Message non lu" />}
                      </button>
                    ))}
                  </div>
                </div>
              )}

              {following.length > 0 && (
                <div className="mt-4">
                  <div className="mb-2 flex items-center gap-1.5 px-1">
                    <UsersIcon className="h-3.5 w-3.5 text-slate-400" aria-hidden="true" />
                    <span className="text-[11px] font-bold uppercase tracking-[0.15em] text-slate-400">
                      Amis
                    </span>
                  </div>
                  <div className="space-y-0.5">
                    {following.map((uid) => (
                      <FriendSuggestionRow
                        key={uid}
                        uid={uid}
                        hasUnread={!!unreadMap[privateChatId(userProfile?.uid ?? "", uid)]}
                        onClick={() => {
                          getUserProfile(uid).then((p) => {
                            if (p) {
                              setActivePrivateChat({ uid: p.uid, username: p.username });
                              setActiveView("private");
                            }
                          });
                        }}
                      />
                    ))}
                  </div>
                </div>
              )}
            </div>
          )}

          {activeView === "global" && <GlobalChatInline />}

          {activeView === "room" && roomId && (
            <div className="flex flex-1 flex-col overflow-hidden">
              <RoomChat roomId={roomId} />
            </div>
          )}

          {activeView === "room" && !roomId && (
            <div className="flex flex-1 items-center justify-center px-4 text-center text-xs text-slate-400">
              Rejoignez une partie pour discuter
            </div>
          )}

          {activeView === "private" && activePrivateChat && (
            <PrivateChatInline targetUser={activePrivateChat} />
          )}
        </div>
      </aside>
    </>
  );
}
