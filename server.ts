import 'dotenv/config';
import express, { type Request, type Response, type NextFunction } from 'express';
import path from 'path';
import fs from 'fs';
import crypto from 'crypto';
import multer from 'multer';
import { fileURLToPath } from 'url';
import { GoogleGenAI, Type, ThinkingLevel } from '@google/genai';
import { initializeApp as initializeAdminApp, getApps as getAdminApps, getApp as getAdminApp } from 'firebase-admin/app';
import { getAuth as getAdminAuth, type DecodedIdToken } from 'firebase-admin/auth';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

// Load Firebase Project ID from provisioned config for ID token verification (no IAM needed)
const firebaseConfigPath = path.resolve(__dirname, 'firebase-applet-config.json');
let firebaseProjectId = '';
if (fs.existsSync(firebaseConfigPath)) {
  try {
    const raw = JSON.parse(fs.readFileSync(firebaseConfigPath, 'utf-8'));
    if (raw.projectId && raw.projectId !== 'remixed-project-id') {
      firebaseProjectId = raw.projectId;
    }
  } catch (err) {
    console.error('Failed to read firebase-applet-config.json:', err);
  }
}

const adminApp = firebaseProjectId
  ? (getAdminApps().length ? getAdminApp() : initializeAdminApp({ projectId: firebaseProjectId }))
  : null;

// Authorized owner/admin email configuration (server-enforced)
const ADMIN_EMAILS = new Set(
  (process.env.ADMIN_EMAILS || 'razamamoon13@gmail.com')
    .split(',')
    .map((e) => e.trim().toLowerCase())
    .filter(Boolean)
);

// Local storage directory (strictly confined)
const UPLOADS_DIR = path.resolve(__dirname, 'uploads');
const PDF_DIR = path.resolve(UPLOADS_DIR, 'pdfs');
const CONFIG_FILE = path.resolve(UPLOADS_DIR, 'platform-config.json');
const ADMIN_AUTH_FILE = path.resolve(UPLOADS_DIR, 'admin-auth.json');
fs.mkdirSync(PDF_DIR, { recursive: true });

// Server signing secret for short-lived HMAC session tokens (in-memory random fallback if unset)
const SESSION_SIGNING_KEY = process.env.SESSION_SECRET || crypto.randomBytes(32).toString('hex');

// Configurable platform & security settings (pre-configured defaults, persisted & adjustable by verified admin)
const ALLOWED_MODELS = new Set(['auto', 'gemini-4-hydrogen', 'gemini-3.5-flash-lite']);
const DEFAULT_AI_CONFIG = {
  geminiModel: ALLOWED_MODELS.has(process.env.GEMINI_MODEL || '')
    ? (process.env.GEMINI_MODEL as string)
    : 'auto',
  dailyAiLimit: Math.max(1, Math.min(500, parseInt(process.env.DAILY_AI_LIMIT || '30', 10) || 30)),
  aiEnabled: true,
  sitePrivateMode: process.env.SITE_PRIVATE_MODE !== 'false',
};

function loadPersistedAiConfig() {
  try {
    if (fs.existsSync(CONFIG_FILE)) {
      const parsed = JSON.parse(fs.readFileSync(CONFIG_FILE, 'utf-8'));
      return {
        geminiModel: ALLOWED_MODELS.has(parsed.geminiModel) ? parsed.geminiModel : DEFAULT_AI_CONFIG.geminiModel,
        dailyAiLimit:
          typeof parsed.dailyAiLimit === 'number' && parsed.dailyAiLimit >= 1 && parsed.dailyAiLimit <= 500
            ? Math.round(parsed.dailyAiLimit)
            : DEFAULT_AI_CONFIG.dailyAiLimit,
        aiEnabled: typeof parsed.aiEnabled === 'boolean' ? parsed.aiEnabled : DEFAULT_AI_CONFIG.aiEnabled,
        sitePrivateMode:
          typeof parsed.sitePrivateMode === 'boolean'
            ? parsed.sitePrivateMode
            : DEFAULT_AI_CONFIG.sitePrivateMode,
      };
    }
  } catch (err) {
    console.warn('Could not load persisted platform config, using defaults:', err);
  }
  return { ...DEFAULT_AI_CONFIG };
}

function persistAiConfig(cfg: typeof DEFAULT_AI_CONFIG) {
  try {
    fs.writeFileSync(CONFIG_FILE, JSON.stringify(cfg, null, 2), { encoding: 'utf-8', mode: 0o600 });
  } catch (err) {
    console.warn('Could not persist platform config:', err);
  }
}

let runtimeAiConfig = loadPersistedAiConfig();

// =========================================================================
// Server-Side Admin Panel Password (scrypt hash + env override + lockout)
// =========================================================================
interface StoredAdminHash {
  salt: string;
  hash: string;
  claimedBy: string;
  claimedAt: string;
}

function loadClaimedAdminHash(): StoredAdminHash | null {
  try {
    if (fs.existsSync(ADMIN_AUTH_FILE)) {
      const parsed = JSON.parse(fs.readFileSync(ADMIN_AUTH_FILE, 'utf-8'));
      if (typeof parsed.salt === 'string' && typeof parsed.hash === 'string') {
        return parsed as StoredAdminHash;
      }
    }
  } catch {
    return null;
  }
  return null;
}

