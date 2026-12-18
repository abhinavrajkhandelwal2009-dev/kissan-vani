import pg from 'pg';
import bcrypt from 'bcrypt';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const { Pool } = pg;

let pgPool = null;
let sqliteDb = null;
let activeClient = 'sqlite';

function convertPgParamsToSqlite(sql, params = []) {
  // Replace $1, $2, ... with ? and duplicate bound params in exact appearance order
  const orderedParams = [];
  const convertedSql = sql.replace(/\$(\d+)/g, (_, numStr) => {
    const idx = Number(numStr) - 1;
    let val = params[idx];
    if (typeof val === 'boolean') val = val ? 1 : 0;
    else if (val instanceof Date) val = val.toISOString();
    else if (val !== null && typeof val === 'object') val = JSON.stringify(val);
    orderedParams.push(val === undefined ? null : val);
    return '?';
  });
  return { sql: convertedSql, params: orderedParams };
}

function normalizeRow(row) {
  if (!row) return row;
  const out = { ...row };
  const jsonFields = ['extraction_warnings', 'verification_summary', 'detail', 'details'];
  for (const f of jsonFields) {
    if (typeof out[f] === 'string') {
      try {
        out[f] = JSON.parse(out[f]);
      } catch {
        // leave string
      }
    }
  }
  const boolFields = ['submitted_by_helper', 'location_verified'];
  for (const f of boolFields) {
    if (typeof out[f] === 'number') {
      out[f] = out[f] === 1;
    }
  }
  return out;
}

export function getDbClientType() {
  return activeClient;
}

export async function query(sql, params = []) {
  if (activeClient === 'postgres') {
    const res = await pgPool.query(sql, params);
    return { rows: res.rows.map(normalizeRow), rowCount: res.rowCount };
  }

  const { sql: sqliteSql, params: sqliteParams } = convertPgParamsToSqlite(sql, params);
  const trimmed = sqliteSql.trim().toUpperCase();
  const hasReturning = /\bRETURNING\b/i.test(sqliteSql);

  if (trimmed.startsWith('SELECT') || trimmed.startsWith('WITH') || hasReturning) {
    const stmt = sqliteDb.prepare(sqliteSql);
    const rows = stmt.all(...sqliteParams).map(normalizeRow);
    return { rows, rowCount: rows.length };
  }

  const stmt = sqliteDb.prepare(sqliteSql);
  const info = stmt.run(...sqliteParams);
  return { rows: [], rowCount: info.changes, lastInsertRowid: info.lastInsertRowid };
}

export async function getOne(sql, params = []) {
  const res = await query(sql, params);
  return res.rows[0] || null;
}

