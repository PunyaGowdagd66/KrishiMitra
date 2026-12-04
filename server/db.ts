import { DatabaseSync } from 'node:sqlite';
import fs from 'node:fs';
import path from 'node:path';
import bcrypt from 'bcryptjs';
import crypto from 'node:crypto';

const dataDir = process.env.DATA_DIR
  ? path.resolve(process.env.DATA_DIR)
  : path.resolve(process.cwd(), 'data');
if (!fs.existsSync(dataDir)) {
  fs.mkdirSync(dataDir, { recursive: true });
}

const dbPath = path.join(dataDir, 'krishimitra.db');
export const db = new DatabaseSync(dbPath);

db.exec('PRAGMA journal_mode = WAL;');
db.exec('PRAGMA foreign_keys = ON;');

export function initDatabase(): void {
  db.exec(`
    CREATE TABLE IF NOT EXISTS users (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      full_name TEXT NOT NULL,
      email TEXT NOT NULL UNIQUE,
      phone TEXT NOT NULL,
      password_hash TEXT NOT NULL,
      role TEXT NOT NULL DEFAULT 'farmer' CHECK (role IN ('farmer', 'admin')),
      state TEXT NOT NULL,
      district TEXT NOT NULL,
      village TEXT NOT NULL,
      is_active INTEGER NOT NULL DEFAULT 1,
      reset_token TEXT,
      reset_token_expires TEXT,
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      updated_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS farmer_profiles (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      user_id INTEGER NOT NULL UNIQUE REFERENCES users(id) ON DELETE CASCADE,
      preferred_language TEXT NOT NULL DEFAULT 'English',
      farming_experience INTEGER NOT NULL DEFAULT 5,
      total_land_area REAL NOT NULL DEFAULT 0,
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS farms (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      farm_name TEXT NOT NULL,
      location TEXT NOT NULL,
      latitude REAL,
      longitude REAL,
      land_area REAL NOT NULL,
      soil_type TEXT NOT NULL,
      irrigation_type TEXT NOT NULL,
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS crops (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      crop_name TEXT NOT NULL UNIQUE,
      crop_category TEXT NOT NULL,
      crop_description TEXT NOT NULL,
      season TEXT NOT NULL,
      growth_duration INTEGER NOT NULL,
      ideal_ph_min REAL NOT NULL DEFAULT 5.5,
      ideal_ph_max REAL NOT NULL DEFAULT 7.5,
      water_requirement TEXT NOT NULL DEFAULT 'Moderate'
    );

    CREATE TABLE IF NOT EXISTS farm_crops (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      farm_id INTEGER NOT NULL REFERENCES farms(id) ON DELETE CASCADE,
      crop_id INTEGER NOT NULL REFERENCES crops(id) ON DELETE CASCADE,
      sowing_date TEXT NOT NULL,
      expected_harvest_date TEXT NOT NULL,
      growth_stage TEXT NOT NULL DEFAULT 'Vegetative',
      status TEXT NOT NULL DEFAULT 'Active'
    );

    CREATE TABLE IF NOT EXISTS soil_reports (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      farm_id INTEGER NOT NULL REFERENCES farms(id) ON DELETE CASCADE,
      soil_ph REAL NOT NULL,
      nitrogen REAL NOT NULL,
      phosphorus REAL NOT NULL,
      potassium REAL NOT NULL,
      moisture REAL NOT NULL,
      organic_carbon REAL NOT NULL,
      report_file TEXT,
      source TEXT NOT NULL DEFAULT 'Manual Farmer Entry',
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS weather_records (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      farm_id INTEGER REFERENCES farms(id) ON DELETE SET NULL,
      temperature REAL NOT NULL,
      humidity REAL NOT NULL,
      rainfall REAL NOT NULL,
      wind_speed REAL NOT NULL,
      recorded_at TEXT NOT NULL DEFAULT (datetime('now')),
      source TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS advisory_records (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      farm_id INTEGER REFERENCES farms(id) ON DELETE SET NULL,
      question TEXT NOT NULL,
      response TEXT NOT NULL,
      recommendation_type TEXT NOT NULL DEFAULT 'General Advisory',
      ai_provider TEXT NOT NULL,
      language TEXT NOT NULL DEFAULT 'English',
      sources_json TEXT,
      agents_json TEXT,
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS pest_analyses (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      farm_id INTEGER REFERENCES farms(id) ON DELETE SET NULL,
      image_url TEXT NOT NULL,
      possible_disease TEXT NOT NULL,
      confidence REAL NOT NULL,
      analysis TEXT NOT NULL,
      status TEXT NOT NULL DEFAULT 'analyzed',
      notes TEXT,
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS market_prices (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      crop_id INTEGER NOT NULL REFERENCES crops(id) ON DELETE CASCADE,
      market_name TEXT NOT NULL,
      location TEXT NOT NULL,
      price REAL NOT NULL,
      unit TEXT NOT NULL DEFAULT 'INR/Quintal',
      demand_level TEXT NOT NULL DEFAULT 'Moderate',
      recorded_at TEXT NOT NULL DEFAULT (datetime('now')),
      source TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS notifications (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      title TEXT NOT NULL,
      message TEXT NOT NULL,
      notification_type TEXT NOT NULL,
      is_read INTEGER NOT NULL DEFAULT 0,
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS conversations (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      title TEXT NOT NULL,
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS conversation_messages (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      conversation_id INTEGER NOT NULL REFERENCES conversations(id) ON DELETE CASCADE,
      role TEXT NOT NULL CHECK (role IN ('user', 'assistant')),
      message TEXT NOT NULL,
      metadata_json TEXT,
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS knowledge_documents (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      title TEXT NOT NULL,
      source TEXT NOT NULL,
      document_type TEXT NOT NULL,
      content TEXT NOT NULL,
      content_hash TEXT NOT NULL UNIQUE,
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS knowledge_chunks (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      document_id INTEGER NOT NULL REFERENCES knowledge_documents(id) ON DELETE CASCADE,
      content TEXT NOT NULL,
      embedding TEXT NOT NULL,
      metadata TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS farming_activities (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      farm_id INTEGER NOT NULL REFERENCES farms(id) ON DELETE CASCADE,
      user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      activity_type TEXT NOT NULL,
      description TEXT NOT NULL,
      activity_date TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS agent_execution_logs (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      agent_name TEXT NOT NULL,
      execution_status TEXT NOT NULL,
      execution_time INTEGER NOT NULL,
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE INDEX IF NOT EXISTS idx_farms_user ON farms(user_id);
    CREATE INDEX IF NOT EXISTS idx_farm_crops_farm ON farm_crops(farm_id);
    CREATE INDEX IF NOT EXISTS idx_soil_reports_farm ON soil_reports(farm_id);
    CREATE INDEX IF NOT EXISTS idx_advisory_user ON advisory_records(user_id);
    CREATE INDEX IF NOT EXISTS idx_pest_user ON pest_analyses(user_id);
    CREATE INDEX IF NOT EXISTS idx_market_crop ON market_prices(crop_id);
    CREATE INDEX IF NOT EXISTS idx_notifications_user ON notifications(user_id);
    CREATE INDEX IF NOT EXISTS idx_conversations_user ON conversations(user_id);
    CREATE INDEX IF NOT EXISTS idx_chunks_doc ON knowledge_chunks(document_id);
    CREATE INDEX IF NOT EXISTS idx_activities_user ON farming_activities(user_id);
    CREATE INDEX IF NOT EXISTS idx_agent_logs_user ON agent_execution_logs(user_id);
  `);

  seedInitialData();
}

