import express from 'express';
import multer from 'multer';
import exifr from 'exifr';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { getOne, query } from '../db.js';
import { authenticateJWT, requireRole } from '../middleware/auth.js';
import { ConfirmClaimSchema, ReviewClaimSchema } from '../schemas/claimSchema.js';
import { extractMultimodalClaim } from '../services/aiProvider.js';
import { runClaimVerificationAgent } from '../agent/claimAgent.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const uploadsDir = path.resolve(__dirname, '../uploads');
fs.mkdirSync(uploadsDir, { recursive: true });

const storage = multer.diskStorage({
  destination: (_req, _file, cb) => cb(null, uploadsDir),
  filename: (_req, file, cb) => {
    const ext = path.extname(file.originalname || '').slice(0, 10);
    const safeName = `${Date.now()}-${Math.round(Math.random() * 1e6)}${ext}`;
    cb(null, safeName);
  },
});

const upload = multer({
  storage,
  limits: { fileSize: 15 * 1024 * 1024 },
});

const router = express.Router();

async function generateTrackingId() {
  const year = new Date().getFullYear();
  const suffix = Math.floor(1000 + Math.random() * 9000);
  const candidate = `KV-${year}-${suffix}`;
  const exists = await getOne('SELECT id FROM claims WHERE tracking_id = $1', [candidate]);
  if (exists) {
    return `KV-${year}-${Math.floor(10000 + Math.random() * 89999)}`;
  }
  return candidate;
}

// Public Tracking Endpoint (non-sensitive summary only)
router.get('/track/:trackingId', async (req, res, next) => {
  try {
    const trackingId = req.params.trackingId.trim().toUpperCase();
    const claim = await getOne(
      `SELECT tracking_id, crop_type, damage_cause, affected_area_acres, damage_severity,
              village_or_district, status, calculated_payout_inr, verification_summary,
              escalation_reason, officer_comment, ai_provider_used, input_modality,
              incident_date, created_at, updated_at, reviewed_at, summary_english, summary_local_language
       FROM claims WHERE UPPER(tracking_id) = $1`,
      [trackingId]
    );

    if (!claim) {
      return res.status(404).json({ error: `No claim found with Tracking ID ${trackingId}.` });
    }

    const steps = [
      { key: 'submitted', label: 'Claim Received & AI Structured', done: true },
      {
        key: 'verified',
        label: '5-Tool Verification (Land, Duplicate, Weather, GPS, Payout)',
        done: true,
      },
      {
        key: 'decision',
        label:
          claim.status === 'approved'
            ? 'Relief Approved'
            : claim.status === 'escalated'
            ? 'Under Agricultural Officer Review'
            : claim.status === 'reinspection_requested'
            ? 'Field Re-inspection Requested'
            : claim.status === 'rejected'
            ? 'Closed by Officer'
            : 'Pending Review',
        done: ['approved', 'rejected'].includes(claim.status),
        active: ['escalated', 'pending', 'reinspection_requested'].includes(claim.status),
      },
    ];

    return res.json({ claim, steps });
  } catch (err) {
    return next(err);
  }
});

// Multimodal Intake & Extraction ("What the Agent Understood")
router.post('/extract', authenticateJWT, upload.single('file'), async (req, res, next) => {
  try {
    const transcript = req.body.transcript || req.body.text || '';
    const language = req.body.language || 'auto';
    const modality = req.body.modality || (req.file ? (req.file.mimetype.startsWith('image/') ? 'image' : req.file.mimetype === 'application/pdf' ? 'pdf' : 'voice') : 'voice');
    const aiProvider = req.body.ai_provider || 'auto';

    let photoGpsLat = req.body.browser_lat ? Number(req.body.browser_lat) : null;
    let photoGpsLng = req.body.browser_lng ? Number(req.body.browser_lng) : null;
    let photoCapturedAt = req.body.photo_captured_at || null;
    let exifSource = photoGpsLat != null ? 'browser-geolocation' : null;

    if (req.file && req.file.mimetype.startsWith('image/')) {
      try {
        const exifData = await exifr.parse(req.file.path, { gps: true });
        if (exifData) {
          if (exifData.latitude != null && exifData.longitude != null) {
            photoGpsLat = Number(exifData.latitude.toFixed(6));
            photoGpsLng = Number(exifData.longitude.toFixed(6));
            exifSource = 'image-exif';
          }
          if (exifData.DateTimeOriginal || exifData.CreateDate) {
            const dt = new Date(exifData.DateTimeOriginal || exifData.CreateDate);
            if (!Number.isNaN(dt.getTime())) {
              photoCapturedAt = dt.toISOString();
            }
          }
        }
      } catch {
        // EXIF missing or unsupported image format
      }
    }

    const userRow = await getOne('SELECT id, name, village, district FROM users WHERE id = $1', [req.user.id]);

    const extraction = await extractMultimodalClaim({
      transcriptText: transcript,
      language,
      modality,
      file: req.file || null,
      preferredProvider: aiProvider,
      userContext: userRow,
    });

    const photoPath = req.file ? `/uploads/${req.file.filename}` : null;

    return res.json({
      extracted: extraction.extracted,
      ai_provider_used: extraction.ai_provider_used,
      ai_model_used: extraction.ai_model_used,
      fallback_triggered: extraction.fallback_triggered,
      provider_errors: extraction.provider_errors,
      media: {
        photo_path: photoPath,
        photo_gps_lat: photoGpsLat,
        photo_gps_lng: photoGpsLng,
        photo_captured_at: photoCapturedAt,
        gps_source: exifSource,
      },
    });
  } catch (err) {
    return next(err);
  }
});

