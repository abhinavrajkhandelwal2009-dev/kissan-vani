import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { Eye, FileText, PlusCircle } from 'lucide-react';
import { api } from '../api/client';
import { useAuth } from '../context/AuthContext';
import ClaimReceiptCard from '../components/ClaimReceiptCard';
import AgentTraceTimeline from '../components/AgentTraceTimeline';

export default function ClaimsListPage() {
  const { user } = useAuth();
  const [claims, setClaims] = useState([]);
  const [filter, setFilter] = useState('all');
  const [selectedDetail, setSelectedDetail] = useState(null);
  const [loading, setLoading] = useState(true);

  const loadClaims = async (statusFilter = filter) => {
    setLoading(true);
    try {
      const res = await api.get(`/claims?status=${statusFilter}`);
      setClaims(res.data.claims || []);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadClaims(filter);
  }, [filter]);

  const openClaimDetail = async (id) => {
    const res = await api.get(`/claims/${id}`);
    setSelectedDetail(res.data);
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-xl sm:text-2xl font-extrabold text-[#1F2937]">
            {user?.role === 'farmer' ? 'My Crop Relief Claims' : 'All Submitted Claims'}
          </h1>
          <p className="text-xs sm:text-sm text-gray-600">
            Click any claim to view its QR Receipt Card and step-by-step LangGraph Agent Trace.
          </p>
        </div>
        <Link
          to="/submit"
          className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-[#1B5E20] hover:bg-[#2E7D32] text-white font-bold text-sm shadow transition"
        >
          <PlusCircle className="w-4 h-4" />
          New Voice / Photo Claim
        </Link>
      </div>

      <div className="flex flex-wrap gap-2">
        {['all', 'approved', 'escalated', 'pending', 'reinspection_requested', 'rejected'].map((st) => (
          <button
            key={st}
            type="button"
            onClick={() => setFilter(st)}
            className={`px-3.5 py-1.5 rounded-full text-xs font-bold border capitalize transition ${
              filter === st
                ? 'bg-[#1B5E20] text-white border-[#1B5E20]'
                : 'bg-white text-gray-700 border-[#E5E1D8] hover:border-[#1B5E20]'
            }`}
          >
            {st.replace('_', ' ')}
          </button>
        ))}
      </div>

      {loading ? (
        <div className="bg-white border border-[#E5E1D8] rounded-2xl p-8 text-center text-sm text-gray-500">
          Loading claims...
        </div>
      ) : claims.length === 0 ? (
        <div className="bg-white border border-[#E5E1D8] rounded-2xl p-8 text-center space-y-3">
          <FileText className="w-10 h-10 text-gray-400 mx-auto" />
          <div className="font-bold text-gray-700">No claims match this filter.</div>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
          {claims.map((c) => (
            <div
              key={c.id}
              onClick={() => openClaimDetail(c.id)}
              className="cursor-pointer bg-white border border-[#E5E1D8] hover:border-[#1B5E20] rounded-2xl p-4 shadow-sm transition space-y-3"
            >
              <div className="flex items-center justify-between gap-2">
                <span className="font-mono font-extrabold text-sm text-[#1B5E20]">{c.tracking_id}</span>
                <span
                  className={`text-[11px] font-bold px-2.5 py-0.5 rounded-full uppercase border ${
                    c.status === 'approved'
                      ? 'bg-[#E8F5E9] text-[#15803D] border-emerald-200'
                      : c.status === 'escalated'
                      ? 'bg-red-50 text-[#B91C1C] border-red-200'
                      : 'bg-[#FEF3C7] text-[#B45309] border-amber-200'
                  }`}
                >
                  {c.status.replace('_', ' ')}
                </span>
              </div>

              <div>
                <div className="font-bold text-[#1F2937]">
                  {c.crop_type} · {c.damage_cause}
                </div>
                <div className="text-xs text-gray-600 mt-0.5">
                  {c.farmer_id_or_name} · {c.village_or_district}
                </div>
              </div>

              <div className="flex items-center justify-between pt-2 border-t border-[#E5E1D8] text-xs">
                <span className="font-extrabold text-[#1B5E20] text-sm">
                  ₹{Number(c.calculated_payout_inr || 0).toLocaleString('en-IN')}
                </span>
                <span className="inline-flex items-center gap-1 text-[#1B5E20] font-bold">
                  <Eye className="w-3.5 h-3.5" />
                  View Receipt & Trace
                </span>
              </div>
            </div>
          ))}
        </div>
      )}

      {selectedDetail && (
        <div className="space-y-5 pt-3 border-t-2 border-[#E5E1D8]">
          <div className="flex items-center justify-between">
            <h2 className="text-lg font-extrabold text-[#1F2937]">
              Selected Claim Details: {selectedDetail.claim.tracking_id}
            </h2>
            <button
              type="button"
              onClick={() => setSelectedDetail(null)}
              className="text-xs font-bold text-gray-600 hover:text-black underline"
            >
              Close Details
            </button>
          </div>
          <ClaimReceiptCard claim={selectedDetail.claim} />
          <AgentTraceTimeline traces={selectedDetail.traces} claim={selectedDetail.claim} />
        </div>
      )}
    </div>
  );
}

