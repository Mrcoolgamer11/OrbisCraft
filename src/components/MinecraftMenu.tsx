import { useEffect, useState } from 'react';
import {
  Check,
  Globe,
  LogOut,
  Mail,
  Plus,
  RefreshCw,
  Settings,
  Trash2,
  User,
  Users,
  Volume2,
  VolumeX,
  X,
} from 'lucide-react';
import { BIOMES, TIME_LABELS, type BiomeId, type TimeOfDay } from '../world/biomes';

export interface AuthUser {
  id: string;
  username: string;
  email: string;
  avatarColor: string;
  verified: boolean;
  createdAt: number;
}

export interface RoomSummary {
  id: string;
  name: string;
  biome: BiomeId;
  seed: number;
  createdBy: string;
  createdAt: number;
  description: string;
  online: number;
}

const SPLASHES = [
  'Jetzt mit Online-Multiplayer!',
  'Inspiriert von Hytale & Minecraft!',
  'Unendliche Welten & 3D-Höhlen!',
  'Mit Quests, NPCs & Werkbank!',
  'Docker + Caddy VPS-ready!',
  'Kweebecs, Ferans & Outlander!',
];

const AVATAR_COLORS = [
  '#4ea854',
  '#3b82f6',
  '#d98236',
  '#e07b9f',
  '#8b5cf6',
  '#25b5bd',
  '#e0582a',
  '#eab308',
];

function McButton({
  children,
  onClick,
  className = '',
  accent = false,
  disabled = false,
}: {
  children: React.ReactNode;
  onClick: () => void;
  className?: string;
  accent?: boolean;
  disabled?: boolean;
}) {
  return (
    <button
      type="button"
      disabled={disabled}
      onClick={onClick}
      className={`relative select-none border-2 font-medium tracking-wide transition-colors cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed ${
        accent
          ? 'border-[#1f291c] bg-[#4a8543] text-white shadow-[inset_0_2px_0_rgba(255,255,255,0.28),inset_0_-3px_0_rgba(0,0,0,0.32)] hover:bg-[#579a4f] hover:border-[#f3d078]'
          : 'border-[#1b1d21] bg-[#666b73] text-stone-100 shadow-[inset_0_2px_0_rgba(255,255,255,0.24),inset_0_-3px_0_rgba(0,0,0,0.38)] hover:bg-[#777d87] hover:border-[#f3d078]'
      } ${className}`}
      style={{ textShadow: '0 2px 0 rgba(0,0,0,0.45)' }}
    >
      {children}
    </button>
  );
}

interface TitleScreenProps {
  user: AuthUser | null;
  totalOnline: number;
  onSingleplayer: () => void;
  onMultiplayer: () => void;
  onAccount: () => void;
  onOptions: () => void;
  onZones: () => void;
}

export function MinecraftTitleOverlay({
  user,
  totalOnline,
  onSingleplayer,
  onMultiplayer,
  onAccount,
  onOptions,
  onZones,
}: TitleScreenProps) {
  const [splash] = useState(() => SPLASHES[Math.floor(Math.random() * SPLASHES.length)]);

  return (
    <div className="pointer-events-none fixed inset-0 z-20 flex flex-col items-center justify-between py-10 px-4">
      {/* Classic Minecraft Java Logo + Splash */}
      <div className="relative mt-6 sm:mt-10 flex flex-col items-center">
        <h1
          className="font-display text-5xl sm:text-7xl font-bold tracking-tight text-stone-100"
          style={{
            textShadow:
              '0 5px 0 #1f2429, 0 8px 24px rgba(0,0,0,0.65), -2px -2px 0 #1f2429, 2px -2px 0 #1f2429',
            letterSpacing: '0.02em',
          }}
        >
          Orbis<span className="text-[#f3d078]">Craft</span>
        </h1>
        <div
          className="pointer-events-none -mt-2 sm:-mt-3 sm:ml-44 rotate-[-10deg] text-xs sm:text-sm font-bold text-[#ffe95a]"
          style={{ textShadow: '0 2px 0 #3f3808' }}
        >
          {splash}
        </div>
      </div>

      {/* Classic Centered Minecraft Java Vertical Button Stack */}
      <div className="pointer-events-auto flex w-full max-w-[340px] flex-col gap-2.5">
        <McButton accent onClick={onSingleplayer} className="w-full py-3 text-sm sm:text-base">
          Einzelspieler
        </McButton>
        <McButton onClick={onMultiplayer} className="w-full py-3 text-sm sm:text-base">
          <span className="inline-flex items-center gap-2">
            <span>Mehrspieler</span>
            {totalOnline > 0 && (
              <span className="font-mono text-xs text-[#ffe95a]">({totalOnline} online)</span>
            )}
          </span>
        </McButton>
        <McButton onClick={onAccount} className="w-full py-2.5 text-sm">
          {user ? `Konto · ${user.username}` : 'Konto & Anmeldung'}
        </McButton>

        <div className="mt-2 grid grid-cols-2 gap-2.5">
          <McButton onClick={onOptions} className="py-2.5 text-sm">
            Optionen…
          </McButton>
          <McButton onClick={onZones} className="py-2.5 text-sm">
            Zonen…
          </McButton>
        </div>
      </div>

      {/* Quiet Minecraft-style footer corners */}
      <div className="flex w-full items-end justify-between text-xs text-stone-200/85" style={{ textShadow: '0 1px 3px rgba(0,0,0,0.85)' }}>
        <span>OrbisCraft 1.0 (Java-Stil Menü)</span>
        <span>{user ? `Angemeldet als ${user.username}` : 'Selbstgehosteter Multiplayer · VPS'}</span>
      </div>
    </div>
  );
}