async function initSqlite() {
  const { DatabaseSync } = await import('node:sqlite');
  const dataDir = path.join(__dirname, 'data');
  fs.mkdirSync(dataDir, { recursive: true });
  const dbPath = path.join(dataDir, 'kissanvani.db');
  sqliteDb = new DatabaseSync(dbPath);
  sqliteDb.exec('PRAGMA foreign_keys = ON;');

  sqliteDb.exec(`
    CREATE TABLE IF NOT EXISTS users (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      name TEXT NOT NULL,
      email TEXT UNIQUE NOT NULL,
      password_hash TEXT NOT NULL,
      role TEXT NOT NULL CHECK (role IN ('farmer', 'officer', 'admin')),
      phone TEXT,
      village TEXT,
      district TEXT,
      preferred_language TEXT DEFAULT 'auto',
      created_at TEXT DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS land_records (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      farmer_user_id INTEGER REFERENCES users(id) ON DELETE SET NULL,
      farmer_name TEXT NOT NULL,
      farmer_code TEXT UNIQUE NOT NULL,
      khasra_no TEXT NOT NULL,
      village TEXT NOT NULL,
      district TEXT NOT NULL,
      state TEXT NOT NULL DEFAULT 'Odisha',
      registered_acres REAL NOT NULL,
      registered_crop TEXT NOT NULL,
      lat REAL NOT NULL,
      lng REAL NOT NULL,
      created_at TEXT DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS policies (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      crop_type TEXT UNIQUE NOT NULL,
      rate_per_acre REAL NOT NULL,
      severity_multiplier_low REAL DEFAULT 0.40,
      severity_multiplier_medium REAL DEFAULT 0.65,
      severity_multiplier_high REAL DEFAULT 0.85,
      severity_multiplier_severe REAL DEFAULT 1.00,
      max_auto_approve_amount REAL DEFAULT 10000.00,
      max_claim_days INTEGER DEFAULT 7,
      max_gps_distance_km REAL DEFAULT 25.00,
      min_confidence_score REAL DEFAULT 0.75,
      default_ai_provider TEXT DEFAULT 'auto',
      updated_at TEXT DEFAULT (datetime('now')),
      updated_by INTEGER REFERENCES users(id) ON DELETE SET NULL
    );

    CREATE TABLE IF NOT EXISTS claims (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      tracking_id TEXT UNIQUE NOT NULL,
      farmer_user_id INTEGER REFERENCES users(id) ON DELETE SET NULL,
      farmer_id_or_name TEXT NOT NULL,
      village_or_district TEXT NOT NULL,
      original_language TEXT DEFAULT 'auto',
      original_transcript TEXT,
      input_modality TEXT NOT NULL CHECK (input_modality IN ('voice', 'image', 'pdf', 'text')),
      crop_type TEXT NOT NULL,
      damage_cause TEXT NOT NULL,
      affected_area_acres REAL NOT NULL,
      estimated_loss_inr REAL DEFAULT 0,
      damage_severity TEXT NOT NULL CHECK (damage_severity IN ('low', 'medium', 'high', 'severe')),
      incident_date TEXT NOT NULL,
      bill_or_receipt_amount REAL DEFAULT 0,
      summary_english TEXT,
      summary_local_language TEXT,
      confidence_score REAL DEFAULT 0.85,
      extraction_warnings TEXT DEFAULT '[]',
      submitted_by_helper INTEGER DEFAULT 0,
      helper_name TEXT,
      photo_path TEXT,
      photo_gps_lat REAL,
      photo_gps_lng REAL,
      photo_captured_at TEXT,
      location_verified INTEGER DEFAULT 0,
      calculated_payout_inr REAL DEFAULT 0,
      ai_provider_used TEXT,
      ai_model_used TEXT,
      status TEXT NOT NULL CHECK (status IN ('approved', 'pending', 'escalated', 'rejected', 'reinspection_requested')),
      escalation_reason TEXT,
      officer_comment TEXT,
      reviewed_by INTEGER REFERENCES users(id) ON DELETE SET NULL,
      reviewed_at TEXT,
      verification_summary TEXT DEFAULT '{}',
      created_at TEXT DEFAULT (datetime('now')),
      updated_at TEXT DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS agent_traces (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      claim_id INTEGER NOT NULL REFERENCES claims(id) ON DELETE CASCADE,
      step_order INTEGER NOT NULL,
      phase TEXT NOT NULL CHECK (phase IN ('PLAN', 'TOOL_CALL', 'OBSERVATION', 'DECISION', 'FALLBACK')),
      tool_name TEXT,
      title TEXT NOT NULL,
      detail TEXT DEFAULT '{}',
      ai_engine TEXT,
      created_at TEXT DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS audit_logs (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      actor_user_id INTEGER REFERENCES users(id) ON DELETE SET NULL,
      actor_role TEXT,
      action TEXT NOT NULL,
      target_type TEXT,
      target_id TEXT,
      details TEXT DEFAULT '{}',
      created_at TEXT DEFAULT (datetime('now'))
    );
  `);
}