function hashText(text: string): string {
  return crypto.createHash('sha256').update(text).digest('hex');
}

function deterministicEmbedding(text: string): number[] {
  const dims = 64;
  const vec = new Array<number>(dims).fill(0);
  const tokens = text
    .toLowerCase()
    .replace(/[^a-z0-9\s]/g, ' ')
    .split(/\s+/)
    .filter((t) => t.length > 2);

  for (const token of tokens) {
    let h = 2166136261;
    for (let i = 0; i < token.length; i++) {
      h ^= token.charCodeAt(i);
      h = Math.imul(h, 16777619);
    }
    const idx = Math.abs(h) % dims;
    const sign = (h & 1) === 0 ? 1 : -1;
    vec[idx] += sign * (1 + Math.min(token.length, 10) / 10);
  }
  const norm = Math.sqrt(vec.reduce((sum, v) => sum + v * v, 0)) || 1;
  return vec.map((v) => Number((v / norm).toFixed(5)));
}

function seedInitialData(): void {
  const cropCount = db.prepare('SELECT COUNT(*) as c FROM crops').get() as { c: number };
  if (cropCount.c === 0) {
    const insertCrop = db.prepare(
      `INSERT INTO crops (crop_name, crop_category, crop_description, season, growth_duration, ideal_ph_min, ideal_ph_max, water_requirement)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?)`
    );
    const crops: Array<[string, string, string, string, number, number, number, string]> = [
      ['Paddy (Rice)', 'Cereal', 'Irrigated and rainfed Kharif staple grain requiring puddled or SRI cultivation.', 'Kharif', 120, 5.5, 7.0, 'High (1200-1400 mm)'],
      ['Wheat', 'Cereal', 'Rabi winter cereal suited to alluvial and well-drained loamy soils across North and Central India.', 'Rabi', 135, 6.0, 7.5, 'Moderate (450-650 mm)'],
      ['Soybean', 'Oilseed & Pulse', 'Nitrogen-fixing Kharif oilseed thriving in black cotton and medium loamy soils.', 'Kharif', 100, 6.0, 7.2, 'Moderate (450-600 mm)'],
      ['Cotton', 'Fiber Cash Crop', 'Long-duration Kharif fiber crop adapted to deep black Vertisols with drip irrigation.', 'Kharif', 165, 6.2, 8.0, 'Moderate-High (700-900 mm)'],
      ['Sugarcane', 'Commercial Crop', 'Annual cash crop requiring split fertigation and trench planting for high cane tonnage.', 'Annual / Adsali', 330, 6.0, 7.8, 'High (1800-2200 mm)'],
      ['Tomato', 'Horticulture', 'High-value vegetable sensitive to waterlogging, early blight, and fruit borer.', 'Rabi / Zaid', 95, 5.8, 7.0, 'Controlled Drip (500-700 mm)'],
    ];
    for (const c of crops) {
      insertCrop.run(...c);
    }
  }

  const kbCount = db.prepare('SELECT COUNT(*) as c FROM knowledge_documents').get() as { c: number };
  if (kbCount.c === 0) {
    const docs = [
      {
        title: 'ICAR Rice Nutrient & Leaf Yellowing Management Guide',
        source: 'Indian Council of Agricultural Research (ICAR) - NRRI Cuttack',
        document_type: 'Crop Guideline',
        crop: 'Paddy (Rice)',
        content:
          'Leaf yellowing in rice (Paddy) commonly results from nitrogen deficiency on older lower leaves, zinc deficiency (Khaira disease) showing rusty brown spots near midribs, or iron chlorosis on younger leaves in alkaline soils. Use a Leaf Colour Chart (LCC) before applying split urea top-dressing at active tillering and panicle initiation. Avoid broadcasting urea before heavy rainfall (>15 mm forecast) to prevent leaching and volatilization loss. Maintain 2-5 cm shallow standing water during critical vegetative and flowering stages, or adopt Alternate Wetting and Drying (AWD) to save 20-25% irrigation water.',
      },
      {
        title: 'ICAR-IIWBR Wheat Irrigation & Yellow Rust Advisory',
        source: 'ICAR - Indian Institute of Wheat and Barley Research, Karnal',
        document_type: 'Government Advisory',
        crop: 'Wheat',
        content:
          'Critical irrigation stages in wheat are Crown Root Initiation (CRI at 21 days after sowing), late tillering (40-45 DAS), flowering (80-85 DAS), and grain filling/milking (100-105 DAS). Missing irrigation at CRI can reduce yield by 20-30%. Monitor cool humid mornings for yellow/stripe rust pustules arranged in linear stripes on leaves; consult the nearest Krishi Vigyan Kendra (KVK) before any fungicide spray and grow resistant varieties such as HD-2967, DBW-187, or HD-3086.',
      },
      {
        title: 'Soil Health Card NPK & Organic Carbon Interpretation Manual',
        source: 'Department of Agriculture & Farmers Welfare, Government of India',
        document_type: 'Soil Health Standard',
        crop: 'General',
        content:
          'Optimal soil pH for most Indian field crops lies between 6.0 and 7.5. Acidic soils (pH < 5.5) benefit from agricultural lime incorporation, whereas sodic/alkaline soils (pH > 8.2) require gypsum application based on soil test gypsum requirement and proper drainage. Organic carbon below 0.5% indicates low soil fertility; incorporate well-decomposed Farm Yard Manure (FYM) at 5-10 tonnes/hectare, vermicompost, or green manuring with dhaincha/sunhemp prior to sowing. Balanced NPK fertilization must follow Soil Health Card test values rather than blanket urea application.',
      },
      {
        title: 'Integrated Pest Management (IPM) for Cotton & Soybean',
        source: 'Central Institute for Cotton Research (CICR) & ICAR-IISR',
        document_type: 'Pest Management',
        crop: 'Cotton',
        content:
          'Adopt pheromone traps (5 per hectare) and yellow sticky traps (10-12 per hectare) to monitor pink bollworm and whitefly populations in cotton early. Conserve natural predators like ladybird beetles and Chrysoperla before considering botanical sprays such as 5% Neem Seed Kernel Extract (NSKE) or Azadirachtin 1500 ppm. Never mix incompatible pesticides or exceed label dosages. In soybean, avoid waterlogging in black cotton soils by opening ridge-and-furrow drainage channels and scout for girdle beetle and yellow mosaic virus.',
      },
      {
        title: 'Post-Harvest Grading & eNAM Mandi Marketing Best Practices',
        source: 'Directorate of Marketing & Inspection (AGMARKNET / eNAM)',
        document_type: 'Market Guideline',
        crop: 'General',
        content:
          'Dry harvested food grains to safe storage moisture levels (12-14% for paddy and wheat, 10-12% for soybean) before bagging to avoid aflatoxin contamination and price deductions at APMC mandis. Grade produce by uniform size and remove foreign matter to qualify for eNAM electronic auction quality assays. Compare nearby mandi arrivals and modal prices across 2-3 district APMCs before dispatching transport, and use warehouse receipt financing if seasonal arrivals temporarily depress local mandi rates.',
      },
    ];

    const insertDoc = db.prepare(
      `INSERT INTO knowledge_documents (title, source, document_type, content, content_hash) VALUES (?, ?, ?, ?, ?)`
    );
    const insertChunk = db.prepare(
      `INSERT INTO knowledge_chunks (document_id, content, embedding, metadata) VALUES (?, ?, ?, ?)`
    );

    for (const d of docs) {
      const res = insertDoc.run(d.title, d.source, d.document_type, d.content, hashText(d.content));
      const docId = Number(res.lastInsertRowid);
      const sentences = d.content.split(/(?<=[.!?])\s+/);
      let buffer = '';
      for (const s of sentences) {
        if ((buffer + ' ' + s).length > 360 && buffer.length > 0) {
          insertChunk.run(
            docId,
            buffer.trim(),
            JSON.stringify(deterministicEmbedding(buffer)),
            JSON.stringify({ title: d.title, source: d.source, document_type: d.document_type, crop: d.crop })
          );
          buffer = s;
        } else {
          buffer = buffer ? `${buffer} ${s}` : s;
        }
      }
      if (buffer.trim()) {
        insertChunk.run(
          docId,
          buffer.trim(),
          JSON.stringify(deterministicEmbedding(buffer)),
          JSON.stringify({ title: d.title, source: d.source, document_type: d.document_type, crop: d.crop })
        );
      }
    }
  }

  const mktCount = db.prepare('SELECT COUNT(*) as c FROM market_prices').get() as { c: number };
  if (mktCount.c === 0) {
    const cropsRows = db.prepare('SELECT id, crop_name FROM crops').all() as Array<{ id: number; crop_name: string }>;
    const cropMap = new Map(cropsRows.map((c) => [c.crop_name, c.id]));
    const insertMkt = db.prepare(
      `INSERT INTO market_prices (crop_id, market_name, location, price, unit, demand_level, recorded_at, source) VALUES (?, ?, ?, ?, ?, ?, ?, ?)`
    );
    const sampleMarkets: Array<[string, string, string, number, string, string]> = [
      ['Paddy (Rice)', 'Pune APMC Market Yard', 'Pune, Maharashtra', 2380, 'High', '2026-12-03'],
      ['Paddy (Rice)', 'Karnal Grain Mandi', 'Karnal, Haryana', 2460, 'High', '2026-12-04'],
      ['Paddy (Rice)', 'Davangere APMC', 'Davangere, Karnataka', 2340, 'Moderate', '2026-12-04'],
      ['Wheat', 'Ludhiana Khanna Mandi', 'Ludhiana, Punjab', 2525, 'High', '2026-12-04'],
      ['Wheat', 'Indore Dewas Road Mandi', 'Indore, Madhya Pradesh', 2490, 'High', '2026-12-03'],
      ['Wheat', 'Nashik Lasalgaon APMC', 'Nashik, Maharashtra', 2445, 'Moderate', '2026-12-04'],
      ['Soybean', 'Latur APMC Mandi', 'Latur, Maharashtra', 4620, 'High', '2026-12-04'],
      ['Soybean', 'Indore Chhavni Mandi', 'Indore, Madhya Pradesh', 4585, 'Moderate', '2026-12-04'],
      ['Cotton', 'Akola Cotton Market', 'Akola, Maharashtra', 7350, 'High', '2026-12-04'],
      ['Cotton', 'Guntur Yard', 'Guntur, Andhra Pradesh', 7420, 'High', '2026-12-03'],
      ['Sugarcane', 'Kolhapur Fair Price Yard', 'Kolhapur, Maharashtra', 340, 'High', '2026-12-04'],
      ['Tomato', 'Kolar APMC Market', 'Kolar, Karnataka', 1950, 'Moderate', '2026-12-04'],
      ['Tomato', 'Nashik Pimpalgaon Mandi', 'Nashik, Maharashtra', 2120, 'High', '2026-12-04'],
    ];
    for (const [cropName, mkt, loc, price, demand, dt] of sampleMarkets) {
      const cid = cropMap.get(cropName);
      if (cid) {
        insertMkt.run(cid, mkt, loc, price, 'INR/Quintal', demand, dt, 'SAMPLE_AGMARKNET_REFERENCE');
      }
    }
  }

  // Seed one realistic demo farmer account (explicitly documented for evaluation; admin is never hardcoded)
  const userCount = db.prepare("SELECT COUNT(*) as c FROM users WHERE role = 'farmer'").get() as { c: number };
  if (userCount.c === 0) {
    const hash = bcrypt.hashSync('Farmer@2026', 10);
    const uRes = db
      .prepare(
        `INSERT INTO users (full_name, email, phone, password_hash, role, state, district, village)
         VALUES (?, ?, ?, ?, 'farmer', ?, ?, ?)`
      )
      .run('Ramesh Kulkarni', 'ramesh.farmer@krishimitra.in', '9823012345', hash, 'Maharashtra', 'Pune', 'Baramati');

    const userId = Number(uRes.lastInsertRowid);
    db.prepare(
      `INSERT INTO farmer_profiles (user_id, preferred_language, farming_experience, total_land_area) VALUES (?, 'English', 12, 6.5)`
    ).run(userId);

    const farm1 = db
      .prepare(
        `INSERT INTO farms (user_id, farm_name, location, latitude, longitude, land_area, soil_type, irrigation_type)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?)`
      )
      .run(userId, 'Nira Canal Plot 1', 'Baramati, Pune, Maharashtra', 18.1514, 74.5768, 4.0, 'Black Cotton (Vertisol)', 'Drip Irrigation');
    const farm1Id = Number(farm1.lastInsertRowid);

    const farm2 = db
      .prepare(
        `INSERT INTO farms (user_id, farm_name, location, latitude, longitude, land_area, soil_type, irrigation_type)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?)`
      )
      .run(userId, 'Malegaon East Field', 'Baramati, Pune, Maharashtra', 18.1432, 74.521, 2.5, 'Medium Loam', 'Sprinkler');
    const farm2Id = Number(farm2.lastInsertRowid);

    const paddy = db.prepare("SELECT id FROM crops WHERE crop_name = 'Paddy (Rice)'").get() as { id: number };
    const wheat = db.prepare("SELECT id FROM crops WHERE crop_name = 'Wheat'").get() as { id: number };

    if (paddy) {
      db.prepare(
        `INSERT INTO farm_crops (farm_id, crop_id, sowing_date, expected_harvest_date, growth_stage, status)
         VALUES (?, ?, '2026-09-15', '2027-01-12', 'Panicle Initiation', 'Active')`
      ).run(farm1Id, paddy.id);
    }
    if (wheat) {
      db.prepare(
        `INSERT INTO farm_crops (farm_id, crop_id, sowing_date, expected_harvest_date, growth_stage, status)
         VALUES (?, ?, '2026-11-10', '2027-03-22', 'Crown Root Initiation', 'Active')`
      ).run(farm2Id, wheat.id);
    }

    db.prepare(
      `INSERT INTO soil_reports (farm_id, soil_ph, nitrogen, phosphorus, potassium, moisture, organic_carbon, source)
       VALUES (?, 6.8, 245, 22, 290, 44, 0.62, 'Sample Soil Health Card Reference')`
    ).run(farm1Id);

    db.prepare(
      `INSERT INTO farming_activities (farm_id, user_id, activity_type, description, activity_date) VALUES
       (?, ?, 'Irrigation', 'Completed 2-hour drip irrigation cycle (32 mm equivalent)', '2026-12-01'),
       (?, ?, 'Fertilizer', 'Applied split Urea top-dressing based on LCC reading 3.5', '2026-11-26'),
       (?, ?, 'Scouting', 'Checked lower paddy leaves for brown spot after morning dew', '2026-12-03')`
    ).run(farm1Id, userId, farm1Id, userId, farm1Id, userId);

    db.prepare(
      `INSERT INTO notifications (user_id, title, message, notification_type, is_read) VALUES
       (?, 'Crown Root Initiation Irrigation Window', 'Wheat in Malegaon East Field reaches the critical 21-day CRI stage this week. Schedule light irrigation if rainfall stays below 10 mm.', 'irrigation', 0),
       (?, 'Pune APMC Paddy Rate Update (Sample Reference)', 'Modal paddy price at Pune APMC Yard stands at ₹2,380/quintal (+3.4% week-on-week in sample dataset).', 'market', 0),
       (?, 'High Morning Humidity Fungal Watch', 'Morning relative humidity above 80% increases brown spot and blast risk in paddy. Inspect leaf sheaths during early scouting.', 'pest', 0)`
    ).run(userId, userId, userId);
  }
}
