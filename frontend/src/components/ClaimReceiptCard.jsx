import React, { useState } from 'react';
import { QRCodeSVG } from 'qrcode.react';
import {
  CheckCircle2,
  AlertTriangle,
  Clock,
  Printer,
  Share2,
  Volume2,
  VolumeX,
  PhoneCall,
  ShieldCheck,
  MapPin,
  CloudRain,
  Copy,
  FileCheck,
} from 'lucide-react';
import { speakText, stopSpeaking } from '../utils/tts';

const STATUS_BADGE = {
  approved: {
    label: 'APPROVED FOR RELIEF',
    cls: 'bg-[#E8F5E9] text-[#15803D] border-[#15803D]/30',
    icon: CheckCircle2,
  },
  escalated: {
    label: 'ESCALATED TO OFFICER',
    cls: 'bg-red-50 text-[#B91C1C] border-[#B91C1C]/30',
    icon: AlertTriangle,
  },
  pending: {
    label: 'PENDING REVIEW',
    cls: 'bg-[#FEF3C7] text-[#B45309] border-[#B45309]/30',
    icon: Clock,
  },
  reinspection_requested: {
    label: 'RE-INSPECTION REQUESTED',
    cls: 'bg-amber-50 text-[#B45309] border-amber-300',
    icon: AlertTriangle,
  },
  rejected: {
    label: 'CLOSED / REJECTED',
    cls: 'bg-stone-100 text-stone-700 border-stone-300',
    icon: AlertTriangle,
  },
};

function badgePill(label, value, icon) {
  const Icon = icon;
  const good = ['verified', 'clear', 'high', 'not_applicable'].includes(value);
  return (
    <div
      key={label}
      className={`flex items-center gap-1.5 px-2.5 py-1.5 rounded-xl border text-xs font-semibold ${
        good
          ? 'bg-[#E8F5E9] text-[#15803D] border-[#15803D]/25'
          : 'bg-[#FEF3C7] text-[#B45309] border-[#D97706]/30'
      }`}
    >
      <Icon className="w-3.5 h-3.5 shrink-0" />
      <span>{label}:</span>
      <span className="uppercase">{String(value || 'checked').replace('_', ' ')}</span>
    </div>
  );
}

