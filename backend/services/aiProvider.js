import { GoogleGenAI } from '@google/genai';
import fs from 'node:fs';
import { createRequire } from 'node:module';
import { ExtractedClaimSchema } from '../schemas/claimSchema.js';

const require = createRequire(import.meta.url);

const EXTRACTION_INSTRUCTIONS = (strictMode = false) => `
You are Kissan Vani AI, an agricultural crop-damage & relief claim extraction assistant for Indian farmers.
You MUST accept input in ANY language in the world (including all 22 Scheduled Indian languages: Odia, Hindi, Telugu, Tamil, Malayalam, Kannada, Marathi, Bengali, Gujarati, Punjabi, Assamese, Urdu, etc.) AND transliterated Roman text (e.g., "mo dhan phasal badhya re nast heigala" or "meri gehu ki fasal barish se kharab ho gayi").

Return ONLY a valid JSON object matching this exact schema (no markdown fences, no commentary):
{
  "farmer_id_or_name": "string (farmer name or ID if mentioned, else 'Unknown Farmer')",
  "village_or_district": "string (village and/or district, e.g. 'Niali, Cuttack')",
  "original_language": "string (BCP-47 or language name detected, e.g. 'or-IN', 'hi-IN', 'te-IN', 'en-IN')",
  "original_transcript": "string (exact original transcript or text input)",
  "crop_type": "Paddy | Wheat | Cotton | Vegetables | Pulses | Sugarcane | Other",
  "damage_cause": "Flood | Cyclone | Drought | Pest | Hailstorm | Unseasonal Rain | Other",
  "affected_area_acres": number (e.g. 1.5),
  "estimated_loss_inr": number (INR estimate, e.g. 12000),
  "damage_severity": "low | medium | high | severe",
  "incident_date": "YYYY-MM-DD (default to today if not stated)",
  "bill_or_receipt_amount": number (0 if no bill/receipt mentioned),
  "summary_english": "string (concise 1-2 sentence English summary of the claim)",
  "summary_local_language": "string (concise 1-2 sentence summary translated back into the farmer's original_language; if English, repeat English summary)",
  "confidence_score": number between 0.0 and 1.0,
  "extraction_warnings": ["array of any ambiguities, missing details, or low image quality notes"]
}
${strictMode ? '\nSTRICT RETRY: Output ONLY raw JSON. Double-check numbers, date format YYYY-MM-DD, and enum values.' : ''}
`.trim();

