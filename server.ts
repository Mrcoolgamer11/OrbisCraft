import 'dotenv/config';
import cookieParser from 'cookie-parser';
import crypto from 'node:crypto';
import fs from 'node:fs';
import http from 'node:http';
import path from 'node:path';
import express from 'express';
import nodemailer from 'nodemailer';
import { WebSocket, WebSocketServer } from 'ws';

const PORT = Number(process.env.PORT || 3000);
const HOST = process.env.HOST || '0.0.0.0';
const IS_PROD = process.env.NODE_ENV === 'production';
const APP_URL = (process.env.APP_URL || `http://localhost:${PORT}`).replace(/\/+$/, '');
const SMTP_REQUIRE_VERIFY = process.env.SMTP_REQUIRE_VERIFY === 'true';
const DATA_DIR = path.resolve(process.env.DATA_DIR || path.join(process.cwd(), 'data'));
const USERS_FILE = path.join(DATA_DIR, 'users.json');
const SESSIONS_FILE = path.join(DATA_DIR, 'sessions.json');
const ROOMS_FILE = path.join(DATA_DIR, 'rooms.json');
const ROOM_EDITS_DIR = path.join(DATA_DIR, 'worlds');
const SESSION_COOKIE = 'orbiscraft_session';

const SAFE_ID_RE = /^[a-zA-Z0-9_-]{1,48}$/;
const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;
const USERNAME_RE = /^[a-zA-Z0-9_-]{3,20}$/;
const ALLOWED_BIOMES = new Set([
  'emerald_grove',
  'howling_sands',
  'whisperfrost',
  'devastated_lands',
  'cherry_grove',
  'lush_deep_dark',
]);
const ALLOWED_TIMES = new Set(['morning', 'day', 'sunset', 'night']);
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

fs.mkdirSync(ROOM_EDITS_DIR, { recursive: true });

// ---------------------------------------------------------------------------
// Safe JSON persistence helpers
// ---------------------------------------------------------------------------
function readJsonSafe<T>(filePath: string, fallback: T): T {
  try {
    if (!fs.existsSync(filePath)) return fallback;
    const raw = fs.readFileSync(filePath, 'utf8');
    return JSON.parse(raw) as T;
  } catch {
    return fallback;
  }
}

function writeJsonAtomic(filePath: string, data: unknown) {
  const dir = path.dirname(filePath);
  fs.mkdirSync(dir, { recursive: true });
  const tmp = `${filePath}.${crypto.randomBytes(4).toString('hex')}.tmp`;
  fs.writeFileSync(tmp, JSON.stringify(data, null, 2), 'utf8');
  fs.renameSync(tmp, filePath);
}

function roomEditsPath(roomId: string): string {
  if (!SAFE_ID_RE.test(roomId)) throw new Error('Invalid roomId');
  const resolved = path.resolve(ROOM_EDITS_DIR, `${roomId}.json`);
  if (!resolved.startsWith(ROOM_EDITS_DIR + path.sep)) {
    throw new Error('Path traversal blocked');
  }
  return resolved;
}

// ---------------------------------------------------------------------------
// Password & token cryptography
// ---------------------------------------------------------------------------
function hashPassword(password: string): string {
  const salt = crypto.randomBytes(16).toString('hex');
  const derived = crypto.scryptSync(password, salt, 64).toString('hex');
  return `${salt}:${derived}`;
}

function verifyPassword(password: string, stored: string): boolean {
  const parts = stored.split(':');
  if (parts.length !== 2) return false;
  const [salt, keyHex] = parts;
  const keyBuf = Buffer.from(keyHex, 'hex');
  const derived = crypto.scryptSync(password, salt, keyBuf.length);
  if (derived.length !== keyBuf.length) return false;
  return crypto.timingSafeEqual(derived, keyBuf);
}

const TOKEN_PEPPER = process.env.SESSION_SECRET || '';

function sha256(value: string): string {
  if (TOKEN_PEPPER) {
    return crypto.createHmac('sha256', TOKEN_PEPPER).update(value).digest('hex');
  }
  return crypto.createHash('sha256').update(value).digest('hex');
}

