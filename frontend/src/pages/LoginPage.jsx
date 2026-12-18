import React, { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { Sprout, ShieldCheck, Mic, ArrowRight, UserCheck, Search } from 'lucide-react';
import { useAuth } from '../context/AuthContext';

const DEMO_ACCOUNTS = [
  {
    role: 'Farmer (Village Intake)',
    email: 'farmer@kisanvaani.ai',
    password: 'Password123!',
    desc: 'Speak in Odia/Hindi/Any language, upload crop photo/PDF, get QR receipt.',
    redirect: '/submit',
    badge: 'bg-[#E8F5E9] text-[#1B5E20] border-[#1B5E20]/30',
  },
  {
    role: 'Agricultural Officer (Approvals)',
    email: 'officer@kisanvaani.ai',
    password: 'Password123!',
    desc: 'Review escalated claims, inspect GPS/photo/weather, approve or request re-inspection.',
    redirect: '/approvals',
    badge: 'bg-[#FEF3C7] text-[#B45309] border-[#D97706]/30',
  },
  {
    role: 'State Admin (Policy & Ops)',
    email: 'admin@kisanvaani.ai',
    password: 'Password123!',
    desc: 'Configure payout rates, escalation thresholds, AI engine defaults & audit logs.',
    redirect: '/dashboard',
    badge: 'bg-stone-100 text-stone-800 border-stone-300',
  },
];

export default function LoginPage() {
  const { login, register } = useAuth();
  const navigate = useNavigate();
  const [mode, setMode] = useState('login');
  const [email, setEmail] = useState('farmer@kisanvaani.ai');
  const [password, setPassword] = useState('Password123!');
  const [name, setName] = useState('');
  const [village, setVillage] = useState('');
  const [district, setDistrict] = useState('');
  const [phone, setPhone] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError('');
    setBusy(true);
    try {
      if (mode === 'login') {
        const u = await login(email, password);
        navigate(u.role === 'officer' ? '/approvals' : u.role === 'admin' ? '/dashboard' : '/submit');
      } else {
        await register({ name, email, password, village, district, phone });
        navigate('/submit');
      }
    } catch (err) {
      setError(err.response?.data?.error || 'Authentication failed. Please check your details.');
    } finally {
      setBusy(false);
    }
  };

  const handleDemoLogin = async (acc) => {
    setError('');
    setBusy(true);
    try {
      await login(acc.email, acc.password);
      navigate(acc.redirect);
    } catch (err) {
      setError(err.response?.data?.error || 'Demo login failed. Is backend running?');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="max-w-5xl mx-auto grid grid-cols-1 lg:grid-cols-2 gap-6 items-start">
      {/* Left Hero + Quick Demo Roles */}
      <div className="space-y-5">
        <div className="bg-gradient-to-br from-[#1B5E20] to-[#2E7D32] text-white rounded-3xl p-6 sm:p-7 shadow-lg">
          <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-white/15 text-[#FCD34D] text-xs font-bold mb-4">
            <Mic className="w-3.5 h-3.5" />
            22 Indian Languages · Voice + Photo + PDF
          </div>
          <h1 className="text-2xl sm:text-3xl font-extrabold leading-tight">
            Kissan Vani AI
          </h1>
          <p className="text-emerald-100 text-sm sm:text-base mt-2 leading-relaxed">
            Zero-typing crop damage relief filing for farmers in any language, backed by a 5-tool LangGraph verification workflow and human officer escalation.
          </p>

          <div className="mt-5 grid grid-cols-2 gap-2.5 text-xs">
            <div className="bg-white/10 rounded-xl p-3">
              <div className="font-bold text-[#FCD34D]">Dual AI Engine</div>
              <div className="text-emerald-50 mt-0.5">Open-Source (Gemma/Qwen/Whisper) + Google Gemini</div>
            </div>
            <div className="bg-white/10 rounded-xl p-3">
              <div className="font-bold text-[#FCD34D]">5 Real Agent Tools</div>
              <div className="text-emerald-50 mt-0.5">Land, Duplicate, Weather, GPS EXIF & Payout</div>
            </div>
          </div>

          <div className="mt-5 pt-4 border-t border-white/15 flex items-center justify-between">
            <span className="text-xs text-emerald-100">Have a Tracking ID?</span>
            <Link
              to="/track/KV-2026-1001"
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-[#D97706] hover:bg-[#B45309] text-white font-bold text-xs shadow transition"
            >
              <Search className="w-3.5 h-3.5" />
              Try Public Tracker (KV-2026-1001)
            </Link>
          </div>
        </div>

        <div className="bg-white border border-[#E5E1D8] rounded-2xl p-5 shadow-sm space-y-3">
          <div className="flex items-center gap-2 text-sm font-bold text-[#1F2937]">
            <UserCheck className="w-4 h-4 text-[#1B5E20]" />
            1-Click Role Demo Sign-In (Password: <code className="bg-[#FAF8F3] px-1.5 py-0.5 rounded border border-[#E5E1D8]">Password123!</code>)
          </div>
          <div className="space-y-2.5">
            {DEMO_ACCOUNTS.map((acc) => (
              <button
                key={acc.email}
                type="button"
                disabled={busy}
                onClick={() => handleDemoLogin(acc)}
                className="w-full text-left bg-[#FAF8F3] hover:bg-[#E8F5E9]/60 border border-[#E5E1D8] rounded-xl p-3.5 transition flex items-center justify-between gap-3"
              >
                <div>
                  <span className={`inline-block text-[11px] font-bold px-2 py-0.5 rounded-md border mb-1 ${acc.badge}`}>
                    {acc.role}
                  </span>
                  <div className="text-xs text-gray-600">{acc.desc}</div>
                  <div className="text-[11px] font-mono text-gray-500 mt-0.5">{acc.email}</div>
                </div>
                <ArrowRight className="w-4 h-4 text-[#1B5E20] shrink-0" />
              </button>
            ))}
          </div>
        </div>
      </div>

      {/* Right Login / Register Form */}
      <div className="bg-white border border-[#E5E1D8] rounded-3xl p-6 sm:p-7 shadow-sm">
        <div className="flex items-center gap-3 mb-5">
          <div className="w-11 h-11 rounded-2xl bg-[#E8F5E9] text-[#1B5E20] flex items-center justify-center">
            <Sprout className="w-6 h-6" />
          </div>
          <div>
            <h2 className="text-xl font-extrabold text-[#1F2937]">
              {mode === 'login' ? 'Sign In to Kissan Vani' : 'Farmer Registration'}
            </h2>
            <p className="text-xs text-gray-500">JWT Role-Based Access (Farmer / Officer / Admin)</p>
          </div>
        </div>

        <div className="grid grid-cols-2 gap-2 bg-[#FAF8F3] p-1 rounded-xl border border-[#E5E1D8] mb-5">
          <button
            type="button"
            onClick={() => setMode('login')}
            className={`py-2 rounded-lg text-sm font-bold transition ${
              mode === 'login' ? 'bg-[#1B5E20] text-white shadow-sm' : 'text-gray-600'
            }`}
          >
            Sign In
          </button>
          <button
            type="button"
            onClick={() => setMode('register')}
            className={`py-2 rounded-lg text-sm font-bold transition ${
              mode === 'register' ? 'bg-[#1B5E20] text-white shadow-sm' : 'text-gray-600'
            }`}
          >
            New Farmer
          </button>
        </div>

        {error && (
          <div className="mb-4 bg-red-50 border border-red-200 text-[#B91C1C] rounded-xl px-4 py-3 text-sm font-medium">
            {error}
          </div>
        )}

        <form onSubmit={handleSubmit} className="space-y-4">
          {mode === 'register' && (
            <>
              <div>
                <label className="block text-xs font-bold text-gray-700 mb-1">Full Name</label>
                <input
                  type="text"
                  required
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder="e.g., Ramesh Chandra Swain"
                  className="w-full px-3.5 py-2.5 rounded-xl border border-[#E5E1D8] bg-[#FAF8F3] focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#1B5E20]"
                />
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-bold text-gray-700 mb-1">Village</label>
                  <input
                    type="text"
                    value={village}
                    onChange={(e) => setVillage(e.target.value)}
                    placeholder="e.g., Niali"
                    className="w-full px-3.5 py-2.5 rounded-xl border border-[#E5E1D8] bg-[#FAF8F3] focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#1B5E20]"
                  />
                </div>
                <div>
                  <label className="block text-xs font-bold text-gray-700 mb-1">District</label>
                  <input
                    type="text"
                    value={district}
                    onChange={(e) => setDistrict(e.target.value)}
                    placeholder="e.g., Cuttack"
                    className="w-full px-3.5 py-2.5 rounded-xl border border-[#E5E1D8] bg-[#FAF8F3] focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#1B5E20]"
                  />
                </div>
              </div>
              <div>
                <label className="block text-xs font-bold text-gray-700 mb-1">Mobile Number</label>
                <input
                  type="tel"
                  value={phone}
                  onChange={(e) => setPhone(e.target.value)}
                  placeholder="+91-9XXXXXXXXX"
                  className="w-full px-3.5 py-2.5 rounded-xl border border-[#E5E1D8] bg-[#FAF8F3] focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#1B5E20]"
                />
              </div>
            </>
          )}

          <div>
            <label className="block text-xs font-bold text-gray-700 mb-1">Email Address</label>
            <input
              type="email"
              required
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              className="w-full px-3.5 py-2.5 rounded-xl border border-[#E5E1D8] bg-[#FAF8F3] focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#1B5E20]"
            />
          </div>

          <div>
            <label className="block text-xs font-bold text-gray-700 mb-1">Password</label>
            <input
              type="password"
              required
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              className="w-full px-3.5 py-2.5 rounded-xl border border-[#E5E1D8] bg-[#FAF8F3] focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#1B5E20]"
            />
          </div>

          <button
            type="submit"
            disabled={busy}
            className="w-full py-3.5 rounded-xl bg-[#1B5E20] hover:bg-[#2E7D32] text-white font-bold text-base shadow transition disabled:opacity-60"
          >
            {busy ? 'Please wait...' : mode === 'login' ? 'Sign In' : 'Create Farmer Account'}
          </button>
        </form>

        <div className="mt-5 flex items-center gap-2 text-xs text-gray-500">
          <ShieldCheck className="w-4 h-4 text-[#1B5E20] shrink-0" />
          <span>Passwords hashed with bcrypt; AI keys stay strictly on backend.</span>
        </div>
      </div>
    </div>
  );
}

