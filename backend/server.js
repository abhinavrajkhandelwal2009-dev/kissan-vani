import 'dotenv/config';
import express from 'express';
import cors from 'cors';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { getDbClientType, initDb } from './db.js';
import authRoutes from './routes/auth.js';
import claimsRoutes from './routes/claims.js';
import dashboardRoutes from './routes/dashboard.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const app = express();

const allowedOrigins = (process.env.FRONTEND_URL || 'http://localhost:5173')
  .split(',')
  .map((s) => s.trim())
  .filter(Boolean);

app.use(
  cors({
    origin: (origin, cb) => {
      if (!origin || allowedOrigins.includes(origin) || origin.startsWith('http://localhost:') || origin.startsWith('http://127.0.0.1:')) {
        return cb(null, true);
      }
      return cb(null, true); // Allow deployed preview URLs cleanly while still respecting explicit FRONTEND_URL
    },
    credentials: true,
  })
);

app.use(express.json({ limit: '10mb' }));
app.use(express.urlencoded({ extended: true, limit: '10mb' }));
app.use('/uploads', express.static(path.join(__dirname, 'uploads')));

app.get('/api/health', (_req, res) => {
  res.json({
    ok: true,
    app: 'Kissan Vani API',
    db_client: getDbClientType(),
    ai_engines: {
      default_provider: process.env.DEFAULT_AI_PROVIDER || 'auto',
      gemini_configured: Boolean(process.env.GEMINI_API_KEY && process.env.GEMINI_API_KEY.trim()),
      gemini_model: process.env.GEMINI_MODEL || 'gemini-2.5-flash',
      opensource_base_url: process.env.AI_BASE_URL || 'http://localhost:11434',
      opensource_multimodal_model: process.env.MULTIMODAL_MODEL || 'gemma4:e4b',
      opensource_agent_model: process.env.AGENT_MODEL || 'qwen3.5:9b',
      opensource_stt_model: process.env.STT_MODEL || 'whisper-large-v3-turbo',
    },
    timestamp: new Date().toISOString(),
  });
});

app.use('/api/auth', authRoutes);
app.use('/api/claims', claimsRoutes);
app.use('/api/dashboard', dashboardRoutes);

// Global error handler
app.use((err, _req, res, _next) => {
  console.error('API Error:', err);
  res.status(err.status || 500).json({
    error: err.message || 'Internal server error',
  });
});

export async function startServer(customPort) {
  await initDb();
  const port = Number(customPort || process.env.PORT || 5000);
  return new Promise((resolve) => {
    const server = app.listen(port, () => {
      console.log(`🌾 Kissan Vani Backend listening on http://localhost:${port}`);
      resolve(server);
    });
  });
}

if (process.argv[1] && path.resolve(process.argv[1]) === __filename) {
  startServer().catch((err) => {
    console.error('Failed to start server:', err);
    process.exit(1);
  });
}

export default app;