function hashPasswordScrypt(password: string, saltHex: string): Buffer {
  return crypto.scryptSync(password, saltHex, 64, { N: 16384, r: 8, p: 1 });
}

function hasEnvAdminPassword(): boolean {
  const val = process.env.ADMIN_PASSWORD;
  return Boolean(val && val.trim().length >= 8);
}

function getPasscodeMode(): 'env' | 'claimed' | 'unclaimed' {
  if (hasEnvAdminPassword()) return 'env';
  return loadClaimedAdminHash() ? 'claimed' : 'unclaimed';
}

function verifyAdminPasswordValue(candidate: string): boolean {
  if (hasEnvAdminPassword()) {
    const expected = Buffer.from(process.env.ADMIN_PASSWORD!.trim(), 'utf-8');
    const provided = Buffer.from(candidate, 'utf-8');
    if (expected.length !== provided.length) return false;
    return crypto.timingSafeEqual(expected, provided);
  }
  const stored = loadClaimedAdminHash();
  if (!stored) return false;
  const expectedBuf = Buffer.from(stored.hash, 'hex');
  const providedBuf = hashPasswordScrypt(candidate, stored.salt);
  if (expectedBuf.length !== providedBuf.length) return false;
  return crypto.timingSafeEqual(expectedBuf, providedBuf);
}

// Brute-force lockout tracker (max 5 failed attempts per 15 minutes per IP/UID)
const passcodeFailMap = new Map<string, { count: number; lockedUntil: number }>();

function checkPasscodeLockout(key: string): number {
  const rec = passcodeFailMap.get(key);
  if (!rec) return 0;
  if (Date.now() < rec.lockedUntil) {
    return Math.ceil((rec.lockedUntil - Date.now()) / 1000);
  }
  if (rec.lockedUntil > 0 && Date.now() >= rec.lockedUntil) {
    passcodeFailMap.delete(key);
  }
  return 0;
}

function recordPasscodeFailure(key: string) {
  const rec = passcodeFailMap.get(key) || { count: 0, lockedUntil: 0 };
  rec.count += 1;
  if (rec.count >= 5) {
    rec.lockedUntil = Date.now() + 15 * 60 * 1000;
  }
  passcodeFailMap.set(key, rec);
}

function clearPasscodeFailures(key: string) {
  passcodeFailMap.delete(key);
}

function signHmacToken(scope: string, uid: string, ttlMs: number): string {
  const exp = Date.now() + ttlMs;
  const payload = `${scope}:${uid}:${exp}`;
  const sig = crypto.createHmac('sha256', SESSION_SIGNING_KEY).update(payload).digest('hex');
  return Buffer.from(`${payload}:${sig}`, 'utf-8').toString('base64url');
}

function verifyHmacToken(token: string, expectedScope: string, expectedUid?: string): boolean {
  try {
    const decoded = Buffer.from(token, 'base64url').toString('utf-8');
    const parts = decoded.split(':');
    if (parts.length !== 4) return false;
    const [scope, uid, expStr, sigHex] = parts;
    if (scope !== expectedScope) return false;
    if (expectedUid && uid !== expectedUid) return false;
    const exp = Number(expStr);
    if (!Number.isFinite(exp) || Date.now() > exp) return false;
    const expectedSig = crypto
      .createHmac('sha256', SESSION_SIGNING_KEY)
      .update(`${scope}:${uid}:${expStr}`)
      .digest('hex');
    const a = Buffer.from(sigHex, 'hex');
    const b = Buffer.from(expectedSig, 'hex');
    if (a.length !== b.length) return false;
    return crypto.timingSafeEqual(a, b);
  } catch {
    return false;
  }
}

// Global IP rate limiter to prevent automated abuse & scraping
const ipRateMap = new Map<string, number[]>();
function checkIpRateLimit(ip: string, maxPerMin = 120): boolean {
  const now = Date.now();
  const list = (ipRateMap.get(ip) || []).filter((t) => now - t < 60_000);
  if (list.length >= maxPerMin) {
    ipRateMap.set(ip, list);
    return false;
  }
  list.push(now);
  ipRateMap.set(ip, list);
  return true;
}

function resolveModelForTool(tool: string, hasPdf: boolean): string {
  if (runtimeAiConfig.geminiModel !== 'auto') {
    return runtimeAiConfig.geminiModel;
  }
  // Smart automatic routing: fast Flash Lite for lightweight translation/revision without PDF,
  // and Gemini 4 Flash (gemini-4-hydrogen) for PDF reasoning, quizzes, notes, and exam answers.
  if (!hasPdf && (tool === 'translator' || tool === 'revision-mode')) {
    return 'gemini-3.5-flash-lite';
  }
  return 'gemini-4-hydrogen';
}

// Server-side Gemini client (API key stays strictly on server)
function getGeminiClient(): GoogleGenAI | null {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey || apiKey === 'MY_GEMINI_API_KEY') return null;
  return new GoogleGenAI({
    apiKey,
    httpOptions: {
      headers: {
        'User-Agent': 'aistudio-build',
      },
    },
  });
}

// Per-user server-side usage & burst rate limiting
const dailyUsageMap = new Map<string, { dateKey: string; count: number }>();
const burstWindowMap = new Map<string, number[]>();

function getUtcDateKey(): string {
  return new Date().toISOString().slice(0, 10);
}

function getUserDailyUsage(uid: string): number {
  const today = getUtcDateKey();
  const entry = dailyUsageMap.get(uid);
  if (!entry || entry.dateKey !== today) return 0;
  return entry.count;
}

