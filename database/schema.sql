-- Kissan Vani (KisanVaani AI) - Supabase PostgreSQL Schema
-- Safe to run in Supabase SQL Editor or any PostgreSQL 14+ instance

CREATE EXTENSION IF NOT EXISTS "pgcrypto";

CREATE TABLE IF NOT EXISTS users (
  id SERIAL PRIMARY KEY,
  name TEXT NOT NULL,
  email TEXT UNIQUE NOT NULL,
  password_hash TEXT NOT NULL,
  role TEXT NOT NULL CHECK (role IN ('farmer', 'officer', 'admin')),
  phone TEXT,
  village TEXT,
  district TEXT,
  preferred_language TEXT DEFAULT 'auto',
  created_at TIMESTAMPTZ DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS land_records (
  id SERIAL PRIMARY KEY,
  farmer_user_id INTEGER REFERENCES users(id) ON DELETE SET NULL,
  farmer_name TEXT NOT NULL,
  farmer_code TEXT UNIQUE NOT NULL,
  khasra_no TEXT NOT NULL,
  village TEXT NOT NULL,
  district TEXT NOT NULL,
  state TEXT NOT NULL DEFAULT 'Odisha',
  registered_acres NUMERIC(10, 2) NOT NULL,
  registered_crop TEXT NOT NULL,
  lat DOUBLE PRECISION NOT NULL,
  lng DOUBLE PRECISION NOT NULL,
  created_at TIMESTAMPTZ DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS policies (
  id SERIAL PRIMARY KEY,
  crop_type TEXT UNIQUE NOT NULL,
  rate_per_acre NUMERIC(12, 2) NOT NULL,
  severity_multiplier_low NUMERIC(5, 2) DEFAULT 0.40,
  severity_multiplier_medium NUMERIC(5, 2) DEFAULT 0.65,
  severity_multiplier_high NUMERIC(5, 2) DEFAULT 0.85,
  severity_multiplier_severe NUMERIC(5, 2) DEFAULT 1.00,
  max_auto_approve_amount NUMERIC(12, 2) DEFAULT 10000.00,
  max_claim_days INTEGER DEFAULT 7,
  max_gps_distance_km NUMERIC(8, 2) DEFAULT 25.00,
  min_confidence_score NUMERIC(4, 2) DEFAULT 0.75,
  default_ai_provider TEXT DEFAULT 'auto',
  updated_at TIMESTAMPTZ DEFAULT NOW(),
  updated_by INTEGER REFERENCES users(id) ON DELETE SET NULL
);

CREATE TABLE IF NOT EXISTS claims (
  id SERIAL PRIMARY KEY,
  tracking_id TEXT UNIQUE NOT NULL,
  farmer_user_id INTEGER REFERENCES users(id) ON DELETE SET NULL,
  farmer_id_or_name TEXT NOT NULL,
  village_or_district TEXT NOT NULL,
  original_language TEXT DEFAULT 'auto',
  original_transcript TEXT,
  input_modality TEXT NOT NULL CHECK (input_modality IN ('voice', 'image', 'pdf', 'text')),
  crop_type TEXT NOT NULL,
  damage_cause TEXT NOT NULL,
  affected_area_acres NUMERIC(10, 2) NOT NULL,
  estimated_loss_inr NUMERIC(12, 2) DEFAULT 0,
  damage_severity TEXT NOT NULL CHECK (damage_severity IN ('low', 'medium', 'high', 'severe')),
  incident_date DATE NOT NULL,
  bill_or_receipt_amount NUMERIC(12, 2) DEFAULT 0,
  summary_english TEXT,
  summary_local_language TEXT,
  confidence_score NUMERIC(4, 2) DEFAULT 0.85,
  extraction_warnings JSONB DEFAULT '[]'::jsonb,
  submitted_by_helper BOOLEAN DEFAULT FALSE,
  helper_name TEXT,
  photo_path TEXT,
  photo_gps_lat DOUBLE PRECISION,
  photo_gps_lng DOUBLE PRECISION,
  photo_captured_at TIMESTAMPTZ,
  location_verified BOOLEAN DEFAULT FALSE,
  calculated_payout_inr NUMERIC(12, 2) DEFAULT 0,
  ai_provider_used TEXT,
  ai_model_used TEXT,
  status TEXT NOT NULL CHECK (status IN ('approved', 'pending', 'escalated', 'rejected', 'reinspection_requested')),
  escalation_reason TEXT,
  officer_comment TEXT,
  reviewed_by INTEGER REFERENCES users(id) ON DELETE SET NULL,
  reviewed_at TIMESTAMPTZ,
  verification_summary JSONB DEFAULT '{}'::jsonb,
  created_at TIMESTAMPTZ DEFAULT NOW(),
  updated_at TIMESTAMPTZ DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS agent_traces (
  id SERIAL PRIMARY KEY,
  claim_id INTEGER NOT NULL REFERENCES claims(id) ON DELETE CASCADE,
  step_order INTEGER NOT NULL,
  phase TEXT NOT NULL CHECK (phase IN ('PLAN', 'TOOL_CALL', 'OBSERVATION', 'DECISION', 'FALLBACK')),
  tool_name TEXT,
  title TEXT NOT NULL,
  detail JSONB DEFAULT '{}'::jsonb,
  ai_engine TEXT,
  created_at TIMESTAMPTZ DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS audit_logs (
  id SERIAL PRIMARY KEY,
  actor_user_id INTEGER REFERENCES users(id) ON DELETE SET NULL,
  actor_role TEXT,
  action TEXT NOT NULL,
  target_type TEXT,
  target_id TEXT,
  details JSONB DEFAULT '{}'::jsonb,
  created_at TIMESTAMPTZ DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_claims_tracking_id ON claims(tracking_id);
CREATE INDEX IF NOT EXISTS idx_claims_status ON claims(status);
CREATE INDEX IF NOT EXISTS idx_claims_farmer ON claims(farmer_user_id);
CREATE INDEX IF NOT EXISTS idx_traces_claim ON agent_traces(claim_id);

