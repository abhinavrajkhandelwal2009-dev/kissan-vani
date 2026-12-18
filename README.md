# 🌾 Kissan Vani (KisanVaani AI)

**Multilingual, Voice-First Crop-Damage & Relief Workflow Automation Agent**  
Combining **Theme 11: Voice & Multimodal Agents** and **Theme 6: Workflow & Business Automation Agents**.

---

## 1. Problem Statement
Millions of farmers across rural India face severe crop loss from floods, cyclones, unseasonal rain, drought, and pest outbreaks—yet relief claims still depend on complex English web forms, paper bills, and slow manual verification. Farmers who speak regional languages (such as Odia, Hindi, Telugu, Tamil, Malayalam, Kannada, Marathi, Bengali, Gujarati, Punjabi, and others) or have limited literacy are forced to travel to block offices or depend on middlemen, causing delays, errors, and missed relief deadlines. Meanwhile, agricultural officers struggle with high claim volumes, duplicate filings, and unverified photos.

## 2. Purpose & Solution Description
**Kissan Vani** provides an authentic, high-contrast, native-Android-feeling **zero-typing voice & multimodal agricultural web application** paired with a **LangGraph 5-tool workflow automation backend**:

- **Voice & Multimodal Intake (Theme 11):**
  - Supports **Auto-Detect (Any Language)** + quick chips and dropdown for **all 22 Scheduled Indian Languages + English**, including transliterated text (e.g., *"mo dhan phasal badhya re nast heigala"*).
  - Accepts **Voice (Speech-to-Text + Audio upload)**, **Crop Photos (with EXIF GPS & Timestamp extraction)**, **PDF Input Bills**, **Visual Tap Cards** (Crop & Damage icons), and **Text Fallback**.
  - Displays a **"What the Agent Understood"** confirmation & edit card with **Text-to-Speech (Voice Readback)** in the farmer's language before execution.
  - **Assisted Helper Mode** lets a *Gram Sathi*, family member, or CSC operator file transparently on behalf of a farmer.
  - **Automatic Text Fallback** activates if voice/OCR fails or AI confidence drops below `0.60`, alongside one-tap **Official Farmer Helplines** (`1800-180-1551`, `14447`, `155261`, `155333`, `112`).
- **Workflow & Business Automation (Theme 6):**
  - **LangGraph.js (`StateGraph`)** orchestrates a visible step-by-step trace (`PLAN -> TOOL_CALL -> OBSERVATION -> DECISION`) across **5 real tools**:
    1. `land_registry_lookup_tool` — Verifies farmer's registered acreage, Khasra no., and crop in PostgreSQL/SQLite.
    2. `duplicate_claim_check_tool` — Flags duplicate claims for the same farmer/crop within the past 30 days.
    3. `payout_calculator_tool` — Computes eligible relief in INR using admin-configured crop rates & severity multipliers.
    4. `weather_alert_verification_tool` — Queries the live, no-key **Open-Meteo API** (with offline fallback) to verify rainfall/storm/drought anomalies.
    5. `geo_timestamp_verification_tool` — Verifies photo EXIF/browser GPS within **25 km** of the registered plot and captured within **7 days** of the incident.
  - **Human-in-the-Loop Escalation (Never Auto-Rejects a Farmer):** Auto-approves low-risk claims `< ₹10,000` when all checks pass, and routes high-payout, low-confidence (`< 0.75`), duplicate, over-acreage, weather-mismatch, or GPS-flagged claims to the **Officer Approval Queue** (`/approvals`).
  - **Shareable QR Claim Receipt Card & Public Tracker (`/track/:trackingId`):** Every claim generates a unique `KV-2026-XXXX` ID and printable/WhatsApp-shareable receipt with live status tracking.

