import React, { useState } from 'react';
import { PhoneCall, Volume2, VolumeX, X, ShieldCheck } from 'lucide-react';
import { HELPLINE_NUMBERS } from '../constants/languages';
import { speakText, stopSpeaking } from '../utils/tts';

export default function HelplineModal({ open, onClose }) {
  const [speaking, setSpeaking] = useState(false);

  if (!open) return null;

  const handleListen = () => {
    if (speaking) {
      stopSpeaking();
      setSpeaking(false);
      return;
    }
    const script =
      'Official Farmer Helpline Numbers. For Kisan Call Centre in 22 Indian languages, call toll free 1800 180 1551. For Crop Insurance PMFBY, call 14447. For PM Kisan support, call 155261. For Odisha Krushi Samruddhi, call 155333. For emergency disaster help, call 112.';
    speakText(script, 'en-IN', {
      onStart: () => setSpeaking(true),
      onEnd: () => setSpeaking(false),
    });
  };

  return (
    <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/50 p-0 sm:p-4">
      <div className="w-full max-w-lg rounded-t-3xl sm:rounded-2xl bg-[#FAF8F3] border border-[#E5E1D8] shadow-2xl overflow-hidden max-h-[90vh] flex flex-col">
        <div className="bg-[#1B5E20] text-white px-5 py-4 flex items-center justify-between">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-full bg-white/15 flex items-center justify-center">
              <PhoneCall className="w-5 h-5 text-[#FCD34D]" />
            </div>
            <div>
              <h2 className="text-lg font-bold leading-tight">Official Farmer Helplines</h2>
              <p className="text-xs text-emerald-100">Toll-Free & Government Support (22 Languages)</p>
            </div>
          </div>
          <button
            onClick={() => {
              stopSpeaking();
              onClose();
            }}
            className="p-2 rounded-full hover:bg-white/15 transition"
            aria-label="Close helpline modal"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="p-4 sm:p-5 space-y-3 overflow-y-auto">
          <div className="flex items-center justify-between gap-2 bg-[#FEF3C7] border border-[#F59E0B]/40 rounded-xl px-4 py-3">
            <div className="text-xs sm:text-sm text-[#92400E] font-medium">
              Need audio help? Tap to hear all helpline numbers read aloud.
            </div>
            <button
              onClick={handleListen}
              className="shrink-0 inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-[#D97706] text-white font-semibold text-xs sm:text-sm shadow hover:bg-[#B45309] transition"
            >
              {speaking ? <VolumeX className="w-4 h-4" /> : <Volume2 className="w-4 h-4" />}
              {speaking ? 'Stop' : 'Listen'}
            </button>
          </div>

          {HELPLINE_NUMBERS.map((item) => (
            <div
              key={item.tel}
              className="bg-white border border-[#E5E1D8] rounded-2xl p-4 flex items-center justify-between gap-3 shadow-sm"
            >
              <div className="min-w-0">
                <div className="font-bold text-sm sm:text-base text-[#1F2937]">{item.name}</div>
                <p className="text-xs text-gray-600 mt-0.5">{item.desc}</p>
              </div>
              <a
                href={`tel:${item.tel}`}
                className="shrink-0 inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-[#1B5E20] text-white font-bold text-sm hover:bg-[#2E7D32] transition shadow-sm"
              >
                <PhoneCall className="w-4 h-4 text-[#FCD34D]" />
                {item.number}
              </a>
            </div>
          ))}

          <div className="flex items-center gap-2 text-xs text-gray-600 pt-1">
            <ShieldCheck className="w-4 h-4 text-[#1B5E20] shrink-0" />
            <span>Keep your Tracking ID (e.g., KV-2026-XXXX) ready when calling an officer.</span>
          </div>
        </div>
      </div>
    </div>
  );
}

