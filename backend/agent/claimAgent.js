import { Annotation, END, START, StateGraph } from '@langchain/langgraph';
import {
  duplicateClaimCheckTool,
  geoTimestampVerificationTool,
  landRegistryLookupTool,
  payoutCalculatorTool,
  weatherAlertVerificationTool,
} from './tools.js';
import { generateAgentPlanWithAI } from '../services/aiProvider.js';

const ClaimAgentState = Annotation.Root({
  claimInput: Annotation(),
  farmerUserId: Annotation(),
  plan: Annotation(),
  landResult: Annotation(),
  duplicateResult: Annotation(),
  payoutResult: Annotation(),
  weatherResult: Annotation(),
  geoResult: Annotation(),
  decision: Annotation(),
  traces: Annotation({
    reducer: (prev, next) => (prev || []).concat(next || []),
    default: () => [],
  }),
});

async function planNode(state) {
  const { claimInput } = state;
  const plan = await generateAgentPlanWithAI({
    claimInput,
    preferredProvider: claimInput.ai_provider_preference || 'auto',
  });

  return {
    plan,
    traces: [
      {
        step_order: 1,
        phase: 'PLAN',
        tool_name: null,
        title: 'Agent Plan Generated',
        detail: {
          goal: plan.goal,
          planned_tools: plan.checks,
          input_modality: claimInput.input_modality,
          language: claimInput.original_language,
        },
        ai_engine: plan.provider,
      },
    ],
  };
}