function escapeHtml(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function randomToken(bytes = 32): string {
  return crypto.randomBytes(bytes).toString('hex');
}

function randomVerifyCode(): string {
  return String(crypto.randomInt(100000, 999999));
}

// ---------------------------------------------------------------------------
// SMTP Mailer (strictly server-side env config)
// ---------------------------------------------------------------------------
const smtpConfigured = Boolean(process.env.SMTP_HOST && process.env.SMTP_USER && process.env.SMTP_PASS);
const mailFrom = process.env.SMTP_FROM || process.env.SMTP_USER || 'noreply@orbiscraft.local';

const transporter = smtpConfigured
  ? nodemailer.createTransport({
      host: process.env.SMTP_HOST,
      port: Number(process.env.SMTP_PORT || 587),
      secure: process.env.SMTP_SECURE === 'true',
      auth: {
        user: process.env.SMTP_USER,
        pass: process.env.SMTP_PASS,
      },
    })
  : null;

async function sendMailSafe(
  to: string,
  subject: string,
  text: string,
  html: string,
): Promise<{ sent: boolean; reason?: string }> {
  if (!transporter) {
    return { sent: false, reason: 'SMTP_NOT_CONFIGURED' };
  }
  try {
    await transporter.sendMail({ from: mailFrom, to, subject, text, html });
    return { sent: true };
  } catch (err) {
    console.error('[SMTP] Fehler beim Versand:', err instanceof Error ? err.message : String(err));
    return { sent: false, reason: 'SMTP_SEND_FAILED' };
  }
}

// ---------------------------------------------------------------------------
// Data models
// ---------------------------------------------------------------------------
interface UserRecord {
  id: string;
  username: string;
  email: string;
  passwordHash: string;
  avatarColor: string;
  verified: boolean;
  verifyCodeHash?: string;
  verifyExpires?: number;
  resetTokenHash?: string;
  resetExpires?: number;
  createdAt: number;
  rpgSave?: Record<string, unknown>;
}

interface SessionRecord {
  userId: string;
  createdAt: number;
  expiresAt: number;
}

interface RoomRecord {
  id: string;
  name: string;
  biome: string;
  seed: number;
  createdBy: string;
  createdAt: number;
  description: string;
}

const DEFAULT_ROOMS: RoomRecord[] = [
  {
    id: 'smaragdhain-hauptwelt',
    name: 'Smaragdhain-Hauptwelt',
    biome: 'emerald_grove',
    seed: 4218,
    createdBy: 'OrbisCraft',
    createdAt: Date.now(),
    description: 'Offener Abenteuer-Server mit Kweebec-Dorf, Höhlen und Quests.',
  },
  {
    id: 'heulende-sande',
    name: 'Oase der Heulenden Sande',
    biome: 'howling_sands',
    seed: 7134,
    createdBy: 'OrbisCraft',
    createdAt: Date.now(),
    description: 'Wüsten-Canyons, Feran-Pavillon und gebänderte Terrakotta.',
  },
  {
    id: 'whisperfrost-nord',
    name: 'Whisperfrost Außenposten',
    biome: 'whisperfrost',
    seed: 9021,
    createdBy: 'OrbisCraft',
    createdAt: Date.now(),
    description: 'Verschneite Taiga-Gipfel, Packeis und Outlander-Hütten.',
  },
];

let users: UserRecord[] = readJsonSafe<UserRecord[]>(USERS_FILE, []);
let sessions: Record<string, SessionRecord> = readJsonSafe<Record<string, SessionRecord>>(SESSIONS_FILE, {});
let rooms: RoomRecord[] = readJsonSafe<RoomRecord[]>(ROOMS_FILE, DEFAULT_ROOMS);
if (rooms.length === 0) {
  rooms = [...DEFAULT_ROOMS];
  writeJsonAtomic(ROOMS_FILE, rooms);
}

// Cleanup expired sessions on boot
const nowBoot = Date.now();
for (const [k, s] of Object.entries(sessions)) {
  if (s.expiresAt < nowBoot) delete sessions[k];
}
writeJsonAtomic(SESSIONS_FILE, sessions);

function publicUser(u: UserRecord) {
  return {
    id: u.id,
    username: u.username,
    email: u.email,
    avatarColor: u.avatarColor,
    verified: u.verified,
    createdAt: u.createdAt,
  };
}

// ---------------------------------------------------------------------------
// Rate limiter (per IP + bucket)
// ---------------------------------------------------------------------------
const rateBuckets = new Map<string, number[]>();
function checkRateLimit(bucket: string, key: string, maxRequests: number, windowMs: number): boolean {
  const fullKey = `${bucket}:${key}`;
  const now = Date.now();
  const arr = (rateBuckets.get(fullKey) || []).filter((t) => now - t < windowMs);
  if (arr.length >= maxRequests) {
    rateBuckets.set(fullKey, arr);
    return false;
  }
  arr.push(now);
  rateBuckets.set(fullKey, arr);
  return true;
}

// Periodically prune stale rate-limit buckets to bound memory usage
setInterval(() => {
  const now = Date.now();
  for (const [key, timestamps] of rateBuckets.entries()) {
    const active = timestamps.filter((t) => now - t < 15 * 60 * 1000);
    if (active.length === 0) rateBuckets.delete(key);
    else rateBuckets.set(key, active);
  }
}, 5 * 60 * 1000).unref();

// ---------------------------------------------------------------------------
// Express App (Caddy reverse-proxy compatible)
// ---------------------------------------------------------------------------
const app = express();
app.set('trust proxy', 1);
app.use(express.json({ limit: '512kb' }));
app.use(cookieParser());

// Basic security headers (no X-Frame-Options so AI Studio preview iframe works cleanly)
app.use((_req, res, next) => {
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
  next();
});

// Origin check for cookie-authenticated mutating requests (CSRF protection)
function verifySameOrigin(req: express.Request, res: express.Response, next: express.NextFunction) {
  const method = req.method.toUpperCase();
  if (method === 'GET' || method === 'HEAD' || method === 'OPTIONS') {
    next();
    return;
  }
  const authHeader = req.headers.authorization;
  if (typeof authHeader === 'string' && authHeader.startsWith('Bearer ')) {
    next();
    return;
  }
  const origin = req.headers.origin;
  if (!origin) {
    next();
    return;
  }
  try {
    const originHost = new URL(origin).host.toLowerCase();
    const expectedHost = String(req.headers['x-forwarded-host'] || req.headers.host || '')
      .split(',')[0]
      .trim()
      .toLowerCase();
    if (expectedHost && originHost === expectedHost) {
      next();
      return;
    }
    if (APP_URL) {
      const appHost = new URL(APP_URL).host.toLowerCase();
      if (originHost === appHost) {
        next();
        return;
      }
    }
  } catch {
    // Malformed origin rejected below
  }
  res.status(403).json({ error: 'Ungültige Anfragequelle (Origin).' });
}

app.use('/api', verifySameOrigin);

function extractToken(req: express.Request): string | null {
  const auth = req.headers.authorization;
  if (typeof auth === 'string' && auth.startsWith('Bearer ')) {
    return auth.slice(7).trim();
  }
  const cookie = req.cookies?.[SESSION_COOKIE];
  if (typeof cookie === 'string' && cookie.length > 0) return cookie;
  return null;
}

function getAuthUser(req: express.Request): { user: UserRecord; tokenHash: string } | null {
  const token = extractToken(req);
  if (!token) return null;
  const tokenHash = sha256(token);
  const sess = sessions[tokenHash];
  if (!sess || sess.expiresAt < Date.now()) {
    if (sess) {
      delete sessions[tokenHash];
      writeJsonAtomic(SESSIONS_FILE, sessions);
    }
    return null;
  }
  const user = users.find((u) => u.id === sess.userId);
  if (!user) return null;
  return { user, tokenHash };
}

function getAuthUserFromToken(token?: string | null): UserRecord | null {
  if (!token) return null;
  const sess = sessions[sha256(token)];
  if (!sess || sess.expiresAt < Date.now()) return null;
  return users.find((u) => u.id === sess.userId) ?? null;
}

function issueSession(req: express.Request, res: express.Response, userId: string): string {
  const token = randomToken(32);
  const tokenHash = sha256(token);
  sessions[tokenHash] = {
    userId,
    createdAt: Date.now(),
    expiresAt: Date.now() + 1000 * 60 * 60 * 24 * 14, // 14 Tage
  };
  writeJsonAtomic(SESSIONS_FILE, sessions);

  const isHttps = req.secure || req.headers['x-forwarded-proto'] === 'https';
  res.cookie(SESSION_COOKIE, token, {
    httpOnly: true,
    secure: isHttps,
    sameSite: isHttps ? 'none' : 'lax',
    partitioned: isHttps,
    maxAge: 1000 * 60 * 60 * 24 * 14,
    path: '/',
  });
  return token;
}

function clientIp(req: express.Request): string {
  return String(req.ip || req.socket.remoteAddress || 'unknown');
}

// Health check for Docker / Caddy
app.get('/api/health', (_req, res) => {
  res.json({
    ok: true,
    service: 'orbiscraft',
    smtpConfigured,
    requireEmailVerification: SMTP_REQUIRE_VERIFY,
    rooms: rooms.length,
    onlinePlayers: totalOnlinePlayers(),
  });
});

// Status & SMTP capability
app.get('/api/auth/me', (req, res) => {
  const auth = getAuthUser(req);
  res.json({
    user: auth ? publicUser(auth.user) : null,
    smtpConfigured,
    requireEmailVerification: SMTP_REQUIRE_VERIFY,
    rpgSave: auth?.user.rpgSave ?? null,
  });
});

app.post('/api/auth/register', async (req, res) => {
  if (!checkRateLimit('register', clientIp(req), 12, 15 * 60 * 1000)) {
    res.status(429).json({ error: 'Zu viele Registrierungsversuche. Bitte warte kurz.' });
    return;
  }

  const username = String(req.body?.username ?? '').trim();
  const email = String(req.body?.email ?? '').trim().toLowerCase();
  const password = String(req.body?.password ?? '');

  if (!USERNAME_RE.test(username)) {
    res.status(400).json({ error: 'Benutzername: 3–20 Zeichen (Buchstaben, Zahlen, _ oder -).' });
    return;
  }
  if (!EMAIL_RE.test(email)) {
    res.status(400).json({ error: 'Bitte gib eine gültige E-Mail-Adresse ein.' });
    return;
  }
  if (password.length < 8) {
    res.status(400).json({ error: 'Das Passwort muss mindestens 8 Zeichen lang sein.' });
    return;
  }
  if (users.some((u) => u.email === email)) {
    res.status(409).json({ error: 'Diese E-Mail-Adresse ist bereits registriert.' });
    return;
  }
  if (users.some((u) => u.username.toLowerCase() === username.toLowerCase())) {
    res.status(409).json({ error: 'Dieser Benutzername ist bereits vergeben.' });
    return;
  }

  const verifyCode = randomVerifyCode();
  const newUser: UserRecord = {
    id: crypto.randomUUID(),
    username,
    email,
    passwordHash: hashPassword(password),
    avatarColor: AVATAR_COLORS[users.length % AVATAR_COLORS.length],
    verified: !SMTP_REQUIRE_VERIFY && !smtpConfigured ? true : false,
    verifyCodeHash: sha256(verifyCode),
    verifyExpires: Date.now() + 1000 * 60 * 30,
    createdAt: Date.now(),
  };

  users.push(newUser);
  writeJsonAtomic(USERS_FILE, users);

  const safeUsernameHtml = escapeHtml(username);
  const mailRes = await sendMailSafe(
    email,
    'OrbisCraft — Bitte bestätige deine E-Mail',
    `Hallo ${username},\n\ndein Bestätigungscode für OrbisCraft lautet: ${verifyCode}\nDer Code ist 30 Minuten gültig.\n\nOder öffne: ${APP_URL}`,
    `<div style="font-family:sans-serif;max-width:480px;margin:0 auto;padding:20px;background:#111921;color:#f3f4f6;border-radius:10px">
      <h2 style="margin-top:0;color:#f3d078">Willkommen bei OrbisCraft, ${safeUsernameHtml}!</h2>
      <p>Bitte bestätige deine E-Mail-Adresse mit folgendem Code:</p>
      <div style="font-size:28px;font-weight:700;letter-spacing:6px;background:#1e293b;padding:12px 18px;border-radius:8px;text-align:center;color:#f3d078">${verifyCode}</div>
      <p style="font-size:12px;color:#9ca3af;margin-top:16px">Der Code ist 30 Minuten gültig.</p>
    </div>`,
  );

  const token = issueSession(req, res, newUser.id);
  res.status(201).json({
    user: publicUser(newUser),
    token,
    mailSent: mailRes.sent,
    smtpConfigured,
    message: mailRes.sent
      ? 'Konto erstellt! Wir haben dir einen Bestätigungscode per E-Mail geschickt.'
      : smtpConfigured
        ? 'Konto erstellt, aber die E-Mail konnte nicht zugestellt werden. Bitte SMTP prüfen.'
        : 'Konto erstellt! Hinweis: SMTP ist noch nicht in .env konfiguriert – du kannst direkt spielen.',
  });
});

app.post('/api/auth/login', (req, res) => {
  if (!checkRateLimit('login', clientIp(req), 20, 15 * 60 * 1000)) {
    res.status(429).json({ error: 'Zu viele Anmeldeversuche. Bitte warte kurz.' });
    return;
  }

  const identifier = String(req.body?.identifier ?? '').trim().toLowerCase();
  const password = String(req.body?.password ?? '');
  const user = users.find(
    (u) => u.email === identifier || u.username.toLowerCase() === identifier,
  );

  if (!user || !verifyPassword(password, user.passwordHash)) {
    res.status(401).json({ error: 'Benutzername/E-Mail oder Passwort ist falsch.' });
    return;
  }
  if (SMTP_REQUIRE_VERIFY && !user.verified) {
    res.status(403).json({
      error: 'Bitte bestätige zuerst deine E-Mail-Adresse.',
      needsVerification: true,
    });
    return;
  }

  const token = issueSession(req, res, user.id);
  res.json({
    user: publicUser(user),
    token,
    rpgSave: user.rpgSave ?? null,
    smtpConfigured,
  });
});

app.post('/api/auth/logout', (req, res) => {
  const token = extractToken(req);
  if (token) {
    delete sessions[sha256(token)];
    writeJsonAtomic(SESSIONS_FILE, sessions);
  }
  const isHttps = req.secure || req.headers['x-forwarded-proto'] === 'https';
  res.clearCookie(SESSION_COOKIE, {
    path: '/',
    httpOnly: true,
    secure: isHttps,
    sameSite: isHttps ? 'none' : 'lax',
  });
  res.json({ ok: true });
});

app.post('/api/auth/verify', (req, res) => {
  const auth = getAuthUser(req);
  if (!auth) {
    res.status(401).json({ error: 'Bitte melde dich zuerst an.' });
    return;
  }
  const code = String(req.body?.code ?? '').trim();
  const u = auth.user;
  if (u.verified) {
    res.json({ user: publicUser(u), message: 'Bereits bestätigt.' });
    return;
  }
  if (!u.verifyCodeHash || !u.verifyExpires || Date.now() > u.verifyExpires) {
    res.status(400).json({ error: 'Code abgelaufen. Bitte fordere einen neuen an.' });
    return;
  }
  if (sha256(code) !== u.verifyCodeHash) {
    res.status(400).json({ error: 'Ungültiger Bestätigungscode.' });
    return;
  }
  u.verified = true;
  u.verifyCodeHash = undefined;
  u.verifyExpires = undefined;
  writeJsonAtomic(USERS_FILE, users);
  res.json({ user: publicUser(u), message: 'E-Mail erfolgreich bestätigt!' });
});

app.post('/api/auth/resend-verification', async (req, res) => {
  if (!checkRateLimit('resend', clientIp(req), 5, 15 * 60 * 1000)) {
    res.status(429).json({ error: 'Bitte warte kurz bevor du einen neuen Code anforderst.' });
    return;
  }
  const auth = getAuthUser(req);
  if (!auth) {
    res.status(401).json({ error: 'Nicht angemeldet.' });
    return;
  }
  const verifyCode = randomVerifyCode();
  auth.user.verifyCodeHash = sha256(verifyCode);
  auth.user.verifyExpires = Date.now() + 1000 * 60 * 30;
  writeJsonAtomic(USERS_FILE, users);

  const mailRes = await sendMailSafe(
    auth.user.email,
    'OrbisCraft — Neuer Bestätigungscode',
    `Dein neuer Code lautet: ${verifyCode}`,
    `<p>Dein neuer OrbisCraft-Bestätigungscode lautet: <strong>${verifyCode}</strong></p>`,
  );
  res.json({
    mailSent: mailRes.sent,
    smtpConfigured,
    message: mailRes.sent
      ? 'Neuer Code wurde per E-Mail gesendet.'
      : 'SMTP ist noch nicht auf dem Server konfiguriert.',
  });
});

app.post('/api/auth/forgot-password', async (req, res) => {
  if (!checkRateLimit('forgot', clientIp(req), 6, 15 * 60 * 1000)) {
    res.status(429).json({ error: 'Zu viele Anfragen. Bitte warte kurz.' });
    return;
  }
  const email = String(req.body?.email ?? '').trim().toLowerCase();
  const user = users.find((u) => u.email === email);
  if (!smtpConfigured) {
    res.json({
      mailSent: false,
      smtpConfigured: false,
      message: 'SMTP ist auf dem Server noch nicht konfiguriert. Bitte trage SMTP-Daten in .env ein.',
    });
    return;
  }
  if (user) {
    const resetToken = randomToken(20);
    user.resetTokenHash = sha256(resetToken);
    user.resetExpires = Date.now() + 1000 * 60 * 60;
    writeJsonAtomic(USERS_FILE, users);
    const safeNameHtml = escapeHtml(user.username);
    await sendMailSafe(
      user.email,
      'OrbisCraft — Passwort zurücksetzen',
      `Hallo ${user.username},\n\ndu kannst dein Passwort mit diesem Token zurücksetzen:\n${resetToken}\n\nGültig für 60 Minuten.`,
      `<div style="font-family:sans-serif;max-width:480px;margin:0 auto;padding:20px;background:#111921;color:#f3f4f6;border-radius:10px">
        <h2 style="margin-top:0;color:#f3d078">Passwort zurücksetzen</h2>
        <p>Hallo ${safeNameHtml}, nutze folgenden Reset-Token in OrbisCraft:</p>
        <div style="font-family:monospace;font-size:13px;background:#1e293b;padding:12px;border-radius:8px;word-break:break-all;color:#f3d078">${resetToken}</div>
        <p style="font-size:12px;color:#9ca3af;margin-top:16px">Der Token ist 60 Minuten gültig.</p>
      </div>`,
    );
  }
  // Neutral response prevents account enumeration
  res.json({
    mailSent: true,
    smtpConfigured: true,
    message: 'Falls diese E-Mail existiert, haben wir einen Reset-Token gesendet.',
  });
});

app.post('/api/auth/reset-password', (req, res) => {
  if (!checkRateLimit('reset', clientIp(req), 10, 15 * 60 * 1000)) {
    res.status(429).json({ error: 'Zu viele Versuche. Bitte warte kurz.' });
    return;
  }
  const resetToken = String(req.body?.token ?? '').trim();
  const newPassword = String(req.body?.password ?? '');
  if (!resetToken || newPassword.length < 8) {
    res.status(400).json({ error: 'Token und ein Passwort mit mind. 8 Zeichen sind erforderlich.' });
    return;
  }
  const hash = sha256(resetToken);
  const user = users.find(
    (u) => u.resetTokenHash === hash && u.resetExpires && u.resetExpires > Date.now(),
  );
  if (!user) {
    res.status(400).json({ error: 'Reset-Token ist ungültig oder abgelaufen.' });
    return;
  }
  user.passwordHash = hashPassword(newPassword);
  user.resetTokenHash = undefined;
  user.resetExpires = undefined;
  writeJsonAtomic(USERS_FILE, users);

  // Revoke all old sessions for this user
  for (const [k, s] of Object.entries(sessions)) {
    if (s.userId === user.id) delete sessions[k];
  }
  writeJsonAtomic(SESSIONS_FILE, sessions);
  res.json({ ok: true, message: 'Passwort geändert! Du kannst dich jetzt anmelden.' });
});

app.put('/api/auth/profile', (req, res) => {
  const auth = getAuthUser(req);
  if (!auth) {
    res.status(401).json({ error: 'Nicht angemeldet.' });
    return;
  }
  const color = String(req.body?.avatarColor ?? '');
  if (AVATAR_COLORS.includes(color)) {
    auth.user.avatarColor = color;
    writeJsonAtomic(USERS_FILE, users);
  }
  res.json({ user: publicUser(auth.user) });
});

app.put('/api/auth/rpg-save', (req, res) => {
  const auth = getAuthUser(req);
  if (!auth) {
    res.status(401).json({ error: 'Nicht angemeldet.' });
    return;
  }
  const body = req.body;
  if (!body || typeof body !== 'object' || Array.isArray(body)) {
    res.status(400).json({ error: 'Ungültiger Speicherstand.' });
    return;
  }
  const serialized = JSON.stringify(body);
  if (serialized.length > 128 * 1024) {
    res.status(413).json({ error: 'Speicherstand ist zu groß.' });
    return;
  }
  const clean: Record<string, unknown> = {};
  for (const [k, v] of Object.entries(body as Record<string, unknown>)) {
    if (k === '__proto__' || k === 'constructor' || k === 'prototype') continue;
    clean[k] = v;
  }
  auth.user.rpgSave = clean;
  writeJsonAtomic(USERS_FILE, users);
  res.json({ ok: true });
});

app.delete('/api/auth/account', (req, res) => {
  const auth = getAuthUser(req);
  if (!auth) {
    res.status(401).json({ error: 'Nicht angemeldet.' });
    return;
  }
  users = users.filter((u) => u.id !== auth.user.id);
  for (const [k, s] of Object.entries(sessions)) {
    if (s.userId === auth.user.id) delete sessions[k];
  }
  writeJsonAtomic(USERS_FILE, users);
  writeJsonAtomic(SESSIONS_FILE, sessions);
  const isHttps = req.secure || req.headers['x-forwarded-proto'] === 'https';
  res.clearCookie(SESSION_COOKIE, {
    path: '/',
    httpOnly: true,
    secure: isHttps,
    sameSite: isHttps ? 'none' : 'lax',
  });
  res.json({ ok: true });
});

// ---------------------------------------------------------------------------
// Multiplayer Rooms REST API
// ---------------------------------------------------------------------------
interface LiveClient {
  id: string;
  ws: WebSocket;
  roomId: string;
  username: string;
  avatarColor: string;
  authenticated: boolean;
  x: number;
  y: number;
  z: number;
  yaw: number;
  pitch: number;
  lastChat: number;
  lastMove: number;
}

const roomClients = new Map<string, Set<LiveClient>>();
const roomEditsCache = new Map<string, Record<string, number>>();
const roomChatHistory = new Map<string, { id: string; author: string; color: string; text: string; ts: number; system?: boolean }[]>();
const roomTimeMap = new Map<string, string>();
const dirtyRooms = new Set<string>();

function totalOnlinePlayers(): number {
  let total = 0;
  for (const set of roomClients.values()) total += set.size;
  return total;
}

function getRoomEdits(roomId: string): Record<string, number> {
  if (!roomEditsCache.has(roomId)) {
    try {
      roomEditsCache.set(roomId, readJsonSafe<Record<string, number>>(roomEditsPath(roomId), {}));
    } catch {
      roomEditsCache.set(roomId, {});
    }
  }
  return roomEditsCache.get(roomId)!;
}

function flushDirtyRooms() {
  for (const roomId of dirtyRooms) {
    try {
      writeJsonAtomic(roomEditsPath(roomId), getRoomEdits(roomId));
    } catch (err) {
      console.error('[WorldSave]', err);
    }
  }
  dirtyRooms.clear();
}

// Flush dirty room edits periodically (debounced disk writes)
setInterval(flushDirtyRooms, 2500).unref();

app.get('/api/rooms', (_req, res) => {
  res.json({
    rooms: rooms.map((r) => ({
      ...r,
      online: roomClients.get(r.id)?.size ?? 0,
    })),
    totalOnline: totalOnlinePlayers(),
  });
});

app.post('/api/rooms', (req, res) => {
  if (!checkRateLimit('rooms', clientIp(req), 10, 10 * 60 * 1000)) {
    res.status(429).json({ error: 'Bitte warte kurz bevor du einen weiteren Server erstellst.' });
    return;
  }
  const auth = getAuthUser(req);
  const name = String(req.body?.name ?? '').trim().slice(0, 36);
  const biome = String(req.body?.biome ?? 'emerald_grove');
  const seed = Math.max(1, Math.min(999999, Math.floor(Number(req.body?.seed) || Math.floor(1000 + Math.random() * 8999))));
  const description = String(req.body?.description ?? '').trim().slice(0, 100) || 'Eigene Multiplayer-Welt';

  if (name.length < 3) {
    res.status(400).json({ error: 'Der Weltname muss mindestens 3 Zeichen lang sein.' });
    return;
  }
  if (!ALLOWED_BIOMES.has(biome)) {
    res.status(400).json({ error: 'Ungültiges Biom.' });
    return;
  }
  if (rooms.length >= 24) {
    res.status(400).json({ error: 'Maximale Anzahl an Server-Welten (24) erreicht.' });
    return;
  }

  const baseSlug = name
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '')
    .slice(0, 28) || 'welt';
  const id = `${baseSlug}-${crypto.randomBytes(2).toString('hex')}`;
  const room: RoomRecord = {
    id,
    name,
    biome,
    seed,
    createdBy: auth ? auth.user.username : 'Gast',
    createdAt: Date.now(),
    description,
  };
  rooms.push(room);
  writeJsonAtomic(ROOMS_FILE, rooms);
  res.status(201).json({ room: { ...room, online: 0 } });
});

