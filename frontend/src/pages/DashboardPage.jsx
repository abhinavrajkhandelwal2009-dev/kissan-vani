import React, { useEffect, useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  Clock,
  Cpu,
  IndianRupee,
  Shield,
} from 'lucide-react';
import { api } from '../api/client';

export default function DashboardPage() {
  const [stats, setStats] = useState(null);
  const [logs, setLogs] = useState([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    Promise.all([api.get('/dashboard/stats'), api.get('/dashboard/audit-logs')])
      .then(([sRes, lRes]) => {
        setStats(sRes.data);
        setLogs(lRes.data.logs || []);
      })
      .finally(() => setLoading(false));
  }, []);

  if (loading) {
    return (
      <div className="bg-white border border-[#E5E1D8] rounded-2xl p-8 text-center text-sm text-gray-500">
        Loading operations dashboard...
      </div>
    );
  }

  const s = stats?.summary || {};

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-xl sm:text-2xl font-extrabold text-[#1F2937]">
          Operations & Workflow Dashboard
        </h1>
        <p className="text-xs sm:text-sm text-gray-600">
          Real-time overview of Processed (Approved), Pending, and Escalated crop relief claims.
        </p>
      </div>

      {/* KPI Cards */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="bg-white border border-[#E5E1D8] rounded-2xl p-4 shadow-sm">
          <div className="flex items-center justify-between text-xs font-bold text-[#15803D] uppercase">
            Processed / Approved
            <CheckCircle2 className="w-4 h-4" />
          </div>
          <div className="text-3xl font-extrabold text-[#15803D] mt-2">{s.processed || 0}</div>
          <div className="text-xs text-gray-500 mt-1">
            ₹{Number(s.total_approved_payout_inr || 0).toLocaleString('en-IN')} sanctioned
          </div>
        </div>

        <div className="bg-white border border-[#E5E1D8] rounded-2xl p-4 shadow-sm">
          <div className="flex items-center justify-between text-xs font-bold text-[#B91C1C] uppercase">
            Escalated to Officer
            <AlertTriangle className="w-4 h-4" />
          </div>
          <div className="text-3xl font-extrabold text-[#B91C1C] mt-2">{s.escalated || 0}</div>
          <div className="text-xs text-gray-500 mt-1">
            ₹{Number(s.total_escalated_payout_inr || 0).toLocaleString('en-IN')} awaiting review
          </div>
        </div>

        <div className="bg-white border border-[#E5E1D8] rounded-2xl p-4 shadow-sm">
          <div className="flex items-center justify-between text-xs font-bold text-[#B45309] uppercase">
            Pending / Re-inspect
            <Clock className="w-4 h-4" />
          </div>
          <div className="text-3xl font-extrabold text-[#B45309] mt-2">
            {(s.pending || 0) + (s.reinspection_requested || 0)}
          </div>
          <div className="text-xs text-gray-500 mt-1">In progress workflow items</div>
        </div>

        <div className="bg-white border border-[#E5E1D8] rounded-2xl p-4 shadow-sm">
          <div className="flex items-center justify-between text-xs font-bold text-[#1B5E20] uppercase">
            Total Claims
            <IndianRupee className="w-4 h-4" />
          </div>
          <div className="text-3xl font-extrabold text-[#1F2937] mt-2">{s.total || 0}</div>
          <div className="text-xs text-gray-500 mt-1">Multimodal + LangGraph verified</div>
        </div>
      </div>

      {/* Breakdowns */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        {[
          { title: 'By Crop Type', data: stats?.by_crop || {} },
          { title: 'By Input Modality', data: stats?.by_modality || {} },
          { title: 'By AI Engine', data: stats?.by_provider || {} },
        ].map((box) => (
          <div key={box.title} className="bg-white border border-[#E5E1D8] rounded-2xl p-4 shadow-sm space-y-3">
            <div className="font-bold text-sm text-[#1F2937] flex items-center gap-2">
              <Cpu className="w-4 h-4 text-[#1B5E20]" />
              {box.title}
            </div>
            <div className="space-y-2">
              {Object.entries(box.data).map(([k, count]) => (
                <div key={k} className="flex items-center justify-between text-xs">
                  <span className="font-semibold capitalize text-gray-700">{k}</span>
                  <span className="px-2.5 py-0.5 rounded-full bg-[#E8F5E9] text-[#1B5E20] font-bold">
                    {count}
                  </span>
                </div>
              ))}
            </div>
          </div>
        ))}
      </div>

      {/* Audit Logs */}
      <div className="bg-white border border-[#E5E1D8] rounded-2xl p-5 shadow-sm space-y-3">
        <div className="flex items-center gap-2 font-bold text-base text-[#1F2937]">
          <Shield className="w-4 h-4 text-[#1B5E20]" />
          Workflow & Officer Audit Trail
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead>
              <tr className="border-b border-[#E5E1D8] text-gray-500 uppercase">
                <th className="py-2 pr-3">Action</th>
                <th className="py-2 pr-3">Target</th>
                <th className="py-2 pr-3">Actor</th>
                <th className="py-2 pr-3">Details</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#E5E1D8]">
              {logs.map((log) => (
                <tr key={log.id}>
                  <td className="py-2.5 pr-3 font-bold text-[#1B5E20]">{log.action}</td>
                  <td className="py-2.5 pr-3 font-mono">{log.target_id}</td>
                  <td className="py-2.5 pr-3">
                    {log.actor_name || 'System'} ({log.actor_role || 'auto'})
                  </td>
                  <td className="py-2.5 pr-3 font-mono text-[11px] text-gray-600">
                    {JSON.stringify(log.details)}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}

