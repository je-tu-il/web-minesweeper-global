import { useState, useEffect } from "react";
import { Shield, UserX, Users, ArrowLeft, Plus, Trash2, Lock, Edit2, KeyRound, Check, X } from "lucide-react";
import { Link } from "react-router-dom";
import { toast } from "sonner";
import { 
  getAllUsers, 
  subscribeBannedUsernames, 
  addBannedUsername, 
  removeBannedUsername, 
  resetUserStats, 
  subscribeRooms, 
  deleteRoom, 
  getAdminPassword, 
  deleteUserProfile, 
  updateUsername,
  resetUserAchievements,
  updateAdminPassword,
  createOrUpdateProfile,
  getGlobalSettings,
  updateGlobalSettings
} from "@/lib/firestore";
import { ACHIEVEMENTS } from "@/types";
import type { UserProfile, Room, GameHistoryEntry } from "@/types";

const Admin = () => {
  const [password, setPassword] = useState("");
  const [unlocked, setUnlocked] = useState(false);
  const [error, setError] = useState("");
  
  // Rate limiting states
  const [lockedUntil, setLockedUntil] = useState<number | null>(() => {
    const saved = localStorage.getItem("adminLock");
    if (saved) {
      const lockTime = parseInt(saved, 10);
      if (Date.now() < lockTime) return lockTime;
      localStorage.removeItem("adminLock");
    }
    return null;
  });
  const [attempts, setAttempts] = useState<number>(() => parseInt(localStorage.getItem("adminAttempts") || "0", 10));

  useEffect(() => {
    if (lockedUntil) {
      const interval = setInterval(() => {
        if (Date.now() >= lockedUntil) {
          setLockedUntil(null);
          setAttempts(0);
          localStorage.removeItem("adminLock");
          localStorage.removeItem("adminAttempts");
        }
      }, 1000);
      return () => clearInterval(interval);
    }
  }, [lockedUntil]);
  const [users, setUsers] = useState<UserProfile[]>([]);
  const [bannedUsernames, setBannedUsernames] = useState<string[]>([]);
  const [newBan, setNewBan] = useState("");
  const [loadingUsers, setLoadingUsers] = useState(false);
  const [rooms, setRooms] = useState<Room[]>([]);
  const [isAuthenticating, setIsAuthenticating] = useState(false);
  const [selectedUsers, setSelectedUsers] = useState<string[]>([]);

  // Precise User Editing States
  const [editingUser, setEditingUser] = useState<UserProfile | null>(null);
  const [tempUsername, setTempUsername] = useState("");
  const [tempWins, setTempWins] = useState("");
  const [tempLosses, setTempLosses] = useState("");
  const [tempStreak, setTempStreak] = useState("");
  const [tempBestStreak, setTempBestStreak] = useState("");
  const [tempPlayTime, setTempPlayTime] = useState("");
  const [tempAchievements, setTempAchievements] = useState<string[]>([]);
  const [tempHistory, setTempHistory] = useState<GameHistoryEntry[]>([]);
  const [tempMaxRooms, setTempMaxRooms] = useState("");

  const [globalMaxGames, setGlobalMaxGames] = useState(5);
  const [search, setSearch] = useState("");

  const toggleBan = async (u: UserProfile) => {
    try {
      if (u.isBanned || bannedUsernames.includes(u.username)) { await createOrUpdateProfile(u.uid, { isBanned: false }); toast.success(`${u.username} débanni.`); }
      else { await createOrUpdateProfile(u.uid, { isBanned: true }); toast.success(`${u.username} banni.`); }
      loadUsers();
    } catch { toast.error("Action refusée (permissions ?)"); }
  };

  const toggleAdmin = async (u: UserProfile) => {
    const next = u.role === "admin" ? "user" : "admin";
    if (!confirm(`${next === "admin" ? "Donner" : "Retirer"} les droits admin à ${u.username} ?`)) return;
    try { await createOrUpdateProfile(u.uid, { role: next }); loadUsers(); toast.success(`Rôle de ${u.username} : ${next}`); }
    catch { toast.error("Action refusée (permissions ?)"); }
  };

  /** Supprime les rooms vides, terminées, ou en attente depuis plus de 24 h. */
  const cleanRooms = async () => {
    const now = Date.now();
    const dead = rooms.filter((r) => Object.keys(r.players || {}).length === 0 || r.status === "finished"
      || (r.status === "waiting" && now - (r.createdAt || 0) > 24 * 3600 * 1000)
      || (r.status === "playing" && now - (r.createdAt || 0) > 7 * 24 * 3600 * 1000));
    if (!dead.length) { toast.info("Rien à nettoyer."); return; }
    if (!confirm(`Supprimer ${dead.length} partie(s) vides / terminées / abandonnées ?`)) return;
    const res = await Promise.allSettled(dead.map((r) => deleteRoom(r.roomId)));
    toast.success(`${res.filter((x) => x.status === "fulfilled").length} partie(s) supprimée(s).`);
  };

  const filteredUsers = users.filter((u) => !search.trim() || (u.username || "").toLowerCase().includes(search.trim().toLowerCase()) || u.uid.includes(search.trim()));

  // Subscribe to banned list and rooms
  useEffect(() => {
    if (!unlocked) return;
    const unsubBanned = subscribeBannedUsernames(setBannedUsernames);
    const unsubRooms = subscribeRooms(setRooms);
    return () => {
      unsubBanned();
      unsubRooms();
    };
  }, [unlocked]);

  const loadUsers = () => {
    setLoadingUsers(true);
    getAllUsers().then((u) => {
      setUsers(u);
      setLoadingUsers(false);
    });
    getGlobalSettings().then(s => setGlobalMaxGames(s.maxActiveGames));
  };

  useEffect(() => {
    if (unlocked) loadUsers();
  }, [unlocked]);

  const handleLogin = async () => {
    if (lockedUntil && Date.now() < lockedUntil) {
      setError(`Trop de tentatives. Réessayez dans ${Math.ceil((lockedUntil - Date.now()) / 1000)}s.`);
      return;
    }

    setIsAuthenticating(true);
    try {
      const realPassword = await getAdminPassword();
      // Lecture autorisée uniquement aux comptes admin (règles Firestore) : sans mot de passe défini, le rôle suffit.
      if ((realPassword && password === realPassword) || (realPassword === null && password.length === 0)) {
        setUnlocked(true);
        setError("");
        setAttempts(0);
        localStorage.removeItem("adminAttempts");
      } else {
        const newAttempts = attempts + 1;
        setAttempts(newAttempts);
        localStorage.setItem("adminAttempts", String(newAttempts));
        if (newAttempts >= 5) {
          const lockTime = Date.now() + 60000; // 1 minute lock
          setLockedUntil(lockTime);
          localStorage.setItem("adminLock", String(lockTime));
          setError("Trop de tentatives. Bloqué pour 1 minute.");
        } else {
          setError(`Mot de passe invalide. (Essai ${newAttempts}/5)`);
        }
      }
    } catch (err) {
      const code = (err as { code?: string })?.code ?? "";
      setError(code.includes("permission")
        ? "Ce compte n'est pas administrateur. Connecte-toi avec le compte admin (rôle « admin »)."
        : "Erreur de connexion à la base de données");
    } finally {
      setIsAuthenticating(false);
    }
  };

  const handleAddBan = async () => {
    const trimmed = newBan.trim();
    if (!trimmed) return;
    try {
      await addBannedUsername(trimmed);
      setNewBan("");
      toast.success(`Pseudo banni : ${trimmed}`);
    } catch (e) {
      toast.error("Impossible d'ajouter ce ban (permissions insuffisantes ?)");
    }
  };

  const handleRemoveBan = async (username: string) => {
    try {
      await removeBannedUsername(username);
      toast.success(`Ban retiré pour : ${username}`);
    } catch (e) {
      toast.error("Impossible de retirer ce ban.");
    }
  };

  const handleResetStats = async (uid: string) => {
    if (confirm("Voulez-vous vraiment réinitialiser les statistiques de ce joueur ?")) {
      await resetUserStats(uid);
      loadUsers();
      toast.success("Statistiques réinitialisées.");
    }
  };

  const handleAdminDeleteRoom = async (roomId: string) => {
    if (confirm("Forcer la suppression de cette partie ?")) {
      try {
        await deleteRoom(roomId);
        toast.success("Partie supprimée avec succès.");
      } catch (e) {
        toast.error("Erreur de suppression (permissions Firestore bloquées ?)");
      }
    }
  };

  const handleMassReset = async () => {
    if (!confirm(`Réinitialiser les statistiques de ${selectedUsers.length} joueurs ?`)) return;
    try {
      await Promise.all(selectedUsers.map(uid => resetUserStats(uid)));
      loadUsers();
      setSelectedUsers([]);
      toast.success("Statistiques réinitialisées en lot.");
    } catch (e) {
      toast.error("Erreur lors de la réinitialisation en lot.");
    }
  };

  const handleMassResetAchievements = async () => {
    if (!confirm(`Réinitialiser les succès de ${selectedUsers.length} joueurs ?`)) return;
    try {
      await Promise.all(selectedUsers.map(uid => resetUserAchievements(uid)));
      loadUsers();
      setSelectedUsers([]);
      toast.success("Succès réinitialisés en lot.");
    } catch (e) {
      toast.error("Erreur lors de la réinitialisation en lot.");
    }
  };

  const handleMassBan = async () => {
    if (!confirm(`Bannir ${selectedUsers.length} joueurs ?`)) return;
    try {
      const usernamesToBan = users.filter(u => selectedUsers.includes(u.uid)).map(u => u.username);
      await Promise.all(usernamesToBan.map(uname => addBannedUsername(uname)));
      setSelectedUsers([]);
      toast.success("Joueurs bannis avec succès.");
    } catch (e) {
      toast.error("Erreur lors du bannissement en lot.");
    }
  };

  const handleMassDelete = async () => {
    if (!confirm(`Attention ! Supprimer DÉFINITIVEMENT ${selectedUsers.length} joueurs ?`)) return;
    try {
      await Promise.all(selectedUsers.map(uid => deleteUserProfile(uid)));
      loadUsers();
      setSelectedUsers([]);
      toast.success("Profils supprimés avec succès.");
    } catch (e) {
      toast.error("Erreur lors de la suppression en lot.");
    }
  };

  const handleUpdateUsername = async (uid: string, newName: string) => {
    if (!newName.trim()) return;
    try {
      await updateUsername(uid, newName.trim());
      loadUsers();
      toast.success("Pseudo modifié avec succès.");
    } catch (e) {
      toast.error("Erreur lors de la modification du pseudo.");
    }
  };

  // Open Player Detail Drawer
  const openPlayerEditor = (u: UserProfile) => {
    setEditingUser(u);
    setTempUsername(u.username || "");
    setTempWins(String(u.stats?.totalWins || 0));
    setTempLosses(String(u.stats?.totalLosses || 0));
    setTempStreak(String(u.stats?.winStreak || 0));
    setTempBestStreak(String(u.stats?.bestWinStreak || 0));
    setTempPlayTime(String(u.stats?.playTime || 0));
    setTempAchievements(u.achievements || []);
    setTempHistory(u.history || []);
    setTempMaxRooms(u.maxActiveRooms !== undefined ? String(u.maxActiveRooms) : "");
  };

  // Save Detailed Changes
  const handleSavePlayerEdit = async () => {
    if (!editingUser) return;
    try {
      await createOrUpdateProfile(editingUser.uid, {
        username: tempUsername.trim(),
        stats: {
          totalWins: parseInt(tempWins) || 0,
          totalLosses: parseInt(tempLosses) || 0,
          winStreak: parseInt(tempStreak) || 0,
          bestWinStreak: parseInt(tempBestStreak) || 0,
          playTime: parseInt(tempPlayTime) || 0,
        },
        achievements: tempAchievements,
        history: tempHistory,
        ...(tempMaxRooms.trim() ? { maxActiveRooms: parseInt(tempMaxRooms) } : { maxActiveRooms: null as any }),
      });
      loadUsers();
      setEditingUser(null);
      toast.success("Profil mis à jour précisément avec succès !");
    } catch (err) {
      toast.error("Erreur de mise à jour précise.");
    }
  };

  // ── Password gate ──
  if (!unlocked) {
    return (
      <main className="relative flex min-h-screen items-center justify-center bg-[#050911]">
        <div className="pointer-events-none fixed inset-0 bg-[radial-gradient(circle_at_20%_10%,rgba(34,211,238,0.12),transparent_28%)]" />
        <div className="tactical-grid-bg pointer-events-none fixed inset-0 opacity-60" />
        <div className="tactical-panel relative mx-4 w-full max-w-sm rounded-[1.75rem] p-6">
          <div className="mb-5 flex items-center gap-3">
            <div className="grid h-12 w-12 place-items-center rounded-xl bg-amber-300/15 text-amber-300">
              <Lock className="h-6 w-6" aria-hidden="true" />
            </div>
            <div>
              <h1 className="font-display text-xl text-white">Admin</h1>
              <p className="text-sm text-slate-400">Accès restreint</p>
            </div>
          </div>

          <input
            value={password}
            onChange={(e) => {
              setPassword(e.target.value);
              setError("");
            }}
            onKeyDown={(e) => e.key === "Enter" && handleLogin()}
            type="password"
            placeholder="Mot de passe"
            aria-label="Mot de passe administrateur"
            className="w-full rounded-xl border border-white/15 bg-black/50 px-4 py-3 text-white outline-none transition focus:border-amber-300/50"
            autoFocus
          />

          {error && <p role="alert" className="mt-2 text-sm text-red-400">{error}</p>}

          <button
            type="button"
            onClick={handleLogin}
            disabled={isAuthenticating || !!lockedUntil}
            className="mt-6 flex w-full items-center justify-center gap-2 rounded-xl bg-cyan-300 py-3 font-bold text-slate-950 transition hover:bg-cyan-200 disabled:opacity-50"
          >
            {lockedUntil ? `Bloqué (${Math.ceil((lockedUntil - Date.now()) / 1000)}s)` : isAuthenticating ? "Vérification..." : "Accéder"}
          </button>

          <Link to="/" className="mt-4 flex items-center justify-center gap-1.5 text-sm text-slate-400 transition hover:text-cyan-300">
            <ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" />
            Retour au jeu
          </Link>
        </div>
      </main>
    );
  }

  // ── Admin dashboard ──
  return (
    <main className="relative min-h-screen bg-[#050911] pb-16 text-slate-100">
      <div className="pointer-events-none fixed inset-0 bg-[radial-gradient(circle_at_20%_10%,rgba(245,158,11,0.12),transparent_28%)]" />
      <div className="tactical-grid-bg pointer-events-none fixed inset-0 opacity-60" />

      <div className="relative mx-auto max-w-6xl px-4 py-6 sm:px-6">
        <header className="mb-6 flex flex-wrap items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <div className="grid h-10 w-10 place-items-center rounded-xl bg-amber-300 text-slate-950">
              <Shield className="h-5 w-5" aria-hidden="true" />
            </div>
            <h1 className="font-display text-2xl text-white">Dashboard Admin</h1>
          </div>
          <div className="flex gap-2">
            <Link
              to="/"
              className="flex items-center gap-1.5 rounded-xl border border-white/15 bg-white/[0.05] px-4 py-2 text-sm text-slate-300 transition hover:bg-white/10 hover:text-white"
            >
              <ArrowLeft className="h-4 w-4" aria-hidden="true" />
              Retour au jeu
            </Link>
          </div>
        </header>


        <div className="grid gap-6 lg:grid-cols-[1.2fr_2fr]">
          <div className="space-y-6">
            {/* Global Settings */}
            <section className="rounded-[2rem] border border-cyan-300/15 bg-cyan-400/[0.05] p-5">
              <div className="mb-4 flex items-center gap-3">
                <Shield className="h-5 w-5 text-cyan-300" />
                <h2 className="text-xl font-bold">Paramètres globaux</h2>
              </div>
              <div className="flex items-center justify-between bg-white/[0.04] p-3 rounded-xl border border-white/5">
                <div>
                  <p className="text-sm font-bold text-white">Limite globale de parties</p>
                  <p className="text-[10px] text-slate-400">Combien de parties max en cours par joueur</p>
                </div>
                <div className="flex items-center gap-2">
                  <input 
                    type="number" 
                    value={globalMaxGames}
                    onChange={(e) => setGlobalMaxGames(parseInt(e.target.value) || 1)}
                    className="w-16 rounded-lg bg-black/50 px-2 py-1 text-center text-sm border border-white/10 text-white outline-none"
                  />
                  <button 
                    onClick={async () => {
                      await updateGlobalSettings({ maxActiveGames: globalMaxGames });
                      toast.success("Limite globale sauvegardée.");
                    }}
                    className="rounded-lg bg-cyan-400/20 px-3 py-1.5 text-xs font-bold text-cyan-300 hover:bg-cyan-400/30 transition"
                  >
                    Sauver
                  </button>
                </div>
              </div>
            </section>

            {/* Banned users */}
            <section className="rounded-[2rem] border border-red-300/15 bg-red-400/[0.05] p-5">
              <div className="mb-4 flex items-center gap-3">
                <UserX className="h-5 w-5 text-red-300" />
              <h2 className="text-xl font-bold">Utilisateurs bannis</h2>
              <span className="rounded-full bg-red-400/15 px-2 py-0.5 text-xs text-red-300">{bannedUsernames.length}</span>
            </div>

            <div className="mb-4 flex gap-2">
              <input
                value={newBan}
                onChange={(e) => setNewBan(e.target.value)}
                onKeyDown={(e) => e.key === "Enter" && handleAddBan()}
                placeholder="Pseudo à bannir"
                className="min-w-0 flex-1 rounded-xl border border-white/10 bg-black/40 px-4 py-2.5 text-sm text-white outline-none transition focus:border-red-300/40"
              />
              <button
                onClick={handleAddBan}
                disabled={!newBan.trim()}
                className="rounded-xl bg-red-400/80 px-4 text-sm font-bold text-white transition hover:bg-red-400 disabled:opacity-40"
              >
                <Plus className="h-4 w-4" />
              </button>
            </div>

            <div className="space-y-2">
              {bannedUsernames.length === 0 ? (
                <p className="rounded-xl border border-dashed border-white/10 p-4 text-center text-sm text-slate-500">
                  Aucun utilisateur banni.
                </p>
              ) : (
                bannedUsernames.map((username) => (
                  <div
                    key={username}
                    className="flex items-center justify-between rounded-xl bg-white/[0.04] px-4 py-2.5"
                  >
                    <span className="text-sm text-white">{username}</span>
                    <button
                      onClick={() => handleRemoveBan(username)}
                      className="rounded-lg p-1.5 text-red-300 transition hover:bg-red-400/20"
                      title="Retirer du ban"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </div>
                ))
              )}
            </div>
          </section>
          </div>

          {/* Users list */}
          <section className="rounded-[2rem] border border-white/10 bg-slate-950/70 p-5 backdrop-blur-xl">
            <div className="mb-4 flex flex-col gap-3">
              <div className="flex items-center gap-3">
                <Users className="h-5 w-5 text-cyan-200" />
                <h2 className="text-xl font-bold">Tous les joueurs</h2>
                <span className="rounded-full bg-white/10 px-2 py-0.5 text-xs text-slate-400">{users.length}</span>
              </div>
              
              <input
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Rechercher un joueur (pseudo ou UID)…"
                className="w-full rounded-xl border border-white/10 bg-black/40 px-4 py-2 text-sm text-white outline-none focus:border-cyan-300/40"
              />
              {selectedUsers.length > 0 && (
                <div className="flex flex-wrap items-center gap-2 p-3 rounded-2xl border border-cyan-400/20 bg-cyan-400/5">
                  <span className="text-xs text-slate-400">{selectedUsers.length} sélectionné(s) :</span>
                  <button onClick={handleMassReset} className="rounded-lg bg-amber-400/20 px-2.5 py-1 text-xs font-bold text-amber-300 hover:bg-amber-400/30">
                    Reset Stats
                  </button>
                  <button onClick={handleMassResetAchievements} className="rounded-lg bg-cyan-400/20 px-2.5 py-1 text-xs font-bold text-cyan-300 hover:bg-cyan-400/30">
                    Reset Succès
                  </button>
                  <button onClick={handleMassBan} className="rounded-lg bg-red-400/20 px-2.5 py-1 text-xs font-bold text-red-300 hover:bg-red-400/30">
                    Bannir
                  </button>
                  <button onClick={handleMassDelete} className="rounded-lg bg-red-500/20 px-2.5 py-1 text-xs font-bold text-red-400 hover:bg-red-500/30">
                    Supprimer
                  </button>
                </div>
              )}
            </div>

            {loadingUsers ? (
              <div className="flex justify-center p-8">
                <div className="h-6 w-6 animate-spin rounded-full border-2 border-cyan-300 border-t-transparent" />
              </div>
            ) : (
              <div className="space-y-2">
                {users.length === 0 ? (
                  <p className="text-center text-sm text-slate-500">Aucun joueur inscrit.</p>
                ) : (
                  <>
                    {/* Header */}
                    <div className="grid grid-cols-[auto_2fr_1fr_1fr_1fr_auto] gap-2 px-3 text-xs uppercase tracking-wider text-slate-600">
                      <input 
                        type="checkbox" 
                        checked={selectedUsers.length === users.length} 
                        onChange={(e) => setSelectedUsers(e.target.checked ? users.map(u => u.uid) : [])}
                        className="rounded border-white/10 bg-white/5 accent-cyan-400 cursor-pointer"
                      />
                      <span>Pseudo</span>
                      <span className="text-center">W</span>
                      <span className="text-center">L</span>
                      <span className="text-center">Ratio</span>
                      <span className="text-center"></span>
                    </div>
                    {filteredUsers.map((u) => {
                      const total = (u.stats?.totalWins || 0) + (u.stats?.totalLosses || 0);
                      const rate = total > 0 ? Math.round(((u.stats?.totalWins || 0) / total) * 100) : 0;
                      const isBanned = !!u.isBanned || bannedUsernames.includes(u.username);
                      const isSelected = selectedUsers.includes(u.uid);
                      
                      return (
                        <div
                          key={u.uid}
                          className={`grid grid-cols-[auto_2fr_1fr_1fr_1fr_auto] items-center gap-2 rounded-xl px-3 py-2.5 transition ${
                            isSelected ? "bg-cyan-400/10 border border-cyan-400/20" : 
                            isBanned ? "bg-red-400/[0.06] border border-red-400/20" : "bg-white/[0.04]"
                          }`}
                        >
                          <input 
                            type="checkbox" 
                            checked={isSelected}
                            onChange={(e) => setSelectedUsers(prev => e.target.checked ? [...prev, u.uid] : prev.filter(id => id !== u.uid))}
                            className="rounded border-white/10 bg-white/5 accent-cyan-400 cursor-pointer"
                          />
                          <span className="flex items-center gap-2 text-sm text-white truncate cursor-pointer" onClick={() => {
                            const newName = prompt("Nouveau pseudo :", u.username);
                            if (newName) handleUpdateUsername(u.uid, newName);
                          }}>
                            {u.username || <span className="italic text-slate-500">Sans pseudo</span>}
                            {u.role === "admin" && (
                              <Shield className="h-3 w-3 text-amber-300" />
                            )}
                            {isBanned && (
                              <span className="rounded bg-red-400/20 px-1.5 py-0.5 text-[10px] text-red-300">BAN</span>
                            )}
                          </span>
                          <span className="text-center text-sm text-emerald-300">{u.stats?.totalWins || 0}</span>
                          <span className="text-center text-sm text-red-300">{u.stats?.totalLosses || 0}</span>
                          <span className="text-center text-sm text-amber-200">{rate}%</span>
                          <div className="flex gap-1 justify-center">
                            <button
                              onClick={() => openPlayerEditor(u)}
                              className="rounded p-1 text-slate-400 hover:bg-white/10 hover:text-cyan-400 transition"
                              title="Édition précise (Stats, Succès, Historique)"
                            >
                              <Edit2 className="h-3.5 w-3.5" />
                            </button>
                            <button
                              onClick={() => toggleBan(u)}
                              className={`rounded p-1 transition hover:bg-white/10 ${isBanned ? "text-red-400" : "text-slate-500 hover:text-red-400"}`}
                              title={isBanned ? "Débannir" : "Bannir"}
                            >
                              <UserX className="h-3.5 w-3.5" />
                            </button>
                            <button
                              onClick={() => toggleAdmin(u)}
                              className={`rounded p-1 transition hover:bg-white/10 ${u.role === "admin" ? "text-amber-300" : "text-slate-500 hover:text-amber-300"}`}
                              title={u.role === "admin" ? "Retirer admin" : "Rendre admin"}
                            >
                              <Shield className="h-3.5 w-3.5" />
                            </button>
                            <button
                              onClick={() => handleResetStats(u.uid)}
                              className="rounded p-1 text-slate-500 hover:bg-white/10 hover:text-amber-400 transition"
                              title="Réinitialiser les stats"
                            >
                              <Trash2 className="h-3.5 w-3.5" />
                            </button>
                          </div>
                        </div>
                      );
                    })}
                  </>
                )}
              </div>
            )}
          </section>
        </div>

        {/* Active Rooms */}
        <section className="mt-6 rounded-[2rem] border border-white/10 bg-slate-950/70 p-5 backdrop-blur-xl">
          <div className="mb-4 flex items-center gap-3">
            <h2 className="text-xl font-bold">Parties en cours</h2>
            <span className="rounded-full bg-white/10 px-2 py-0.5 text-xs text-slate-400">{rooms.length}</span>
            <button onClick={cleanRooms} className="ml-auto rounded-lg bg-red-400/15 px-3 py-1.5 text-xs font-bold text-red-300 transition hover:bg-red-400/25">
              🧹 Nettoyer les parties mortes
            </button>
          </div>

          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
            {rooms.length === 0 ? (
              <p className="text-sm text-slate-500">Aucune partie.</p>
            ) : (
              rooms.map((room) => (
                <div key={room.roomId} className="flex flex-col justify-between rounded-xl bg-white/[0.04] p-3">
                  <div className="mb-2">
                    <div className="flex items-center justify-between">
                      <span className="text-sm font-bold text-white uppercase tracking-wider">{room.mode}</span>
                      <span className="text-xs text-slate-400">{room.status}</span>
                    </div>
                    <p className="text-xs text-slate-500 mt-1">
                      ID: {room.roomId.slice(0, 8)}...
                    </p>
                    {room.createdAt && (
                      <p className="text-xs text-slate-400 mt-0.5">
                        Créée le : {new Date(room.createdAt).toLocaleString()}
                      </p>
                    )}
                    <p className="text-xs text-cyan-200/80 mt-1">
                      Joueurs: {Object.values(room.players || {}).map(p => p.username).join(", ") || "Aucun"}
                    </p>
                  </div>
                  <button
                    onClick={() => handleAdminDeleteRoom(room.roomId)}
                    className="flex w-full items-center justify-center gap-1 rounded-lg bg-red-400/10 px-3 py-1.5 text-xs font-semibold text-red-300 transition hover:bg-red-400/20"
                  >
                    <Trash2 className="h-3.5 w-3.5" /> Supprimer
                  </button>
                </div>
              ))
            )}
          </div>
        </section>
      </div>

      {/* Precise Editor Drawer/Modal */}
      {editingUser && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="admin-editor-title"
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/85 backdrop-blur-sm p-4"
        >
          <div className="relative flex max-h-[90vh] w-full max-w-2xl flex-col overflow-hidden rounded-[1.75rem] border border-white/15 bg-slate-950 p-6 shadow-2xl">
            <div className="mb-4 flex items-center justify-between border-b border-white/10 pb-4">
              <div className="flex items-center gap-2">
                <Edit2 className="h-5 w-5 text-cyan-300" aria-hidden="true" />
                <h2 id="admin-editor-title" className="font-display text-lg text-white">
                  Éditeur Précis : {editingUser.username || "Sans pseudo"}
                </h2>
              </div>
              <button
                type="button"
                onClick={() => setEditingUser(null)}
                className="rounded-lg p-1 text-slate-400 transition hover:bg-white/10 hover:text-white"
                aria-label="Fermer l'éditeur"
              >
                <X className="h-5 w-5" aria-hidden="true" />
              </button>
            </div>

            <div className="flex-1 overflow-y-auto space-y-6 pr-1 scrollbar-thin scrollbar-track-transparent scrollbar-thumb-white/10">
              {/* Pseudo & Role */}
              <div className="grid gap-4 sm:grid-cols-2">
                <div>
                  <label className="text-xs font-bold uppercase tracking-wider text-slate-400 mb-1.5 block">Pseudo</label>
                  <input
                    value={tempUsername}
                    onChange={(e) => setTempUsername(e.target.value)}
                    type="text"
                    className="w-full rounded-xl border border-white/10 bg-black/40 px-3 py-2.5 text-white outline-none transition focus:border-cyan-300/40"
                  />
                </div>
                <div>
                  <label className="text-xs font-bold uppercase tracking-wider text-slate-400 mb-1.5 block">UID (Lecture seule)</label>
                  <input
                    value={editingUser.uid}
                    readOnly
                    type="text"
                    className="w-full rounded-xl border border-white/10 bg-black/60 px-3 py-2.5 text-slate-500 outline-none cursor-not-allowed"
                  />
                </div>
              </div>

              {/* Stats values */}
              <div>
                <h3 className="text-sm font-bold text-white mb-3">Valeurs Statistiques</h3>
                <div className="grid gap-3 grid-cols-2 sm:grid-cols-5">
                  {[
                    { label: "Victoires", val: tempWins, set: setTempWins },
                    { label: "Défaites", val: tempLosses, set: setTempLosses },
                    { label: "Série act.", val: tempStreak, set: setTempStreak },
                    { label: "Série max.", val: tempBestStreak, set: setTempBestStreak },
                    { label: "Temps (s)", val: tempPlayTime, set: setTempPlayTime },
                  ].map((stat) => (
                    <div key={stat.label}>
                      <label className="text-[10px] font-bold text-slate-400 mb-1 block truncate">{stat.label}</label>
                      <input
                        value={stat.val}
                        onChange={(e) => stat.set(e.target.value)}
                        type="number"
                        min="0"
                        className="w-full rounded-lg border border-white/10 bg-black/40 px-2.5 py-1.5 text-sm text-white outline-none text-center focus:border-cyan-300/40"
                      />
                    </div>
                  ))}
                  <div>
                    <label className="text-[10px] font-bold text-slate-400 mb-1 block truncate text-amber-300/80">Limite Rooms</label>
                    <input
                      value={tempMaxRooms}
                      onChange={(e) => setTempMaxRooms(e.target.value)}
                      type="number"
                      min="0"
                      placeholder="Global"
                      className="w-full rounded-lg border border-amber-300/20 bg-amber-400/5 px-2.5 py-1.5 text-sm text-white outline-none text-center focus:border-amber-300/40"
                    />
                  </div>
                </div>
              </div>

              {/* Achievements checkboxes */}
              <div>
                <h3 className="text-sm font-bold text-white mb-3">
                  Succès Débloqués ({tempAchievements.length} / {ACHIEVEMENTS.length})
                </h3>
                <div className="grid grid-cols-2 gap-2 max-h-48 overflow-y-auto p-3 border border-white/5 bg-black/40 rounded-xl">
                  {ACHIEVEMENTS.map((ach) => {
                    const hasAch = tempAchievements.includes(ach.id);
                    return (
                      <label 
                        key={ach.id} 
                        className={`flex items-center gap-2 text-xs p-1.5 rounded-lg border cursor-pointer transition ${
                          hasAch ? "border-cyan-300/20 bg-cyan-400/5 text-cyan-200" : "border-transparent text-slate-400 hover:bg-white/[0.02]"
                        }`}
                      >
                        <input
                          type="checkbox"
                          checked={hasAch}
                          onChange={(e) => {
                            setTempAchievements(prev => e.target.checked ? [...prev, ach.id] : prev.filter(id => id !== ach.id));
                          }}
                          className="rounded border-white/10 bg-white/5 accent-cyan-400 cursor-pointer"
                        />
                        <span className="truncate">{ach.name}</span>
                      </label>
                    );
                  })}
                </div>
              </div>

              {/* History list */}
              <div>
                <h3 className="text-sm font-bold text-white mb-3">
                  Historique des Parties ({tempHistory.length})
                </h3>
                <div className="space-y-1.5 max-h-40 overflow-y-auto p-3 border border-white/5 bg-black/40 rounded-xl">
                  {tempHistory.length === 0 ? (
                    <p className="text-xs text-slate-500 italic text-center py-4">Aucune partie dans l'historique.</p>
                  ) : (
                    tempHistory.map((game) => (
                      <div key={game.id} className="flex items-center justify-between text-xs bg-white/[0.02] border border-white/5 px-3 py-2 rounded-xl hover:border-white/10">
                        <div className="flex gap-3 items-center">
                          <span className={`font-bold px-1.5 py-0.5 rounded text-[9px] uppercase ${game.result === "won" ? "bg-emerald-400/10 text-emerald-400" : "bg-red-400/10 text-red-400"}`}>
                            {game.result === "won" ? "Victoire" : "Défaite"}
                          </span>
                          <span className="text-slate-300 font-medium capitalize">
                            {game.difficulty} ({game.mode}) — {game.time}s
                          </span>
                        </div>
                        <button
                          onClick={() => setTempHistory(prev => prev.filter(g => g.id !== game.id))}
                          className="text-red-400 hover:text-red-300 p-1 rounded hover:bg-red-500/10 transition"
                          title="Supprimer cette partie"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    ))
                  )}
                </div>
              </div>
            </div>

            <div className="flex gap-2 justify-end border-t border-white/5 pt-4 mt-4">
              <button
                onClick={async () => {
                  if (confirm(`Supprimer définitivement le compte de ${editingUser.username} ?`)) {
                    try {
                      await deleteUserProfile(editingUser.uid);
                      loadUsers();
                      setEditingUser(null);
                      toast.success("Compte supprimé avec succès.");
                    } catch (e) {
                      toast.error("Erreur lors de la suppression du compte.");
                    }
                  }
                }}
                className="rounded-xl bg-red-500/10 border border-red-500/20 px-5 py-2.5 text-xs font-bold text-red-400 hover:bg-red-500/20 mr-auto flex items-center gap-1.5"
              >
                <Trash2 className="h-4 w-4" /> Supprimer le compte
              </button>
              <button
                onClick={() => setEditingUser(null)}
                className="rounded-xl border border-white/10 bg-white/5 px-5 py-2.5 text-xs font-semibold text-slate-400 hover:bg-white/10"
              >
                Annuler
              </button>
              <button
                onClick={handleSavePlayerEdit}
                className="rounded-xl bg-cyan-300 px-6 py-2.5 text-xs font-bold text-slate-950 hover:bg-cyan-200 flex items-center gap-1.5"
              >
                <Check className="h-4 w-4" /> Enregistrer les modifications
              </button>
            </div>
          </div>
        </div>
      )}
    </main>
  );
};

export default Admin;