export function SingleplayerModal({
  biomeId,
  seed,
  onSelectBiome,
  onShuffleSeed,
  onSeedChange,
  onPlay,
  onClose,
}: {
  biomeId: BiomeId;
  seed: number;
  onSelectBiome: (id: BiomeId) => void;
  onShuffleSeed: () => void;
  onSeedChange: (s: number) => void;
  onPlay: () => void;
  onClose: () => void;
}) {
  return (
    <div className="fixed inset-0 z-40 flex items-center justify-center p-4" style={{ backgroundColor: 'rgba(8, 12, 16, 0.80)' }}>
      <div className="w-full max-w-2xl rounded-md border-2 border-[#30353d] p-5" style={{ backgroundColor: '#1a1f26' }}>
        <div className="flex items-center justify-between border-b border-white/10 pb-3">
          <h2 className="font-display text-lg font-semibold text-white">Einzelspieler-Welt wählen</h2>
          <button type="button" onClick={onClose} className="p-1.5 text-stone-300 hover:text-white cursor-pointer" aria-label="Schließen">
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="mt-4 grid grid-cols-1 sm:grid-cols-2 gap-2.5 max-h-[46vh] overflow-y-auto pr-1">
          {BIOMES.map((b) => {
            const active = b.id === biomeId;
            return (
              <button
                key={b.id}
                type="button"
                onClick={() => onSelectBiome(b.id)}
                className={`flex flex-col items-start rounded border-2 p-3 text-left transition-colors cursor-pointer ${
                  active ? 'border-[#f3d078] bg-[#2a333e]' : 'border-white/10 bg-[#14191f] hover:border-white/30'
                }`}
              >
                <div className="flex w-full items-center justify-between gap-2">
                  <span className="flex items-center gap-2 text-sm font-semibold text-white">
                    <span className="inline-block h-2.5 w-2.5 rounded-sm" style={{ backgroundColor: b.accentHex }} />
                    {b.name}
                  </span>
                  <span className="text-[11px] text-stone-400">{b.origin}</span>
                </div>
                <span className="mt-1 text-xs text-stone-400">{b.structureName}</span>
              </button>
            );
          })}
        </div>

        <div className="mt-4 flex flex-wrap items-center justify-between gap-3 pt-3 border-t border-white/10">
          <div className="flex items-center gap-2">
            <label className="text-xs text-stone-400" htmlFor="seed-input">Seed:</label>
            <input
              id="seed-input"
              type="number"
              value={seed}
              onChange={(e) => onSeedChange(Number(e.target.value) || 1)}
              className="w-28 rounded border border-white/15 bg-[#0f1318] px-2.5 py-1.5 font-mono text-xs text-white"
            />
            <button
              type="button"
              onClick={onShuffleSeed}
              className="flex items-center gap-1 rounded border border-white/15 bg-[#262d36] px-2.5 py-1.5 text-xs text-stone-200 hover:border-white/35 cursor-pointer"
            >
              <RefreshCw className="w-3.5 h-3.5" />
              <span>Zufall</span>
            </button>
          </div>
          <div className="flex items-center gap-2">
            <McButton onClick={onClose} className="px-4 py-2 text-xs">Zurück</McButton>
            <McButton accent onClick={onPlay} className="px-5 py-2 text-xs">Welt spielen</McButton>
          </div>
        </div>
      </div>
    </div>
  );
}

