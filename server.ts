import express from 'express';
import type { Request, Response, NextFunction } from 'express';
import path from 'node:path';
import fs from 'node:fs';
import crypto from 'node:crypto';
import multer from 'multer';
import dotenv from 'dotenv';
import { db, initDatabase } from './server/db.ts';
import {
  hashPassword,
  verifyPassword,
  signAccessToken,
  signRefreshToken,
  verifyToken,
  requireAuth,
  requireAdmin,
  rateLimit,
  isAllowedImageMime,
  isAllowedDocumentMime,
  sanitizeFilename,
  type AuthenticatedRequest,
} from './server/security.ts';
import {
  getProviderStatus,
  analyzeCropImageWithVision,
  processMultimodalInput,
} from './server/aiProvider.ts';
import {
  extractTextFromBuffer,
  ingestKnowledgeDocument,
  retrieveRelevantChunks,
} from './server/rag.ts';
import {
  getWeatherForLocation,
  getMarketPrices,
  calculateRevenueEstimate,
} from './server/integrations.ts';
import { coordinateMultiAgentAdvice } from './server/agents.ts';

dotenv.config();
initDatabase();

const app = express();
app.set('trust proxy', 1);
const PORT = Number(process.env.PORT || 3000);

// Baseline security headers (preserving iframe embed compatibility)
app.use((_req: Request, res: Response, next: NextFunction) => {
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
  next();
});

// Strict origin-checked CORS (never wildcard * for authenticated endpoints)
app.use((req: Request, res: Response, next: NextFunction) => {
  const origin = req.headers.origin;
  const allowedList = (process.env.ALLOWED_ORIGINS || 'http://localhost:3000,http://localhost:5173')
    .split(',')
    .map((s) => s.trim())
    .filter(Boolean);
  if (process.env.APP_URL) allowedList.push(process.env.APP_URL.trim().replace(/\/$/, ''));

  const hostHeader = (req.headers['x-forwarded-host'] as string | undefined) || req.headers.host;
  const hostOrigin = hostHeader ? `https://${hostHeader}` : '';
  const httpHostOrigin = hostHeader ? `http://${hostHeader}` : '';

  if (!origin || allowedList.includes(origin) || origin === hostOrigin || origin === httpHostOrigin) {
    if (origin) {
      res.setHeader('Access-Control-Allow-Origin', origin);
      res.setHeader('Vary', 'Origin');
    }
    res.setHeader('Access-Control-Allow-Methods', 'GET,POST,PUT,DELETE,OPTIONS');
    res.setHeader('Access-Control-Allow-Headers', 'Content-Type, Authorization');
  }
  if (req.method === 'OPTIONS') {
    res.status(204).end();
    return;
  }
  next();
});

app.use(express.json({ limit: '4mb' }));

const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 5 * 1024 * 1024 },
});

const baseDataDir = process.env.DATA_DIR
  ? path.resolve(process.env.DATA_DIR)
  : path.resolve(process.cwd(), 'data');
const uploadsDir = path.resolve(baseDataDir, 'uploads');
if (!fs.existsSync(uploadsDir)) {
  fs.mkdirSync(uploadsDir, { recursive: true });
}

// Serve uploaded pest/soil files safely without directory traversal or cross-user leakage
app.get('/api/uploads/:filename', requireAuth, (req: AuthenticatedRequest, res: Response) => {
  const safe = sanitizeFilename(String(req.params.filename));
  const resolved = path.resolve(uploadsDir, safe);
  if (!resolved.startsWith(uploadsDir + path.sep) || !fs.existsSync(resolved)) {
    res.status(404).json({ error: 'File not found.' });
    return;
  }

  if (req.user!.role !== 'admin') {
    const parts = safe.split('_');
    if (safe.startsWith('pest_')) {
      const ownerId = Number(parts[1]);
      if (!Number.isFinite(ownerId) || ownerId !== req.user!.id) {
        res.status(403).json({ error: 'Access denied.' });
        return;
      }
    } else if (safe.startsWith('soil_')) {
      const farmId = Number(parts[1]);
      const owned = Number.isFinite(farmId)
        ? db.prepare('SELECT id FROM farms WHERE id = ? AND user_id = ?').get(farmId, req.user!.id)
        : undefined;
      if (!owned) {
        res.status(403).json({ error: 'Access denied.' });
        return;
      }
    } else {
      res.status(403).json({ error: 'Access denied.' });
      return;
    }
  }

  const ext = path.extname(resolved).toLowerCase();
  const isImage = ['.jpg', '.jpeg', '.png', '.webp'].includes(ext);
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('Content-Disposition', `${isImage ? 'inline' : 'attachment'}; filename="${safe}"`);
  res.sendFile(resolved);
});

// ==================== HEALTH ====================
app.get(['/api/health', '/healthz'], (_req: Request, res: Response) => {
  try {
    const dbCheck = db.prepare('SELECT 1 as ok').get() as { ok: number };
    const status = getProviderStatus();
    res.json({
      status: 'healthy',
      runtime: 'express-sqlite',
      database: dbCheck.ok === 1 ? 'connected' : 'degraded',
      port: PORT,
      timestamp: new Date().toISOString(),
      providers: status,
    });
  } catch {
    res.status(500).json({ status: 'unhealthy' });
  }
});

// ==================== AUTHENTICATION ====================
app.post('/api/auth/register', rateLimit(15, 60_000), (req: Request, res: Response) => {
  const { full_name, email, phone, password, state, district, village, preferred_language } = req.body || {};
  if (!full_name || !email || !phone || !password || !state || !district || !village) {
    res.status(400).json({ error: 'All registration fields are required.' });
    return;
  }
  if (typeof password !== 'string' || password.length < 6) {
    res.status(400).json({ error: 'Password must be at least 6 characters.' });
    return;
  }
  const normalizedEmail = String(email).trim().toLowerCase();
  const existing = db.prepare('SELECT id FROM users WHERE email = ?').get(normalizedEmail);
  if (existing) {
    res.status(409).json({ error: 'An account with this email already exists.' });
    return;
  }

  const hash = hashPassword(password);
  const insertUser = db
    .prepare(
      `INSERT INTO users (full_name, email, phone, password_hash, role, state, district, village)
       VALUES (?, ?, ?, ?, 'farmer', ?, ?, ?)`
    )
    .run(
      String(full_name).trim(),
      normalizedEmail,
      String(phone).trim(),
      hash,
      String(state).trim(),
      String(district).trim(),
      String(village).trim()
    );
  const userId = Number(insertUser.lastInsertRowid);

  db.prepare(
    `INSERT INTO farmer_profiles (user_id, preferred_language, farming_experience, total_land_area)
     VALUES (?, ?, 1, 0)`
  ).run(userId, preferred_language ? String(preferred_language) : 'English');

  db.prepare(
    `INSERT INTO notifications (user_id, title, message, notification_type)
     VALUES (?, 'Welcome to KrishiMitra', 'Add your farm plot and crop details to receive personalized weather, irrigation, and market advisories.', 'milestone')`
  ).run(userId);

  const userObj = {
    id: userId,
    full_name: String(full_name).trim(),
    email: normalizedEmail,
    phone: String(phone).trim(),
    role: 'farmer' as const,
    state: String(state).trim(),
    district: String(district).trim(),
    village: String(village).trim(),
  };

  res.status(201).json({
    access_token: signAccessToken(userObj),
    refresh_token: signRefreshToken(userObj),
    token_type: 'bearer',
    user: userObj,
  });
});