async function runToolsNode(state) {
  const { claimInput, farmerUserId } = state;
  const newTraces = [];
  let step = 2;
  const engineLabel = claimInput.ai_provider_used || 'langgraph';

  // 1. Land Registry Lookup
  const landRaw = await landRegistryLookupTool.invoke({
    farmer_id_or_name: claimInput.farmer_id_or_name,
    farmer_user_id: farmerUserId ?? null,
    village_or_district: claimInput.village_or_district,
    crop_type: claimInput.crop_type,
  });
  const landResult = JSON.parse(landRaw);
  newTraces.push({
    step_order: step++,
    phase: 'TOOL_CALL',
    tool_name: 'land_registry_lookup_tool',
    title: 'Query State Land Registry',
    detail: { farmer: claimInput.farmer_id_or_name, location: claimInput.village_or_district },
    ai_engine: engineLabel,
  });
  newTraces.push({
    step_order: step++,
    phase: 'OBSERVATION',
    tool_name: 'land_registry_lookup_tool',
    title: landResult.matched
      ? `Matched Plot ${landResult.khasra_no} (${landResult.registered_acres} acres ${landResult.registered_crop})`
      : 'No Registered Land Record Matched',
    detail: landResult,
    ai_engine: engineLabel,
  });

  // 2. Duplicate Claim Check
  const dupRaw = await duplicateClaimCheckTool.invoke({
    farmer_id_or_name: claimInput.farmer_id_or_name,
    farmer_user_id: farmerUserId ?? null,
    crop_type: claimInput.crop_type,
  });
  const duplicateResult = JSON.parse(dupRaw);
  newTraces.push({
    step_order: step++,
    phase: 'TOOL_CALL',
    tool_name: 'duplicate_claim_check_tool',
    title: 'Check 30-Day Duplicate Claims',
    detail: { farmer: claimInput.farmer_id_or_name, crop_type: claimInput.crop_type },
    ai_engine: engineLabel,
  });
  newTraces.push({
    step_order: step++,
    phase: 'OBSERVATION',
    tool_name: 'duplicate_claim_check_tool',
    title: duplicateResult.duplicate_found
      ? `Duplicate Claim Detected (${duplicateResult.matching_tracking_ids.join(', ')})`
      : 'No Duplicate Claims in Last 30 Days',
    detail: duplicateResult,
    ai_engine: engineLabel,
  });

  // 3. Payout Calculator
  const payoutRaw = await payoutCalculatorTool.invoke({
    crop_type: claimInput.crop_type,
    affected_area_acres: Number(claimInput.affected_area_acres),
    damage_severity: claimInput.damage_severity,
  });
  const payoutResult = JSON.parse(payoutRaw);
  newTraces.push({
    step_order: step++,
    phase: 'TOOL_CALL',
    tool_name: 'payout_calculator_tool',
    title: 'Calculate Eligible Relief Payout',
    detail: {
      crop_type: claimInput.crop_type,
      acres: claimInput.affected_area_acres,
      severity: claimInput.damage_severity,
    },
    ai_engine: engineLabel,
  });
  newTraces.push({
    step_order: step++,
    phase: 'OBSERVATION',
    tool_name: 'payout_calculator_tool',
    title: `Eligible Payout: ₹${payoutResult.calculated_payout_inr.toLocaleString('en-IN')}`,
    detail: payoutResult,
    ai_engine: engineLabel,
  });

  // 4. Open-Meteo Weather Alert Verification
  const weatherRaw = await weatherAlertVerificationTool.invoke({
    village_or_district: claimInput.village_or_district,
    damage_cause: claimInput.damage_cause,
    incident_date: claimInput.incident_date,
    lat: landResult.matched ? landResult.lat : null,
    lng: landResult.matched ? landResult.lng : null,
  });
  const weatherResult = JSON.parse(weatherRaw);
  newTraces.push({
    step_order: step++,
    phase: 'TOOL_CALL',
    tool_name: 'weather_alert_verification_tool',
    title: 'Verify Open-Meteo Weather Anomaly',
    detail: { location: claimInput.village_or_district, cause: claimInput.damage_cause, date: claimInput.incident_date },
    ai_engine: engineLabel,
  });
  newTraces.push({
    step_order: step++,
    phase: 'OBSERVATION',
    tool_name: 'weather_alert_verification_tool',
    title: weatherResult.anomaly_verified ? 'Weather Condition Consistent' : 'Weather Anomaly Mismatch Flagged',
    detail: weatherResult,
    ai_engine: engineLabel,
  });

  // 5. GPS & Photo Timestamp Fraud Check
  const geoRaw = await geoTimestampVerificationTool.invoke({
    photo_gps_lat: claimInput.photo_gps_lat ?? null,
    photo_gps_lng: claimInput.photo_gps_lng ?? null,
    photo_captured_at: claimInput.photo_captured_at ?? null,
    incident_date: claimInput.incident_date,
    land_lat: landResult.matched ? landResult.lat : null,
    land_lng: landResult.matched ? landResult.lng : null,
    village_or_district: claimInput.village_or_district,
    max_distance_km: payoutResult.max_gps_distance_km || 25,
    max_days: payoutResult.max_claim_days || 7,
  });
  const geoResult = JSON.parse(geoRaw);
  newTraces.push({
    step_order: step++,
    phase: 'TOOL_CALL',
    tool_name: 'geo_timestamp_verification_tool',
    title: 'Verify Photo EXIF GPS & Timestamp',
    detail: {
      photo_gps_lat: claimInput.photo_gps_lat ?? null,
      photo_gps_lng: claimInput.photo_gps_lng ?? null,
      photo_captured_at: claimInput.photo_captured_at ?? null,
    },
    ai_engine: engineLabel,
  });
  newTraces.push({
    step_order: step++,
    phase: 'OBSERVATION',
    tool_name: 'geo_timestamp_verification_tool',
    title: geoResult.location_verified ? 'GPS & Timestamp Verified' : 'GPS / Timestamp Flagged for Review',
    detail: geoResult,
    ai_engine: engineLabel,
  });

  return {
    landResult,
    duplicateResult,
    payoutResult,
    weatherResult,
    geoResult,
    traces: newTraces,
  };
}

