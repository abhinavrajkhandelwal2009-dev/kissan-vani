-- Kissan Vani (KisanVaani AI) - Seed Data
-- Demo Password for all 3 accounts: Password123!
-- Bcrypt hash generated for 'Password123!' (10 rounds)

INSERT INTO users (name, email, password_hash, role, phone, village, district, preferred_language)
VALUES
  ('Ramesh Chandra Swain', 'farmer@kisanvaani.ai', '$2b$10$N9qo8uLOickgx2ZMRZoMyeIjZAgcfl7p92ldGxad68LJZdL17lhWy', 'farmer', '+91-9437011223', 'Niali', 'Cuttack', 'or-IN'),
  ('Priyadarshini Mohanty (Agri Officer)', 'officer@kisanvaani.ai', '$2b$10$N9qo8uLOickgx2ZMRZoMyeIjZAgcfl7p92ldGxad68LJZdL17lhWy', 'officer', '+91-9437099887', 'Cuttack Sadar', 'Cuttack', 'en-IN'),
  ('Dr. Arvind Kumar Patnaik (State Admin)', 'admin@kisanvaani.ai', '$2b$10$N9qo8uLOickgx2ZMRZoMyeIjZAgcfl7p92ldGxad68LJZdL17lhWy', 'admin', '+91-9437055661', 'Bhubaneswar', 'Khordha', 'en-IN')
ON CONFLICT (email) DO NOTHING;

-- Land Registry Records (Odisha/Cuttack & multi-region)
INSERT INTO land_records (farmer_user_id, farmer_name, farmer_code, khasra_no, village, district, state, registered_acres, registered_crop, lat, lng)
VALUES
  ((SELECT id FROM users WHERE email = 'farmer@kisanvaani.ai'), 'Ramesh Chandra Swain', 'KV-LAND-OD-101', 'KH-442/19', 'Niali', 'Cuttack', 'Odisha', 3.50, 'Paddy', 20.1356, 86.0652),
  ((SELECT id FROM users WHERE email = 'farmer@kisanvaani.ai'), 'Ramesh Chandra Swain', 'KV-LAND-OD-102', 'KH-445/02', 'Niali', 'Cuttack', 'Odisha', 1.80, 'Vegetables', 20.1410, 86.0715),
  (NULL, 'Suresh Nayak', 'KV-LAND-OD-103', 'KH-118/07', 'Salepur', 'Cuttack', 'Odisha', 4.00, 'Paddy', 20.4761, 86.1103),
  (NULL, 'Lakshmi Devi Behera', 'KV-LAND-OD-104', 'KH-209/11', 'Pipili', 'Puri', 'Odisha', 2.50, 'Vegetables', 20.1118, 85.8336),
  (NULL, 'Harpreet Singh Gill', 'KV-LAND-PB-201', 'KH-88/04', 'Jagraon', 'Ludhiana', 'Punjab', 6.00, 'Wheat', 30.7885, 75.4731),
  (NULL, 'Venkateswara Rao', 'KV-LAND-AP-301', 'KH-312/09', 'Tenali', 'Guntur', 'Andhra Pradesh', 3.20, 'Cotton', 16.2430, 80.6400)
ON CONFLICT (farmer_code) DO NOTHING;

-- Relief Calculation Policies & Rules
INSERT INTO policies (crop_type, rate_per_acre, severity_multiplier_low, severity_multiplier_medium, severity_multiplier_high, severity_multiplier_severe, max_auto_approve_amount, max_claim_days, max_gps_distance_km, min_confidence_score, default_ai_provider)
VALUES
  ('Paddy', 6800.00, 0.40, 0.65, 0.85, 1.00, 10000.00, 7, 25.00, 0.75, 'auto'),
  ('Wheat', 6500.00, 0.40, 0.65, 0.85, 1.00, 10000.00, 7, 25.00, 0.75, 'auto'),
  ('Cotton', 8500.00, 0.40, 0.65, 0.85, 1.00, 10000.00, 7, 25.00, 0.75, 'auto'),
  ('Vegetables', 9200.00, 0.40, 0.65, 0.85, 1.00, 10000.00, 7, 25.00, 0.75, 'auto'),
  ('Pulses', 6000.00, 0.40, 0.65, 0.85, 1.00, 10000.00, 7, 25.00, 0.75, 'auto'),
  ('Sugarcane', 11000.00, 0.40, 0.65, 0.85, 1.00, 10000.00, 7, 25.00, 0.75, 'auto'),
  ('Other', 6000.00, 0.40, 0.65, 0.85, 1.00, 10000.00, 7, 25.00, 0.75, 'auto')
ON CONFLICT (crop_type) DO NOTHING;