export function MultiplayerModal({
  user,
  authToken,
  guestName,
  onGuestNameChange,
  onJoinRoom,
  onOpenAccount,
  onClose,
}: {
  user: AuthUser | null;
  authToken: string | null;
  guestName: string;
  onGuestNameChange: (v: string) => void;
  onJoinRoom: (room: RoomSummary) => void;
  onOpenAccount: () => void;
  onClose: () => void;
}) {
  const [rooms, setRooms] = useState<RoomSummary[]>([]);
  const [loading, setLoading] = useState(true);
  const [creating, setCreating] = useState(false);
  const [name, setName] = useState('');
  const [biome, setBiome] = useState<BiomeId>('emerald_grove');
  const [seed, setSeed] = useState(Math.floor(1000 + Math.random() * 8999));
  const [err, setErr] = useState<string | null>(null);

  const loadRooms = async () => {
    setLoading(true);
    try {
      const res = await fetch('/api/rooms');
      const data = await res.json();
      setRooms(data.rooms || []);
    } catch {
      setErr('Serverliste konnte nicht geladen werden.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadRooms();
  }, []);

  const createRoom = async () => {
    setErr(null);
    try {
      const res = await fetch('/api/rooms', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          ...(authToken ? { Authorization: `Bearer ${authToken}` } : {}),
        },
        body: JSON.stringify({ name, biome, seed }),
      });
      const data = await res.json();
      if (!res.ok) {
        setErr(data.error || 'Welt konnte nicht erstellt werden.');
        return;
      }
      setCreating(false);
      setName('');
      await loadRooms();
      onJoinRoom(data.room);
    } catch {
      setErr('Verbindungsfehler beim Erstellen.');
    }
  };

  return (
    <div className="fixed inset-0 z-40 flex items-center justify-center p-4" style={{ backgroundColor: 'rgba(8, 12, 16, 0.82)' }}>
      <div className="flex max-h-[84vh] w-full max-w-2xl flex-col rounded-md border-2 border-[#30353d] p-5" style={{ backgroundColor: '#1a1f26' }}>
        <div className="flex items-center justify-between border-b border-white/10 pb-3">
          <div className="flex items-center gap-2.5">
            <Globe className="w-5 h-5 text-[#f3d078]" />
            <div>
              <h2 className="font-display text-lg font-semibold text-white">Online-Mehrspieler</h2>
              <p className="text-xs text-stone-400">
                {user
                  ? `Verbunden als ${user.username}`
                  : 'Spiele als Gast oder melde dich mit deinem Konto an.'}
              </p>
            </div>
          </div>
          <button type="button" onClick={onClose} className="p-1.5 text-stone-300 hover:text-white cursor-pointer" aria-label="Schließen">
            <X className="w-4 h-4" />
          </button>
        </div>

        {!user && (
          <div className="mt-3 flex flex-wrap items-center justify-between gap-2 rounded border border-white/10 bg-[#13181e] px-3 py-2 text-xs">
            <div className="flex items-center gap-2">
              <span className="text-stone-400">Gastname:</span>
              <input
                type="text"
                value={guestName}
                maxLength={18}
                onChange={(e) => onGuestNameChange(e.target.value)}
                className="w-36 rounded border border-white/15 bg-[#0f1318] px-2 py-1 text-xs text-white"
              />
            </div>
            <button type="button" onClick={onOpenAccount} className="text-[#f3d078] hover:underline cursor-pointer">
              Konto anmelden →
            </button>
          </div>
        )}

        {err && <div className="mt-3 rounded border border-rose-500/40 bg-rose-950/40 px-3 py-2 text-xs text-rose-200">{err}</div>}

        {creating ? (
          <div className="mt-4 flex flex-col gap-3 rounded border border-white/10 bg-[#13181e] p-4">
            <h3 className="text-sm font-semibold text-white">Neue Multiplayer-Welt</h3>
            <input
              type="text"
              placeholder="Weltname (z. B. Freunde-Server)"
              value={name}
              onChange={(e) => setName(e.target.value)}
              className="rounded border border-white/15 bg-[#0f1318] px-3 py-2 text-sm text-white"
            />
            <div className="grid grid-cols-2 gap-3">
              <select
                value={biome}
                onChange={(e) => setBiome(e.target.value as BiomeId)}
                className="rounded border border-white/15 bg-[#0f1318] px-3 py-2 text-xs text-white"
              >
                {BIOMES.map((b) => (
                  <option key={b.id} value={b.id}>{b.name}</option>
                ))}
              </select>
              <input
                type="number"
                value={seed}
                onChange={(e) => setSeed(Number(e.target.value) || 42)}
                className="rounded border border-white/15 bg-[#0f1318] px-3 py-2 font-mono text-xs text-white"
              />
            </div>
            <div className="flex justify-end gap-2">
              <McButton onClick={() => setCreating(false)} className="px-4 py-1.5 text-xs">Abbrechen</McButton>
              <McButton accent onClick={createRoom} className="px-4 py-1.5 text-xs">Erstellen &amp; Beitreten</McButton>
            </div>
          </div>
        ) : (
          <div className="mt-4 flex flex-col gap-2 overflow-y-auto pr-1">
            {loading ? (
              <p className="py-6 text-center text-xs text-stone-400">Lade Serverliste…</p>
            ) : (
              rooms.map((r) => (
                <div
                  key={r.id}
                  className="flex items-center justify-between gap-3 rounded border border-white/10 bg-[#13181e] p-3 hover:border-white/25"
                >
                  <div className="min-w-0">
                    <div className="flex items-center gap-2">
                      <span className="truncate text-sm font-semibold text-white">{r.name}</span>
                      <span className="font-mono text-[11px] text-emerald-300 inline-flex items-center gap-1 shrink-0">
                        <Users className="w-3 h-3" /> {r.online}
                      </span>
                    </div>
                    <p className="mt-0.5 text-xs text-stone-400 truncate">
                      {r.description} · Seed {r.seed}
                    </p>
                  </div>
                  <McButton accent onClick={() => onJoinRoom(r)} className="px-3.5 py-1.5 text-xs shrink-0">
                    Beitreten
                  </McButton>
                </div>
              ))
            )}
          </div>
        )}

        <div className="mt-4 flex items-center justify-between gap-2 pt-3 border-t border-white/10">
          <div className="flex items-center gap-2">
            <McButton onClick={loadRooms} className="px-3 py-2 text-xs">
              <RefreshCw className="w-3.5 h-3.5" />
            </McButton>
            <McButton onClick={() => setCreating(true)} className="px-3.5 py-2 text-xs inline-flex items-center gap-1.5">
              <Plus className="w-3.5 h-3.5" /> Welt erstellen
            </McButton>
          </div>
          <McButton onClick={onClose} className="px-4 py-2 text-xs">Zurück</McButton>
        </div>
      </div>
    </div>
  );
}

