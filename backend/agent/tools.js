import { tool } from '@langchain/core/tools';
import { z } from 'zod';
import { getOne, query } from '../db.js';

export function haversineDistanceKm(lat1, lon1, lat2, lon2) {
  const toRad = (deg) => (deg * Math.PI) / 180;
  const R = 6371;
  const dLat = toRad(lat2 - lat1);
  const dLon = toRad(lon2 - lon1);
  const a =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLon / 2) ** 2;
  const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
  return Math.round(R * c * 100) / 100;
}

const DISTRICT_COORDS_FALLBACK = {
  cuttack: { lat: 20.4625, lng: 85.883 },
  niali: { lat: 20.1356, lng: 86.0652 },
  puri: { lat: 19.8135, lng: 85.8312 },
  pipili: { lat: 20.1118, lng: 85.8336 },
  bhubaneswar: { lat: 20.2961, lng: 85.8245 },
  khordha: { lat: 20.1822, lng: 85.6164 },
  ludhiana: { lat: 30.901, lng: 75.8573 },
  guntur: { lat: 16.3067, lng: 80.4365 },
};

function findFallbackCoords(locationText = '') {
  const lower = locationText.toLowerCase();
  for (const [key, coords] of Object.entries(DISTRICT_COORDS_FALLBACK)) {
    if (lower.includes(key)) return { ...coords, source: 'district-centroid-fallback' };
  }
  return null;
}

export const landRegistryLookupTool = tool(
  async ({ farmer_id_or_name, farmer_user_id, village_or_district, crop_type }) => {
    const cleanName = (farmer_id_or_name || '').trim();
    const locParts = (village_or_district || '').split(',').map((s) => s.trim()).filter(Boolean);
    const primaryLoc = locParts[0] || '';

    let record = null;
    if (farmer_user_id) {
      const byUser = await query(
        `SELECT * FROM land_records WHERE farmer_user_id = $1 ORDER BY id ASC`,
        [farmer_user_id]
      );
      if (byUser.rows.length > 0) {
        record =
          byUser.rows.find((r) => r.registered_crop.toLowerCase() === (crop_type || '').toLowerCase()) ||
          byUser.rows[0];
      }
    }

    if (!record && cleanName) {
      record = await getOne(
        `SELECT * FROM land_records WHERE LOWER(farmer_name) LIKE LOWER($1) OR LOWER(farmer_code) = LOWER($2) LIMIT 1`,
        [`%${cleanName}%`, cleanName]
      );
    }

    if (!record && primaryLoc) {
      record = await getOne(
        `SELECT * FROM land_records WHERE LOWER(village) LIKE LOWER($1) OR LOWER(district) LIKE LOWER($1) LIMIT 1`,
        [`%${primaryLoc}%`]
      );
    }

    if (!record) {
      return JSON.stringify({
        found: false,
        matched: false,
        message: 'No matching land record found in state registry.',
      });
    }

    return JSON.stringify({
      found: true,
      matched: true,
      farmer_code: record.farmer_code,
      farmer_name: record.farmer_name,
      khasra_no: record.khasra_no,
      village: record.village,
      district: record.district,
      state: record.state,
      registered_acres: Number(record.registered_acres),
      registered_crop: record.registered_crop,
      lat: Number(record.lat),
      lng: Number(record.lng),
    });
  },
  {
    name: 'land_registry_lookup_tool',
    description: 'Queries land_records in database to verify registered acreage, khasra number, crop, and coordinates.',
    schema: z.object({
      farmer_id_or_name: z.string(),
      farmer_user_id: z.number().nullable().optional(),
      village_or_district: z.string(),
      crop_type: z.string(),
    }),
  }
);