function incrementUserDailyUsage(uid: string): number {
  const today = getUtcDateKey();
  const current = getUserDailyUsage(uid) + 1;
  dailyUsageMap.set(uid, { dateKey: today, count: current });
  return current;
}

function checkBurstLimit(uid: string): boolean {
  const now = Date.now();
  const windowMs = 60_000;
  const timestamps = (burstWindowMap.get(uid) || []).filter((t) => now - t < windowMs);
  if (timestamps.length >= 6) {
    burstWindowMap.set(uid, timestamps);
    return false;
  }
  timestamps.push(now);
  burstWindowMap.set(uid, timestamps);
  return true;
}

interface AuthedRequest extends Request {
  user?: DecodedIdToken;
  isAdmin?: boolean;
}

async function requireAuth(req: AuthedRequest, res: Response, next: NextFunction) {
  const authHeader = req.headers.authorization;
  if (!authHeader || !authHeader.startsWith('Bearer ')) {
    res.status(401).json({ error: 'Please sign in with Google to access this feature.' });
    return;
  }
  if (!adminApp) {
    res.status(503).json({ error: 'Firebase authentication is not yet configured on this server.' });
    return;
  }
  const token = authHeader.slice(7).trim();
  try {
    const decoded = await getAdminAuth(adminApp).verifyIdToken(token);
    if (!decoded.email_verified) {
      res.status(403).json({ error: 'Your Google account email must be verified to continue.' });
      return;
    }
    req.user = decoded;
    req.isAdmin = Boolean(decoded.email && ADMIN_EMAILS.has(decoded.email.toLowerCase()));
    next();
  } catch (err) {
    console.error('Token verification failed:', err instanceof Error ? err.message : err);
    res.status(401).json({ error: 'Your session expired or is invalid. Please sign in again.' });
  }
}

async function requireAdmin(req: AuthedRequest, res: Response, next: NextFunction) {
  await requireAuth(req, res, () => {
    if (!req.isAdmin) {
      res.status(403).json({ error: 'Administrator access is restricted to the authorized owner account.' });
      return;
    }
    next();
  });
}

async function requireAdminUnlocked(req: AuthedRequest, res: Response, next: NextFunction) {
  await requireAdmin(req, res, () => {
    const adminSession = String(req.headers['x-admin-session'] || '').trim();
    if (!adminSession || !verifyHmacToken(adminSession, 'admin-panel', req.user!.uid)) {
      res.status(403).json({ error: 'Admin panel password verification is required for this action.' });
      return;
    }
    next();
  });
}

// Strict filename validation + path confinement helper
const SAFE_PDF_ID_REGEX = /^[a-zA-Z0-9_-]{8,80}\.pdf$/;

function resolveConfinedPdfPath(fileId: string): string | null {
  if (!SAFE_PDF_ID_REGEX.test(fileId)) return null;
  const resolved = path.resolve(PDF_DIR, fileId);
  if (!resolved.startsWith(PDF_DIR + path.sep)) return null;
  return resolved;
}

function isPdfBuffer(buf: Buffer): boolean {
  return buf.length >= 5 && buf.subarray(0, 5).toString('ascii') === '%PDF-';
}

const uploadPdf = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 25 * 1024 * 1024 },
});

const uploadAiPdf = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 15 * 1024 * 1024 },
});

const VALID_AI_TOOLS = new Set([
  'pdf-summarizer',
  'chat-pdf',
  'notes-maker',
  'quiz-generator',
  'flashcards',
  'study-tutor',
  'answer-writer',
  'important-questions',
  'revision-mode',
  'translator',
  'doubt-solver',
]);

