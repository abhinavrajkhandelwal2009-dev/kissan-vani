import React, { useEffect, useState } from 'react';
import { Save, Settings } from 'lucide-react';
import { api } from '../api/client';

export default function SettingsPage() {
  const [policies, setPolicies] = useState([]);
  const [savingCrop, setSavingCrop] = useState('');
  const [message, setMessage] = useState('');

  useEffect(() => {
    api.get('/dashboard/policies').then((res) => setPolicies(res.data.policies || []));
  }, []);

  const updateLocal = (cropType, field, value) => {
    setPolicies((prev) =>
      prev.map((p) => (p.crop_type === cropType ? { ...p, [field]: value } : p))
    );
  };

  const handleSave = async (policy) => {
    setSavingCrop(policy.crop_type);
    setMessage('');
    try {
      await api.put(`/dashboard/policies/${encodeURIComponent(policy.crop_type)}`, {
        rate_per_acre: Number(policy.rate_per_acre),
        max_auto_approve_amount: Number(policy.max_auto_approve_amount),
        max_claim_days: Number(policy.max_claim_days),
        max_gps_distance_km: Number(policy.max_gps_distance_km),
        min_confidence_score: Number(policy.min_confidence_score),
        default_ai_provider: policy.default_ai_provider || 'auto',
      });
      setMessage(`Updated ${policy.crop_type} relief policy & escalation thresholds.`);
    } finally {
      setSavingCrop('');
    }
  };

  return (
    <div className="space-y-5">
      <div>
        <h1 className="text-xl sm:text-2xl font-extrabold text-[#1F2937] flex items-center gap-2">
          <Settings className="w-6 h-6 text-[#1B5E20]" />
          Admin Policy & AI Engine Thresholds
        </h1>
        <p className="text-xs sm:text-sm text-gray-600">
          Configure per-acre relief rates, auto-approval INR cap, GPS radius, confidence floor, and AI provider defaults.
        </p>
      </div>

      {message && (
        <div className="bg-[#E8F5E9] border border-[#1B5E20]/30 text-[#15803D] rounded-xl px-4 py-3 text-sm font-bold">
          {message}
        </div>
      )}

      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        {policies.map((p) => (
          <div key={p.crop_type} className="bg-white border border-[#E5E1D8] rounded-2xl p-5 shadow-sm space-y-3">
            <div className="flex items-center justify-between">
              <h2 className="text-lg font-extrabold text-[#1B5E20]">{p.crop_type}</h2>
              <button
                type="button"
                disabled={savingCrop === p.crop_type}
                onClick={() => handleSave(p)}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-[#1B5E20] hover:bg-[#2E7D32] text-white font-bold text-xs shadow-sm disabled:opacity-50"
              >
                <Save className="w-3.5 h-3.5" />
                {savingCrop === p.crop_type ? 'Saving...' : 'Save Policy'}
              </button>
            </div>

            <div className="grid grid-cols-2 gap-3 text-xs">
              <div>
                <label className="block font-bold text-gray-600 mb-1">Rate / Acre (INR)</label>
                <input
                  type="number"
                  value={p.rate_per_acre}
                  onChange={(e) => updateLocal(p.crop_type, 'rate_per_acre', e.target.value)}
                  className="w-full px-3 py-2 rounded-xl border border-[#E5E1D8] bg-[#FAF8F3]"
                />
              </div>
              <div>
                <label className="block font-bold text-gray-600 mb-1">Auto-Approve Cap (INR)</label>
                <input
                  type="number"
                  value={p.max_auto_approve_amount}
                  onChange={(e) => updateLocal(p.crop_type, 'max_auto_approve_amount', e.target.value)}
                  className="w-full px-3 py-2 rounded-xl border border-[#E5E1D8] bg-[#FAF8F3]"
                />
              </div>
              <div>
                <label className="block font-bold text-gray-600 mb-1">Max GPS Distance (km)</label>
                <input
                  type="number"
                  value={p.max_gps_distance_km}
                  onChange={(e) => updateLocal(p.crop_type, 'max_gps_distance_km', e.target.value)}
                  className="w-full px-3 py-2 rounded-xl border border-[#E5E1D8] bg-[#FAF8F3]"
                />
              </div>
              <div>
                <label className="block font-bold text-gray-600 mb-1">Max Photo Age (Days)</label>
                <input
                  type="number"
                  value={p.max_claim_days}
                  onChange={(e) => updateLocal(p.crop_type, 'max_claim_days', e.target.value)}
                  className="w-full px-3 py-2 rounded-xl border border-[#E5E1D8] bg-[#FAF8F3]"
                />
              </div>
              <div>
                <label className="block font-bold text-gray-600 mb-1">Min AI Confidence</label>
                <input
                  type="number"
                  step="0.05"
                  min="0.3"
                  max="0.99"
                  value={p.min_confidence_score}
                  onChange={(e) => updateLocal(p.crop_type, 'min_confidence_score', e.target.value)}
                  className="w-full px-3 py-2 rounded-xl border border-[#E5E1D8] bg-[#FAF8F3]"
                />
              </div>
              <div>
                <label className="block font-bold text-gray-600 mb-1">Default AI Engine</label>
                <select
                  value={p.default_ai_provider || 'auto'}
                  onChange={(e) => updateLocal(p.crop_type, 'default_ai_provider', e.target.value)}
                  className="w-full px-3 py-2 rounded-xl border border-[#E5E1D8] bg-[#FAF8F3]"
                >
                  <option value="auto">Auto (Smart Fallback)</option>
                  <option value="opensource">Open-Source</option>
                  <option value="gemini">Google Gemini</option>
                </select>
              </div>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}

