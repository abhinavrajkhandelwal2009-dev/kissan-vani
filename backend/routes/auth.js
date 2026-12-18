import express from 'express';
import bcrypt from 'bcrypt';
import { z } from 'zod';
import { getOne, query } from '../db.js';
import { authenticateJWT, signToken } from '../middleware/auth.js';

const router = express.Router();

const LoginSchema = z.object({
  email: z.string().email(),
  password: z.string().min(4),
});

const RegisterSchema = z.object({
  name: z.string().min(2),
  email: z.string().email(),
  password: z.string().min(6),
  phone: z.string().optional(),
  village: z.string().optional(),
  district: z.string().optional(),
  preferred_language: z.string().default('auto'),
});

router.post('/login', async (req, res, next) => {
  try {
    const parsed = LoginSchema.safeParse(req.body);
    if (!parsed.success) {
      return res.status(400).json({ error: 'Valid email and password are required.' });
    }

    const user = await getOne('SELECT * FROM users WHERE LOWER(email) = LOWER($1)', [parsed.data.email]);
    if (!user) {
      return res.status(401).json({ error: 'Invalid email or password.' });
    }

    const valid = await bcrypt.compare(parsed.data.password, user.password_hash);
    if (!valid) {
      return res.status(401).json({ error: 'Invalid email or password.' });
    }

    const token = signToken(user);
    return res.json({
      token,
      user: {
        id: user.id,
        name: user.name,
        email: user.email,
        role: user.role,
        phone: user.phone,
        village: user.village,
        district: user.district,
        preferred_language: user.preferred_language,
      },
    });
  } catch (err) {
    return next(err);
  }
});

router.post('/register', async (req, res, next) => {
  try {
    const parsed = RegisterSchema.safeParse(req.body);
    if (!parsed.success) {
      return res.status(400).json({ error: parsed.error.errors[0]?.message || 'Invalid registration data.' });
    }

    const existing = await getOne('SELECT id FROM users WHERE LOWER(email) = LOWER($1)', [parsed.data.email]);
    if (existing) {
      return res.status(409).json({ error: 'An account with this email already exists.' });
    }

    const hash = await bcrypt.hash(parsed.data.password, 10);
    const created = await query(
      `INSERT INTO users (name, email, password_hash, role, phone, village, district, preferred_language)
       VALUES ($1, $2, $3, 'farmer', $4, $5, $6, $7)
       RETURNING id, name, email, role, phone, village, district, preferred_language`,
      [
        parsed.data.name,
        parsed.data.email,
        hash,
        parsed.data.phone || null,
        parsed.data.village || null,
        parsed.data.district || null,
        parsed.data.preferred_language || 'auto',
      ]
    );

    const user = created.rows[0];
    const token = signToken(user);
    return res.status(201).json({ token, user });
  } catch (err) {
    return next(err);
  }
});

router.get('/me', authenticateJWT, async (req, res, next) => {
  try {
    const user = await getOne(
      'SELECT id, name, email, role, phone, village, district, preferred_language, created_at FROM users WHERE id = $1',
      [req.user.id]
    );
    if (!user) return res.status(404).json({ error: 'User not found' });
    return res.json({ user });
  } catch (err) {
    return next(err);
  }
});

export default router;