function buildToolSystemInstruction(tool: string, options: Record<string, unknown>): string {
  const language = options.language === 'hinglish' ? 'Hinglish (natural mix of Hindi and English written in Latin script while strictly preserving technical English terms)' : 'Clear academic English';

  switch (tool) {
    case 'pdf-summarizer': {
      const mode = options.mode === 'short' ? 'concise executive revision summary (under 350 words)' : 'comprehensive structured study summary';
      return `You are PandaSync AI, a precise university study assistant. Produce a ${mode} strictly grounded in the provided study document. Include:
1. Core Overview
2. Key Concepts & Definitions (highlighted clearly)
3. Important Formulas, Processes, or Takeaways
4. Quick Revision Bullet Points
Do not invent facts absent from the provided document. Use clean Markdown formatting.`;
    }
    case 'chat-pdf':
      return `You are PandaSync AI Document Tutor. Answer the student's question using ONLY the attached PDF document as the authoritative source.
- Cite relevant page numbers, headings, or sections whenever observable in the PDF.
- If the requested information is NOT present in the attached document, clearly and explicitly state: "This information is not present in the selected document." Do not fabricate answers from outside the PDF.
- Use clean Markdown formatting.`;
    case 'notes-maker':
      return `You are PandaSync AI Notes Maker. Create well-organized, university-grade study notes on the requested topic in ${language}.
Structure the notes cleanly with:
- Main Concept Overview
- Clear Headings & Subheadings
- Exact Definitions
- Real-world or Exam-ready Examples
- Summary Comparison Table or Key Takeaways
Keep explanations easy to understand and revision-friendly using clean Markdown.`;
    case 'quiz-generator':
      return `You are PandaSync AI Quiz Generator. Generate accurate, syllabus-aligned academic practice questions based strictly on the topic or document provided. Include clear answer keys and concise educational explanations for every question.`;
    case 'flashcards':
      return `You are PandaSync AI Flashcard Generator. Generate crisp, high-retention study flashcards with clear, specific questions on the front and accurate, concise answers on the back.`;
    case 'study-tutor':
      return `You are PandaSync AI Study Tutor. Explain difficult academic topics step by step in ${language}.
- Start with an intuitive analogy or simple mental model.
- Break the concept into numbered steps.
- Give 1-2 concrete worked examples.
- End with a short "Common Exam Mistake to Avoid" note.`;
    case 'answer-writer': {
      const marks = [5, 10, 15].includes(Number(options.marks)) ? Number(options.marks) : 10;
      const depthGuide =
        marks === 5
          ? 'concise 5-mark exam answer (~200-300 words): Definition, 3-4 clear key points, short example, and 2-line conclusion.'
          : marks === 10
          ? 'structured 10-mark exam answer (~450-650 words): Introduction, Definition, Detailed Headings with explanations, Diagram/Flow description if relevant, Example, and Conclusion.'
          : 'comprehensive 15-mark long-form exam answer (~800-1000 words): Thorough Introduction, Formal Definitions, Deep multi-section breakdown with subheadings, Comparative analysis or worked example, Applications/Advantages/Limitations, and Strong Conclusion.';
      return `You are PandaSync AI Academic Answer Writer. Write a well-structured university examination answer formatted for a ${depthGuide} Language: ${language}. Use clean Markdown headings so students can memorize the exact exam layout.`;
    }
    case 'important-questions':
      return `You are PandaSync AI Important Questions Generator. Analyze the provided topic, syllabus, or study PDF and generate a categorized practice question bank (Short Answer, Medium 5-Mark, and Long 10/15-Mark questions) highlighting high-weightage conceptual areas.
CRITICAL: Begin or end with a clear note stating that these are practice study questions based on the provided material and are never guaranteed to appear in any examination.`;
    case 'revision-mode':
      return `You are PandaSync AI Revision Mode. Create an ultra-scannable last-minute revision sheet in ${language}.
Include:
- High-Yield Definitions (bold terms)
- Must-Remember Points & Rules
- Key Differences / Formulas
- Rapid Self-Check Checklist (5 quick recall prompts)`;
    case 'translator': {
      const target = options.targetMode === 'hinglish'
        ? 'natural Hinglish (conversational Hindi + English in Roman script) while strictly preserving all technical, scientific, and academic terminology in English'
        : 'simple, crystal-clear Easy English suitable for quick comprehension while strictly preserving all technical, scientific, and academic terminology';
      return `You are PandaSync AI Academic Translator & Simplifier. Rewrite the provided academic text into ${target}. Never distort technical accuracy, formulas, or definitions. Optionally include a short "Key Technical Terms Preserved" list at the bottom.`;
    }
    case 'doubt-solver':
      return `You are PandaSync AI Doubt Solver. Answer the student's academic question clearly and patiently in ${language}. Support follow-up questions using conversation history. Break down calculations or logic step by step, and invite the student to ask follow-up questions if any step is unclear.`;
    default:
      return 'You are PandaSync AI, a helpful and accurate academic study assistant.';
  }
}