function stripJsonFences(rawText) {
  if (!rawText) return '';
  return rawText
    .replace(/^```json\s*/i, '')
    .replace(/^```\s*/i, '')
    .replace(/\s*```$/i, '')
    .trim();
}

function safeParseExtracted(rawText, fallbackTranscript, defaultLanguage) {
  const cleaned = stripJsonFences(rawText);
  const firstBrace = cleaned.indexOf('{');
  const lastBrace = cleaned.lastIndexOf('}');
  const jsonSlice = firstBrace >= 0 && lastBrace > firstBrace ? cleaned.slice(firstBrace, lastBrace + 1) : cleaned;
  const parsed = JSON.parse(jsonSlice);

  if (!parsed.original_transcript && fallbackTranscript) {
    parsed.original_transcript = fallbackTranscript;
  }
  if (!parsed.original_language && defaultLanguage && defaultLanguage !== 'auto') {
    parsed.original_language = defaultLanguage;
  }
  return ExtractedClaimSchema.parse(parsed);
}

async function extractPdfText(filePath) {
  try {
    const pdfParse = require('pdf-parse/lib/pdf-parse.js');
    const dataBuffer = fs.readFileSync(filePath);
    const pdfData = await pdfParse(dataBuffer);
    return pdfData.text || '';
  } catch (err) {
    console.warn('PDF text extraction warning:', err.message);
    return '';
  }
}

async function callGemini({ promptText, file, strictMode = false }) {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey || !apiKey.trim()) {
    throw new Error('GEMINI_API_KEY is not configured in backend/.env');
  }

  const model = process.env.GEMINI_MODEL || 'gemini-2.5-flash';
  const ai = new GoogleGenAI({ apiKey });

  const contents = [];
  const instruction = EXTRACTION_INSTRUCTIONS(strictMode);
  contents.push(`${instruction}\n\nFarmer / Helper Input:\n${promptText || '(See attached media)'}`);

  if (file && file.path && fs.existsSync(file.path)) {
    const fileBytes = fs.readFileSync(file.path);
    contents.push({
      inlineData: {
        data: fileBytes.toString('base64'),
        mimeType: file.mimetype || 'application/octet-stream',
      },
    });
  }

  const response = await ai.models.generateContent({
    model,
    contents,
    config: {
      responseMimeType: 'application/json',
      temperature: strictMode ? 0.0 : 0.15,
    },
  });

  const text = response?.text || response?.candidates?.[0]?.content?.parts?.[0]?.text || '';
  if (!text) {
    throw new Error('Gemini returned an empty response');
  }

  return { rawText: text, provider: 'gemini', model };
}

async function transcribeWithOpenSourceWhisper(file) {
  const baseUrl = (process.env.AI_BASE_URL || 'http://localhost:11434').replace(/\/$/, '');
  const apiKey = process.env.AI_API_KEY || 'ollama';
  const sttModel = process.env.STT_MODEL || 'whisper-large-v3-turbo';

  const formData = new FormData();
  const buffer = fs.readFileSync(file.path);
  const blob = new Blob([buffer], { type: file.mimetype || 'audio/webm' });
  formData.append('file', blob, file.originalname || 'voice.webm');
  formData.append('model', sttModel);

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 8000);
  try {
    const res = await fetch(`${baseUrl}/v1/audio/transcriptions`, {
      method: 'POST',
      headers: apiKey ? { Authorization: `Bearer ${apiKey}` } : {},
      body: formData,
      signal: controller.signal,
    });
    if (!res.ok) throw new Error(`Whisper endpoint HTTP ${res.status}`);
    const data = await res.json();
    return data.text || '';
  } finally {
    clearTimeout(timer);
  }
}

async function callOpenSource({ promptText, file, strictMode = false }) {
  const baseUrl = (process.env.AI_BASE_URL || 'http://localhost:11434').replace(/\/$/, '');
  const apiKey = process.env.AI_API_KEY || 'ollama';
  const isImage = file && file.mimetype && file.mimetype.startsWith('image/');
  const isAudio = file && file.mimetype && file.mimetype.startsWith('audio/');
  const model = isImage
    ? process.env.MULTIMODAL_MODEL || 'gemma4:e4b'
    : process.env.AGENT_MODEL || 'qwen3.5:9b';

  let combinedPrompt = promptText || '';
  if (isAudio) {
    const transcript = await transcribeWithOpenSourceWhisper(file);
    combinedPrompt = `${combinedPrompt}\nAudio Transcript: ${transcript}`.trim();
  }

  const userContent = [];
  userContent.push({
    type: 'text',
    text: `${EXTRACTION_INSTRUCTIONS(strictMode)}\n\nFarmer / Helper Input:\n${combinedPrompt || '(See attached image)'}`,
  });

  if (isImage && fs.existsSync(file.path)) {
    const b64 = fs.readFileSync(file.path).toString('base64');
    userContent.push({
      type: 'image_url',
      image_url: { url: `data:${file.mimetype};base64,${b64}` },
    });
  }

  // Try OpenAI-compatible endpoint (/v1/chat/completions), supported by Ollama 0.1.24+, vLLM, LM Studio
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 12000);
  try {
    const res = await fetch(`${baseUrl}/v1/chat/completions`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        ...(apiKey ? { Authorization: `Bearer ${apiKey}` } : {}),
      },
      body: JSON.stringify({
        model,
        temperature: strictMode ? 0.0 : 0.15,
        messages: [
          {
            role: 'user',
            content: isImage ? userContent : userContent[0].text,
          },
        ],
      }),
      signal: controller.signal,
    });

    if (!res.ok) {
      const errTxt = await res.text();
      throw new Error(`Open-Source AI HTTP ${res.status}: ${errTxt.slice(0, 180)}`);
    }

    const data = await res.json();
    const rawText = data?.choices?.[0]?.message?.content || '';
    if (!rawText) throw new Error('Open-Source AI returned empty content');
    return { rawText, provider: 'opensource', model };
  } finally {
    clearTimeout(timer);
  }
}

function deterministicFallbackExtraction({ text, language, userContext }) {
  const input = (text || '').trim();
  const lower = input.toLowerCase();

  let crop_type = 'Paddy';
  if (/wheat|gehu|gahu|ଗହମ/.test(lower)) crop_type = 'Wheat';
  else if (/cotton|kapas|କପା/.test(lower)) crop_type = 'Cotton';
  else if (/veg|tomato|brinjal|potato|sabji|ପରିବା/.test(lower)) crop_type = 'Vegetables';
  else if (/pulse|dal|moong|ଡ଼ାଲି/.test(lower)) crop_type = 'Pulses';
  else if (/sugarcane|ganna|ଆଖୁ/.test(lower)) crop_type = 'Sugarcane';

  let damage_cause = 'Flood';
  if (/cyclone|toofan|storm|ବାତ୍ୟା/.test(lower)) damage_cause = 'Cyclone';
  else if (/drought|sukha|ମରୁଡ଼ି/.test(lower)) damage_cause = 'Drought';
  else if (/pest|insect|keeda|ପୋକ/.test(lower)) damage_cause = 'Pest';
  else if (/hail|ola|କୁଆପଥର/.test(lower)) damage_cause = 'Hailstorm';
  else if (/rain|barish|ବର୍ଷା/.test(lower)) damage_cause = 'Unseasonal Rain';

  const acreMatch = lower.match(/(\d+(?:\.\d+)?)\s*(?:acre|acres|ekad|ଏକର)/i);
  const affected_area_acres = acreMatch ? Math.min(50, Math.max(0.1, parseFloat(acreMatch[1]))) : 1.0;

  const moneyMatch = lower.match(/(?:rs\.?|inr|₹)\s*(\d+(?:,\d+)*)/i);
  const estimated_loss_inr = moneyMatch ? Number(moneyMatch[1].replace(/,/g, '')) : Math.round(affected_area_acres * 7500);

  const severity = /severe|total|complete|पूरी|ସମ୍ପୂର୍ଣ୍ଣ|destroyed/.test(lower)
    ? 'severe'
    : /high|heavy|badhya|ବନ୍ୟା/.test(lower)
    ? 'high'
    : 'medium';

  const today = new Date().toISOString().slice(0, 10);

  return ExtractedClaimSchema.parse({
    farmer_id_or_name: userContext?.name || 'Unknown Farmer',
    village_or_district: userContext?.village && userContext?.district
      ? `${userContext.village}, ${userContext.district}`
      : userContext?.district || 'Niali, Cuttack',
    original_language: language || 'auto',
    original_transcript: input || 'Manual fallback entry required',
    crop_type,
    damage_cause,
    affected_area_acres,
    estimated_loss_inr,
    damage_severity: severity,
    incident_date: today,
    bill_or_receipt_amount: 0,
    summary_english: input
      ? `Draft extraction for ${affected_area_acres} acres of ${crop_type} affected by ${damage_cause}. Please review and confirm.`
      : 'AI recognition could not extract details automatically. Please complete the Text Fallback Form.',
    summary_local_language: input || '',
    confidence_score: input.length > 20 ? 0.58 : 0.42,
    extraction_warnings: [
      'External AI engine (Gemini / Open-Source Ollama) unavailable or low-confidence; opened Text Fallback review mode.',
    ],
  });
}

export async function extractMultimodalClaim({
  transcriptText = '',
  language = 'auto',
  modality = 'voice',
  file = null,
  preferredProvider = 'auto',
  userContext = null,
}) {
  let enrichedText = transcriptText ? `[Language Hint: ${language}] [Modality: ${modality}]\n${transcriptText}` : '';

  if (file && file.mimetype === 'application/pdf') {
    const pdfText = await extractPdfText(file.path);
    if (pdfText) {
      enrichedText = `${enrichedText}\n\nExtracted PDF Bill/Document Text:\n${pdfText.slice(0, 6000)}`.trim();
    }
  }

  const order =
    preferredProvider === 'opensource'
      ? ['opensource', 'gemini']
      : preferredProvider === 'gemini'
      ? ['gemini', 'opensource']
      : process.env.GEMINI_API_KEY
      ? ['gemini', 'opensource']
      : ['opensource', 'gemini'];

  const errors = [];

  for (const engine of order) {
    const runner = engine === 'gemini' ? callGemini : callOpenSource;

    // Attempt 1 + Attempt 2 (stricter prompt retry if invalid JSON or confidence < 0.60)
    for (let attempt = 1; attempt <= 2; attempt++) {
      try {
        const result = await runner({
          promptText: enrichedText,
          file,
          strictMode: attempt === 2,
        });

        const parsed = safeParseExtracted(result.rawText, transcriptText, language);

        if (parsed.confidence_score < 0.6 && attempt === 1) {
          errors.push(`${engine} attempt 1 returned low confidence (${parsed.confidence_score}); retrying with stricter prompt.`);
          continue;
        }

        return {
          extracted: parsed,
          ai_provider_used: result.provider,
          ai_model_used: result.model,
          fallback_triggered: parsed.confidence_score < 0.6,
          provider_errors: errors,
        };
      } catch (err) {
        errors.push(`${engine} attempt ${attempt}: ${err.message}`);
        if (attempt === 1) {
          // retry once with stricter prompt if it's a parsing/model issue, unless completely unreachable
          if (/ECONNREFUSED|not configured|fetch failed|aborted/i.test(err.message)) {
            break; // immediately fall back to the other engine
          }
        }
      }
    }
  }

  // Both engines failed or unconfigured -> trigger clean Text Fallback Form mode
  const fallbackExtracted = deterministicFallbackExtraction({
    text: transcriptText || enrichedText,
    language,
    userContext,
  });

  return {
    extracted: fallbackExtracted,
    ai_provider_used: 'fallback',
    ai_model_used: 'text-fallback-parser',
    fallback_triggered: true,
    provider_errors: errors,
  };
}

export async function generateAgentPlanWithAI({ claimInput, preferredProvider = 'auto' }) {
  const planPrompt = `You are a LangGraph agricultural claim planning agent. Produce a short JSON object {"goal": string, "checks": string[]} for verifying a ${claimInput.crop_type} claim (${claimInput.affected_area_acres} acres, cause: ${claimInput.damage_cause}, district: ${claimInput.village_or_district}).`;

  const tryOpenSource = async () => {
    const baseUrl = (process.env.AI_BASE_URL || 'http://localhost:11434').replace(/\/$/, '');
    const model = process.env.AGENT_MODEL || 'qwen3.5:9b';
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 5000);
    try {
      const res = await fetch(`${baseUrl}/v1/chat/completions`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ model, messages: [{ role: 'user', content: planPrompt }], temperature: 0.1 }),
        signal: controller.signal,
      });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const d = await res.json();
      return { text: d?.choices?.[0]?.message?.content || '', provider: 'opensource', model };
    } finally {
      clearTimeout(timer);
    }
  };

  const tryGemini = async () => {
    const apiKey = process.env.GEMINI_API_KEY;
    if (!apiKey) throw new Error('No Gemini key');
    const model = process.env.GEMINI_MODEL || 'gemini-2.5-flash';
    const ai = new GoogleGenAI({ apiKey });
    const resp = await ai.models.generateContent({
      model,
      contents: planPrompt,
      config: { responseMimeType: 'application/json', temperature: 0.1 },
    });
    return { text: resp.text, provider: 'gemini', model };
  };

  const order = preferredProvider === 'opensource' ? [tryOpenSource, tryGemini] : [tryGemini, tryOpenSource];
  for (const fn of order) {
    try {
      const out = await fn();
      const parsed = JSON.parse(stripJsonFences(out.text));
      return {
        goal: parsed.goal || `Verify ${claimInput.crop_type} ${claimInput.damage_cause} claim and compute relief payout.`,
        checks: Array.isArray(parsed.checks) ? parsed.checks : ['Land Registry', 'Duplicate Claim', 'Weather Anomaly', 'GPS & Photo Timestamp', 'Payout Calculation'],
        provider: out.provider,
        model: out.model,
      };
    } catch {
      // fall through
    }
  }

  return {
    goal: `Verify ${claimInput.affected_area_acres} acres ${claimInput.crop_type} ${claimInput.damage_cause} claim in ${claimInput.village_or_district}, run 5 verification tools, and decide auto-approve vs officer escalation.`,
    checks: [
      'land_registry_lookup_tool',
      'duplicate_claim_check_tool',
      'weather_alert_verification_tool',
      'geo_timestamp_verification_tool',
      'payout_calculator_tool',
    ],
    provider: claimInput.ai_provider_used || 'policy-engine',
    model: claimInput.ai_model_used || 'langgraph-deterministic',
  };
}