// Confirm Extracted Data & Execute 5-Tool LangGraph Agent Workflow
router.post('/confirm', authenticateJWT, async (req, res, next) => {
  try {
    const parsed = ConfirmClaimSchema.safeParse(req.body);
    if (!parsed.success) {
      return res.status(400).json({
        error: parsed.error.errors.map((e) => `${e.path.join('.')}: ${e.message}`).join('; '),
      });
    }

    const input = parsed.data;
    const farmerUserId = req.user.role === 'farmer' ? req.user.id : null;
    const trackingId = await generateTrackingId();

    const agentRun = await runClaimVerificationAgent({
      claimInput: input,
      farmerUserId,
    });

    const { decision, traces } = agentRun;

    const inserted = await query(
      `INSERT INTO claims (
        tracking_id, farmer_user_id, farmer_id_or_name, village_or_district,
        original_language, original_transcript, input_modality,
        crop_type, damage_cause, affected_area_acres, estimated_loss_inr,
        damage_severity, incident_date, bill_or_receipt_amount,
        summary_english, summary_local_language, confidence_score,
        extraction_warnings, submitted_by_helper, helper_name,
        photo_path, photo_gps_lat, photo_gps_lng, photo_captured_at, location_verified,
        calculated_payout_inr, ai_provider_used, ai_model_used,
        status, escalation_reason, verification_summary
      ) VALUES (
        $1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15,$16,$17,$18,$19,$20,$21,$22,$23,$24,$25,$26,$27,$28,$29,$30,$31
      ) RETURNING *`,
      [
        trackingId,
        farmerUserId,
        input.farmer_id_or_name,
        input.village_or_district,
        input.original_language,
        input.original_transcript,
        input.input_modality,
        input.crop_type,
        input.damage_cause,
        input.affected_area_acres,
        input.estimated_loss_inr,
        input.damage_severity,
        input.incident_date,
        input.bill_or_receipt_amount,
        input.summary_english,
        input.summary_local_language,
        input.confidence_score,
        JSON.stringify(input.extraction_warnings || []),
        Boolean(input.submitted_by_helper),
        input.helper_name || null,
        input.photo_path || null,
        input.photo_gps_lat ?? null,
        input.photo_gps_lng ?? null,
        input.photo_captured_at || null,
        decision.location_verified,
        decision.calculated_payout_inr,
        input.ai_provider_used || input.ai_provider_preference || 'auto',
        input.ai_model_used || 'langgraph',
        decision.status,
        decision.escalation_reason,
        decision.verification_summary,
      ]
    );

    const claim = inserted.rows[0];

    for (const t of traces) {
      await query(
        `INSERT INTO agent_traces (claim_id, step_order, phase, tool_name, title, detail, ai_engine)
         VALUES ($1,$2,$3,$4,$5,$6,$7)`,
        [claim.id, t.step_order, t.phase, t.tool_name, t.title, t.detail, t.ai_engine]
      );
    }

    await query(
      `INSERT INTO audit_logs (actor_user_id, actor_role, action, target_type, target_id, details)
       VALUES ($1,$2,$3,$4,$5,$6)`,
      [
        req.user.id,
        req.user.role,
        'CLAIM_SUBMITTED',
        'claim',
        claim.tracking_id,
        {
          status: claim.status,
          payout_inr: claim.calculated_payout_inr,
          modality: claim.input_modality,
          ai_provider: claim.ai_provider_used,
        },
      ]
    );

    const savedTraces = await query('SELECT * FROM agent_traces WHERE claim_id = $1 ORDER BY step_order ASC', [
      claim.id,
    ]);

    return res.status(201).json({
      claim,
      traces: savedTraces.rows,
      tool_outputs: {
        land: agentRun.landResult,
        duplicate: agentRun.duplicateResult,
        payout: agentRun.payoutResult,
        weather: agentRun.weatherResult,
        geo: agentRun.geoResult,
      },
    });
  } catch (err) {
    return next(err);
  }
});