app.post('/api/auth/login', rateLimit(20, 60_000), (req: Request, res: Response) => {
  const { email, password } = req.body || {};
  if (!email || !password) {
    res.status(400).json({ error: 'Email and password are required.' });
    return;
  }
  const normalizedEmail = String(email).trim().toLowerCase();
  const user = db
    .prepare('SELECT id, full_name, email, phone, password_hash, role, state, district, village, is_active FROM users WHERE email = ?')
    .get(normalizedEmail) as
    | {
        id: number;
        full_name: string;
        email: string;
        phone: string;
        password_hash: string;
        role: 'farmer' | 'admin';
        state: string;
        district: string;
        village: string;
        is_active: number;
      }
    | undefined;

  if (!user || !verifyPassword(String(password), user.password_hash)) {
    res.status(401).json({ error: 'Invalid email or password.' });
    return;
  }
  if (user.is_active !== 1) {
    res.status(403).json({ error: 'Account has been deactivated by an administrator.' });
    return;
  }

  const userObj = {
    id: user.id,
    full_name: user.full_name,
    email: user.email,
    phone: user.phone,
    role: user.role,
    state: user.state,
    district: user.district,
    village: user.village,
  };

  res.json({
    access_token: signAccessToken(userObj),
    refresh_token: signRefreshToken(userObj),
    token_type: 'bearer',
    user: userObj,
  });
});

app.post('/api/auth/refresh', (req: Request, res: Response) => {
  const { refresh_token } = req.body || {};
  if (!refresh_token) {
    res.status(400).json({ error: 'Refresh token is required.' });
    return;
  }
  try {
    const payload = verifyToken(String(refresh_token));
    if (payload.type !== 'refresh') {
      res.status(401).json({ error: 'Invalid refresh token.' });
      return;
    }
    const user = db
      .prepare('SELECT id, email, role, is_active FROM users WHERE id = ?')
      .get(payload.sub) as { id: number; email: string; role: 'farmer' | 'admin'; is_active: number } | undefined;
    if (!user || user.is_active !== 1) {
      res.status(401).json({ error: 'Account not found.' });
      return;
    }
    res.json({
      access_token: signAccessToken(user),
      token_type: 'bearer',
    });
  } catch {
    res.status(401).json({ error: 'Refresh token expired or invalid.' });
  }
});

app.post('/api/auth/forgot-password', rateLimit(10, 60_000), (req: Request, res: Response) => {
  const { email } = req.body || {};
  if (!email) {
    res.status(400).json({ error: 'Email is required.' });
    return;
  }
  const normalizedEmail = String(email).trim().toLowerCase();
  const user = db.prepare('SELECT id FROM users WHERE email = ?').get(normalizedEmail) as { id: number } | undefined;
  let resetTokenPreview: string | undefined;
  if (user) {
    const token = crypto.randomBytes(16).toString('hex');
    const expires = new Date(Date.now() + 30 * 60_000).toISOString();
    db.prepare('UPDATE users SET reset_token = ?, reset_token_expires = ? WHERE id = ?').run(token, expires, user.id);
    if (process.env.NODE_ENV !== 'production') {
      resetTokenPreview = token;
    }
  }
  res.json({
    message: 'If an account matches that email, a password reset token has been generated.',
    ...(resetTokenPreview ? { demo_reset_token: resetTokenPreview } : {}),
  });
});

app.post('/api/auth/reset-password', rateLimit(10, 60_000), (req: Request, res: Response) => {
  const { email, reset_token, new_password } = req.body || {};
  if (!email || !reset_token || !new_password || String(new_password).length < 6) {
    res.status(400).json({ error: 'Valid email, reset token, and new password (6+ chars) are required.' });
    return;
  }
  const normalizedEmail = String(email).trim().toLowerCase();
  const user = db
    .prepare('SELECT id, reset_token, reset_token_expires FROM users WHERE email = ?')
    .get(normalizedEmail) as { id: number; reset_token: string | null; reset_token_expires: string | null } | undefined;

  if (
    !user ||
    !user.reset_token ||
    user.reset_token !== String(reset_token).trim() ||
    !user.reset_token_expires ||
    new Date(user.reset_token_expires).getTime() < Date.now()
  ) {
    res.status(400).json({ error: 'Invalid or expired reset token.' });
    return;
  }

  db.prepare("UPDATE users SET password_hash = ?, reset_token = NULL, reset_token_expires = NULL, updated_at = datetime('now') WHERE id = ?").run(
    hashPassword(String(new_password)),
    user.id
  );
  res.json({ message: 'Password updated successfully. You may now sign in.' });
});

// ==================== FIRST-RUN ADMIN BOOTSTRAP ====================
app.get('/api/admin/bootstrap-status', (_req: Request, res: Response) => {
  const adminRow = db.prepare("SELECT COUNT(*) as c FROM users WHERE role = 'admin'").get() as { c: number };
  res.json({
    hasAdmin: adminRow.c > 0,
    envPasscodeConfigured: Boolean(process.env.ADMIN_BOOT_PASSCODE),
  });
});

app.post('/api/admin/bootstrap', rateLimit(5, 60_000), (req: Request, res: Response) => {
  const adminRow = db.prepare("SELECT COUNT(*) as c FROM users WHERE role = 'admin'").get() as { c: number };
  if (adminRow.c > 0) {
    res.status(403).json({ error: 'Admin account is already initialized. Please sign in with your admin credentials.' });
    return;
  }
  const { full_name, email, password, passcode } = req.body || {};
  const envPass = process.env.ADMIN_BOOT_PASSCODE?.trim();
  if (envPass && passcode !== envPass) {
    res.status(403).json({ error: 'Invalid admin bootstrap passcode.' });
    return;
  }
  if (!full_name || !email || !password || String(password).length < 8) {
    res.status(400).json({ error: 'Full name, email, and password (8+ chars) are required.' });
    return;
  }

  const normalizedEmail = String(email).trim().toLowerCase();
  const existing = db.prepare('SELECT id FROM users WHERE email = ?').get(normalizedEmail);
  if (existing) {
    res.status(409).json({ error: 'Email already registered.' });
    return;
  }

  const insert = db
    .prepare(
      `INSERT INTO users (full_name, email, phone, password_hash, role, state, district, village)
       VALUES (?, ?, '0000000000', ?, 'admin', 'National', 'HQ', 'Admin Desk')`
    )
    .run(String(full_name).trim(), normalizedEmail, hashPassword(String(password)));

  const adminUser = {
    id: Number(insert.lastInsertRowid),
    full_name: String(full_name).trim(),
    email: normalizedEmail,
    phone: '0000000000',
    role: 'admin' as const,
    state: 'National',
    district: 'HQ',
    village: 'Admin Desk',
  };

  res.status(201).json({
    access_token: signAccessToken(adminUser),
    refresh_token: signRefreshToken(adminUser),
    user: adminUser,
  });
});

// ==================== FARMER PROFILE ====================
app.get('/api/farmers/me', requireAuth, (req: AuthenticatedRequest, res: Response) => {
  const user = db
    .prepare('SELECT id, full_name, email, phone, role, state, district, village, created_at FROM users WHERE id = ?')
    .get(req.user!.id) as Record<string, unknown>;
  const profile = db
    .prepare('SELECT preferred_language, farming_experience, total_land_area FROM farmer_profiles WHERE user_id = ?')
    .get(req.user!.id) as Record<string, unknown> | undefined;

  const landSum = db
    .prepare('SELECT COALESCE(SUM(land_area), 0) as total FROM farms WHERE user_id = ?')
    .get(req.user!.id) as { total: number };

  res.json({
    ...user,
    preferred_language: profile?.preferred_language || 'English',
    farming_experience: profile?.farming_experience || 0,
    total_land_area: Number(landSum.total.toFixed(2)),
  });
});