async function decisionNode(state) {
  const { claimInput, landResult, duplicateResult, payoutResult, weatherResult, geoResult, traces } = state;
  const escalationReasons = [];

  const payoutInr = Number(payoutResult.calculated_payout_inr || 0);
  const maxAutoApprove = Number(payoutResult.max_auto_approve_amount || 10000);
  const minConfidence = Number(payoutResult.min_confidence_score || 0.75);
  const confidence = Number(claimInput.confidence_score ?? 0.75);

  if (payoutInr >= maxAutoApprove) {
    escalationReasons.push(
      `Calculated payout ₹${payoutInr.toLocaleString('en-IN')} meets/exceeds auto-approval cap of ₹${maxAutoApprove.toLocaleString('en-IN')}`
    );
  }

  if (confidence < minConfidence) {
    escalationReasons.push(`AI confidence score ${confidence.toFixed(2)} is below ${minConfidence} threshold`);
  }

  if (duplicateResult.duplicate_found) {
    escalationReasons.push(
      `Duplicate claim found in last 30 days (${duplicateResult.matching_tracking_ids.join(', ')})`
    );
  }

  if (!landResult.matched) {
    escalationReasons.push('No matching record in state land registry for automatic verification');
  } else if (Number(claimInput.affected_area_acres) > Number(landResult.registered_acres)) {
    escalationReasons.push(
      `Claimed area (${claimInput.affected_area_acres} ac) exceeds registered acreage (${landResult.registered_acres} ac)`
    );
  }

  if (weatherResult.applicable && !weatherResult.offline_fallback && !weatherResult.anomaly_verified) {
    escalationReasons.push(weatherResult.reason || 'Weather anomaly did not match reported damage cause');
  }

  if (geoResult.has_gps && !geoResult.within_distance) {
    escalationReasons.push(geoResult.reason);
  } else if (geoResult.has_gps && !geoResult.within_days) {
    escalationReasons.push(geoResult.reason);
  } else if (!geoResult.has_gps && payoutInr >= 5000) {
    escalationReasons.push(`Missing GPS metadata on claim >= ₹5,000 (₹${payoutInr.toLocaleString('en-IN')})`);
  }

  // Never auto-reject a farmer: either auto-approve or escalate to Human Officer Queue
  const status = escalationReasons.length > 0 ? 'escalated' : 'approved';
  const escalation_reason = escalationReasons.length > 0 ? escalationReasons.join('; ') : null;

  const verification_summary = {
    land: !landResult.matched
      ? 'unmatched'
      : Number(claimInput.affected_area_acres) > Number(landResult.registered_acres)
      ? 'exceeds_acres'
      : 'verified',
    duplicate: duplicateResult.duplicate_found ? 'flagged' : 'clear',
    weather: !weatherResult.applicable
      ? 'not_applicable'
      : weatherResult.offline_fallback
      ? 'deferred'
      : weatherResult.anomaly_verified
      ? 'verified'
      : 'mismatch',
    gps: geoResult.location_verified ? 'verified' : geoResult.has_gps ? 'flagged' : 'missing',
    confidence: confidence >= minConfidence ? 'high' : 'low',
  };

  const decision = {
    status,
    calculated_payout_inr: payoutInr,
    escalation_reason,
    location_verified: Boolean(geoResult.location_verified),
    verification_summary,
  };

  const nextStep = (traces?.length || 0) + 1;

  return {
    decision,
    traces: [
      {
        step_order: nextStep,
        phase: 'DECISION',
        tool_name: null,
        title:
          status === 'approved'
            ? `Auto-Approved (₹${payoutInr.toLocaleString('en-IN')})`
            : 'Escalated to Agricultural Officer Queue',
        detail: {
          status,
          calculated_payout_inr: payoutInr,
          escalation_reason,
          verification_summary,
          policy_note: 'Human-in-the-loop safety rule: agent never auto-rejects a farmer.',
        },
        ai_engine: claimInput.ai_provider_used || 'langgraph',
      },
    ],
  };
}

const workflowGraph = new StateGraph(ClaimAgentState)
  .addNode('plan_step', planNode)
  .addNode('tools_step', runToolsNode)
  .addNode('decision_step', decisionNode)
  .addEdge(START, 'plan_step')
  .addEdge('plan_step', 'tools_step')
  .addEdge('tools_step', 'decision_step')
  .addEdge('decision_step', END)
  .compile();

export async function runClaimVerificationAgent({ claimInput, farmerUserId }) {
  const result = await workflowGraph.invoke({
    claimInput,
    farmerUserId: farmerUserId ?? null,
  });

  return {
    decision: result.decision,
    traces: result.traces,
    landResult: result.landResult,
    duplicateResult: result.duplicateResult,
    payoutResult: result.payoutResult,
    weatherResult: result.weatherResult,
    geoResult: result.geoResult,
  };
}