export const duplicateClaimCheckTool = tool(
  async ({ farmer_id_or_name, farmer_user_id, crop_type }) => {
    const cutoffDate = new Date(Date.now() - 30 * 86400000).toISOString().slice(0, 10);

    let res;
    if (farmer_user_id) {
      res = await query(
        `SELECT tracking_id, crop_type, incident_date, status, calculated_payout_inr
         FROM claims
         WHERE (farmer_user_id = $1 OR LOWER(farmer_id_or_name) = LOWER($2))
           AND LOWER(crop_type) = LOWER($3)
           AND incident_date >= $4
         ORDER BY id DESC`,
        [farmer_user_id, farmer_id_or_name, crop_type, cutoffDate]
      );
    } else {
      res = await query(
        `SELECT tracking_id, crop_type, incident_date, status, calculated_payout_inr
         FROM claims
         WHERE LOWER(farmer_id_or_name) = LOWER($1)
           AND LOWER(crop_type) = LOWER($2)
           AND incident_date >= $3
         ORDER BY id DESC`,
        [farmer_id_or_name, crop_type, cutoffDate]
      );
    }

    const activeDuplicates = res.rows.filter((r) => r.status !== 'rejected');
    return JSON.stringify({
      duplicate_found: activeDuplicates.length > 0,
      recent_claims_count: activeDuplicates.length,
      matching_tracking_ids: activeDuplicates.map((r) => r.tracking_id),
      window_days: 30,
    });
  },
  {
    name: 'duplicate_claim_check_tool',
    description: 'Checks claims table for duplicate claims from the same farmer and crop within the last 30 days.',
    schema: z.object({
      farmer_id_or_name: z.string(),
      farmer_user_id: z.number().nullable().optional(),
      crop_type: z.string(),
    }),
  }
);

export const payoutCalculatorTool = tool(
  async ({ crop_type, affected_area_acres, damage_severity }) => {
    let policy = await getOne(`SELECT * FROM policies WHERE LOWER(crop_type) = LOWER($1) LIMIT 1`, [crop_type]);
    if (!policy) {
      policy = await getOne(`SELECT * FROM policies WHERE LOWER(crop_type) = 'other' LIMIT 1`);
    }

    const rate = policy ? Number(policy.rate_per_acre) : 6000;
    const multiplierMap = {
      low: policy ? Number(policy.severity_multiplier_low) : 0.4,
      medium: policy ? Number(policy.severity_multiplier_medium) : 0.65,
      high: policy ? Number(policy.severity_multiplier_high) : 0.85,
      severe: policy ? Number(policy.severity_multiplier_severe) : 1.0,
    };
    const multiplier = multiplierMap[damage_severity] ?? 0.65;
    const calculatedPayout = Math.round(Number(affected_area_acres) * rate * multiplier);

    return JSON.stringify({
      crop_type: policy ? policy.crop_type : crop_type,
      rate_per_acre: rate,
      affected_area_acres: Number(affected_area_acres),
      damage_severity,
      severity_multiplier: multiplier,
      calculated_payout_inr: calculatedPayout,
      max_auto_approve_amount: policy ? Number(policy.max_auto_approve_amount) : 10000,
      max_claim_days: policy ? Number(policy.max_claim_days) : 7,
      max_gps_distance_km: policy ? Number(policy.max_gps_distance_km) : 25,
      min_confidence_score: policy ? Number(policy.min_confidence_score) : 0.75,
    });
  },
  {
    name: 'payout_calculator_tool',
    description: 'Reads active relief policy rules from policies table and computes eligible INR payout.',
    schema: z.object({
      crop_type: z.string(),
      affected_area_acres: z.number(),
      damage_severity: z.enum(['low', 'medium', 'high', 'severe']),
    }),
  }
);