app.put('/api/farmers/me', requireAuth, (req: AuthenticatedRequest, res: Response) => {
  const { full_name, phone, state, district, village, preferred_language, farming_experience } = req.body || {};
  db.prepare(
    `UPDATE users SET
      full_name = COALESCE(?, full_name),
      phone = COALESCE(?, phone),
      state = COALESCE(?, state),
      district = COALESCE(?, district),
      village = COALESCE(?, village),
      updated_at = datetime('now')
     WHERE id = ?`
  ).run(full_name ?? null, phone ?? null, state ?? null, district ?? null, village ?? null, req.user!.id);

  const prof = db.prepare('SELECT id FROM farmer_profiles WHERE user_id = ?').get(req.user!.id);
  if (prof) {
    db.prepare(
      `UPDATE farmer_profiles SET
        preferred_language = COALESCE(?, preferred_language),
        farming_experience = COALESCE(?, farming_experience)
       WHERE user_id = ?`
    ).run(preferred_language ?? null, farming_experience ?? null, req.user!.id);
  } else {
    db.prepare(
      `INSERT INTO farmer_profiles (user_id, preferred_language, farming_experience, total_land_area) VALUES (?, ?, ?, 0)`
    ).run(req.user!.id, preferred_language || 'English', Number(farming_experience || 1));
  }

  res.json({ message: 'Profile updated successfully.' });
});

// ==================== FARM MANAGEMENT ====================
app.get('/api/farms', requireAuth, (req: AuthenticatedRequest, res: Response) => {
  const farms = db
    .prepare(
      `SELECT f.*,
        (SELECT c.crop_name FROM farm_crops fc JOIN crops c ON c.id = fc.crop_id WHERE fc.farm_id = f.id AND fc.status = 'Active' ORDER BY fc.id DESC LIMIT 1) as active_crop,
        (SELECT fc.growth_stage FROM farm_crops fc WHERE fc.farm_id = f.id AND fc.status = 'Active' ORDER BY fc.id DESC LIMIT 1) as growth_stage,
        (SELECT fc.sowing_date FROM farm_crops fc WHERE fc.farm_id = f.id AND fc.status = 'Active' ORDER BY fc.id DESC LIMIT 1) as sowing_date,
        (SELECT fc.expected_harvest_date FROM farm_crops fc WHERE fc.farm_id = f.id AND fc.status = 'Active' ORDER BY fc.id DESC LIMIT 1) as expected_harvest_date
       FROM farms f WHERE f.user_id = ? ORDER BY f.created_at DESC, f.id DESC`
    )
    .all(req.user!.id);
  res.json({ farms });
});

app.post('/api/farms', requireAuth, (req: AuthenticatedRequest, res: Response) => {
  const { farm_name, location, latitude, longitude, land_area, soil_type, irrigation_type, crop_id, sowing_date, growth_stage } = req.body || {};
  if (!farm_name || !location || !land_area || !soil_type || !irrigation_type) {
    res.status(400).json({ error: 'Farm name, location, land area, soil type, and irrigation type are required.' });
    return;
  }
  const areaNum = Number(land_area);
  if (!Number.isFinite(areaNum) || areaNum <= 0) {
    res.status(400).json({ error: 'Land area must be a positive number.' });
    return;
  }

  const insert = db
    .prepare(
      `INSERT INTO farms (user_id, farm_name, location, latitude, longitude, land_area, soil_type, irrigation_type)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?)`
    )
    .run(
      req.user!.id,
      String(farm_name).trim(),
      String(location).trim(),
      latitude !== undefined && latitude !== '' ? Number(latitude) : null,
      longitude !== undefined && longitude !== '' ? Number(longitude) : null,
      areaNum,
      String(soil_type).trim(),
      String(irrigation_type).trim()
    );

  const farmId = Number(insert.lastInsertRowid);

  if (crop_id) {
    const cropRow = db.prepare('SELECT id, growth_duration FROM crops WHERE id = ?').get(Number(crop_id)) as
      | { id: number; growth_duration: number }
      | undefined;
    if (cropRow) {
      const sow = sowing_date ? String(sowing_date) : new Date().toISOString().slice(0, 10);
      const sowDateObj = new Date(sow);
      sowDateObj.setDate(sowDateObj.getDate() + cropRow.growth_duration);
      const harvestEst = sowDateObj.toISOString().slice(0, 10);
      db.prepare(
        `INSERT INTO farm_crops (farm_id, crop_id, sowing_date, expected_harvest_date, growth_stage, status)
         VALUES (?, ?, ?, ?, ?, 'Active')`
      ).run(farmId, cropRow.id, sow, harvestEst, growth_stage || 'Seedling');
    }
  }

  const created = db.prepare('SELECT * FROM farms WHERE id = ?').get(farmId);
  res.status(201).json({ farm: created });
});

app.get('/api/farms/:id', requireAuth, (req: AuthenticatedRequest, res: Response) => {
  const farm = db.prepare('SELECT * FROM farms WHERE id = ? AND user_id = ?').get(Number(req.params.id), req.user!.id);
  if (!farm) {
    res.status(404).json({ error: 'Farm not found or access denied.' });
    return;
  }
  const crops = db
    .prepare(
      `SELECT fc.*, c.crop_name, c.crop_category, c.season
       FROM farm_crops fc JOIN crops c ON c.id = fc.crop_id WHERE fc.farm_id = ? ORDER BY fc.id DESC`
    )
    .all(Number(req.params.id));
  res.json({ farm, crops });
});

app.put('/api/farms/:id', requireAuth, (req: AuthenticatedRequest, res: Response) => {
  const farmId = Number(req.params.id);
  const existing = db.prepare('SELECT id FROM farms WHERE id = ? AND user_id = ?').get(farmId, req.user!.id);
  if (!existing) {
    res.status(404).json({ error: 'Farm not found or access denied.' });
    return;
  }
  const { farm_name, location, latitude, longitude, land_area, soil_type, irrigation_type } = req.body || {};
  db.prepare(
    `UPDATE farms SET
      farm_name = COALESCE(?, farm_name),
      location = COALESCE(?, location),
      latitude = COALESCE(?, latitude),
      longitude = COALESCE(?, longitude),
      land_area = COALESCE(?, land_area),
      soil_type = COALESCE(?, soil_type),
      irrigation_type = COALESCE(?, irrigation_type)
     WHERE id = ? AND user_id = ?`
  ).run(
    farm_name ?? null,
    location ?? null,
    latitude !== undefined ? Number(latitude) : null,
    longitude !== undefined ? Number(longitude) : null,
    land_area !== undefined ? Number(land_area) : null,
    soil_type ?? null,
    irrigation_type ?? null,
    farmId,
    req.user!.id
  );
  const updated = db.prepare('SELECT * FROM farms WHERE id = ?').get(farmId);
  res.json({ farm: updated });
});

app.delete('/api/farms/:id', requireAuth, (req: AuthenticatedRequest, res: Response) => {
  const farmId = Number(req.params.id);
  const del = db.prepare('DELETE FROM farms WHERE id = ? AND user_id = ?').run(farmId, req.user!.id);
  if (del.changes === 0) {
    res.status(404).json({ error: 'Farm not found or access denied.' });
    return;
  }
  res.json({ message: 'Farm deleted.' });
});