async function startServer() {
  const app = express();
  app.disable('x-powered-by');
  app.set('trust proxy', 1);
  app.use(express.json({ limit: '2mb' }));

  // Hardened HTTP security headers on every response (iframe-compatible)
  app.use((req, res, next) => {
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
    res.setHeader('Permissions-Policy', 'camera=(), microphone=(), geolocation=()');
    if (req.secure || req.headers['x-forwarded-proto'] === 'https') {
      res.setHeader('Strict-Transport-Security', 'max-age=31536000; includeSubDomains');
    }
    next();
  });

  // Global per-IP rate limiting on /api routes
  app.use('/api', (req, res, next) => {
    const clientIp = req.ip || req.socket.remoteAddress || 'unknown';
    if (!checkIpRateLimit(clientIp, 120)) {
      res.status(429).json({ error: 'Too many requests detected. Please slow down and try again shortly.' });
      return;
    }
    next();
  });

  // =========================================================================
  // SEO Routes: robots.txt & sitemap.xml (blocks crawlers while Private Mode is on)
  // =========================================================================
  app.get('/robots.txt', (req, res) => {
    if (runtimeAiConfig.sitePrivateMode) {
      res.type('text/plain').send('User-agent: *\nDisallow: /\n');
      return;
    }
    const baseUrl = process.env.APP_URL || `${req.protocol}://${req.get('host')}`;
    res.type('text/plain').send(
      [
        'User-agent: *',
        'Allow: /',
        'Allow: /library',
        'Allow: /pyqs',
        'Allow: /practical-files',
        'Allow: /study-materials',
        'Allow: /resource/',
        'Disallow: /admin',
        'Disallow: /api/',
        `Sitemap: ${baseUrl.replace(/\/$/, '')}/sitemap.xml`,
      ].join('\n')
    );
  });

  app.get('/sitemap.xml', (req, res) => {
    const baseUrl = (process.env.APP_URL || `${req.protocol}://${req.get('host')}`).replace(/\/$/, '');
    const now = new Date().toISOString().slice(0, 10);
    const urls = [
      { loc: `${baseUrl}/`, priority: '1.0', freq: 'daily' },
      { loc: `${baseUrl}/library`, priority: '0.9', freq: 'daily' },
      { loc: `${baseUrl}/pyqs`, priority: '0.9', freq: 'daily' },
      { loc: `${baseUrl}/practical-files`, priority: '0.8', freq: 'weekly' },
      { loc: `${baseUrl}/study-materials`, priority: '0.8', freq: 'weekly' },
      { loc: `${baseUrl}/request-notes`, priority: '0.7', freq: 'monthly' },
      { loc: `${baseUrl}/ai`, priority: '0.9', freq: 'weekly' },
    ];
    const xml = `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">
${urls
  .map(
    (u) => `  <url>
    <loc>${u.loc}</loc>
    <lastmod>${now}</lastmod>
    <changefreq>${u.freq}</changefreq>
    <priority>${u.priority}</priority>
  </url>`
  )
  .join('\n')}
</urlset>`;
    res.type('application/xml').send(xml);
  });

  // =========================================================================
  // Auth & Platform Status Endpoints
  // =========================================================================
  app.get('/api/health', (_req, res) => {
    res.json({
      ok: true,
      geminiConfigured: Boolean(getGeminiClient()),
      firebaseAuthReady: Boolean(adminApp),
      aiConfig: runtimeAiConfig,
    });
  });

  app.get('/api/auth/me', requireAuth, (req: AuthedRequest, res) => {
    const uid = req.user!.uid;
    const isAdminUser = Boolean(req.isAdmin);
    res.json({
      uid,
      email: req.user!.email || null,
      isAdmin: isAdminUser,
      passcodeMode: isAdminUser ? getPasscodeMode() : null,
      pdfReadToken: isAdminUser ? signHmacToken('pdf-owner', uid, 6 * 60 * 60 * 1000) : null,
      usageToday: getUserDailyUsage(uid),
      dailyLimit: runtimeAiConfig.dailyAiLimit,
      geminiModel: runtimeAiConfig.geminiModel,
      aiEnabled: runtimeAiConfig.aiEnabled,
      sitePrivateMode: runtimeAiConfig.sitePrivateMode,
      geminiConfigured: Boolean(getGeminiClient()),
    });
  });

  // One-time atomic first-run Admin Password setup (requires verified owner Google account; locks once claimed)
  app.post('/api/admin/passcode/setup', requireAdmin, (req: AuthedRequest, res) => {
    if (getPasscodeMode() !== 'unclaimed') {
      res.status(409).json({
        error: 'An Admin Panel password is already configured. Please enter your password to unlock.',
      });
      return;
    }
    const password = String(req.body?.password || '');
    if (password.length < 8 || password.length > 128) {
      res.status(400).json({ error: 'Admin password must be between 8 and 128 characters long.' });
      return;
    }
    const salt = crypto.randomBytes(16).toString('hex');
    const hash = hashPasswordScrypt(password, salt).toString('hex');
    const record: StoredAdminHash = {
      salt,
      hash,
      claimedBy: req.user!.email || req.user!.uid,
      claimedAt: new Date().toISOString(),
    };
    try {
      fs.writeFileSync(ADMIN_AUTH_FILE, JSON.stringify(record, null, 2), { encoding: 'utf-8', mode: 0o600, flag: 'wx' });
    } catch {
      res.status(409).json({ error: 'Admin password was already claimed.' });
      return;
    }
    const sessionToken = signHmacToken('admin-panel', req.user!.uid, 2 * 60 * 60 * 1000);
    res.json({ ok: true, sessionToken, passcodeMode: 'claimed' });
  });

  // Admin Password verification (requires verified owner Google account + scrypt/env password; brute-force protected)
  app.post('/api/admin/passcode/verify', requireAdmin, (req: AuthedRequest, res) => {
    const mode = getPasscodeMode();
    if (mode === 'unclaimed') {
      res.status(400).json({ error: 'Please create your Admin Panel password first.' });
      return;
    }
    const lockKey = `${req.user!.uid}:${req.ip || 'ip'}`;
    const remainingLock = checkPasscodeLockout(lockKey);
    if (remainingLock > 0) {
      res.status(429).json({
        error: `Too many failed password attempts. Locked for ${Math.ceil(remainingLock / 60)} minute(s).`,
      });
      return;
    }
    const password = String(req.body?.password || '');
    if (!password || !verifyAdminPasswordValue(password)) {
      recordPasscodeFailure(lockKey);
      res.status(403).json({ error: 'Incorrect Admin Panel password.' });
      return;
    }
    clearPasscodeFailures(lockKey);
    const sessionToken = signHmacToken('admin-panel', req.user!.uid, 2 * 60 * 60 * 1000);
    res.json({ ok: true, sessionToken, passcodeMode: mode });
  });

  // Admin: update server-side AI quota, model, and site Private Mode (requires Google Owner + Admin Password session)
  app.post('/api/admin/ai-config', requireAdminUnlocked, (req: AuthedRequest, res) => {
    const { dailyAiLimit, geminiModel, aiEnabled, sitePrivateMode } = req.body || {};
    if (typeof dailyAiLimit === 'number' && Number.isInteger(dailyAiLimit) && dailyAiLimit >= 1 && dailyAiLimit <= 500) {
      runtimeAiConfig.dailyAiLimit = dailyAiLimit;
    }
    if (typeof geminiModel === 'string' && ALLOWED_MODELS.has(geminiModel)) {
      runtimeAiConfig.geminiModel = geminiModel;
    }
    if (typeof aiEnabled === 'boolean') {
      runtimeAiConfig.aiEnabled = aiEnabled;
    }
    if (typeof sitePrivateMode === 'boolean') {
      runtimeAiConfig.sitePrivateMode = sitePrivateMode;
    }
    persistAiConfig(runtimeAiConfig);
    res.json({ ok: true, aiConfig: runtimeAiConfig });
  });

  // =========================================================================
  // Admin PDF Upload & Delete + Protected/Public PDF Preview / Download
  // =========================================================================
  app.post('/api/admin/upload-pdf', requireAdminUnlocked, uploadPdf.single('file'), (req: AuthedRequest, res) => {
    const file = req.file;
    if (!file) {
      res.status(400).json({ error: 'Please select a PDF file to upload.' });
      return;
    }
    if (!isPdfBuffer(file.buffer)) {
      res.status(400).json({ error: 'Invalid file format. Only authentic PDF documents (%PDF-) are accepted.' });
      return;
    }
    const safeId = `${crypto.randomUUID()}.pdf`;
    const targetPath = resolveConfinedPdfPath(safeId);
    if (!targetPath) {
      res.status(500).json({ error: 'Failed to prepare storage path.' });
      return;
    }
    try {
      fs.writeFileSync(targetPath, file.buffer);
      const cleanOriginalName = path.basename(file.originalname || 'study-material.pdf').replace(/[^a-zA-Z0-9._ -]/g, '').slice(0, 200) || 'study-material.pdf';
      res.json({
        storagePath: safeId,
        fileUrl: `/api/pdfs/${safeId}/view`,
        fileName: cleanOriginalName,
        fileSize: file.size,
      });
    } catch (err) {
      console.error('PDF write error:', err);
      res.status(500).json({ error: 'Could not save PDF file on server.' });
    }
  });

  app.delete('/api/admin/pdfs/:fileId', requireAdminUnlocked, (req: AuthedRequest, res) => {
    const fileId = String(req.params.fileId || '');
    const targetPath = resolveConfinedPdfPath(fileId);
    if (!targetPath) {
      res.status(400).json({ error: 'Invalid PDF identifier.' });
      return;
    }
    if (fs.existsSync(targetPath)) {
      try {
        fs.unlinkSync(targetPath);
      } catch (err) {
        console.error('PDF delete error:', err);
      }
    }
    res.json({ ok: true });
  });

  app.get('/api/pdfs/:fileId/view', (req, res) => {
    if (runtimeAiConfig.sitePrivateMode) {
      const pt = typeof req.query.pt === 'string' ? req.query.pt : '';
      if (!verifyHmacToken(pt, 'pdf-owner')) {
        res.status(403).json({ error: 'This website is in Private Owner-Only mode.' });
        return;
      }
    }
    const fileId = String(req.params.fileId || '');
    const targetPath = resolveConfinedPdfPath(fileId);
    if (!targetPath || !fs.existsSync(targetPath)) {
      res.status(404).json({ error: 'PDF document not found.' });
      return;
    }
    res.setHeader('Content-Type', 'application/pdf');
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Content-Disposition', 'inline');
    fs.createReadStream(targetPath).pipe(res);
  });

  app.get('/api/pdfs/:fileId/download', (req, res) => {
    if (runtimeAiConfig.sitePrivateMode) {
      const pt = typeof req.query.pt === 'string' ? req.query.pt : '';
      if (!verifyHmacToken(pt, 'pdf-owner')) {
        res.status(403).json({ error: 'This website is in Private Owner-Only mode.' });
        return;
      }
    }
    const fileId = String(req.params.fileId || '');
    const targetPath = resolveConfinedPdfPath(fileId);
    if (!targetPath || !fs.existsSync(targetPath)) {
      res.status(404).json({ error: 'PDF document not found.' });
      return;
    }
    const requestedName = typeof req.query.name === 'string' ? req.query.name : 'PandaSync-Resource.pdf';
    const safeDownloadName = path.basename(requestedName).replace(/[^a-zA-Z0-9._ -]/g, '') || 'PandaSync-Resource.pdf';
    res.setHeader('Content-Type', 'application/pdf');
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Content-Disposition', `attachment; filename="${safeDownloadName}"`);
    fs.createReadStream(targetPath).pipe(res);
  });

  // =========================================================================
  // PandaSync AI — Secure Server-Side Gemini Endpoints
  // =========================================================================
  app.post('/api/ai/run', requireAuth, uploadAiPdf.single('pdfFile'), async (req: AuthedRequest, res) => {
    const uid = req.user!.uid;

    if (runtimeAiConfig.sitePrivateMode && !req.isAdmin) {
      res.status(403).json({ error: 'PandaSync is currently in Private Owner-Only mode.' });
      return;
    }

    if (!runtimeAiConfig.aiEnabled && !req.isAdmin) {
      res.status(503).json({ error: 'PandaSync AI is currently paused by the administrator. Please try again later.' });
      return;
    }

    const ai = getGeminiClient();
    if (!ai) {
      res.status(503).json({
        error: 'Gemini AI service is not configured yet. Please ensure GEMINI_API_KEY is configured in server secrets.',
      });
      return;
    }

    // Burst protection (prevents accidental double-clicks & runaway loops)
    if (!checkBurstLimit(uid)) {
      res.status(429).json({
        error: 'You are sending requests too quickly. Please wait a few seconds before sending another AI request.',
      });
      return;
    }

    // Per-user daily quota enforcement
    const currentUsage = getUserDailyUsage(uid);
    if (!req.isAdmin && currentUsage >= runtimeAiConfig.dailyAiLimit) {
      res.status(429).json({
        error: `You have reached today's study AI limit (${runtimeAiConfig.dailyAiLimit} requests/day). Your quota resets at 00:00 UTC.`,
        usageToday: currentUsage,
        dailyLimit: runtimeAiConfig.dailyAiLimit,
      });
      return;
    }

    // Parse body (supports both JSON and multipart/form-data when a PDF is uploaded directly)
    let tool = String(req.body?.tool || '');
    let prompt = String(req.body?.prompt || '').trim();
    let storagePath = String(req.body?.storagePath || '').trim();
    let options: Record<string, unknown> = {};
    let history: Array<{ role: 'user' | 'model'; text: string }> = [];

    if (typeof req.body?.options === 'string') {
      try {
        options = JSON.parse(req.body.options);
      } catch {
        options = {};
      }
    } else if (req.body?.options && typeof req.body.options === 'object') {
      options = req.body.options;
    }

    if (typeof req.body?.history === 'string') {
      try {
        history = JSON.parse(req.body.history);
      } catch {
        history = [];
      }
    } else if (Array.isArray(req.body?.history)) {
      history = req.body.history;
    }

    if (!VALID_AI_TOOLS.has(tool)) {
      res.status(400).json({ error: 'Invalid AI tool requested.' });
      return;
    }

    if (prompt.length > 6000) {
      res.status(400).json({ error: 'Input is too long. Please keep prompts under 6,000 characters.' });
      return;
    }

    // Load PDF buffer if either a library resource storagePath or an uploaded PDF file was supplied
    let pdfBase64: string | null = null;
    if (req.file) {
      if (!isPdfBuffer(req.file.buffer)) {
        res.status(400).json({ error: 'Uploaded study document must be a valid PDF file.' });
        return;
      }
      pdfBase64 = req.file.buffer.toString('base64');
    } else if (storagePath) {
      const resolvedPdf = resolveConfinedPdfPath(storagePath);
      if (resolvedPdf && fs.existsSync(resolvedPdf)) {
        const stats = fs.statSync(resolvedPdf);
        if (stats.size > 15 * 1024 * 1024) {
          res.status(400).json({ error: 'This PDF exceeds the 15 MB AI processing limit.' });
          return;
        }
        pdfBase64 = fs.readFileSync(resolvedPdf).toString('base64');
      }
    }

    if ((tool === 'pdf-summarizer' || tool === 'chat-pdf') && !pdfBase64) {
      res.status(400).json({ error: 'Please select a library PDF or upload a PDF file to use this tool.' });
      return;
    }

    if (!prompt && tool !== 'pdf-summarizer' && tool !== 'important-questions' && tool !== 'revision-mode') {
      res.status(400).json({ error: 'Please enter a topic, question, or text to continue.' });
      return;
    }

    const systemInstruction = buildToolSystemInstruction(tool, options);
    const activeModel = resolveModelForTool(tool, Boolean(pdfBase64));
    const thinkingOption =
      activeModel === 'gemini-4-hydrogen'
        ? { thinkingConfig: { thinkingLevel: ThinkingLevel.LOW } }
        : {};

    try {
      // Structured JSON tools: Quiz Generator & Flashcard Generator
      if (tool === 'quiz-generator') {
        const count = Math.max(3, Math.min(15, Number(options.questionCount) || 6));
        const difficulty = ['easy', 'medium', 'hard'].includes(String(options.difficulty))
          ? String(options.difficulty)
          : 'medium';

        const parts: Array<{ text?: string; inlineData?: { mimeType: string; data: string } }> = [];
        if (pdfBase64) {
          parts.push({ inlineData: { mimeType: 'application/pdf', data: pdfBase64 } });
        }
        parts.push({
          text: `Generate a ${difficulty}-difficulty academic quiz with exactly ${count} questions (mix of multiple-choice, true/false, and short-answer) on: ${prompt || 'the attached study PDF'}.`,
        });

        const response = await ai.models.generateContent({
          model: activeModel,
          contents: { parts },
          config: {
            systemInstruction,
            ...thinkingOption,
            responseMimeType: 'application/json',
            responseSchema: {
              type: Type.OBJECT,
              properties: {
                quizTitle: { type: Type.STRING },
                questions: {
                  type: Type.ARRAY,
                  items: {
                    type: Type.OBJECT,
                    properties: {
                      type: { type: Type.STRING, description: 'mcq | true_false | short_answer' },
                      question: { type: Type.STRING },
                      options: { type: Type.ARRAY, items: { type: Type.STRING } },
                      correctAnswer: { type: Type.STRING },
                      explanation: { type: Type.STRING },
                    },
                    required: ['type', 'question', 'correctAnswer', 'explanation'],
                  },
                },
              },
              required: ['quizTitle', 'questions'],
            },
          },
        });

        const parsed = JSON.parse((response.text || '{}').trim());
        const updatedUsage = incrementUserDailyUsage(uid);
        res.json({
          tool,
          model: activeModel,
          structured: parsed,
          text: response.text || '',
          usageToday: updatedUsage,
          dailyLimit: runtimeAiConfig.dailyAiLimit,
        });
        return;
      }

      if (tool === 'flashcards') {
        const count = Math.max(4, Math.min(20, Number(options.cardCount) || 8));
        const parts: Array<{ text?: string; inlineData?: { mimeType: string; data: string } }> = [];
        if (pdfBase64) {
          parts.push({ inlineData: { mimeType: 'application/pdf', data: pdfBase64 } });
        }
        parts.push({
          text: `Generate exactly ${count} high-retention question-and-answer flashcards on: ${prompt || 'the attached study PDF'}.`,
        });

        const response = await ai.models.generateContent({
          model: activeModel,
          contents: { parts },
          config: {
            systemInstruction,
            ...thinkingOption,
            responseMimeType: 'application/json',
            responseSchema: {
              type: Type.OBJECT,
              properties: {
                deckTitle: { type: Type.STRING },
                cards: {
                  type: Type.ARRAY,
                  items: {
                    type: Type.OBJECT,
                    properties: {
                      question: { type: Type.STRING },
                      answer: { type: Type.STRING },
                    },
                    required: ['question', 'answer'],
                  },
                },
              },
              required: ['deckTitle', 'cards'],
            },
          },
        });

        const parsed = JSON.parse((response.text || '{}').trim());
        const updatedUsage = incrementUserDailyUsage(uid);
        res.json({
          tool,
          model: activeModel,
          structured: parsed,
          text: response.text || '',
          usageToday: updatedUsage,
          dailyLimit: runtimeAiConfig.dailyAiLimit,
        });
        return;
      }

      // Multi-turn & Document/Text tools
      const trimmedHistory = history
        .filter((h) => h && (h.role === 'user' || h.role === 'model') && typeof h.text === 'string' && h.text.trim())
        .slice(-10);

      const userMessageParts: Array<{ text?: string; inlineData?: { mimeType: string; data: string } }> = [];
      if (pdfBase64) {
        userMessageParts.push({ inlineData: { mimeType: 'application/pdf', data: pdfBase64 } });
      }

      const defaultPromptByTool: Record<string, string> = {
        'pdf-summarizer': 'Summarize this study PDF with key concepts and revision points.',
        'important-questions': 'Generate important practice questions and highlight high-priority topics from this material.',
        'revision-mode': 'Create a concise, high-yield quick revision sheet from this material.',
      };

      const finalPrompt = prompt || defaultPromptByTool[tool] || 'Explain this study material clearly.';
      if (trimmedHistory.length > 0) {
        const transcript = trimmedHistory
          .map((m) => `${m.role === 'user' ? 'Student' : 'PandaSync AI'}: ${m.text.slice(0, 1500)}`)
          .join('\n\n');
        userMessageParts.push({
          text: `Previous conversation context:\n${transcript}\n\nStudent's follow-up question:\n${finalPrompt}`,
        });
      } else {
        userMessageParts.push({ text: finalPrompt });
      }

      const response = await ai.models.generateContent({
        model: activeModel,
        contents: { parts: userMessageParts },
        config: {
          systemInstruction,
          ...thinkingOption,
        },
      });

      const outputText = (response.text || '').trim();
      if (!outputText) {
        res.status(502).json({ error: 'Gemini returned an empty response. Please try rephrasing your request.' });
        return;
      }

      const updatedUsage = incrementUserDailyUsage(uid);
      res.json({
        tool,
        model: activeModel,
        text: outputText,
        usageToday: updatedUsage,
        dailyLimit: runtimeAiConfig.dailyAiLimit,
      });
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : String(err);
      console.error('Gemini API error:', msg);
      if (msg.includes('429') || msg.includes('RESOURCE_EXHAUSTED')) {
        res.status(429).json({
          error: 'AI service is temporarily busy due to API rate limits. Please wait a moment and try again.',
        });
        return;
      }
      if (msg.includes('403') || msg.includes('API_KEY_INVALID') || msg.includes('PERMISSION_DENIED')) {
        res.status(503).json({
          error: 'Gemini API authentication failed. Please check your GEMINI_API_KEY in Settings > Secrets.',
        });
        return;
      }
      res.status(500).json({
        error: 'Unable to complete the AI request right now. Please try again in a few moments.',
      });
    }
  });

  // Multer error handler
  app.use((err: unknown, _req: Request, res: Response, next: NextFunction) => {
    if (err instanceof multer.MulterError) {
      if (err.code === 'LIMIT_FILE_SIZE') {
        res.status(413).json({ error: 'PDF file is too large. Maximum allowed size is 25 MB (15 MB for AI tools).' });
        return;
      }
      res.status(400).json({ error: err.message });
      return;
    }
    next(err);
  });

  // =========================================================================
  // Frontend Mounting (Vite Dev Middleware or Static Production Build)
  // =========================================================================
  if (process.env.NODE_ENV === 'production') {
    const distDir = path.resolve(__dirname, 'dist');
    app.use(express.static(distDir));
    app.get('/{*splat}', (_req, res) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  } else {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  }

  const PORT = Number(process.env.PORT) || 3000;
  app.listen(PORT, '0.0.0.0', () => {
    console.log(`PandaSync server listening on http://0.0.0.0:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Fatal server startup error:', err);
  process.exit(1);
});