// List Claims (RBAC: farmer sees own; officer/admin see all)
router.get('/', authenticateJWT, async (req, res, next) => {
  try {
    const statusFilter = req.query.status;
    const params = [];
    const clauses = [];

    if (req.user.role === 'farmer') {
      params.push(req.user.id);
      clauses.push(`farmer_user_id = $${params.length}`);
    }

    if (statusFilter && statusFilter !== 'all') {
      params.push(statusFilter);
      clauses.push(`status = $${params.length}`);
    }

    const where = clauses.length ? `WHERE ${clauses.join(' AND ')}` : '';
    const result = await query(`SELECT * FROM claims ${where} ORDER BY id DESC`, params);
    return res.json({ claims: result.rows });
  } catch (err) {
    return next(err);
  }
});

// Single Claim + Agent Trace + Land Record
router.get('/:id', authenticateJWT, async (req, res, next) => {
  try {
    const idParam = req.params.id;
    const isNumeric = /^\d+$/.test(idParam);
    const claim = isNumeric
      ? await getOne('SELECT * FROM claims WHERE id = $1', [Number(idParam)])
      : await getOne('SELECT * FROM claims WHERE UPPER(tracking_id) = $1', [idParam.toUpperCase()]);

    if (!claim) return res.status(404).json({ error: 'Claim not found.' });

    if (req.user.role === 'farmer' && claim.farmer_user_id !== req.user.id) {
      return res.status(403).json({ error: 'You can only view your own claims.' });
    }

    const tracesRes = await query('SELECT * FROM agent_traces WHERE claim_id = $1 ORDER BY step_order ASC', [claim.id]);
    const landRecord = await getOne(
      `SELECT * FROM land_records WHERE farmer_user_id = $1 OR LOWER(farmer_name) LIKE LOWER($2) LIMIT 1`,
      [claim.farmer_user_id || -1, `%${claim.farmer_id_or_name}%`]
    );

    return res.json({
      claim,
      traces: tracesRes.rows,
      land_record: landRecord,
    });
  } catch (err) {
    return next(err);
  }
});

// Officer / Admin Human-in-the-Loop Decision
router.post('/:id/review', authenticateJWT, requireRole('officer', 'admin'), async (req, res, next) => {
  try {
    const parsed = ReviewClaimSchema.safeParse(req.body);
    if (!parsed.success) {
      return res.status(400).json({ error: parsed.error.errors[0]?.message || 'Invalid review request.' });
    }

    const claim = await getOne('SELECT * FROM claims WHERE id = $1', [Number(req.params.id)]);
    if (!claim) return res.status(404).json({ error: 'Claim not found.' });

    const { decision, officer_comment } = parsed.data;
    const nowIso = new Date().toISOString();

    const updated = await query(
      `UPDATE claims
       SET status = $1, officer_comment = $2, reviewed_by = $3, reviewed_at = $4, updated_at = $4
       WHERE id = $5
       RETURNING *`,
      [decision, officer_comment, req.user.id, nowIso, claim.id]
    );

    const lastStepRow = await getOne('SELECT MAX(step_order) as max_step FROM agent_traces WHERE claim_id = $1', [
      claim.id,
    ]);
    const nextStep = Number(lastStepRow?.max_step || 0) + 1;

    await query(
      `INSERT INTO agent_traces (claim_id, step_order, phase, tool_name, title, detail, ai_engine)
       VALUES ($1,$2,'DECISION','human_officer_review',$3,$4,'human-officer')`,
      [
        claim.id,
        nextStep,
        `Officer Decision: ${decision.replace('_', ' ').toUpperCase()}`,
        {
          reviewer_id: req.user.id,
          reviewer_name: req.user.name,
          decision,
          officer_comment,
        },
      ]
    );

    await query(
      `INSERT INTO audit_logs (actor_user_id, actor_role, action, target_type, target_id, details)
       VALUES ($1,$2,$3,'claim',$4,$5)`,
      [
        req.user.id,
        req.user.role,
        `OFFICER_${decision.toUpperCase()}`,
        claim.tracking_id,
        { officer_comment, previous_status: claim.status, new_status: decision },
      ]
    );

    const tracesRes = await query('SELECT * FROM agent_traces WHERE claim_id = $1 ORDER BY step_order ASC', [claim.id]);

    return res.json({
      claim: updated.rows[0],
      traces: tracesRes.rows,
    });
  } catch (err) {
    return next(err);
  }
});

export default router;