// ---------------------------------------------------------------------------
// HTTP Server + WebSocket Multiplayer (/ws on same port 3000)
// ---------------------------------------------------------------------------
const server = http.createServer(app);
const wss = new WebSocketServer({ noServer: true, maxPayload: 32 * 1024 });

server.on('upgrade', (req, socket, head) => {
  const urlPath = (req.url || '').split('?')[0];
  if (urlPath !== '/ws') return;
  wss.handleUpgrade(req, socket, head, (ws) => {
    wss.emit('connection', ws, req);
  });
});

function broadcastRoom(roomId: string, payload: unknown, exceptId?: string) {
  const set = roomClients.get(roomId);
  if (!set) return;
  const raw = JSON.stringify(payload);
  for (const c of set) {
    if (c.id === exceptId) continue;
    if (c.ws.readyState === WebSocket.OPEN) {
      c.ws.send(raw);
    }
  }
}

function pushChat(roomId: string, entry: { id: string; author: string; color: string; text: string; ts: number; system?: boolean }) {
  const hist = roomChatHistory.get(roomId) || [];
  hist.push(entry);
  if (hist.length > 40) hist.splice(0, hist.length - 40);
  roomChatHistory.set(roomId, hist);
  broadcastRoom(roomId, { type: 'chat:message', message: entry });
}