export function AccountModal({
  user,
  authToken,
  smtpConfigured,
  onAuthChange,
  onClose,
}: {
  user: AuthUser | null;
  authToken: string | null;
  smtpConfigured: boolean;
  onAuthChange: (user: AuthUser | null, token: string | null, rpgSave?: Record<string, unknown> | null) => void;
  onClose: () => void;
}) {
  const [view, setView] = useState<'login' | 'register' | 'forgot' | 'reset'>('login');
  const [username, setUsername] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [code, setCode] = useState('');
  const [resetToken, setResetToken] = useState('');
  const [msg, setMsg] = useState<string | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const callJson = async (url: string, method: string, body?: unknown) => {
    const res = await fetch(url, {
      method,
      headers: {
        'Content-Type': 'application/json',
        ...(authToken ? { Authorization: `Bearer ${authToken}` } : {}),
      },
      body: body ? JSON.stringify(body) : undefined,
    });
    const data = await res.json();
    return { ok: res.ok, data };
  };

  const handleLogin = async () => {
    setBusy(true); setErr(null); setMsg(null);
    const { ok, data } = await callJson('/api/auth/login', 'POST', { identifier: email || username, password });
    setBusy(false);
    if (!ok) { setErr(data.error || 'Anmeldung fehlgeschlagen.'); return; }
    onAuthChange(data.user, data.token, data.rpgSave);
    setMsg('Erfolgreich angemeldet!');
  };

  const handleRegister = async () => {
    setBusy(true); setErr(null); setMsg(null);
    const { ok, data } = await callJson('/api/auth/register', 'POST', { username, email, password });
    setBusy(false);
    if (!ok) { setErr(data.error || 'Registrierung fehlgeschlagen.'); return; }
    onAuthChange(data.user, data.token);
    setMsg(data.message);
  };

  const handleVerify = async () => {
    setBusy(true); setErr(null); setMsg(null);
    const { ok, data } = await callJson('/api/auth/verify', 'POST', { code });
    setBusy(false);
    if (!ok) { setErr(data.error || 'Code ungültig.'); return; }
    onAuthChange(data.user, authToken);
    setMsg(data.message);
  };

  const handleResend = async () => {
    setBusy(true); setErr(null); setMsg(null);
    const { data } = await callJson('/api/auth/resend-verification', 'POST');
    setBusy(false);
    setMsg(data.message);
  };

  const handleForgot = async () => {
    setBusy(true); setErr(null); setMsg(null);
    const { data } = await callJson('/api/auth/forgot-password', 'POST', { email });
    setBusy(false);
    setMsg(data.message);
    if (data.mailSent) setView('reset');
  };

  const handleReset = async () => {
    setBusy(true); setErr(null); setMsg(null);
    const { ok, data } = await callJson('/api/auth/reset-password', 'POST', { token: resetToken, password });
    setBusy(false);
    if (!ok) { setErr(data.error || 'Reset fehlgeschlagen.'); return; }
    setMsg(data.message);
    setView('login');
  };

  const handleColor = async (avatarColor: string) => {
    const { ok, data } = await callJson('/api/auth/profile', 'PUT', { avatarColor });
    if (ok) onAuthChange(data.user, authToken);
  };

  const handleLogout = async () => {
    await callJson('/api/auth/logout', 'POST');
    onAuthChange(null, null);
    setMsg('Abgemeldet.');
  };

  const handleDelete = async () => {
    const { ok } = await callJson('/api/auth/account', 'DELETE');
    if (ok) {
      onAuthChange(null, null);
      setMsg('Konto gelöscht.');
    }
  };

  return (
    <div className="fixed inset-0 z-40 flex items-center justify-center p-4" style={{ backgroundColor: 'rgba(8, 12, 16, 0.82)' }}>
      <div className="w-full max-w-md rounded-md border-2 border-[#30353d] p-5" style={{ backgroundColor: '#1a1f26' }}>
        <div className="flex items-center justify-between border-b border-white/10 pb-3">
          <div className="flex items-center gap-2">
            <User className="w-5 h-5 text-[#f3d078]" />
            <h2 className="font-display text-lg font-semibold text-white">
              {user ? 'Dein Konto' : 'OrbisCraft-Konto'}
            </h2>
          </div>
          <button type="button" onClick={onClose} className="p-1.5 text-stone-300 hover:text-white cursor-pointer" aria-label="Schließen">
            <X className="w-4 h-4" />
          </button>
        </div>

        <p className="mt-2.5 flex items-center gap-1.5 text-[11px] text-stone-400">
          <Mail className="w-3.5 h-3.5" />
          <span>SMTP-E-Mail-Versand: {smtpConfigured ? 'Aktiv' : 'Noch nicht konfiguriert (.env)'}</span>
        </p>

        {err && <div className="mt-3 rounded border border-rose-500/40 bg-rose-950/40 px-3 py-2 text-xs text-rose-200">{err}</div>}
        {msg && <div className="mt-3 rounded border border-emerald-500/40 bg-emerald-950/40 px-3 py-2 text-xs text-emerald-200">{msg}</div>}

        {user ? (
          <div className="mt-4 flex flex-col gap-4">
            <div className="rounded border border-white/10 bg-[#13181e] p-3.5 text-xs">
              <div className="flex items-center justify-between">
                <span className="text-sm font-semibold text-white">{user.username}</span>
                <span className={user.verified ? 'text-emerald-300 inline-flex items-center gap-1' : 'text-amber-300'}>
                  {user.verified ? <><Check className="w-3.5 h-3.5" /> Bestätigt</> : 'Nicht bestätigt'}
                </span>
              </div>
              <p className="mt-1 text-stone-400">{user.email}</p>
            </div>

            {!user.verified && (
              <div className="flex flex-col gap-2 rounded border border-amber-400/30 bg-[#13181e] p-3">
                <span className="text-xs text-amber-200">E-Mail bestätigen (6-stelliger Code)</span>
                <div className="flex gap-2">
                  <input
                    type="text"
                    value={code}
                    onChange={(e) => setCode(e.target.value)}
                    placeholder="123456"
                    className="flex-1 rounded border border-white/15 bg-[#0f1318] px-3 py-1.5 font-mono text-xs text-white"
                  />
                  <McButton accent onClick={handleVerify} disabled={busy} className="px-3 py-1.5 text-xs">Prüfen</McButton>
                </div>
                <button type="button" onClick={handleResend} className="self-start text-[11px] text-stone-400 hover:text-white cursor-pointer">
                  Code erneut senden
                </button>
              </div>
            )}

            <div>
              <span className="text-xs text-stone-400">Avatar-Farbe im Multiplayer:</span>
              <div className="mt-2 flex flex-wrap gap-2">
                {AVATAR_COLORS.map((c) => (
                  <button
                    key={c}
                    type="button"
                    onClick={() => handleColor(c)}
                    className={`h-7 w-7 rounded border-2 cursor-pointer ${
                      user.avatarColor === c ? 'border-white scale-110' : 'border-transparent'
                    }`}
                    style={{ backgroundColor: c }}
                    aria-label={c}
                  />
                ))}
              </div>
            </div>

            <div className="flex items-center justify-between pt-3 border-t border-white/10">
              <button
                type="button"
                onClick={handleDelete}
                className="inline-flex items-center gap-1 text-xs text-rose-400 hover:text-rose-300 cursor-pointer"
              >
                <Trash2 className="w-3.5 h-3.5" /> Konto löschen
              </button>
              <McButton onClick={handleLogout} className="inline-flex items-center gap-1.5 px-4 py-2 text-xs">
                <LogOut className="w-3.5 h-3.5" /> Abmelden
              </McButton>
            </div>
          </div>
        ) : (
          <div className="mt-4 flex flex-col gap-3">
            <div className="flex gap-1.5">
              <button
                type="button"
                onClick={() => { setView('login'); setErr(null); setMsg(null); }}
                className={`flex-1 rounded border px-2 py-1.5 text-xs font-medium cursor-pointer ${
                  view === 'login' ? 'border-[#f3d078] bg-[#f3d078] text-stone-950' : 'border-white/10 text-stone-300'
                }`}
              >
                Anmelden
              </button>
              <button
                type="button"
                onClick={() => { setView('register'); setErr(null); setMsg(null); }}
                className={`flex-1 rounded border px-2 py-1.5 text-xs font-medium cursor-pointer ${
                  view === 'register' ? 'border-[#f3d078] bg-[#f3d078] text-stone-950' : 'border-white/10 text-stone-300'
                }`}
              >
                Registrieren
              </button>
            </div>

            {view === 'register' && (
              <input
                type="text"
                placeholder="Benutzername (3–20 Zeichen)"
                value={username}
                onChange={(e) => setUsername(e.target.value)}
                className="rounded border border-white/15 bg-[#0f1318] px-3 py-2 text-sm text-white"
              />
            )}

            {(view === 'login' || view === 'register' || view === 'forgot') && (
              <input
                type={view === 'login' ? 'text' : 'email'}
                placeholder={view === 'login' ? 'E-Mail oder Benutzername' : 'E-Mail-Adresse'}
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                className="rounded border border-white/15 bg-[#0f1318] px-3 py-2 text-sm text-white"
              />
            )}

            {view === 'reset' && (
              <input
                type="text"
                placeholder="Reset-Token aus der E-Mail"
                value={resetToken}
                onChange={(e) => setResetToken(e.target.value)}
                className="rounded border border-white/15 bg-[#0f1318] px-3 py-2 font-mono text-xs text-white"
              />
            )}

            {(view === 'login' || view === 'register' || view === 'reset') && (
              <input
                type="password"
                placeholder={view === 'reset' ? 'Neues Passwort (mind. 8 Zeichen)' : 'Passwort'}
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                className="rounded border border-white/15 bg-[#0f1318] px-3 py-2 text-sm text-white"
              />
            )}

            {view === 'login' && (
              <>
                <McButton accent onClick={handleLogin} disabled={busy} className="w-full py-2.5 text-sm">
                  Anmelden
                </McButton>
                <button
                  type="button"
                  onClick={() => { setView('forgot'); setErr(null); setMsg(null); }}
                  className="self-center text-xs text-stone-400 hover:text-white cursor-pointer"
                >
                  Passwort vergessen?
                </button>
              </>
            )}

            {view === 'register' && (
              <McButton accent onClick={handleRegister} disabled={busy} className="w-full py-2.5 text-sm">
                Konto erstellen
              </McButton>
            )}

            {view === 'forgot' && (
              <McButton accent onClick={handleForgot} disabled={busy} className="w-full py-2.5 text-sm">
                Reset-Token per E-Mail senden
              </McButton>
            )}

            {view === 'reset' && (
              <McButton accent onClick={handleReset} disabled={busy} className="w-full py-2.5 text-sm">
                Passwort neu setzen
              </McButton>
            )}
          </div>
        )}
      </div>
    </div>
  );
}