app.post('/api/farms/:id/crops', requireAuth, (req: AuthenticatedRequest, res: Response) => {
  const farmId = Number(req.params.id);
  const existing = db.prepare('SELECT id FROM farms WHERE id = ? AND user_id = ?').get(farmId, req.user!.id);
  if (!existing) {
    res.status(404).json({ error: 'Farm not found or access denied.' });
    return;
  }
  const { crop_id, sowing_date, growth_stage } = req.body || {};
  const crop = db.prepare('SELECT id, growth_duration FROM crops WHERE id = ?').get(Number(crop_id)) as
    | { id: number; growth_duration: number }
    | undefined;
  if (!crop) {
    res.status(400).json({ error: 'Valid crop selection is required.' });
    return;
  }
  const sow = sowing_date || new Date().toISOString().slice(0, 10);
  const dt = new Date(sow);
  dt.setDate(dt.getDate() + crop.growth_duration);
  const harvest = dt.toISOString().slice(0, 10);

  db.prepare("UPDATE farm_crops SET status = 'Completed' WHERE farm_id = ? AND status = 'Active'").run(farmId);
  const ins = db
    .prepare(
      `INSERT INTO farm_crops (farm_id, crop_id, sowing_date, expected_harvest_date, growth_stage, status)
       VALUES (?, ?, ?, ?, ?, 'Active')`
    )
    .run(farmId, crop.id, sow, harvest, growth_stage || 'Vegetative');
  res.status(201).json({ id: Number(ins.lastInsertRowid), sowing_date: sow, expected_harvest_date: harvest });
});

// ==================== AI FARMING ADVISOR ====================
app.post('/api/advisor/chat', requireAuth, rateLimit(30, 60_000), async (req: AuthenticatedRequest, res: Response) => {
  const { question, conversation_id, farm_id, language } = req.body || {};
  if (!question || String(question).trim().length < 3) {
    res.status(400).json({ error: 'Please enter an agricultural question.' });
    return;
  }

  if (farm_id !== undefined && farm_id !== null && farm_id !== '') {
    const ownedFarm = db.prepare('SELECT id FROM farms WHERE id = ? AND user_id = ?').get(Number(farm_id), req.user!.id);
    if (!ownedFarm) {
      res.status(403).json({ error: 'Farm access denied.' });
      return;
    }
  }

  let convId = conversation_id ? Number(conversation_id) : null;
  if (convId) {
    const owned = db.prepare('SELECT id FROM conversations WHERE id = ? AND user_id = ?').get(convId, req.user!.id);
    if (!owned) {
      res.status(403).json({ error: 'Conversation access denied.' });
      return;
    }
  } else {
    const title = String(question).trim().slice(0, 60);
    const cRes = db.prepare('INSERT INTO conversations (user_id, title) VALUES (?, ?)').run(req.user!.id, title);
    convId = Number(cRes.lastInsertRowid);
  }

  db.prepare("INSERT INTO conversation_messages (conversation_id, role, message) VALUES (?, 'user', ?)").run(
    convId,
    String(question).trim()
  );

  try {
    const advice = await coordinateMultiAgentAdvice({
      userId: req.user!.id,
      question: String(question).trim(),
      farmId: farm_id ? Number(farm_id) : undefined,
      language: language ? String(language) : undefined,
    });

    const summaryMsg = [
      `1. Problem Understanding: ${advice.problemUnderstanding}`,
      `2. Possible Causes: ${advice.possibleCauses.join(' | ')}`,
      `3. Recommended Actions: ${advice.recommendedActions.join(' | ')}`,
      `4. Precautions: ${advice.precautions.join(' | ')}`,
      `5. When to Contact Expert: ${advice.whenToContactExpert}`,
    ].join('\n\n');

    db.prepare(
      "INSERT INTO conversation_messages (conversation_id, role, message, metadata_json) VALUES (?, 'assistant', ?, ?)"
    ).run(convId, summaryMsg, JSON.stringify(advice));

    res.json({
      conversation_id: convId,
      advisory: advice,
    });
  } catch {
    res.status(500).json({ error: 'Failed to generate advisory response. Please retry.' });
  }
});

app.get('/api/advisor/history', requireAuth, (req: AuthenticatedRequest, res: Response) => {
  const conversations = db
    .prepare('SELECT id, title, created_at FROM conversations WHERE user_id = ? ORDER BY id DESC LIMIT 30')
    .all(req.user!.id);
  const advisories = db
    .prepare('SELECT * FROM advisory_records WHERE user_id = ? ORDER BY id DESC LIMIT 25')
    .all(req.user!.id);
  res.json({ conversations, advisories });
});

app.get('/api/advisor/conversations/:id', requireAuth, (req: AuthenticatedRequest, res: Response) => {
  const convId = Number(req.params.id);
  const conv = db.prepare('SELECT * FROM conversations WHERE id = ? AND user_id = ?').get(convId, req.user!.id);
  if (!conv) {
    res.status(404).json({ error: 'Conversation not found.' });
    return;
  }
  const messages = db
    .prepare('SELECT id, role, message, metadata_json, created_at FROM conversation_messages WHERE conversation_id = ? ORDER BY id ASC')
    .all(convId);
  res.json({ conversation: conv, messages });
});

// ==================== MULTIMODAL HUB ====================
app.post(
  '/api/multimodal/analyze',
  requireAuth,
  upload.single('file'),
  async (req: AuthenticatedRequest, res: Response) => {
    const { modality, text_question, language } = req.body || {};
    const mod = (modality || 'document') as 'document' | 'voice' | 'image';
    const file = req.file;

    if (!file && (!text_question || String(text_question).trim().length < 3)) {
      res.status(400).json({ error: 'Provide a file upload or text prompt.' });
      return;
    }

    let extractedText = text_question ? String(text_question).trim() : '';
    let base64Data: string | undefined;
    let mimeType: string | undefined;

    if (file) {
      if (mod === 'image') {
        if (!isAllowedImageMime(file.mimetype)) {
          res.status(400).json({ error: 'Only JPEG, PNG, or WebP images are supported.' });
          return;
        }
        base64Data = file.buffer.toString('base64');
        mimeType = file.mimetype;
      } else if (mod === 'document') {
        if (!isAllowedDocumentMime(file.mimetype, file.originalname)) {
          res.status(400).json({ error: 'Only PDF, DOCX, and TXT files up to 5 MB are supported.' });
          return;
        }
        extractedText = extractTextFromBuffer(file.buffer, file.originalname);
      } else if (mod === 'voice') {
        const allowedAudio = ['audio/webm', 'audio/wav', 'audio/mpeg', 'audio/mp4', 'audio/ogg'];
        if (!allowedAudio.includes(file.mimetype.toLowerCase())) {
          res.status(400).json({ error: 'Unsupported audio format. Use WAV, MP3, OGG, or WebM.' });
          return;
        }
        base64Data = file.buffer.toString('base64');
        mimeType = file.mimetype;
      }
    }

    try {
      const result = await processMultimodalInput({
        modality: mod,
        base64Data,
        mimeType,
        textContent: extractedText,
        language: language || 'English',
      });
      res.json(result);
    } catch {
      res.status(500).json({ error: 'Multimodal analysis failed.' });
    }
  }
);

