import React, { useEffect, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import {
  CheckCircle2,
  Clock,
  Search,
  Volume2,
  VolumeX,
  PhoneCall,
  ShieldCheck,
  MapPin,
  CloudRain,
  Copy,
  FileCheck,
} from 'lucide-react';
import { api } from '../api/client';
import { speakText, stopSpeaking } from '../utils/tts';

export default function TrackClaimPage() {
  const { trackingId: paramId } = useParams();
  const navigate = useNavigate();
  const [inputId, setInputId] = useState(paramId || 'KV-2026-1001');
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [speaking, setSpeaking] = useState(false);

  const fetchStatus = async (idToLoad) => {
    const clean = (idToLoad || '').trim().toUpperCase();
    if (!clean) return;
    setLoading(true);
    setError('');
    try {
      const res = await api.get(`/claims/track/${encodeURIComponent(clean)}`);
      setData(res.data);
    } catch (err) {
      setData(null);
      setError(err.response?.data?.error || 'Could not find that Tracking ID.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (paramId) {
      setInputId(paramId);
      fetchStatus(paramId);
    }
  }, [paramId]);

  const handleSubmit = (e) => {
    e.preventDefault();
    const clean = inputId.trim().toUpperCase();
    if (clean) {
      navigate(`/track/${clean}`);
      fetchStatus(clean);
    }
  };

  const handleListen = () => {
    if (!data?.claim) return;
    if (speaking) {
      stopSpeaking();
      setSpeaking(false);
      return;
    }
    const c = data.claim;
    const msg = `Tracking ID ${c.tracking_id}. Crop ${c.crop_type}, ${c.affected_area_acres} acres affected by ${c.damage_cause} in ${c.village_or_district}. Relief amount ${c.calculated_payout_inr} rupees. Status is ${c.status.replace('_', ' ')}. ${c.summary_local_language || c.summary_english || ''}`;
    speakText(msg, 'en-IN', {
      onStart: () => setSpeaking(true),
      onEnd: () => setSpeaking(false),
    });
  };

  const claim = data?.claim;
  const steps = data?.steps || [];
  const verif = claim?.verification_summary || {};

  return (
    <div className="max-w-3xl mx-auto space-y-5">
      <div className="bg-white border border-[#E5E1D8] rounded-3xl p-5 sm:p-6 shadow-sm">
        <h1 className="text-xl sm:text-2xl font-extrabold text-[#1F2937]">
          Track Your Crop Relief Claim
        </h1>
        <p className="text-xs sm:text-sm text-gray-600 mt-1">
          Enter or scan your Kissan Vani Tracking ID (e.g., <code className="font-mono font-bold text-[#1B5E20]">KV-2026-1001</code> or <code className="font-mono font-bold text-[#1B5E20]">KV-2026-1002</code>). No login required.
        </p>

        <form onSubmit={handleSubmit} className="mt-4 flex flex-col sm:flex-row gap-2.5">
          <input
            type="text"
            value={inputId}
            onChange={(e) => setInputId(e.target.value)}
            placeholder="Enter Tracking ID (e.g. KV-2026-1001)"
            className="flex-1 px-4 py-3 rounded-xl border border-[#E5E1D8] bg-[#FAF8F3] font-mono font-bold text-[#1F2937] focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#1B5E20]"
          />
          <button
            type="submit"
            disabled={loading}
            className="inline-flex items-center justify-center gap-2 px-6 py-3 rounded-xl bg-[#1B5E20] hover:bg-[#2E7D32] text-white font-bold shadow transition"
          >
            <Search className="w-4 h-4" />
            {loading ? 'Checking...' : 'Check Status'}
          </button>
        </form>

        <div className="mt-3 flex flex-wrap gap-2 text-xs">
          {['KV-2026-1001', 'KV-2026-1002', 'KV-2026-1003'].map((sample) => (
            <button
              key={sample}
              type="button"
              onClick={() => {
                setInputId(sample);
                navigate(`/track/${sample}`);
                fetchStatus(sample);
              }}
              className="px-3 py-1 rounded-full bg-[#FAF8F3] border border-[#E5E1D8] hover:border-[#1B5E20] font-mono font-semibold text-[#1B5E20]"
            >
              {sample}
            </button>
          ))}
        </div>
      </div>

      {error && (
        <div className="bg-red-50 border border-red-200 rounded-2xl p-4 text-sm text-[#B91C1C] font-medium">
          {error}
        </div>
      )}

      {claim && (
        <div className="bg-white border-2 border-[#1B5E20]/20 rounded-3xl p-5 sm:p-6 shadow-sm space-y-5">
          <div className="flex flex-wrap items-center justify-between gap-3 pb-4 border-b border-[#E5E1D8]">
            <div>
              <div className="text-xs uppercase font-bold text-gray-500">Tracking ID</div>
              <div className="text-2xl font-extrabold text-[#1B5E20]">{claim.tracking_id}</div>
            </div>

            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={handleListen}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-[#D97706] text-white font-bold text-xs sm:text-sm shadow hover:bg-[#B45309] transition"
              >
                {speaking ? <VolumeX className="w-4 h-4" /> : <Volume2 className="w-4 h-4" />}
                {speaking ? 'Stop' : 'Listen to Status'}
              </button>
              <span
                className={`px-3.5 py-2 rounded-xl font-bold text-xs uppercase border ${
                  claim.status === 'approved'
                    ? 'bg-[#E8F5E9] text-[#15803D] border-[#15803D]/30'
                    : claim.status === 'escalated'
                    ? 'bg-red-50 text-[#B91C1C] border-red-200'
                    : 'bg-[#FEF3C7] text-[#B45309] border-amber-300'
                }`}
              >
                {claim.status.replace('_', ' ')}
              </span>
            </div>
          </div>

          {/* Progress Steps */}
          <div className="space-y-3">
            {steps.map((s) => (
              <div key={s.key} className="flex items-center gap-3 bg-[#FAF8F3] border border-[#E5E1D8] rounded-xl p-3">
                {s.done ? (
                  <CheckCircle2 className="w-5 h-5 text-[#15803D] shrink-0" />
                ) : (
                  <Clock className="w-5 h-5 text-[#D97706] shrink-0" />
                )}
                <div className="text-sm font-semibold text-[#1F2937]">{s.label}</div>
              </div>
            ))}
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-sm">
            <div className="bg-[#FAF8F3] border border-[#E5E1D8] rounded-xl p-3">
              <div className="text-[11px] uppercase text-gray-500 font-semibold">Crop</div>
              <div className="font-bold mt-0.5">{claim.crop_type}</div>
            </div>
            <div className="bg-[#FAF8F3] border border-[#E5E1D8] rounded-xl p-3">
              <div className="text-[11px] uppercase text-gray-500 font-semibold">Affected Area</div>
              <div className="font-bold mt-0.5">{claim.affected_area_acres} acres</div>
            </div>
            <div className="bg-[#FAF8F3] border border-[#E5E1D8] rounded-xl p-3">
              <div className="text-[11px] uppercase text-gray-500 font-semibold">Location</div>
              <div className="font-bold mt-0.5">{claim.village_or_district}</div>
            </div>
            <div className="bg-[#E8F5E9] border border-[#1B5E20]/20 rounded-xl p-3">
              <div className="text-[11px] uppercase text-[#1B5E20] font-semibold">Eligible Relief</div>
              <div className="font-extrabold text-[#1B5E20] text-lg mt-0.5">
                ₹{Number(claim.calculated_payout_inr || 0).toLocaleString('en-IN')}
              </div>
            </div>
          </div>

          <div className="flex flex-wrap gap-2 text-xs">
            <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-[#FAF8F3] border border-[#E5E1D8] font-semibold">
              <ShieldCheck className="w-3.5 h-3.5 text-[#1B5E20]" /> Land: {verif.land || 'checked'}
            </span>
            <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-[#FAF8F3] border border-[#E5E1D8] font-semibold">
              <Copy className="w-3.5 h-3.5 text-[#1B5E20]" /> Duplicate: {verif.duplicate || 'clear'}
            </span>
            <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-[#FAF8F3] border border-[#E5E1D8] font-semibold">
              <CloudRain className="w-3.5 h-3.5 text-[#1B5E20]" /> Weather: {verif.weather || 'checked'}
            </span>
            <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-[#FAF8F3] border border-[#E5E1D8] font-semibold">
              <MapPin className="w-3.5 h-3.5 text-[#1B5E20]" /> GPS: {verif.gps || 'checked'}
            </span>
            <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-[#FAF8F3] border border-[#E5E1D8] font-semibold">
              <FileCheck className="w-3.5 h-3.5 text-[#1B5E20]" /> AI Confidence: {verif.confidence || 'high'}
            </span>
          </div>

          {claim.escalation_reason && (
            <div className="bg-amber-50 border border-amber-200 rounded-xl p-3 text-xs sm:text-sm text-[#92400E]">
              <strong>Review Note:</strong> {claim.escalation_reason}
            </div>
          )}

          {claim.officer_comment && (
            <div className="bg-[#E8F5E9] border border-emerald-200 rounded-xl p-3 text-xs sm:text-sm text-[#15803D]">
              <strong>Officer Remarks:</strong> {claim.officer_comment}
            </div>
          )}

          <div className="bg-[#FEF3C7]/70 border border-[#E5E1D8] rounded-xl px-4 py-3 flex flex-wrap items-center justify-between gap-2 text-xs text-[#92400E]">
            <span className="inline-flex items-center gap-1.5 font-semibold">
              <PhoneCall className="w-4 h-4" />
              Helpline: <a href="tel:18001801551" className="underline font-bold">1800-180-1551</a> · PMFBY: <a href="tel:14447" className="underline font-bold">14447</a>
            </span>
            <span>Incident Date: {String(claim.incident_date).slice(0, 10)}</span>
          </div>
        </div>
      )}
    </div>
  );
}