## 3. Dual AI Engine Architecture
- **Open-Source Engine (`provider: "opensource"`):** Connects to Ollama / OpenAI-compatible endpoints using `gemma4:e4b` / `qwen3-vl:8b` (multimodal), `qwen3.5:9b` (agent reasoning), and `whisper-large-v3-turbo` (STT).
- **Google Gemini API (`provider: "gemini"`):** Uses the official `@google/genai` SDK (`gemini-2.5-flash` or configured `GEMINI_MODEL`) for native multimodal voice, image, PDF, and structured JSON extraction.
- **Auto-Fallback (`DEFAULT_AI_PROVIDER=auto`):** Retries invalid/low-confidence JSON once with a stricter prompt, automatically fails over between Gemini and Open-Source if one engine is unreachable, and falls back to the editable **Text Fallback Form** if offline.

```mermaid
flowchart LR
  U["Farmer / Gram Sathi (Voice, Photo, PDF, Tap Cards)"] --> FE["React + Vite Native-Style UI"]
  FE -->|"POST /api/claims/extract"| AI["Dual AI Adapter (Open-Source Ollama / @google/genai)"]
  AI -->|"Structured JSON + Local Summary"| FE
  FE -->|"User Reviews / Edits / Listens (TTS)"| LG["LangGraph.js StateGraph"]
  LG --> T1["1. land_registry_lookup_tool"]
  LG --> T2["2. duplicate_claim_check_tool"]
  LG --> T3["3. payout_calculator_tool"]
  LG --> T4["4. weather_alert_verification_tool (Open-Meteo)"]
  LG --> T5["5. geo_timestamp_verification_tool (EXIF + Haversine)"]
  T1 & T2 & T3 & T4 & T5 --> DEC{"Policy & Risk Rules"}
  DEC -->|"Low Risk & < ₹10,000"| APP["Auto-Approved + QR Receipt"]
  DEC -->|"High Value / Flagged / Low Confidence"| ESC["Officer Approval Queue (/approvals)"]
  ESC -->|"Approve / Re-inspect / Reject"| DB[("PostgreSQL / SQLite + Audit Logs")]
  APP --> DB
```

## 4. Do's & Limitations (Cons / Guardrails)
- **Do's:** Always let the farmer review/listen to **"What the Agent Understood"** before running tools; keep all AI keys in `backend/.env`; never auto-reject a farmer—escalate exceptions to an Agricultural Officer.
- **Cons / Known Limitations:** Live browser `SpeechRecognition` works best in Chrome/Edge on Android & Desktop (older browsers use the Text Fallback or audio upload); Open-Meteo historical verification requires internet access (gracefully defers to officer check offline).

---

## 5. Project Structure
```text
kisanvani/
├── backend/
│   ├── agent/          # LangGraph StateGraph & 5 real verification tools
│   ├── middleware/     # JWT auth & RBAC role guards
│   ├── routes/         # auth, claims (extract, confirm, track, review), dashboard
│   ├── schemas/        # Zod structured JSON schemas
│   ├── services/       # Dual AI Provider (Open-Source Ollama + @google/genai)
│   ├── tests/          # End-to-end API & agent smoke tests
│   ├── db.js           # Supabase PostgreSQL pool + seamless local SQLite fallback
│   └── server.js       # Express API server
├── database/
│   ├── schema.sql      # Complete PostgreSQL schema
│   └── seed.sql        # Demo RBAC users, Odisha/India land records, policies, sample claims
└── frontend/
    ├── src/
    │   ├── components/ # Layout, HelplineModal, AgentTraceTimeline, ClaimReceiptCard
    │   ├── constants/  # 22 Indian languages, crop/damage cards, helpline numbers
    │   ├── context/    # JWT AuthContext
    │   ├── pages/      # Login, SubmitClaim, ClaimsList, ApprovalsQueue, Dashboard, Settings, TrackClaim
    │   └── utils/      # Web Speech TTS voice readback
    └── vercel.json     # SPA routing rewrite for Vercel
```

---

## 6. Local Setup & Running Instructions