// ==================== PEST & DISEASE DETECTION ====================
app.post(
  '/api/pest/analyze',
  requireAuth,
  rateLimit(20, 60_000),
  upload.single('image'),
  async (req: AuthenticatedRequest, res: Response) => {
    try {
      const file = req.file;
      if (!file) {
        res.status(400).json({ error: 'Crop image file is required.' });
        return;
      }
      if (!isAllowedImageMime(file.mimetype)) {
        res.status(400).json({ error: 'Invalid image type. Upload JPG, PNG, or WebP (max 5 MB).' });
        return;
      }

      const { farm_id, crop_name, farmer_notes } = req.body || {};
      if (farm_id !== undefined && farm_id !== null && String(farm_id).trim() !== '') {
        const ownedFarm = db.prepare('SELECT id FROM farms WHERE id = ? AND user_id = ?').get(Number(farm_id), req.user!.id);
        if (!ownedFarm) {
          res.status(403).json({ error: 'Farm access denied.' });
          return;
        }
      }
      const ext = file.mimetype === 'image/png' ? '.png' : file.mimetype === 'image/webp' ? '.webp' : '.jpg';
      const storedName = `pest_${req.user!.id}_${Date.now()}_${crypto.randomBytes(4).toString('hex')}${ext}`;
      const targetPath = path.resolve(uploadsDir, storedName);
      fs.writeFileSync(targetPath, file.buffer);

      const vision = await analyzeCropImageWithVision({
        base64Data: file.buffer.toString('base64'),
        mimeType: file.mimetype,
        cropName: crop_name ? String(crop_name) : undefined,
        farmerNotes: farmer_notes ? String(farmer_notes) : undefined,
      });

      const imageUrl = `/api/uploads/${storedName}`;
      const status = vision.available ? 'analyzed' : 'pending_expert_review';

      const insert = db
        .prepare(
          `INSERT INTO pest_analyses (user_id, farm_id, image_url, possible_disease, confidence, analysis, status, notes)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?)`
        )
        .run(
          req.user!.id,
          farm_id ? Number(farm_id) : null,
          imageUrl,
          vision.possibleDisease,
          vision.confidence,
          JSON.stringify(vision),
          status,
          farmer_notes ? String(farmer_notes) : null
        );

      res.status(201).json({
        id: Number(insert.lastInsertRowid),
        image_url: imageUrl,
        status,
        vision,
      });
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Vision inspection failed.';
      console.error('[Pest Analyze Error]', message);
      res.status(502).json({ error: `Crop vision analysis failed: ${message}` });
    }
  }
);

app.post('/api/pest/:id/expert-review', requireAuth, (req: AuthenticatedRequest, res: Response) => {
  const pestId = Number(req.params.id);
  const row = db.prepare('SELECT id FROM pest_analyses WHERE id = ? AND user_id = ?').get(pestId, req.user!.id);
  if (!row) {
    res.status(404).json({ error: 'Analysis record not found.' });
    return;
  }
  const { notes } = req.body || {};
  db.prepare("UPDATE pest_analyses SET status = 'submitted_to_kvk', notes = COALESCE(?, notes) WHERE id = ?").run(
    notes ? String(notes) : null,
    pestId
  );
  res.json({ message: 'Case queued for Krishi Vigyan Kendra (KVK) expert review.' });
});

app.get('/api/pest/history', requireAuth, (req: AuthenticatedRequest, res: Response) => {
  const history = db
    .prepare('SELECT * FROM pest_analyses WHERE user_id = ? ORDER BY id DESC LIMIT 30')
    .all(req.user!.id);
  res.json({ history });
});

// ==================== WEATHER & SOIL ====================
app.get('/api/weather/current', requireAuth, async (req: AuthenticatedRequest, res: Response) => {
  try {
    const farmId = req.query.farm_id ? Number(req.query.farm_id) : undefined;
    let farm: { id: number; location: string; latitude: number | null; longitude: number | null } | undefined;
    if (farmId) {
      farm = db.prepare('SELECT id, location, latitude, longitude FROM farms WHERE id = ? AND user_id = ?').get(farmId, req.user!.id) as typeof farm;
    } else {
      farm = db.prepare('SELECT id, location, latitude, longitude FROM farms WHERE user_id = ? ORDER BY id ASC LIMIT 1').get(req.user!.id) as typeof farm;
    }

    const weather = await getWeatherForLocation({
      location: farm?.location || `${req.user!.district}, ${req.user!.state}`,
      latitude: farm?.latitude ?? undefined,
      longitude: farm?.longitude ?? undefined,
    });

    db.prepare(
      `INSERT INTO weather_records (farm_id, temperature, humidity, rainfall, wind_speed, source) VALUES (?, ?, ?, ?, ?, ?)`
    ).run(farm?.id ?? null, weather.temperatureC, weather.humidityPct, weather.rainfallMm, weather.windSpeedKmh, weather.source);

    res.json(weather);
  } catch (err) {
    res.status(502).json({ error: err instanceof Error ? err.message : 'Weather fetch failed.' });
  }
});

app.get('/api/weather/forecast', requireAuth, async (req: AuthenticatedRequest, res: Response) => {
  try {
    const farm = db
      .prepare('SELECT location, latitude, longitude FROM farms WHERE user_id = ? ORDER BY id ASC LIMIT 1')
      .get(req.user!.id) as { location: string; latitude: number | null; longitude: number | null } | undefined;
    const weather = await getWeatherForLocation({
      location: farm?.location || `${req.user!.district}, ${req.user!.state}`,
      latitude: farm?.latitude ?? undefined,
      longitude: farm?.longitude ?? undefined,
    });
    res.json({ location: weather.location, source: weather.source, isSampleData: weather.isSampleData, forecast: weather.forecast, alerts: weather.alerts });
  } catch (err) {
    res.status(502).json({ error: err instanceof Error ? err.message : 'Forecast fetch failed.' });
  }
});

app.get('/api/soil/:farmId', requireAuth, (req: AuthenticatedRequest, res: Response) => {
  const farmId = Number(req.params.farmId);
  const owned = db.prepare('SELECT id, farm_name, soil_type FROM farms WHERE id = ? AND user_id = ?').get(farmId, req.user!.id);
  if (!owned) {
    res.status(404).json({ error: 'Farm not found or access denied.' });
    return;
  }
  const reports = db.prepare('SELECT * FROM soil_reports WHERE farm_id = ? ORDER BY id DESC').all(farmId);
  res.json({ farm: owned, reports });
});

app.post('/api/soil', requireAuth, (req: AuthenticatedRequest, res: Response) => {
  const { farm_id, soil_ph, nitrogen, phosphorus, potassium, moisture, organic_carbon } = req.body || {};
  const farmId = Number(farm_id);
  const owned = db.prepare('SELECT id FROM farms WHERE id = ? AND user_id = ?').get(farmId, req.user!.id);
  if (!owned) {
    res.status(404).json({ error: 'Farm not found or access denied.' });
    return;
  }
  const ph = Number(soil_ph);
  if (!Number.isFinite(ph) || ph < 3 || ph > 10.5) {
    res.status(400).json({ error: 'Soil pH must be between 3.0 and 10.5.' });
    return;
  }

  const ins = db
    .prepare(
      `INSERT INTO soil_reports (farm_id, soil_ph, nitrogen, phosphorus, potassium, moisture, organic_carbon, source)
       VALUES (?, ?, ?, ?, ?, ?, ?, 'Manual Farmer Entry')`
    )
    .run(
      farmId,
      ph,
      Number(nitrogen || 0),
      Number(phosphorus || 0),
      Number(potassium || 0),
      Number(moisture || 0),
      Number(organic_carbon || 0)
    );

  const report = db.prepare('SELECT * FROM soil_reports WHERE id = ?').get(Number(ins.lastInsertRowid));
  res.status(201).json({ report });
});

app.post('/api/soil/upload-report', requireAuth, upload.single('report'), (req: AuthenticatedRequest, res: Response) => {
  const { farm_id } = req.body || {};
  const farmId = Number(farm_id);
  const owned = db.prepare('SELECT id FROM farms WHERE id = ? AND user_id = ?').get(farmId, req.user!.id);
  if (!owned) {
    res.status(404).json({ error: 'Farm not found or access denied.' });
    return;
  }
  if (!req.file) {
    res.status(400).json({ error: 'Soil report file is required.' });
    return;
  }
  if (!isAllowedDocumentMime(req.file.mimetype, req.file.originalname) && !isAllowedImageMime(req.file.mimetype)) {
    res.status(400).json({ error: 'Upload PDF, TXT, DOCX, or JPG/PNG soil card.' });
    return;
  }
  const safeName = `soil_${farmId}_${Date.now()}_${sanitizeFilename(req.file.originalname)}`;
  fs.writeFileSync(path.resolve(uploadsDir, safeName), req.file.buffer);
  const extracted = req.file.mimetype.startsWith('image/')
    ? 'Soil card image uploaded for reference.'
    : extractTextFromBuffer(req.file.buffer, req.file.originalname);

  res.status(201).json({
    file: `/api/uploads/${safeName}`,
    extractedPreview: extracted.slice(0, 500),
    message: 'Soil report uploaded. Verify extracted values below before saving.',
  });
});