export default function ClaimReceiptCard({ claim }) {
  const [speaking, setSpeaking] = useState(false);
  const [copied, setCopied] = useState(false);

  if (!claim) return null;

  const trackUrl = `${window.location.origin}/track/${claim.tracking_id}`;
  const statusInfo = STATUS_BADGE[claim.status] || STATUS_BADGE.pending;
  const StatusIcon = statusInfo.icon;
  const verif = claim.verification_summary || {};

  const handleListen = () => {
    if (speaking) {
      stopSpeaking();
      setSpeaking(false);
      return;
    }
    const text = `Kissan Vani Claim Receipt. Tracking ID ${claim.tracking_id}. Farmer ${claim.farmer_id_or_name}. Crop ${claim.crop_type}, ${claim.affected_area_acres} acres affected by ${claim.damage_cause}. Calculated relief ${claim.calculated_payout_inr} rupees. Current status: ${statusInfo.label}. ${claim.summary_local_language || claim.summary_english || ''}`;
    speakText(text, claim.original_language || 'en-IN', {
      onStart: () => setSpeaking(true),
      onEnd: () => setSpeaking(false),
    });
  };

  const handleShare = async () => {
    const shareText = `🌾 Kissan Vani Claim Receipt\nTracking ID: ${claim.tracking_id}\nCrop: ${claim.crop_type} (${claim.affected_area_acres} acres)\nCause: ${claim.damage_cause}\nEstimated Relief: ₹${Number(claim.calculated_payout_inr || 0).toLocaleString('en-IN')}\nStatus: ${statusInfo.label}\nTrack live: ${trackUrl}`;
    if (navigator.share) {
      try {
        await navigator.share({ title: `Kissan Vani Receipt ${claim.tracking_id}`, text: shareText, url: trackUrl });
        return;
      } catch {
        // fallback to clipboard
      }
    }
    await navigator.clipboard.writeText(shareText);
    setCopied(true);
    setTimeout(() => setCopied(false), 2500);
  };

  return (
    <div className="bg-white border-2 border-[#1B5E20]/25 rounded-2xl shadow-md overflow-hidden">
      <div className="bg-gradient-to-r from-[#1B5E20] to-[#2E7D32] text-white px-5 py-4 flex flex-wrap items-center justify-between gap-3">
        <div>
          <div className="text-xs uppercase tracking-wider text-emerald-100 font-semibold">
            Kissan Vani Official Claim Receipt
          </div>
          <div className="text-xl sm:text-2xl font-extrabold tracking-tight mt-0.5">
            {claim.tracking_id}
          </div>
        </div>
        <div className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full border bg-white font-bold text-xs ${statusInfo.cls}`}>
          <StatusIcon className="w-4 h-4" />
          {statusInfo.label}
        </div>
      </div>

      <div className="p-5 grid grid-cols-1 md:grid-cols-[1fr_auto] gap-5 items-center">
        <div className="space-y-4">
          <div className="grid grid-cols-2 sm:grid-cols-3 gap-3 text-sm">
            <div className="bg-[#FAF8F3] border border-[#E5E1D8] rounded-xl p-3">
              <div className="text-[11px] uppercase text-gray-500 font-semibold">Farmer</div>
              <div className="font-bold text-[#1F2937] mt-0.5 truncate">{claim.farmer_id_or_name}</div>
            </div>
            <div className="bg-[#FAF8F3] border border-[#E5E1D8] rounded-xl p-3">
              <div className="text-[11px] uppercase text-gray-500 font-semibold">Crop & Area</div>
              <div className="font-bold text-[#1F2937] mt-0.5">
                {claim.crop_type} · {claim.affected_area_acres} ac
              </div>
            </div>
            <div className="bg-[#FAF8F3] border border-[#E5E1D8] rounded-xl p-3">
              <div className="text-[11px] uppercase text-gray-500 font-semibold">Damage Cause</div>
              <div className="font-bold text-[#1F2937] mt-0.5">{claim.damage_cause}</div>
            </div>
            <div className="bg-[#FAF8F3] border border-[#E5E1D8] rounded-xl p-3">
              <div className="text-[11px] uppercase text-gray-500 font-semibold">Location</div>
              <div className="font-bold text-[#1F2937] mt-0.5 truncate">{claim.village_or_district}</div>
            </div>
            <div className="bg-[#E8F5E9] border border-[#1B5E20]/25 rounded-xl p-3 col-span-2 sm:col-span-2">
              <div className="text-[11px] uppercase text-[#1B5E20] font-semibold">Calculated Relief Payout</div>
              <div className="text-xl font-extrabold text-[#1B5E20] mt-0.5">
                ₹{Number(claim.calculated_payout_inr || 0).toLocaleString('en-IN')}
              </div>
            </div>
          </div>

          <div className="flex flex-wrap gap-2">
            {badgePill('Land', verif.land, ShieldCheck)}
            {badgePill('Duplicate', verif.duplicate, Copy)}
            {badgePill('Weather', verif.weather, CloudRain)}
            {badgePill('GPS', verif.gps, MapPin)}
            {badgePill('AI Confidence', verif.confidence, FileCheck)}
          </div>

          {claim.escalation_reason && (
            <div className="bg-red-50 border border-red-200 rounded-xl p-3 text-xs sm:text-sm text-[#B91C1C]">
              <strong>Officer Review Note:</strong> {claim.escalation_reason}
            </div>
          )}

          <div className="no-print flex flex-wrap gap-2.5 pt-1">
            <button
              type="button"
              onClick={handleListen}
              className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-[#D97706] text-white font-semibold text-xs sm:text-sm hover:bg-[#B45309] transition shadow-sm"
            >
              {speaking ? <VolumeX className="w-4 h-4" /> : <Volume2 className="w-4 h-4" />}
              {speaking ? 'Stop' : 'Listen to Status'}
            </button>
            <button
              type="button"
              onClick={() => window.print()}
              className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-[#FAF8F3] border border-[#E5E1D8] text-[#1F2937] font-semibold text-xs sm:text-sm hover:bg-stone-100 transition"
            >
              <Printer className="w-4 h-4 text-[#1B5E20]" />
              Print / Save PDF
            </button>
            <button
              type="button"
              onClick={handleShare}
              className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-[#1B5E20] text-white font-semibold text-xs sm:text-sm hover:bg-[#2E7D32] transition shadow-sm"
            >
              <Share2 className="w-4 h-4" />
              {copied ? 'Copied for WhatsApp!' : 'Share Summary'}
            </button>
          </div>
        </div>

        <div className="flex flex-col items-center justify-center bg-[#FAF8F3] border border-[#E5E1D8] rounded-2xl p-4 mx-auto">
          <QRCodeSVG value={trackUrl} size={132} bgColor="#FAF8F3" fgColor="#1B5E20" level="M" />
          <div className="text-[11px] font-bold text-[#1B5E20] mt-2 text-center">
            Scan to Track Live
          </div>
          <div className="text-[10px] text-gray-500 font-mono mt-0.5">/track/{claim.tracking_id}</div>
        </div>
      </div>

      <div className="bg-[#FEF3C7]/70 border-t border-[#E5E1D8] px-5 py-2.5 flex flex-wrap items-center justify-between gap-2 text-xs text-[#92400E]">
        <span className="inline-flex items-center gap-1.5 font-semibold">
          <PhoneCall className="w-3.5 h-3.5" />
          Farmer Helpline: Kisan Call Centre <a href="tel:18001801551" className="underline font-bold">1800-180-1551</a> · Crop Insurance <a href="tel:14447" className="underline font-bold">14447</a>
        </span>
        {claim.ai_provider_used && (
          <span className="text-[11px] font-medium text-stone-600">
            Processed by: <strong className="uppercase">{claim.ai_provider_used}</strong>
          </span>
        )}
      </div>
    </div>
  );
}

