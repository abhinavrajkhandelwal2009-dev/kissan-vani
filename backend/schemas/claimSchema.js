import { z } from 'zod';

export const ExtractedClaimSchema = z.object({
  farmer_id_or_name: z.string().min(1).default('Unknown Farmer'),
  village_or_district: z.string().min(1).default('Cuttack'),
  original_language: z.string().default('auto'),
  original_transcript: z.string().default(''),
  crop_type: z
    .enum(['Paddy', 'Wheat', 'Cotton', 'Vegetables', 'Pulses', 'Sugarcane', 'Other'])
    .catch('Paddy'),
  damage_cause: z
    .enum(['Flood', 'Cyclone', 'Drought', 'Pest', 'Hailstorm', 'Unseasonal Rain', 'Other'])
    .catch('Flood'),
  affected_area_acres: z.coerce.number().min(0.05).max(500).default(1.0),
  estimated_loss_inr: z.coerce.number().min(0).default(5000),
  damage_severity: z.enum(['low', 'medium', 'high', 'severe']).catch('medium'),
  incident_date: z
    .string()
    .regex(/^\d{4}-\d{2}-\d{2}$/)
    .catch(() => new Date().toISOString().slice(0, 10)),
  bill_or_receipt_amount: z.coerce.number().min(0).default(0),
  summary_english: z.string().default('Crop damage claim extracted from farmer input.'),
  summary_local_language: z.string().default(''),
  confidence_score: z.coerce.number().min(0).max(1).default(0.75),
  extraction_warnings: z.array(z.string()).default([]),
});

export const ConfirmClaimSchema = ExtractedClaimSchema.extend({
  input_modality: z.enum(['voice', 'image', 'pdf', 'text']).default('voice'),
  submitted_by_helper: z.coerce.boolean().default(false),
  helper_name: z.string().nullable().optional(),
  photo_path: z.string().nullable().optional(),
  photo_gps_lat: z.coerce.number().nullable().optional(),
  photo_gps_lng: z.coerce.number().nullable().optional(),
  photo_captured_at: z.string().nullable().optional(),
  ai_provider_preference: z.enum(['auto', 'opensource', 'gemini']).default('auto'),
  ai_provider_used: z.string().optional(),
  ai_model_used: z.string().optional(),
});

export const ReviewClaimSchema = z.object({
  decision: z.enum(['approved', 'rejected', 'reinspection_requested']),
  officer_comment: z.string().trim().min(3, 'Officer comment is required (minimum 3 characters).'),
});

export const UpdatePolicySchema = z.object({
  rate_per_acre: z.coerce.number().min(500).max(100000),
  severity_multiplier_low: z.coerce.number().min(0.1).max(1.5).optional(),
  severity_multiplier_medium: z.coerce.number().min(0.1).max(1.5).optional(),
  severity_multiplier_high: z.coerce.number().min(0.1).max(1.5).optional(),
  severity_multiplier_severe: z.coerce.number().min(0.1).max(1.5).optional(),
  max_auto_approve_amount: z.coerce.number().min(1000).max(500000),
  max_claim_days: z.coerce.number().int().min(1).max(60),
  max_gps_distance_km: z.coerce.number().min(1).max(200),
  min_confidence_score: z.coerce.number().min(0.3).max(0.99),
  default_ai_provider: z.enum(['auto', 'opensource', 'gemini']).optional(),
});