// ==================== CROPS & PERSONALIZED RECOMMENDATIONS ====================
app.get('/api/crops', (_req: Request, res: Response) => {
  const crops = db.prepare('SELECT * FROM crops ORDER BY crop_name ASC').all();
  res.json({ crops });
});

app.get('/api/crops/:id', (req: Request, res: Response) => {
  const crop = db.prepare('SELECT * FROM crops WHERE id = ?').get(Number(req.params.id));
  if (!crop) {
    res.status(404).json({ error: 'Crop not found.' });
    return;
  }
  res.json({ crop });
});

app.post('/api/advisory/generate', requireAuth, async (req: AuthenticatedRequest, res: Response) => {
  try {
    const { farm_id } = req.body || {};
    const farms = db
      .prepare(
        `SELECT f.*, c.crop_name, c.ideal_ph_min, c.ideal_ph_max, fc.growth_stage, fc.sowing_date, fc.expected_harvest_date
         FROM farms f
         LEFT JOIN farm_crops fc ON fc.farm_id = f.id AND fc.status = 'Active'
         LEFT JOIN crops c ON c.id = fc.crop_id
         WHERE f.user_id = ? ${farm_id ? 'AND f.id = ?' : ''}`
      )
      .all(...(farm_id ? [req.user!.id, Number(farm_id)] : [req.user!.id])) as Array<{
      id: number;
      farm_name: string;
      location: string;
      latitude: number | null;
      longitude: number | null;
      land_area: number;
      soil_type: string;
      irrigation_type: string;
      crop_name?: string;
      ideal_ph_min?: number;
      ideal_ph_max?: number;
      growth_stage?: string;
      sowing_date?: string;
      expected_harvest_date?: string;
    }>;

    const primary = farms[0];
    const soil = primary
      ? (db.prepare('SELECT * FROM soil_reports WHERE farm_id = ? ORDER BY id DESC LIMIT 1').get(primary.id) as
          | { soil_ph: number; nitrogen: number; phosphorus: number; potassium: number; moisture: number; organic_carbon: number }
          | undefined)
      : undefined;

    const weather = await getWeatherForLocation({
      location: primary?.location || `${req.user!.district}, ${req.user!.state}`,
      latitude: primary?.latitude ?? undefined,
      longitude: primary?.longitude ?? undefined,
    });

    const cropName = primary?.crop_name || 'Paddy (Rice)';
    const rag = retrieveRelevantChunks(`${cropName} fertilizer irrigation pest harvest`, { cropFilter: cropName, topK: 5 });

    const recommendations = [
      {
        category: 'Seed Selection & Cultivar Fit',
        recommendation: `Prioritize certified, disease-tolerant ${cropName} varieties suited for ${req.user!.state} (${primary?.soil_type || 'regional soil'}).`,
        reason: `Matched to ${primary?.farm_name || 'your farm'} soil profile and seasonal duration.`,
        expectedBenefit: '12-18% higher germination uniformity and stronger rust/blight tolerance.',
        timing: 'Prior to next sowing window or gap-filling check',
        precautions: 'Use seed treatment with Trichoderma viride or bio-inoculant as recommended by State Agricultural University.',
        source: rag[0]?.source || 'ICAR Crop Guidelines',
      },
      {
        category: 'Fertilizer & Soil Nutrition Plan',
        recommendation:
          soil && soil.organic_carbon < 0.5
            ? `Organic carbon is ${soil.organic_carbon}% (low). Incorporate 5 tonnes/ha decomposed FYM/vermicompost and split Nitrogen based on LCC.`
            : `Maintain balanced NPK doses tailored to Soil Health Card (current pH: ${soil?.soil_ph ?? 'not recorded'}).`,
        reason: soil
          ? `Measured N:${soil.nitrogen} kg/ha, P:${soil.phosphorus} kg/ha, K:${soil.potassium} kg/ha, pH:${soil.soil_ph}.`
          : 'No soil report logged for this plot; balanced split nutrition prevents leaching.',
        expectedBenefit: 'Reduces excess urea cost by 15-20% while supporting grain filling.',
        timing: weather.rainfallProbabilityPct >= 70 ? 'Hold for 48 hrs until heavy rain passes' : 'Next clear morning window',
        precautions: 'Avoid broadcasting urea on waterlogged soil or immediately before heavy rain.',
        source: rag.find((r) => r.documentType.includes('Soil'))?.source || 'Dept. of Agriculture Soil Health Card Manual',
      },
      {
        category: 'Irrigation Scheduling',
        recommendation:
          weather.rainfallProbabilityPct >= 65
            ? `Skip scheduled irrigation today (${weather.rainfallProbabilityPct}% rain probability). Inspect bund drainage.`
            : `Run ${primary?.irrigation_type || 'scheduled'} irrigation in early morning to maintain root-zone moisture.`,
        reason: `Current weather is ${weather.temperatureC}°C with ${weather.humidityPct}% humidity and soil moisture ${soil?.moisture ?? 'unknown'}%.`,
        expectedBenefit: 'Prevents waterlogging stress and saves up to 22% pump energy/water.',
        timing: '05:30 AM – 08:30 AM or after 05:00 PM',
        precautions: 'Ensure critical stage (CRI/flowering) does not experience prolonged moisture deficit.',
        source: weather.source,
      },
      {
        category: 'Pest & Disease Prevention',
        recommendation: `Humidity is ${weather.humidityPct}%. Deploy pheromone/sticky traps and scout lower canopy for early lesions.`,
        reason: 'High relative humidity accelerates fungal spore germination and sucking pest buildup.',
        expectedBenefit: 'Early IPM intervention avoids costly late-stage yield loss.',
        timing: 'Weekly morning scouting (10 plants per acre)',
        precautions: 'Consult local KVK before using chemical fungicides; prefer 5% NSKE neem extract at low pest pressure.',
        source: rag.find((r) => r.documentType.includes('Pest'))?.source || 'ICAR IPM Guidelines',
      },
      {
        category: 'Harvest & Market Planning',
        recommendation: `Target harvest near ${primary?.expected_harvest_date || 'physiological maturity'} and dry grain to 12-14% moisture before eNAM mandi auction.`,
        reason: 'Proper drying and cleaning avoid moisture deductions at APMC yards.',
        expectedBenefit: 'Better modal price realization (₹150-300/quintal quality premium).',
        timing: '7-10 days prior to harvest readiness',
        precautions: 'Compare 2-3 district mandi rates before booking transport.',
        source: 'AGMARKNET / eNAM Post-Harvest Manual',
      },
    ];

    res.json({
      farm: primary || null,
      weatherSource: weather.source,
      isSampleWeather: weather.isSampleData,
      recommendations,
    });
  } catch (err) {
    res.status(502).json({ error: err instanceof Error ? err.message : 'Failed to generate recommendations.' });
  }
});

// ==================== MARKET INTELLIGENCE ====================
app.get('/api/market/prices', requireAuth, (req: AuthenticatedRequest, res: Response) => {
  const crop = req.query.crop ? String(req.query.crop) : undefined;
  res.json(getMarketPrices(crop));
});

