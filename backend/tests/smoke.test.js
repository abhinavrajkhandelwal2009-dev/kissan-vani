import assert from 'node:assert/strict';
import { startServer } from '../server.js';

async function runTests() {
  process.env.PORT = '5055';
  const server = await startServer();
  const base = 'http://localhost:5055/api';

  try {
    // 1. Health check
    const healthRes = await fetch(`${base}/health`);
    assert.equal(healthRes.status, 200);
    const health = await healthRes.json();
    assert.equal(health.ok, true);
    console.log('✓ GET /api/health passed');

    // 2. Public tracking check
    const trackRes = await fetch(`${base}/claims/track/KV-2026-1001`);
    assert.equal(trackRes.status, 200);
    const trackData = await trackRes.json();
    assert.equal(trackData.claim.tracking_id, 'KV-2026-1001');
    console.log('✓ GET /api/claims/track/KV-2026-1001 passed');

    // 3. Login 3 RBAC roles
    const login = async (email) => {
      const r = await fetch(`${base}/auth/login`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email, password: 'Password123!' }),
      });
      assert.equal(r.status, 200, `Login failed for ${email}`);
      return r.json();
    };

    const farmerAuth = await login('farmer@kisanvaani.ai');
    const officerAuth = await login('officer@kisanvaani.ai');
    const adminAuth = await login('admin@kisanvaani.ai');
    console.log('✓ JWT login for farmer, officer, admin passed');

    // 4. RBAC denial check for farmer on officer/admin routes
    const deniedStats = await fetch(`${base}/dashboard/stats`, {
      headers: { Authorization: `Bearer ${farmerAuth.token}` },
    });
    assert.equal(deniedStats.status, 403);
    console.log('✓ RBAC 403 enforcement passed');

    // 5. Multimodal extract + confirm (low-value claim vs escalated high-value claim)
    const extractRes = await fetch(`${base}/claims/extract`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${farmerAuth.token}`,
      },
      body: JSON.stringify({
        transcript: 'Mo naam Ramesh Swain, Niali Cuttack re 2.8 acre dhan phasal cyclone re nast heigala.',
        language: 'or-IN',
        modality: 'voice',
        ai_provider: 'auto',
      }),
    });
    assert.equal(extractRes.status, 200);
    const extractedData = await extractRes.json();
    assert.ok(extractedData.extracted);
    console.log(`✓ POST /api/claims/extract passed (provider: ${extractedData.ai_provider_used})`);

    // Confirm a high-value claim (3.0 acres Paddy severe -> > ₹10,000 -> escalated)
    const confirmRes = await fetch(`${base}/claims/confirm`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${farmerAuth.token}`,
      },
      body: JSON.stringify({
        ...extractedData.extracted,
        farmer_id_or_name: 'Ramesh Chandra Swain',
        village_or_district: 'Niali, Cuttack',
        crop_type: 'Paddy',
        damage_cause: 'Cyclone',
        affected_area_acres: 3.0,
        damage_severity: 'severe',
        confidence_score: 0.91,
        input_modality: 'voice',
        submitted_by_helper: true,
        helper_name: 'Smoke Test Helper',
        photo_gps_lat: 20.136,
        photo_gps_lng: 86.065,
        photo_captured_at: new Date().toISOString(),
      }),
    });
    assert.equal(confirmRes.status, 201);
    const confirmed = await confirmRes.json();
    assert.ok(confirmed.claim.tracking_id.startsWith('KV-'));
    assert.equal(confirmed.claim.status, 'escalated');
    assert.ok(confirmed.traces.length >= 10, 'Expected full LangGraph 5-tool trace');
    console.log(`✓ POST /api/claims/confirm passed (${confirmed.claim.tracking_id}, status=${confirmed.claim.status}, traces=${confirmed.traces.length})`);

    // 6. Officer review approval
    const reviewRes = await fetch(`${base}/claims/${confirmed.claim.id}/review`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${officerAuth.token}`,
      },
      body: JSON.stringify({
        decision: 'approved',
        officer_comment: 'Verified field cyclone damage during smoke test.',
      }),
    });
    assert.equal(reviewRes.status, 200);
    const reviewed = await reviewRes.json();
    assert.equal(reviewed.claim.status, 'approved');
    console.log('✓ POST /api/claims/:id/review passed');

    // 7. Admin dashboard stats & policy update
    const statsRes = await fetch(`${base}/dashboard/stats`, {
      headers: { Authorization: `Bearer ${adminAuth.token}` },
    });
    assert.equal(statsRes.status, 200);
    const statsData = await statsRes.json();
    assert.ok(statsData.summary.total >= 4);
    console.log('✓ GET /api/dashboard/stats passed');

    const policyRes = await fetch(`${base}/dashboard/policies/Paddy`, {
      method: 'PUT',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${adminAuth.token}`,
      },
      body: JSON.stringify({
        rate_per_acre: 6800,
        max_auto_approve_amount: 10000,
        max_claim_days: 7,
        max_gps_distance_km: 25,
        min_confidence_score: 0.75,
        default_ai_provider: 'auto',
      }),
    });
    assert.equal(policyRes.status, 200);
    console.log('✓ PUT /api/dashboard/policies/Paddy passed');

    console.log('\nALL BACKEND SMOKE TESTS PASSED SUCCESSFULLY!');
  } finally {
    server.closeAllConnections?.();
    server.close();
  }
}

runTests().catch((err) => {
  console.error('Smoke test failed:', err);
  process.exit(1);
});