export function OptionsModal({
  soundOn,
  timeOfDay,
  sensitivity,
  onToggleSound,
  onTimeChange,
  onSensitivityChange,
  onClose,
}: {
  soundOn: boolean;
  timeOfDay: TimeOfDay;
  sensitivity: number;
  onToggleSound: () => void;
  onTimeChange: (t: TimeOfDay) => void;
  onSensitivityChange: (v: number) => void;
  onClose: () => void;
}) {
  return (
    <div className="fixed inset-0 z-40 flex items-center justify-center p-4" style={{ backgroundColor: 'rgba(8, 12, 16, 0.80)' }}>
      <div className="w-full max-w-md rounded-md border-2 border-[#30353d] p-5" style={{ backgroundColor: '#1a1f26' }}>
        <div className="flex items-center justify-between border-b border-white/10 pb-3">
          <div className="flex items-center gap-2">
            <Settings className="w-4 h-4 text-[#f3d078]" />
            <h2 className="font-display text-lg font-semibold text-white">Optionen</h2>
          </div>
          <button type="button" onClick={onClose} className="p-1.5 text-stone-300 hover:text-white cursor-pointer" aria-label="Schließen">
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="mt-4 flex flex-col gap-4">
          <button
            type="button"
            onClick={onToggleSound}
            className="flex items-center justify-between rounded border border-white/12 bg-[#13181e] px-3.5 py-2.5 text-xs text-stone-100 hover:border-white/30 cursor-pointer"
          >
            <span className="inline-flex items-center gap-2">
              {soundOn ? <Volume2 className="w-4 h-4" /> : <VolumeX className="w-4 h-4 text-stone-400" />}
              Soundeffekte
            </span>
            <span className="font-mono">{soundOn ? 'AN' : 'AUS'}</span>
          </button>

          <div>
            <div className="mb-1.5 flex justify-between text-xs text-stone-300">
              <span>Maus-Empfindlichkeit</span>
              <span className="font-mono tabular-nums">{Math.round(sensitivity * 100)}%</span>
            </div>
            <input
              type="range"
              min={0.4}
              max={2.0}
              step={0.1}
              value={sensitivity}
              onChange={(e) => onSensitivityChange(Number(e.target.value))}
              className="w-full accent-[#f3d078]"
            />
          </div>

          <div>
            <span className="text-xs text-stone-300">Standard-Tageszeit</span>
            <div className="mt-2 grid grid-cols-4 gap-1.5">
              {(['morning', 'day', 'sunset', 'night'] as TimeOfDay[]).map((t) => (
                <button
                  key={t}
                  type="button"
                  onClick={() => onTimeChange(t)}
                  className={`rounded border py-1.5 text-xs cursor-pointer ${
                    timeOfDay === t
                      ? 'border-[#f3d078] bg-[#f3d078] text-stone-950 font-semibold'
                      : 'border-white/12 bg-[#13181e] text-stone-300 hover:border-white/30'
                  }`}
                >
                  {TIME_LABELS[t]}
                </button>
              ))}
            </div>
          </div>
        </div>

        <div className="mt-5 flex justify-end">
          <McButton onClick={onClose} className="px-5 py-2 text-xs">Fertig</McButton>
        </div>
      </div>
    </div>
  );
}