-- Sample Historical Claims for Immediate Dashboard & Tracking Demo
INSERT INTO claims (
  tracking_id, farmer_user_id, farmer_id_or_name, village_or_district,
  original_language, original_transcript, input_modality,
  crop_type, damage_cause, affected_area_acres, estimated_loss_inr,
  damage_severity, incident_date, bill_or_receipt_amount,
  summary_english, summary_local_language, confidence_score,
  extraction_warnings, submitted_by_helper, helper_name,
  photo_gps_lat, photo_gps_lng, location_verified,
  calculated_payout_inr, ai_provider_used, ai_model_used,
  status, escalation_reason, verification_summary
)
VALUES
  (
    'KV-2026-1001',
    (SELECT id FROM users WHERE email = 'farmer@kisanvaani.ai'),
    'Ramesh Chandra Swain',
    'Niali, Cuttack',
    'or-IN',
    'ମୋର ନିଆଳି ଗାଁରେ ୧.୨ ଏକର ଧାନ ଫସଲ ବନ୍ୟା ପାଣିରେ ନଷ୍ଟ ହୋଇଯାଇଛି।',
    'voice',
    'Paddy',
    'Flood',
    1.20,
    9500.00,
    'high',
    CURRENT_DATE - INTERVAL '2 days',
    1200.00,
    '1.2 acres of Paddy crop in Niali, Cuttack suffered high flood damage.',
    'ନିଆଳି, କଟକରେ ୧.୨ ଏକର ଧାନ ଫସଲ ବନ୍ୟାରେ କ୍ଷତିଗ୍ରସ୍ତ ହୋଇଛି।',
    0.92,
    '[]'::jsonb,
    FALSE,
    NULL,
    20.1362,
    86.0660,
    TRUE,
    6936.00,
    'gemini',
    'gemini-2.5-flash',
    'approved',
    NULL,
    '{"land":"verified","duplicate":"clear","weather":"verified","gps":"verified","confidence":"high"}'::jsonb
  ),
  (
    'KV-2026-1002',
    (SELECT id FROM users WHERE email = 'farmer@kisanvaani.ai'),
    'Ramesh Chandra Swain',
    'Niali, Cuttack',
    'hi-IN',
    'तेज चक्रवात और बारिश से मेरी 3.2 एकड़ धान की फसल पूरी तरह गिर गई है।',
    'voice',
    'Paddy',
    'Cyclone',
    3.20,
    28000.00,
    'severe',
    CURRENT_DATE - INTERVAL '1 day',
    3400.00,
    '3.2 acres of Paddy crop in Niali, Cuttack suffered severe cyclone damage. Payout exceeds ₹10,000 auto-approval cap.',
    'नियाली, कटक में चक्रवात से 3.2 एकड़ धान की फसल को भारी नुकसान हुआ है।',
    0.89,
    '[]'::jsonb,
    TRUE,
    'Bikash Panda (Gram Sathi)',
    20.1370,
    86.0645,
    TRUE,
    21760.00,
    'opensource',
    'qwen3.5:9b',
    'escalated',
    'Calculated payout ₹21,760 exceeds auto-approval threshold of ₹10,000; routed to Agricultural Officer.',
    '{"land":"verified","duplicate":"clear","weather":"verified","gps":"verified","confidence":"high"}'::jsonb
  ),
  (
    'KV-2026-1003',
    NULL,
    'Lakshmi Devi Behera',
    'Pipili, Puri',
    'en-IN',
    'Heavy pest attack damaged 1.5 acres of brinjal and tomato vegetables in Pipili.',
    'image',
    'Vegetables',
    'Pest',
    1.50,
    11000.00,
    'medium',
    CURRENT_DATE - INTERVAL '3 days',
    2150.00,
    '1.5 acres of Vegetables in Pipili, Puri affected by pest infestation. Photo GPS missing.',
    '1.5 acres of Vegetables in Pipili, Puri affected by pest infestation.',
    0.72,
    '["Photo EXIF GPS missing for claim >= ₹5,000","Confidence score 0.72 below 0.75 auto-approval threshold"]'::jsonb,
    FALSE,
    NULL,
    NULL,
    NULL,
    FALSE,
    8970.00,
    'gemini',
    'gemini-2.5-flash',
    'escalated',
    'Confidence score 0.72 < 0.75 and missing EXIF GPS on claim >= ₹5,000.',
    '{"land":"verified","duplicate":"clear","weather":"not_applicable","gps":"missing","confidence":"low"}'::jsonb
  )
ON CONFLICT (tracking_id) DO NOTHING;

INSERT INTO agent_traces (claim_id, step_order, phase, tool_name, title, detail, ai_engine)
SELECT id, 1, 'PLAN', NULL, 'Plan Crop Relief Verification Workflow', '{"goal":"Validate multimodal claim, verify land/weather/GPS/duplicates, calculate relief payout, and decide auto-approve vs officer escalation"}'::jsonb, 'gemini'
FROM claims WHERE tracking_id = 'KV-2026-1001'
AND NOT EXISTS (SELECT 1 FROM agent_traces WHERE claim_id = claims.id AND step_order = 1);

INSERT INTO agent_traces (claim_id, step_order, phase, tool_name, title, detail, ai_engine)
SELECT id, 2, 'TOOL_CALL', 'land_registry_lookup_tool', 'Check Registered Land Record', '{"farmer":"Ramesh Chandra Swain","registered_acres":3.5,"registered_crop":"Paddy","matched":true}'::jsonb, 'gemini'
FROM claims WHERE tracking_id = 'KV-2026-1001'
AND NOT EXISTS (SELECT 1 FROM agent_traces WHERE claim_id = claims.id AND step_order = 2);

INSERT INTO agent_traces (claim_id, step_order, phase, tool_name, title, detail, ai_engine)
SELECT id, 3, 'TOOL_CALL', 'payout_calculator_tool', 'Calculate Eligible Relief Payout', '{"rate_per_acre":6800,"acres":1.2,"multiplier":0.85,"payout_inr":6936}'::jsonb, 'gemini'
FROM claims WHERE tracking_id = 'KV-2026-1001'
AND NOT EXISTS (SELECT 1 FROM agent_traces WHERE claim_id = claims.id AND step_order = 3);

INSERT INTO agent_traces (claim_id, step_order, phase, tool_name, title, detail, ai_engine)
SELECT id, 4, 'DECISION', NULL, 'Auto-Approved Within Policy Threshold', '{"status":"approved","payout_inr":6936,"reason":"All 5 checks passed and payout < ₹10,000"}'::jsonb, 'gemini'
FROM claims WHERE tracking_id = 'KV-2026-1001'
AND NOT EXISTS (SELECT 1 FROM agent_traces WHERE claim_id = claims.id AND step_order = 4);