app.get('/api/market/trends', requireAuth, (req: AuthenticatedRequest, res: Response) => {
  const crop = String(req.query.crop || 'Paddy (Rice)');
  const mkt = getMarketPrices(crop);
  const basePrice = mkt.records[0]?.price || 2400;
  const trends = [
    { month: 'Jul', price: Math.round(basePrice * 0.91) },
    { month: 'Aug', price: Math.round(basePrice * 0.93) },
    { month: 'Sep', price: Math.round(basePrice * 0.95) },
    { month: 'Oct', price: Math.round(basePrice * 0.97) },
    { month: 'Nov', price: Math.round(basePrice * 0.99) },
    { month: 'Dec', price: basePrice },
  ];
  res.json({
    crop,
    isSampleData: mkt.isSampleData,
    sourceLabel: mkt.sourceLabel,
    trends,
  });
});

app.get('/api/market/forecast', requireAuth, (req: AuthenticatedRequest, res: Response) => {
  const mkt = getMarketPrices();
  res.json({
    isSampleData: mkt.isSampleData,
    sourceLabel: mkt.sourceLabel,
    insights: [
      {
        crop: 'Paddy (Rice)',
        outlook: 'Firm Demand',
        note: 'Clean, <14% moisture lots attracting upper modal range in sample reference mandis.',
      },
      {
        crop: 'Wheat',
        outlook: 'Steady Upward',
        note: 'Rabi arrivals stable; storage holding viable for graded milling lots.',
      },
      {
        crop: 'Soybean',
        outlook: 'High Crushing Demand',
        note: 'Oilseed processor bids keep Latur & Indore reference quotes resilient.',
      },
    ],
  });
});

app.post('/api/market/estimate-revenue', requireAuth, (req: AuthenticatedRequest, res: Response) => {
  const { land_area_acres, expected_yield_quintals_per_acre, price_per_quintal_inr, input_cost_per_acre_inr } = req.body || {};
  const result = calculateRevenueEstimate({
    landAreaAcres: Number(land_area_acres || 0),
    expectedYieldQuintalsPerAcre: Number(expected_yield_quintals_per_acre || 0),
    pricePerQuintalInr: Number(price_per_quintal_inr || 0),
    inputCostPerAcreInr: Number(input_cost_per_acre_inr || 0),
  });
  res.json(result);
});

// ==================== NOTIFICATIONS ====================
app.get('/api/notifications', requireAuth, (req: AuthenticatedRequest, res: Response) => {
  const notifications = db
    .prepare('SELECT * FROM notifications WHERE user_id = ? ORDER BY id DESC LIMIT 50')
    .all(req.user!.id);
  const unread = db
    .prepare('SELECT COUNT(*) as c FROM notifications WHERE user_id = ? AND is_read = 0')
    .get(req.user!.id) as { c: number };
  res.json({ notifications, unreadCount: unread.c });
});

app.put('/api/notifications/:id/read', requireAuth, (req: AuthenticatedRequest, res: Response) => {
  const id = Number(req.params.id);
  const upd = db.prepare('UPDATE notifications SET is_read = 1 WHERE id = ? AND user_id = ?').run(id, req.user!.id);
  if (upd.changes === 0) {
    res.status(404).json({ error: 'Notification not found.' });
    return;
  }
  res.json({ message: 'Marked as read.' });
});

// ==================== ANALYTICS & PROGRESS ====================
app.get('/api/analytics/dashboard', requireAuth, async (req: AuthenticatedRequest, res: Response) => {
  try {
    const userId = req.user!.id;
    const farms = db
      .prepare(
        `SELECT f.*, c.crop_name, fc.growth_stage, fc.sowing_date, fc.expected_harvest_date
         FROM farms f
         LEFT JOIN farm_crops fc ON fc.farm_id = f.id AND fc.status = 'Active'
         LEFT JOIN crops c ON c.id = fc.crop_id
         WHERE f.user_id = ?`
      )
      .all(userId) as Array<{
      id: number;
      farm_name: string;
      location: string;
      latitude: number | null;
      longitude: number | null;
      land_area: number;
      soil_type: string;
      irrigation_type: string;
      crop_name?: string;
      growth_stage?: string;
    }>;

    const totalLand = farms.reduce((acc, f) => acc + Number(f.land_area || 0), 0);
    const latestSoil = farms[0]
      ? db.prepare('SELECT * FROM soil_reports WHERE farm_id = ? ORDER BY id DESC LIMIT 1').get(farms[0].id)
      : null;
    const weather = await getWeatherForLocation({
      location: farms[0]?.location || `${req.user!.district}, ${req.user!.state}`,
      latitude: farms[0]?.latitude ?? undefined,
      longitude: farms[0]?.longitude ?? undefined,
    });
    const recentAdvisories = db
      .prepare('SELECT id, question, recommendation_type, ai_provider, created_at FROM advisory_records WHERE user_id = ? ORDER BY id DESC LIMIT 5')
      .all(userId);
    const recentActivities = db
      .prepare(
        `SELECT fa.*, f.farm_name FROM farming_activities fa JOIN farms f ON f.id = fa.farm_id
         WHERE fa.user_id = ? ORDER BY fa.activity_date DESC, fa.id DESC LIMIT 6`
      )
      .all(userId);
    const unreadNotifs = db
      .prepare('SELECT COUNT(*) as c FROM notifications WHERE user_id = ? AND is_read = 0')
      .get(userId) as { c: number };
    const market = getMarketPrices(farms[0]?.crop_name);

    res.json({
      summary: {
        totalLandAcres: Number(totalLand.toFixed(2)),
        farmCount: farms.length,
        activeCrop: farms[0]?.crop_name || 'No crop assigned',
        growthStage: farms[0]?.growth_stage || '—',
        irrigationType: farms[0]?.irrigation_type || '—',
        unreadNotifications: unreadNotifs.c,
      },
      farms,
      weather,
      latestSoil,
      recentAdvisories,
      recentActivities,
      topMarketPrices: market.records.slice(0, 4),
      isSampleMarketData: market.isSampleData,
      providers: getProviderStatus(),
    });
  } catch (err) {
    res.status(502).json({ error: err instanceof Error ? err.message : 'Dashboard analytics failed.' });
  }
});

app.get('/api/analytics/crop-progress', requireAuth, (req: AuthenticatedRequest, res: Response) => {
  const userId = req.user!.id;
  const activities = db
    .prepare(
      `SELECT fa.*, f.farm_name FROM farming_activities fa JOIN farms f ON f.id = fa.farm_id
       WHERE fa.user_id = ? ORDER BY fa.activity_date DESC, fa.id DESC`
    )
    .all(userId);
  const farmCrops = db
    .prepare(
      `SELECT fc.*, f.farm_name, c.crop_name, c.growth_duration
       FROM farm_crops fc
       JOIN farms f ON f.id = fc.farm_id
       JOIN crops c ON c.id = fc.crop_id
       WHERE f.user_id = ? ORDER BY fc.id DESC`
    )
    .all(userId);
  const advisoriesCount = db.prepare('SELECT COUNT(*) as c FROM advisory_records WHERE user_id = ?').get(userId) as { c: number };
  const pestCount = db.prepare('SELECT COUNT(*) as c FROM pest_analyses WHERE user_id = ?').get(userId) as { c: number };

  res.json({
    activities,
    farmCrops,
    stats: {
      totalActivities: activities.length,
      advisoriesCompleted: advisoriesCount.c,
      pestScansLogged: pestCount.c,
    },
  });
});

