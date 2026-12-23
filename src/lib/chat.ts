import { push, ref, remove, serverTimestamp, set, update, type DatabaseReference } from "firebase/database";
import { toast } from "sonner";
import { rtdb } from "./firebase";
import { addAchievements } from "./firestore";
import type { UserProfile } from "@/types";

export const privateChatId = (a: string, b: string) => [a, b].sort().join("_");

/**
 * Envoie un message dans n'importe quelle conversation (globale, room, privée).
 * Succès secret « E-Girl » : un « uwu » est envoyé, puis supprimé après 1,5 s et le succès est offert.
 * Si le succès est déjà obtenu, « uwu » est un message normal.
 */
export async function sendChatMessage(
  listRef: DatabaseReference,
  profile: UserProfile,
  text: string,
  onAchievement?: () => void,
): Promise<DatabaseReference> {
  const msgRef = push(listRef);
  await set(msgRef, { sender: profile.username, uid: profile.uid, text, timestamp: serverTimestamp() });

  if (/^\s*uwu+\s*$/i.test(text) && !profile.achievements?.includes("mystere_egirl")) {
    try {
      await addAchievements(profile.uid, ["mystere_egirl"]);
      toast.success("🌸 Succès secret débloqué : E-Girl", { description: "Ton « uwu » s'autodétruit…" });
      onAchievement?.();
    } catch (e) { console.error(e); }
    setTimeout(() => remove(msgRef).catch(() => {}), 1500);
  }
  return msgRef;
}

/** Message privé + mise à jour de la liste de conversations des deux joueurs (tri + notification). */
export async function sendPrivateMessage(
  profile: UserProfile,
  target: { uid: string; username: string },
  text: string,
  onAchievement?: () => void,
): Promise<void> {
  const chatId = privateChatId(profile.uid, target.uid);
  await sendChatMessage(ref(rtdb, `privateChats/${chatId}/messages`), profile, text, onAchievement);
  const preview = text.slice(0, 80);
  await update(ref(rtdb), {
    [`userChats/${profile.uid}/${chatId}`]: { withUid: target.uid, withName: target.username, lastTs: serverTimestamp(), lastText: preview, lastFrom: profile.uid, unread: false },
    [`userChats/${target.uid}/${chatId}`]: { withUid: profile.uid, withName: profile.username, lastTs: serverTimestamp(), lastText: preview, lastFrom: profile.uid, unread: true },
  }).catch((e) => console.warn("userChats update failed", e));
}

export function markPrivateRead(uid: string, chatId: string) {
  set(ref(rtdb, `userChats/${uid}/${chatId}/unread`), false).catch(() => {});
}

export interface ChatSummary {
  chatId: string;
  withUid: string;
  withName: string;
  lastTs: number;
  lastText: string;
  lastFrom: string;
  unread: boolean;
}
