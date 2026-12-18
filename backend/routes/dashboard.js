import express from 'express';
import { getOne, query } from '../db.js';
import { authenticateJWT, requireRole } from '../middleware/auth.js';
import { UpdatePolicySchema } from '../schemas/claimSchema.js';

const router = express.Router();

router.get('/stats', authenticateJWT, requireRole('officer', 'admin'), async (_req, res, next) => {
  try {
    const claimsRes = await query('SELECT * FROM claims ORDER BY id DESC');
    const claims = claimsRes.rows;

    const summary = {
      total: claims.length,
      processed: claims.filter((c) => c.status === 'approved').length,
      approved: claims.filter((c) => c.status === 'approved').length,
      pending: claims.filter((c) => c.status === 'pending').length,
      escalated: claims.filter((c) => c.status === 'escalated').length,
      rejected: claims.filter((c) => c.status === 'rejected').length,
      reinspection_requested: claims.filter((c) => c.status === 'reinspection_requested').length,
      total_approved_payout_inr: claims
        .filter((c) => c.status === 'approved')
        .reduce((sum, c) => sum + Number(c.calculated_payout_inr || 0), 0),
      total_escalated_payout_inr: claims
        .filter((c) => c.status === 'escalated')
        .reduce((sum, c) => sum + Number(c.calculated_payout_inr || 0), 0),
    };

    const byCrop = {};
    const byModality = {};
    const byProvider = {};

    for (const c of claims) {
      byCrop[c.crop_type] = (byCrop[c.crop_type] || 0) + 1;
      byModality[c.input_modality] = (byModality[c.input_modality] || 0) + 1;
      const prov = c.ai_provider_used || 'unknown';
      byProvider[prov] = (byProvider[prov] || 0) + 1;
    }

    return res.json({
      summary,
      by_crop: byCrop,
      by_modality: byModality,
      by_provider: byProvider,
      recent_claims: claims.slice(0, 10),
    });
  } catch (err) {
    return next(err);
  }
});

router.get('/audit-logs', authenticateJWT, requireRole('officer', 'admin'), async (_req, res, next) => {
  try {
    const resLogs = await query(
      `SELECT a.*, u.name as actor_name, u.email as actor_email
       FROM audit_logs a
       LEFT JOIN users u ON a.actor_user_id = u.id
       ORDER BY a.id DESC
       LIMIT 60`
    );
    return res.json({ logs: resLogs.rows });
  } catch (err) {
    return next(err);
  }
});

router.get('/policies', authenticateJWT, async (_req, res, next) => {
  try {
    const resPol = await query('SELECT * FROM policies ORDER BY id ASC');
    return res.json({ policies: resPol.rows });
  } catch (err) {
    return next(err);
  }
});

router.put('/policies/:cropType', authenticateJWT, requireRole('admin'), async (req, res, next) => {
  try {
    const parsed = UpdatePolicySchema.safeParse(req.body);
    if (!parsed.success) {
      return res.status(400).json({ error: parsed.error.errors[0]?.message || 'Invalid policy fields.' });
    }

    const cropType = req.params.cropType;
    const existing = await getOne('SELECT * FROM policies WHERE LOWER(crop_type) = LOWER($1)', [cropType]);
    if (!existing) {
      return res.status(404).json({ error: `Policy for crop ${cropType} not found.` });
    }

    const d = parsed.data;
    const nowIso = new Date().toISOString();

    const updated = await query(
      `UPDATE policies
       SET rate_per_acre = $1,
           severity_multiplier_low = $2,
           severity_multiplier_medium = $3,
           severity_multiplier_high = $4,
           severity_multiplier_severe = $5,
           max_auto_approve_amount = $6,
           max_claim_days = $7,
           max_gps_distance_km = $8,
           min_confidence_score = $9,
           default_ai_provider = $10,
           updated_at = $11,
           updated_by = $12
       WHERE id = $13
       RETURNING *`,
      [
        d.rate_per_acre,
        d.severity_multiplier_low ?? existing.severity_multiplier_low,
        d.severity_multiplier_medium ?? existing.severity_multiplier_medium,
        d.severity_multiplier_high ?? existing.severity_multiplier_high,
        d.severity_multiplier_severe ?? existing.severity_multiplier_severe,
        d.max_auto_approve_amount,
        d.max_claim_days,
        d.max_gps_distance_km,
        d.min_confidence_score,
        d.default_ai_provider ?? existing.default_ai_provider,
        nowIso,
        req.user.id,
        existing.id,
      ]
    );

    await query(
      `INSERT INTO audit_logs (actor_user_id, actor_role, action, target_type, target_id, details)
       VALUES ($1,$2,'POLICY_UPDATED','policy',$3,$4)`,
      [req.user.id, req.user.role, existing.crop_type, d]
    );

    return res.json({ policy: updated.rows[0] });
  } catch (err) {
    return next(err);
  }
});

router.get('/land-records', authenticateJWT, async (req, res, next) => {
  try {
    if (req.user.role === 'farmer') {
      const resLand = await query('SELECT * FROM land_records WHERE farmer_user_id = $1 ORDER BY id ASC', [
        req.user.id,
      ]);
      return res.json({ land_records: resLand.rows });
    }
    const resLand = await query('SELECT * FROM land_records ORDER BY id ASC');
    return res.json({ land_records: resLand.rows });
  } catch (err) {
    return next(err);
  }
});

export default router;