app.post('/api/analytics/activities', requireAuth, (req: AuthenticatedRequest, res: Response) => {
  const { farm_id, activity_type, description, activity_date } = req.body || {};
  const farmId = Number(farm_id);
  const owned = db.prepare('SELECT id FROM farms WHERE id = ? AND user_id = ?').get(farmId, req.user!.id);
  if (!owned) {
    res.status(404).json({ error: 'Farm not found or access denied.' });
    return;
  }
  if (!activity_type || !description) {
    res.status(400).json({ error: 'Activity type and description are required.' });
    return;
  }
  const dt = activity_date || new Date().toISOString().slice(0, 10);
  const ins = db
    .prepare('INSERT INTO farming_activities (farm_id, user_id, activity_type, description, activity_date) VALUES (?, ?, ?, ?, ?)')
    .run(farmId, req.user!.id, String(activity_type), String(description).trim(), dt);
  res.status(201).json({ id: Number(ins.lastInsertRowid) });
});

// ==================== ADMIN DASHBOARD ====================
app.get('/api/admin/farmers', requireAuth, requireAdmin, (req: AuthenticatedRequest, res: Response) => {
  const page = Math.max(1, Number(req.query.page || 1));
  const limit = 20;
  const offset = (page - 1) * limit;
  const farmers = db
    .prepare(
      `SELECT u.id, u.full_name, u.email, u.phone, u.role, u.state, u.district, u.village, u.is_active, u.created_at,
        (SELECT COUNT(*) FROM farms f WHERE f.user_id = u.id) as farm_count,
        (SELECT COALESCE(SUM(land_area), 0) FROM farms f WHERE f.user_id = u.id) as total_acres
       FROM users u ORDER BY u.id DESC LIMIT ? OFFSET ?`
    )
    .all(limit, offset);
  const total = db.prepare('SELECT COUNT(*) as c FROM users').get() as { c: number };
  res.json({ farmers, total: total.c, page });
});

app.put('/api/admin/farmers/:id/status', requireAuth, requireAdmin, (req: AuthenticatedRequest, res: Response) => {
  const targetId = Number(req.params.id);
  if (targetId === req.user!.id) {
    res.status(400).json({ error: 'Cannot deactivate your own active admin account.' });
    return;
  }
  const { is_active } = req.body || {};
  db.prepare('UPDATE users SET is_active = ? WHERE id = ?').run(is_active ? 1 : 0, targetId);
  res.json({ message: 'Account status updated.' });
});

app.get('/api/admin/analytics', requireAuth, requireAdmin, (_req: AuthenticatedRequest, res: Response) => {
  const counts = {
    farmers: (db.prepare("SELECT COUNT(*) as c FROM users WHERE role = 'farmer'").get() as { c: number }).c,
    farms: (db.prepare('SELECT COUNT(*) as c FROM farms').get() as { c: number }).c,
    advisories: (db.prepare('SELECT COUNT(*) as c FROM advisory_records').get() as { c: number }).c,
    pestAnalyses: (db.prepare('SELECT COUNT(*) as c FROM pest_analyses').get() as { c: number }).c,
    knowledgeDocs: (db.prepare('SELECT COUNT(*) as c FROM knowledge_documents').get() as { c: number }).c,
    knowledgeChunks: (db.prepare('SELECT COUNT(*) as c FROM knowledge_chunks').get() as { c: number }).c,
  };
  const agentLogs = db
    .prepare(
      `SELECT agent_name, execution_status, COUNT(*) as runs, ROUND(AVG(execution_time)) as avg_ms
       FROM agent_execution_logs GROUP BY agent_name, execution_status`
    )
    .all();
  const recentAdvisories = db
    .prepare(
      `SELECT ar.id, u.full_name, ar.question, ar.ai_provider, ar.created_at
       FROM advisory_records ar JOIN users u ON u.id = ar.user_id ORDER BY ar.id DESC LIMIT 10`
    )
    .all();

  res.json({
    counts,
    agentLogs,
    recentAdvisories,
    providers: getProviderStatus(),
  });
});

app.get('/api/admin/knowledge', requireAuth, requireAdmin, (_req: AuthenticatedRequest, res: Response) => {
  const docs = db
    .prepare(
      `SELECT kd.id, kd.title, kd.source, kd.document_type, kd.created_at,
        (SELECT COUNT(*) FROM knowledge_chunks kc WHERE kc.document_id = kd.id) as chunk_count
       FROM knowledge_documents kd ORDER BY kd.id DESC`
    )
    .all();
  res.json({ documents: docs });
});

app.post(
  '/api/admin/knowledge/upload',
  requireAuth,
  requireAdmin,
  upload.single('file'),
  (req: AuthenticatedRequest, res: Response) => {
    const { title, source, document_type, crop, content } = req.body || {};
    if (!title || !source) {
      res.status(400).json({ error: 'Document title and authoritative source are required.' });
      return;
    }

    let textContent = content ? String(content) : '';
    if (req.file) {
      if (!isAllowedDocumentMime(req.file.mimetype, req.file.originalname)) {
        res.status(400).json({ error: 'Supported document types: PDF, DOCX, TXT, MD (max 5 MB).' });
        return;
      }
      textContent = extractTextFromBuffer(req.file.buffer, req.file.originalname);
    }

    if (!textContent || textContent.trim().length < 20) {
      res.status(400).json({ error: 'Document text content must be at least 20 characters.' });
      return;
    }

    try {
      const result = ingestKnowledgeDocument({
        title: String(title).trim(),
        source: String(source).trim(),
        documentType: String(document_type || 'Government Advisory'),
        crop: crop ? String(crop) : 'General',
        content: textContent,
      });
      res.status(result.duplicate ? 200 : 201).json(result);
    } catch (err) {
      res.status(400).json({ error: err instanceof Error ? err.message : 'Failed to ingest knowledge document.' });
    }
  }
);

app.post('/api/admin/crops', requireAuth, requireAdmin, (req: AuthenticatedRequest, res: Response) => {
  const { crop_name, crop_category, crop_description, season, growth_duration } = req.body || {};
  if (!crop_name || !crop_category || !season || !growth_duration) {
    res.status(400).json({ error: 'Crop name, category, season, and duration are required.' });
    return;
  }
  try {
    const ins = db
      .prepare(
        `INSERT INTO crops (crop_name, crop_category, crop_description, season, growth_duration) VALUES (?, ?, ?, ?, ?)`
      )
      .run(
        String(crop_name).trim(),
        String(crop_category).trim(),
        String(crop_description || '').trim(),
        String(season).trim(),
        Number(growth_duration)
      );
    res.status(201).json({ id: Number(ins.lastInsertRowid) });
  } catch {
    res.status(409).json({ error: 'Crop already exists.' });
  }
});

// Global Express error middleware (handles multer limits / unexpected errors cleanly)
app.use((err: unknown, _req: Request, res: Response, _next: express.NextFunction) => {
  const message = err instanceof Error ? err.message : 'Unexpected server error.';
  console.error('[Express Error]', message);
  if (!res.headersSent) {
    res.status(400).json({ error: message });
  }
});

// ==================== SERVER STARTUP (VITE DEV / DIST PROD) ====================
async function startServer() {
  app.use('/api/*', (_req: Request, res: Response) => {
    res.status(404).json({ error: 'API endpoint not found.' });
  });

  if (process.env.NODE_ENV === 'production') {
    const distDir = path.resolve(process.cwd(), 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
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

  const server = app.listen(PORT, '0.0.0.0', () => {
    console.log(`KrishiMitra server listening on http://0.0.0.0:${PORT}`);
  });

  const shutdown = () => {
    server.close(() => {
      try {
        db.close();
      } catch {
        // Ignore already-closed DB
      }
      process.exit(0);
    });
  };
  process.on('SIGTERM', shutdown);
  process.on('SIGINT', shutdown);
}

startServer();