### Prerequisites
- Node.js `v20+` (tested on `v24.22.1`)
- Optional for local Open-Source AI: [Ollama](https://ollama.com) (`ollama pull qwen3.5:9b`, `ollama pull gemma4:e4b`)
- Optional for Gemini AI: Google AI Studio `GEMINI_API_KEY`
- Optional for remote DB: Supabase PostgreSQL `DATABASE_URL` (if omitted, Kissan Vani automatically initializes and seeds `backend/data/kissanvani.db` via built-in SQLite!)

### 1) Configure Backend
```bash
cd backend
cp .env.example .env
# Add GEMINI_API_KEY and/or DATABASE_URL in backend/.env if using cloud services
npm install
npm start
```
Backend runs on `http://localhost:5000` (`GET /api/health`).

### 2) Configure Frontend
```bash
cd frontend
cp .env.example .env
npm install
npm run dev
```
Frontend runs on `http://localhost:5173`.

### 3) Demo Accounts (Password: `Password123!`)
| Role | Email | Capabilities |
| :--- | :--- | :--- |
| **Farmer** | `farmer@kisanvaani.ai` | Voice/Photo/PDF/Tap intake, review & TTS readback, own claims, QR receipt |
| **Agricultural Officer** | `officer@kisanvaani.ai` | Escalated Approval Queue, photo/GPS/weather inspection, Approve / Re-inspect / Reject |
| **State Admin** | `admin@kisanvaani.ai` | Operations Dashboard, audit logs, configure relief rates & AI thresholds |

---

## 7. Cloud Deployment (Supabase + Render + Vercel)
1. **Database (Supabase):** Create a project on Supabase, open SQL Editor, and execute [`database/schema.sql`](database/schema.sql) followed by [`database/seed.sql`](database/seed.sql). Copy the Postgres connection URI.
2. **Backend (Render):** Create a Web Service pointing to `backend/`, build command `npm install`, start command `npm start`, and set `DATABASE_URL`, `JWT_SECRET`, `GEMINI_API_KEY`, `DEFAULT_AI_PROVIDER`, and `FRONTEND_URL` in Render Environment Variables.
3. **Frontend (Vercel):** Import the repo, set Root Directory to `frontend`, set `VITE_API_URL=https://<your-render-url>/api`, and deploy (`frontend/vercel.json` handles React Router SPA rewrites).

---

## 8. 3–5 Minute Demo Video Script
1. **0:00 – 0:45 (Problem & Native UX):** Show the warm, earthy mobile-first Kissan Vani screen, 22 Indian languages selector, and Farmer Helpline modal (`1800-180-1551` / `14447`).
2. **0:45 – 2:00 (Theme 11 — Voice & Multimodal Intake):** Sign in as `farmer@kisanvaani.ai`. Tap **Press to Speak** (or Odia/Hindi sample), tap Crop/Damage icon cards, upload a field photo, and show **"What the Agent Understood"** + **Listen (TTS)** readback.
3. **2:00 – 3:15 (LangGraph 5-Tool Trace & QR Receipt):** Confirm submission -> walk through the live `PLAN -> TOOL_CALL -> OBSERVATION -> DECISION` trace (`land_registry_lookup_tool`, `duplicate_claim_check_tool`, `payout_calculator_tool`, `weather_alert_verification_tool`, `geo_timestamp_verification_tool`) and show the printable QR Claim Receipt Card + public `/track/:trackingId` page.
4. **3:15 – 4:30 (Theme 6 — Escalation & Officer Queue):** Submit a `3.2`-acre severe cyclone claim (`> ₹10,000` cap) -> observe automatic escalation -> switch to `officer@kisanvaani.ai` in `/approvals`, inspect photo/GPS/transcript side-by-side, approve with a comment, and view the Admin Operations Dashboard (`/dashboard`) & Policy Settings (`/settings`).

#   k i s s a n - v a n i  
 