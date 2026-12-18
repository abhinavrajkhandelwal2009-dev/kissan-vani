import React, { useEffect, useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  ClipboardCheck,
  MapPin,
  RotateCcw,
  XCircle,
} from 'lucide-react';
import { api, mediaUrl } from '../api/client';
import AgentTraceTimeline from '../components/AgentTraceTimeline';

export default function ApprovalsQueuePage() {
  const [queue, setQueue] = useState([]);
  const [selected, setSelected] = useState(null);
  const [detail, setDetail] = useState(null);
  const [comment, setComment] = useState('');
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState('');
  const [err, setErr] = useState('');

  const loadQueue = async () => {
    const res = await api.get('/claims?status=all');
    const all = res.data.claims || [];
    const prioritized = all.filter((c) => ['escalated', 'pending', 'reinspection_requested'].includes(c.status));
    setQueue(prioritized);
    if (prioritized.length > 0 && !selected) {
      selectClaim(prioritized[0].id);
    }
  };

  const selectClaim = async (id) => {
    setSelected(id);
    setMsg('');
    setErr('');
    const res = await api.get(`/claims/${id}`);
    setDetail(res.data);
  };

  useEffect(() => {
    loadQueue();
  }, []);

  const handleReview = async (decision) => {
    if (!detail?.claim) return;
    if (comment.trim().length < 3) {
      setErr('Please enter an officer comment (at least 3 characters) before submitting.');
      return;
    }
    setBusy(true);
    setErr('');
    setMsg('');
    try {
      const res = await api.post(`/claims/${detail.claim.id}/review`, {
        decision,
        officer_comment: comment.trim(),
      });
      setDetail((prev) => ({ ...prev, claim: res.data.claim, traces: res.data.traces }));
      setComment('');
      setMsg(`Claim ${res.data.claim.tracking_id} updated to ${decision.replace('_', ' ').toUpperCase()}.`);
      await loadQueue();
    } catch (e) {
      setErr(e.response?.data?.error || 'Failed to submit officer decision.');
    } finally {
      setBusy(false);
    }
  };

  const claim = detail?.claim;

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-xl sm:text-2xl font-extrabold text-[#1F2937]">
            Agricultural Officer Approval Queue
          </h1>
          <p className="text-xs sm:text-sm text-gray-600">
            Human-in-the-loop review for escalated, high-payout, low-confidence, or GPS-flagged claims.
          </p>
        </div>
        <span className="px-3.5 py-1.5 rounded-full bg-red-50 border border-red-200 text-[#B91C1C] font-bold text-xs">
          {queue.length} Claims Awaiting Review
        </span>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-[340px_1fr] gap-5 items-start">
        {/* Left Queue List */}
        <div className="bg-white border border-[#E5E1D8] rounded-2xl p-3 space-y-2.5 shadow-sm">
          {queue.length === 0 ? (
            <div className="p-6 text-center text-sm text-gray-500">
              <ClipboardCheck className="w-8 h-8 text-[#1B5E20] mx-auto mb-2" />
              All escalated claims have been reviewed!
            </div>
          ) : (
            queue.map((item) => (
              <button
                key={item.id}
                type="button"
                onClick={() => selectClaim(item.id)}
                className={`w-full text-left p-3.5 rounded-xl border transition ${
                  selected === item.id
                    ? 'bg-[#E8F5E9] border-[#1B5E20]'
                    : 'bg-[#FAF8F3] border-[#E5E1D8] hover:border-[#1B5E20]'
                }`}
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="font-mono font-extrabold text-xs text-[#1B5E20]">{item.tracking_id}</span>
                  <span className="text-[10px] font-bold uppercase px-2 py-0.5 rounded-full bg-red-100 text-[#B91C1C]">
                    {item.status.replace('_', ' ')}
                  </span>
                </div>
                <div className="font-bold text-sm text-[#1F2937] mt-1">
                  {item.farmer_id_or_name}
                </div>
                <div className="text-xs text-gray-600">
                  {item.crop_type} · {item.affected_area_acres} ac · ₹{Number(item.calculated_payout_inr || 0).toLocaleString('en-IN')}
                </div>
                {item.escalation_reason && (
                  <div className="text-[11px] text-[#B91C1C] mt-1 line-clamp-2">
                    {item.escalation_reason}
                  </div>
                )}
              </button>
            ))
          )}
        </div>

        {/* Right Side-by-Side Inspection Panel */}
        {claim ? (
          <div className="space-y-5">
            <div className="bg-white border border-[#E5E1D8] rounded-2xl p-5 shadow-sm space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-3 pb-3 border-b border-[#E5E1D8]">
                <div>
                  <div className="font-mono text-sm font-extrabold text-[#1B5E20]">{claim.tracking_id}</div>
                  <h2 className="text-lg font-extrabold text-[#1F2937]">
                    {claim.farmer_id_or_name} — {claim.village_or_district}
                  </h2>
                </div>
                <div className="text-right">
                  <div className="text-[11px] uppercase font-bold text-gray-500">Calculated Payout</div>
                  <div className="text-2xl font-extrabold text-[#1B5E20]">
                    ₹{Number(claim.calculated_payout_inr || 0).toLocaleString('en-IN')}
                  </div>
                </div>
              </div>

              {claim.escalation_reason && (
                <div className="bg-red-50 border border-red-200 rounded-xl p-3.5 flex items-start gap-2.5 text-sm text-[#B91C1C]">
                  <AlertTriangle className="w-5 h-5 shrink-0 mt-0.5" />
                  <div>
                    <strong>Escalation Trigger:</strong> {claim.escalation_reason}
                  </div>
                </div>
              )}

              <div className="grid grid-cols-1 md:grid-cols-2 gap-4 text-sm">
                <div className="bg-[#FAF8F3] border border-[#E5E1D8] rounded-xl p-3.5 space-y-2">
                  <div className="text-xs font-bold uppercase text-gray-500">
                    Original Farmer Transcript ({claim.original_language})
                  </div>
                  <p className="text-[#1F2937] font-medium">
                    {claim.original_transcript || 'No transcript'}
                  </p>
                  <div className="text-xs font-bold uppercase text-gray-500 pt-2">English Summary</div>
                  <p className="text-gray-700">{claim.summary_english}</p>
                  {claim.submitted_by_helper && (
                    <div className="text-xs font-semibold text-[#D97706] pt-1">
                      Submitted via Helper: {claim.helper_name || 'Gram Sathi'}
                    </div>
                  )}
                </div>

                <div className="bg-[#FAF8F3] border border-[#E5E1D8] rounded-xl p-3.5 space-y-2.5">
                  <div className="text-xs font-bold uppercase text-gray-500 flex items-center gap-1.5">
                    <MapPin className="w-3.5 h-3.5 text-[#1B5E20]" />
                    Photo, GPS & Land Registry Match
                  </div>
                  {claim.photo_path ? (
                    <img
                      src={mediaUrl(claim.photo_path)}
                      alt="Submitted crop damage"
                      className="w-full h-40 object-cover rounded-xl border border-[#E5E1D8]"
                    />
                  ) : (
                    <div className="h-24 rounded-xl border border-dashed border-[#E5E1D8] flex items-center justify-center text-xs text-gray-500">
                      No photo uploaded for this claim
                    </div>
                  )}
                  <div className="text-xs text-gray-700 space-y-1">
                    <div>
                      <strong>GPS:</strong>{' '}
                      {claim.photo_gps_lat != null
                        ? `${claim.photo_gps_lat}, ${claim.photo_gps_lng} (${claim.location_verified ? 'Verified <= 25km' : 'Flagged'})`
                        : 'Missing'}
                    </div>
                    <div>
                      <strong>Land Record:</strong>{' '}
                      {detail.land_record
                        ? `${detail.land_record.khasra_no} (${detail.land_record.registered_acres} ac ${detail.land_record.registered_crop})`
                        : 'No exact match'}
                    </div>
                  </div>
                </div>
              </div>

              {/* Officer Decision Form */}
              <div className="pt-2 border-t border-[#E5E1D8] space-y-3">
                <label className="block text-xs font-bold uppercase text-gray-700">
                  Officer Review Comment (Mandatory)
                </label>
                <textarea
                  rows={2}
                  value={comment}
                  onChange={(e) => setComment(e.target.value)}
                  placeholder="Enter field verification notes, reason for approval/re-inspection/rejection..."
                  className="w-full px-3.5 py-2.5 rounded-xl border border-[#E5E1D8] bg-[#FAF8F3] text-sm"
                />

                {err && <div className="text-xs font-bold text-[#B91C1C]">{err}</div>}
                {msg && <div className="text-xs font-bold text-[#15803D]">{msg}</div>}

                <div className="flex flex-wrap gap-2.5">
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => handleReview('approved')}
                    className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-[#15803D] hover:bg-[#1B5E20] text-white font-bold text-sm shadow-sm disabled:opacity-50"
                  >
                    <CheckCircle2 className="w-4 h-4" />
                    Approve Relief
                  </button>
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => handleReview('reinspection_requested')}
                    className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-[#D97706] hover:bg-[#B45309] text-white font-bold text-sm shadow-sm disabled:opacity-50"
                  >
                    <RotateCcw className="w-4 h-4" />
                    Request Re-inspection
                  </button>
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => handleReview('rejected')}
                    className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-[#B91C1C] hover:bg-red-800 text-white font-bold text-sm shadow-sm disabled:opacity-50"
                  >
                    <XCircle className="w-4 h-4" />
                    Reject Claim
                  </button>
                </div>
              </div>
            </div>

            <AgentTraceTimeline traces={detail.traces} claim={claim} />
          </div>
        ) : (
          <div className="bg-white border border-[#E5E1D8] rounded-2xl p-8 text-center text-sm text-gray-500">
            Select a claim from the left queue to inspect its evidence and agent trace.
          </div>
        )}
      </div>
    </div>
  );
}