async function seedIfEmpty() {
  const existingUsers = await getOne('SELECT COUNT(*) as cnt FROM users');
  if (existingUsers && Number(existingUsers.cnt) > 0) return;

  const passwordHash = await bcrypt.hash('Password123!', 10);

  const farmerRes = await query(
    `INSERT INTO users (name, email, password_hash, role, phone, village, district, preferred_language)
     VALUES ($1, $2, $3, 'farmer', $4, $5, $6, $7) RETURNING id`,
    ['Ramesh Chandra Swain', 'farmer@kisanvaani.ai', passwordHash, '+91-9437011223', 'Niali', 'Cuttack', 'or-IN']
  );
  const farmerId = farmerRes.rows[0].id;

  await query(
    `INSERT INTO users (name, email, password_hash, role, phone, village, district, preferred_language)
     VALUES ($1, $2, $3, 'officer', $4, $5, $6, $7)`,
    ['Priyadarshini Mohanty (Agri Officer)', 'officer@kisanvaani.ai', passwordHash, '+91-9437099887', 'Cuttack Sadar', 'Cuttack', 'en-IN']
  );

  await query(
    `INSERT INTO users (name, email, password_hash, role, phone, village, district, preferred_language)
     VALUES ($1, $2, $3, 'admin', $4, $5, $6, $7)`,
    ['Dr. Arvind Kumar Patnaik (State Admin)', 'admin@kisanvaani.ai', passwordHash, '+91-9437055661', 'Bhubaneswar', 'Khordha', 'en-IN']
  );

  const landSeeds = [
    [farmerId, 'Ramesh Chandra Swain', 'KV-LAND-OD-101', 'KH-442/19', 'Niali', 'Cuttack', 'Odisha', 3.5, 'Paddy', 20.1356, 86.0652],
    [farmerId, 'Ramesh Chandra Swain', 'KV-LAND-OD-102', 'KH-445/02', 'Niali', 'Cuttack', 'Odisha', 1.8, 'Vegetables', 20.141, 86.0715],
    [null, 'Suresh Nayak', 'KV-LAND-OD-103', 'KH-118/07', 'Salepur', 'Cuttack', 'Odisha', 4.0, 'Paddy', 20.4761, 86.1103],
    [null, 'Lakshmi Devi Behera', 'KV-LAND-OD-104', 'KH-209/11', 'Pipili', 'Puri', 'Odisha', 2.5, 'Vegetables', 20.1118, 85.8336],
    [null, 'Harpreet Singh Gill', 'KV-LAND-PB-201', 'KH-88/04', 'Jagraon', 'Ludhiana', 'Punjab', 6.0, 'Wheat', 30.7885, 75.4731],
    [null, 'Venkateswara Rao', 'KV-LAND-AP-301', 'KH-312/09', 'Tenali', 'Guntur', 'Andhra Pradesh', 3.2, 'Cotton', 16.243, 80.64],
  ];

  for (const row of landSeeds) {
    await query(
      `INSERT INTO land_records (farmer_user_id, farmer_name, farmer_code, khasra_no, village, district, state, registered_acres, registered_crop, lat, lng)
       VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11)`,
      row
    );
  }

  const policySeeds = [
    ['Paddy', 6800],
    ['Wheat', 6500],
    ['Cotton', 8500],
    ['Vegetables', 9200],
    ['Pulses', 6000],
    ['Sugarcane', 11000],
    ['Other', 6000],
  ];
  for (const [crop, rate] of policySeeds) {
    await query(
      `INSERT INTO policies (crop_type, rate_per_acre, severity_multiplier_low, severity_multiplier_medium, severity_multiplier_high, severity_multiplier_severe, max_auto_approve_amount, max_claim_days, max_gps_distance_km, min_confidence_score, default_ai_provider)
       VALUES ($1, $2, 0.40, 0.65, 0.85, 1.00, 10000.00, 7, 25.00, 0.75, 'auto')`,
      [crop, rate]
    );
  }

  const today = new Date();
  const daysAgo = (n) => new Date(today.getTime() - n * 86400000).toISOString().slice(0, 10);

  const c1 = await query(
    `INSERT INTO claims (
      tracking_id, farmer_user_id, farmer_id_or_name, village_or_district,
      original_language, original_transcript, input_modality,
      crop_type, damage_cause, affected_area_acres, estimated_loss_inr,
      damage_severity, incident_date, bill_or_receipt_amount,
      summary_english, summary_local_language, confidence_score,
      extraction_warnings, submitted_by_helper, helper_name,
      photo_gps_lat, photo_gps_lng, location_verified,
      calculated_payout_inr, ai_provider_used, ai_model_used,
      status, escalation_reason, verification_summary
    ) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15,$16,$17,$18,$19,$20,$21,$22,$23,$24,$25,$26,$27,$28,$29)
    RETURNING id`,
    [
      'KV-2026-1001',
      farmerId,
      'Ramesh Chandra Swain',
      'Niali, Cuttack',
      'or-IN',
      'ମୋର ନିଆଳି ଗାଁରେ ୧.୨ ଏକର ଧାନ ଫସଲ ବନ୍ୟା ପାଣିରେ ନଷ୍ଟ ହୋଇଯାଇଛି।',
      'voice',
      'Paddy',
      'Flood',
      1.2,
      9500,
      'high',
      daysAgo(2),
      1200,
      '1.2 acres of Paddy crop in Niali, Cuttack suffered high flood damage.',
      'ନିଆଳି, କଟକରେ ୧.୨ ଏକର ଧାନ ଫସଲ ବନ୍ୟାରେ କ୍ଷତିଗ୍ରସ୍ତ ହୋଇଛି।',
      0.92,
      JSON.stringify([]),
      false,
      null,
      20.1362,
      86.066,
      true,
      6936,
      'gemini',
      'gemini-2.5-flash',
      'approved',
      null,
      { land: 'verified', duplicate: 'clear', weather: 'verified', gps: 'verified', confidence: 'high' },
    ]
  );

  const c1Id = c1.rows[0].id;
  const c1Traces = [
    [c1Id, 1, 'PLAN', null, 'Plan Crop Relief Verification Workflow', { goal: 'Verify land, duplicate claims, weather anomaly, GPS, and compute relief payout.' }, 'gemini'],
    [c1Id, 2, 'TOOL_CALL', 'land_registry_lookup_tool', 'Check Registered Land Record', { farmer: 'Ramesh Chandra Swain', registered_acres: 3.5, registered_crop: 'Paddy', matched: true }, 'gemini'],
    [c1Id, 3, 'TOOL_CALL', 'duplicate_claim_check_tool', 'Check 30-Day Duplicate Claims', { duplicate_found: false, recent_claims_count: 0 }, 'gemini'],
    [c1Id, 4, 'TOOL_CALL', 'weather_alert_verification_tool', 'Verify Open-Meteo Weather Anomaly', { district: 'Cuttack', damage_cause: 'Flood', anomaly_verified: true, rainfall_mm: 88.4 }, 'gemini'],
    [c1Id, 5, 'TOOL_CALL', 'geo_timestamp_verification_tool', 'Verify Photo GPS & Timestamp', { distance_km: 0.11, within_25km: true, days_diff: 0, verified: true }, 'gemini'],
    [c1Id, 6, 'TOOL_CALL', 'payout_calculator_tool', 'Calculate Eligible Relief Payout', { rate_per_acre: 6800, acres: 1.2, severity_multiplier: 0.85, payout_inr: 6936 }, 'gemini'],
    [c1Id, 7, 'DECISION', null, 'Auto-Approved Within Policy Threshold', { status: 'approved', payout_inr: 6936, reason: 'All 5 checks passed and payout ₹6,936 < ₹10,000 cap.' }, 'gemini'],
  ];
  for (const t of c1Traces) {
    await query(
      `INSERT INTO agent_traces (claim_id, step_order, phase, tool_name, title, detail, ai_engine)
       VALUES ($1,$2,$3,$4,$5,$6,$7)`,
      t
    );
  }

  const c2 = await query(
    `INSERT INTO claims (
      tracking_id, farmer_user_id, farmer_id_or_name, village_or_district,
      original_language, original_transcript, input_modality,
      crop_type, damage_cause, affected_area_acres, estimated_loss_inr,
      damage_severity, incident_date, bill_or_receipt_amount,
      summary_english, summary_local_language, confidence_score,
      extraction_warnings, submitted_by_helper, helper_name,
      photo_gps_lat, photo_gps_lng, location_verified,
      calculated_payout_inr, ai_provider_used, ai_model_used,
      status, escalation_reason, verification_summary
    ) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15,$16,$17,$18,$19,$20,$21,$22,$23,$24,$25,$26,$27,$28,$29)
    RETURNING id`,
    [
      'KV-2026-1002',
      farmerId,
      'Ramesh Chandra Swain',
      'Niali, Cuttack',
      'hi-IN',
      'तेज चक्रवात और बारिश से मेरी 3.2 एकड़ धान की फसल पूरी तरह गिर गई है।',
      'voice',
      'Paddy',
      'Cyclone',
      3.2,
      28000,
      'severe',
      daysAgo(1),
      3400,
      '3.2 acres of Paddy crop in Niali, Cuttack suffered severe cyclone damage. Payout exceeds ₹10,000 auto-approval cap.',
      'नियाली, कटक में चक्रवात से 3.2 एकड़ धान की फसल को भारी नुकसान हुआ है।',
      0.89,
      JSON.stringify([]),
      true,
      'Bikash Panda (Gram Sathi)',
      20.137,
      86.0645,
      true,
      21760,
      'opensource',
      'qwen3.5:9b',
      'escalated',
      'Calculated payout ₹21,760 exceeds auto-approval threshold of ₹10,000; routed to Agricultural Officer.',
      { land: 'verified', duplicate: 'clear', weather: 'verified', gps: 'verified', confidence: 'high' },
    ]
  );

  const c2Id = c2.rows[0].id;
  await query(
    `INSERT INTO agent_traces (claim_id, step_order, phase, tool_name, title, detail, ai_engine)
     VALUES ($1, 1, 'PLAN', NULL, 'Plan Crop Relief Verification Workflow', $2, 'opensource'),
            ($1, 2, 'TOOL_CALL', 'payout_calculator_tool', 'Calculate Eligible Relief Payout', $3, 'opensource'),
            ($1, 3, 'DECISION', NULL, 'Escalated to Officer Approval Queue', $4, 'opensource')`,
    [
      c2Id,
      { goal: 'Verify high-value cyclone claim submitted via Gram Sathi helper.' },
      { rate_per_acre: 6800, acres: 3.2, severity_multiplier: 1.0, payout_inr: 21760 },
      { status: 'escalated', reason: 'Payout ₹21,760 >= ₹10,000 auto-approve limit.' },
    ]
  );

  await query(
    `INSERT INTO claims (
      tracking_id, farmer_user_id, farmer_id_or_name, village_or_district,
      original_language, original_transcript, input_modality,
      crop_type, damage_cause, affected_area_acres, estimated_loss_inr,
      damage_severity, incident_date, bill_or_receipt_amount,
      summary_english, summary_local_language, confidence_score,
      extraction_warnings, submitted_by_helper, helper_name,
      photo_gps_lat, photo_gps_lng, location_verified,
      calculated_payout_inr, ai_provider_used, ai_model_used,
      status, escalation_reason, verification_summary
    ) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15,$16,$17,$18,$19,$20,$21,$22,$23,$24,$25,$26,$27,$28,$29)`,
    [
      'KV-2026-1003',
      null,
      'Lakshmi Devi Behera',
      'Pipili, Puri',
      'en-IN',
      'Heavy pest attack damaged 1.5 acres of brinjal and tomato vegetables in Pipili.',
      'image',
      'Vegetables',
      'Pest',
      1.5,
      11000,
      'medium',
      daysAgo(3),
      2150,
      '1.5 acres of Vegetables in Pipili, Puri affected by pest infestation. Photo GPS missing.',
      '1.5 acres of Vegetables in Pipili, Puri affected by pest infestation.',
      0.72,
      JSON.stringify(['Photo EXIF GPS missing for claim >= ₹5,000', 'Confidence score 0.72 below 0.75 auto-approval threshold']),
      false,
      null,
      null,
      null,
      false,
      8970,
      'gemini',
      'gemini-2.5-flash',
      'escalated',
      'Confidence score 0.72 < 0.75 and missing EXIF GPS on claim >= ₹5,000.',
      { land: 'verified', duplicate: 'clear', weather: 'not_applicable', gps: 'missing', confidence: 'low' },
    ]
  );
}

export async function initDb() {
  if (process.env.DATABASE_URL && process.env.DATABASE_URL.trim() !== '') {
    activeClient = 'postgres';
    pgPool = new Pool({
      connectionString: process.env.DATABASE_URL,
      ssl: process.env.DATABASE_URL.includes('localhost') ? false : { rejectUnauthorized: false },
    });
    // Ensure schema exists if running against an empty Postgres DB
    const schemaPath = path.resolve(__dirname, '../database/schema.sql');
    if (fs.existsSync(schemaPath)) {
      const schemaSql = fs.readFileSync(schemaPath, 'utf8');
      await pgPool.query(schemaSql);
    }
    await seedIfEmpty();
    console.log('✅ Connected to PostgreSQL database');
  } else {
    activeClient = 'sqlite';
    await initSqlite();
    await seedIfEmpty();
    console.log('✅ Connected to local SQLite database (backend/data/kissanvani.db)');
  }
}