export const weatherAlertVerificationTool = tool(
  async ({ village_or_district, damage_cause, incident_date, lat, lng }) => {
    const weatherDependentCauses = ['Flood', 'Cyclone', 'Hailstorm', 'Unseasonal Rain', 'Drought'];
    if (!weatherDependentCauses.includes(damage_cause)) {
      return JSON.stringify({
        checked: true,
        applicable: false,
        anomaly_verified: true,
        reason: `${damage_cause} does not require meteorological flood/storm verification.`,
        source: 'policy-skip',
      });
    }

    let targetLat = lat;
    let targetLng = lng;
    let geoSource = 'land-record';

    if (targetLat == null || targetLng == null) {
      const locQuery = (village_or_district || 'Cuttack').split(',').pop().trim();
      try {
        const controller = new AbortController();
        const t = setTimeout(() => controller.abort(), 3500);
        const geoRes = await fetch(
          `https://geocoding-api.open-meteo.com/v1/search?name=${encodeURIComponent(locQuery)}&count=1&language=en&format=json`,
          { signal: controller.signal }
        );
        clearTimeout(t);
        if (geoRes.ok) {
          const geoData = await geoRes.json();
          if (geoData.results && geoData.results[0]) {
            targetLat = geoData.results[0].latitude;
            targetLng = geoData.results[0].longitude;
            geoSource = 'open-meteo-geocoding';
          }
        }
      } catch {
        // fallback below
      }
    }

    if (targetLat == null || targetLng == null) {
      const fb = findFallbackCoords(village_or_district);
      if (fb) {
        targetLat = fb.lat;
        targetLng = fb.lng;
        geoSource = fb.source;
      } else {
        targetLat = 20.4625;
        targetLng = 85.883;
        geoSource = 'default-odisha-centroid';
      }
    }

    try {
      const controller = new AbortController();
      const t = setTimeout(() => controller.abort(), 4500);
      const url = `https://api.open-meteo.com/v1/forecast?latitude=${targetLat}&longitude=${targetLng}&daily=precipitation_sum,wind_speed_10m_max&past_days=14&forecast_days=1&timezone=Asia%2FKolkata`;
      const wxRes = await fetch(url, { signal: controller.signal });
      clearTimeout(t);

      if (!wxRes.ok) throw new Error(`Open-Meteo HTTP ${wxRes.status}`);
      const wx = await wxRes.json();
      const rains = wx?.daily?.precipitation_sum || [];
      const winds = wx?.daily?.wind_speed_10m_max || [];
      const dates = wx?.daily?.time || [];

      const maxRainMm = rains.length ? Math.max(...rains.map((v) => Number(v || 0))) : 0;
      const maxWindKmh = winds.length ? Math.max(...winds.map((v) => Number(v || 0))) : 0;

      // Determine if weather matches the reported cause
      let anomalyVerified = true;
      let observationNote = `14-day peak rainfall ${maxRainMm} mm, peak wind ${maxWindKmh} km/h around ${incident_date}.`;

      if (damage_cause === 'Flood' || damage_cause === 'Unseasonal Rain') {
        anomalyVerified = maxRainMm >= 15;
        if (!anomalyVerified) {
          observationNote = `Open-Meteo recorded peak rainfall of only ${maxRainMm} mm in the past 14 days (< 15 mm flood/rain threshold).`;
        }
      } else if (damage_cause === 'Cyclone' || damage_cause === 'Hailstorm') {
        anomalyVerified = maxWindKmh >= 35 || maxRainMm >= 20;
        if (!anomalyVerified) {
          observationNote = `Open-Meteo recorded peak wind ${maxWindKmh} km/h and rain ${maxRainMm} mm (below storm threshold).`;
        }
      } else if (damage_cause === 'Drought') {
        const totalRain = rains.reduce((a, b) => a + Number(b || 0), 0);
        anomalyVerified = totalRain <= 10;
        if (!anomalyVerified) {
          observationNote = `Open-Meteo recorded ${totalRain.toFixed(1)} mm total rainfall in 14 days (> 10 mm drought threshold).`;
        }
      }

      return JSON.stringify({
        checked: true,
        applicable: true,
        anomaly_verified: anomalyVerified,
        max_rainfall_mm: maxRainMm,
        max_wind_kmh: maxWindKmh,
        window_days: dates.length,
        lat: targetLat,
        lng: targetLng,
        geo_source: geoSource,
        source: 'open-meteo-live',
        reason: observationNote,
      });
    } catch (err) {
      // Graceful offline fallback so network blocks don't crash claim intake
      return JSON.stringify({
        checked: false,
        applicable: true,
        anomaly_verified: true,
        offline_fallback: true,
        lat: targetLat,
        lng: targetLng,
        source: 'offline-fallback',
        reason: `Open-Meteo unavailable (${err.message}); weather check deferred to officer verification.`,
      });
    }
  },
  {
    name: 'weather_alert_verification_tool',
    description: 'Calls Open-Meteo API to verify rainfall, wind, or drought anomalies for the claim district.',
    schema: z.object({
      village_or_district: z.string(),
      damage_cause: z.string(),
      incident_date: z.string(),
      lat: z.number().nullable().optional(),
      lng: z.number().nullable().optional(),
    }),
  }
);