function parseCookieHeader(cookieHeader?: string): Record<string, string> {
  const out: Record<string, string> = {};
  if (!cookieHeader) return out;
  for (const part of cookieHeader.split(';')) {
    const idx = part.indexOf('=');
    if (idx === -1) continue;
    const k = part.slice(0, idx).trim();
    const v = part.slice(idx + 1).trim();
    out[k] = decodeURIComponent(v);
  }
  return out;
}

wss.on('connection', (ws, req) => {
  let client: LiveClient | null = null;
  const cookies = parseCookieHeader(req.headers.cookie);

  const leaveCurrentRoom = () => {
    if (!client) return;
    const set = roomClients.get(client.roomId);
    if (set) {
      set.delete(client);
      if (set.size === 0) roomClients.delete(client.roomId);
    }
    broadcastRoom(client.roomId, { type: 'player:left', id: client.id });
    pushChat(client.roomId, {
      id: crypto.randomUUID(),
      author: 'Server',
      color: '#9ca3af',
      text: `${client.username} hat die Welt verlassen.`,
      ts: Date.now(),
      system: true,
    });
    client = null;
  };

  ws.on('message', (data) => {
    let msg: Record<string, unknown>;
    try {
      msg = JSON.parse(String(data));
    } catch {
      return;
    }

    const type = String(msg.type || '');

    if (type === 'join') {
      leaveCurrentRoom();
      const roomId = String(msg.roomId || '');
      const room = rooms.find((r) => r.id === roomId);
      if (!room) {
        ws.send(JSON.stringify({ type: 'error', message: 'Welt nicht gefunden.' }));
        return;
      }

      const token = typeof msg.token === 'string' && msg.token ? msg.token : cookies[SESSION_COOKIE];
      const user = getAuthUserFromToken(token);
      const guestFallback = String(msg.guestName || 'Wanderer').replace(/[^a-zA-Z0-9 äöüÄÖÜß_-]/g, '').trim().slice(0, 18) || 'Wanderer';
      const username = user ? user.username : `${guestFallback}`;
      const avatarColor = user
        ? user.avatarColor
        : AVATAR_COLORS[Math.floor(Math.random() * AVATAR_COLORS.length)];

      client = {
        id: crypto.randomUUID(),
        ws,
        roomId: room.id,
        username,
        avatarColor,
        authenticated: Boolean(user),
        x: 0.5,
        y: 18,
        z: 12.5,
        yaw: 0,
        pitch: 0,
        lastChat: 0,
        lastMove: 0,
      };

      let set = roomClients.get(room.id);
      if (!set) {
        set = new Set();
        roomClients.set(room.id, set);
      }
      set.add(client);

      const otherPlayers = Array.from(set)
        .filter((p) => p.id !== client!.id)
        .map((p) => ({
          id: p.id,
          username: p.username,
          avatarColor: p.avatarColor,
          x: p.x,
          y: p.y,
          z: p.z,
          yaw: p.yaw,
          pitch: p.pitch,
        }));

      ws.send(
        JSON.stringify({
          type: 'init',
          playerId: client.id,
          username: client.username,
          avatarColor: client.avatarColor,
          room,
          timeOfDay: roomTimeMap.get(room.id) || null,
          players: otherPlayers,
          edits: getRoomEdits(room.id),
          chatHistory: roomChatHistory.get(room.id) || [],
        }),
      );

      broadcastRoom(
        room.id,
        {
          type: 'player:joined',
          player: {
            id: client.id,
            username: client.username,
            avatarColor: client.avatarColor,
            x: client.x,
            y: client.y,
            z: client.z,
            yaw: client.yaw,
            pitch: client.pitch,
          },
        },
        client.id,
      );

      pushChat(room.id, {
        id: crypto.randomUUID(),
        author: 'Server',
        color: '#9ca3af',
        text: `${client.username} hat ${room.name} betreten.`,
        ts: Date.now(),
        system: true,
      });
      return;
    }

    if (!client) return;

    if (type === 'move') {
      const now = Date.now();
      if (now - client.lastMove < 25) return;
      client.lastMove = now;
      const x = Number(msg.x);
      const y = Number(msg.y);
      const z = Number(msg.z);
      const yaw = Number(msg.yaw);
      const pitch = Number(msg.pitch);
      if (![x, y, z, yaw, pitch].every(Number.isFinite)) return;
      client.x = x;
      client.y = y;
      client.z = z;
      client.yaw = yaw;
      client.pitch = pitch;
      broadcastRoom(
        client.roomId,
        { type: 'player:moved', id: client.id, x, y, z, yaw, pitch },
        client.id,
      );
      return;
    }

    if (type === 'block:set') {
      const x = Math.floor(Number(msg.x));
      const y = Math.floor(Number(msg.y));
      const z = Math.floor(Number(msg.z));
      const blockId = Math.floor(Number(msg.blockId));
      if (![x, y, z, blockId].every(Number.isFinite)) return;
      if (y < 1 || y >= 40 || blockId < 0 || blockId > 50) return;

      const edits = getRoomEdits(client.roomId);
      edits[`${x},${y},${z}`] = blockId;
      dirtyRooms.add(client.roomId);
      broadcastRoom(
        client.roomId,
        { type: 'block:updated', x, y, z, blockId, by: client.id },
        client.id,
      );
      return;
    }

    if (type === 'time:set') {
      const t = String(msg.time || '');
      if (!ALLOWED_TIMES.has(t)) return;
      roomTimeMap.set(client.roomId, t);
      broadcastRoom(client.roomId, { type: 'time:updated', time: t });
      return;
    }

    if (type === 'chat:send') {
      const now = Date.now();
      if (now - client.lastChat < 450) return;
      client.lastChat = now;
      const text = String(msg.text || '').trim().slice(0, 200);
      if (!text) return;

      if (text.startsWith('/')) {
        const [cmd, arg] = text.slice(1).split(/\s+/);
        if (cmd === 'help') {
          ws.send(
            JSON.stringify({
              type: 'chat:message',
              message: {
                id: crypto.randomUUID(),
                author: 'Server',
                color: '#f3d078',
                text: 'Befehle: /help · /list · /time <morning|day|sunset|night>',
                ts: now,
                system: true,
              },
            }),
          );
          return;
        }
        if (cmd === 'list') {
          const names = Array.from(roomClients.get(client.roomId) || [])
            .map((p) => p.username)
            .join(', ');
          ws.send(
            JSON.stringify({
              type: 'chat:message',
              message: {
                id: crypto.randomUUID(),
                author: 'Server',
                color: '#f3d078',
                text: `Online hier: ${names}`,
                ts: now,
                system: true,
              },
            }),
          );
          return;
        }
        if (cmd === 'time' && ALLOWED_TIMES.has(arg || '')) {
          roomTimeMap.set(client.roomId, arg);
          broadcastRoom(client.roomId, { type: 'time:updated', time: arg });
          pushChat(client.roomId, {
            id: crypto.randomUUID(),
            author: 'Server',
            color: '#9ca3af',
            text: `${client.username} stellte die Tageszeit auf ${arg}.`,
            ts: now,
            system: true,
          });
          return;
        }
      }

      pushChat(client.roomId, {
        id: crypto.randomUUID(),
        author: client.username,
        color: client.avatarColor,
        text,
        ts: now,
      });
    }
  });

  ws.on('close', leaveCurrentRoom);
  ws.on('error', leaveCurrentRoom);
});

// ---------------------------------------------------------------------------
// Static frontend (production) OR Vite middleware (dev)
// ---------------------------------------------------------------------------
async function bootstrap() {
  if (!IS_PROD) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: {
        middlewareMode: true,
        hmr: false,
        watch: null,
        allowedHosts: true,
        ws: { server, path: '/__vite_hmr' },
      },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(process.cwd(), 'dist');
    app.use(express.static(distDir, { index: false }));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  server.listen(PORT, HOST, () => {
    console.log(`[OrbisCraft] Server läuft auf http://${HOST}:${PORT} (SMTP: ${smtpConfigured ? 'aktiv' : 'nicht konfiguriert'})`);
  });

  const gracefulShutdown = () => {
    console.log('[OrbisCraft] Beende sauber und speichere ausstehende Weltänderungen...');
    flushDirtyRooms();
    wss.close();
    server.close(() => process.exit(0));
    setTimeout(() => process.exit(0), 4000).unref();
  };
  process.once('SIGTERM', gracefulShutdown);
  process.once('SIGINT', gracefulShutdown);
}

bootstrap().catch((err) => {
  console.error('[OrbisCraft] Startfehler:', err);
  process.exit(1);
});