export const geoTimestampVerificationTool = tool(
  async ({
    photo_gps_lat,
    photo_gps_lng,
    photo_captured_at,
    incident_date,
    land_lat,
    land_lng,
    village_or_district,
    max_distance_km = 25,
    max_days = 7,
  }) => {
    const hasGps = photo_gps_lat != null && photo_gps_lng != null && !Number.isNaN(Number(photo_gps_lat));

    let refLat = land_lat;
    let refLng = land_lng;
    if (refLat == null || refLng == null) {
      const fb = findFallbackCoords(village_or_district);
      if (fb) {
        refLat = fb.lat;
        refLng = fb.lng;
      }
    }

    let distanceKm = null;
    let withinDistance = false;
    if (hasGps && refLat != null && refLng != null) {
      distanceKm = haversineDistanceKm(Number(photo_gps_lat), Number(photo_gps_lng), Number(refLat), Number(refLng));
      withinDistance = distanceKm <= max_distance_km;
    }

    let daysDiff = null;
    let withinDays = true;
    if (photo_captured_at && incident_date) {
      const capMs = new Date(photo_captured_at).getTime();
      const incMs = new Date(incident_date).getTime();
      if (!Number.isNaN(capMs) && !Number.isNaN(incMs)) {
        daysDiff = Math.round(Math.abs(capMs - incMs) / 86400000);
        withinDays = daysDiff <= max_days;
      }
    }

    const locationVerified = hasGps && withinDistance && withinDays;

    return JSON.stringify({
      has_gps: hasGps,
      distance_km: distanceKm,
      max_distance_km,
      within_distance: hasGps ? withinDistance : false,
      days_diff: daysDiff,
      max_days,
      within_days: withinDays,
      location_verified: locationVerified,
      reason: !hasGps
        ? 'No EXIF GPS or browser geolocation coordinates provided.'
        : !withinDistance
        ? `Photo location is ${distanceKm} km from registered farm (> ${max_distance_km} km threshold).`
        : !withinDays
        ? `Photo captured ${daysDiff} days from incident date (> ${max_days} days threshold).`
        : `Photo GPS verified (${distanceKm} km from registered plot, within ${max_days} days).`,
    });
  },
  {
    name: 'geo_timestamp_verification_tool',
    description: 'Verifies photo EXIF/browser GPS coordinates within 25 km of registered farm and timestamp within 7 days.',
    schema: z.object({
      photo_gps_lat: z.number().nullable().optional(),
      photo_gps_lng: z.number().nullable().optional(),
      photo_captured_at: z.string().nullable().optional(),
      incident_date: z.string(),
      land_lat: z.number().nullable().optional(),
      land_lng: z.number().nullable().optional(),
      village_or_district: z.string(),
      max_distance_km: z.number().optional(),
      max_days: z.number().optional(),
    }),
  }
);

