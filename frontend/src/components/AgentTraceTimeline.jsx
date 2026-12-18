import React, { useState } from 'react';
import {
  Brain,
  CheckCircle2,
  ClipboardList,
  Eye,
  Volume2,
  VolumeX,
  Wrench,
  AlertTriangle,
} from 'lucide-react';
import { speakText, stopSpeaking } from '../utils/tts';

const PHASE_STYLES = {
  PLAN: {
    badge: 'bg-emerald-100 text-[#1B5E20] border-emerald-300',
    icon: ClipboardList,
    label: 'PLAN',
  },
  TOOL_CALL: {
    badge: 'bg-amber-100 text-[#B45309] border-amber-300',
    icon: Wrench,
    label: 'TOOL CALL',
  },
  OBSERVATION: {
    badge: 'bg-stone-100 text-stone-800 border-stone-300',
    icon: Eye,
    label: 'OBSERVATION',
  },
  DECISION: {
    badge: 'bg-[#1B5E20] text-white border-[#1B5E20]',
    icon: CheckCircle2,
    label: 'DECISION',
  },
  FALLBACK: {
    badge: 'bg-red-100 text-[#B91C1C] border-red-300',
    icon: AlertTriangle,
    label: 'FALLBACK',
  },
};

export default function AgentTraceTimeline({ traces = [], claim }) {
  const [speaking, setSpeaking] = useState(false);

  if (!traces.length) return null;

  const lastDecision = [...traces].reverse().find((t) => t.phase === 'DECISION');

  const handleListenDecision = () => {
    if (speaking) {
      stopSpeaking();
      setSpeaking(false);
      return;
    }
    const statusText = claim?.status === 'approved'
      ? `Claim ${claim.tracking_id} is approved for ${claim.calculated_payout_inr} rupees.`
      : `Claim ${claim?.tracking_id || ''} is escalated to an Agricultural Officer for human review. Reason: ${claim?.escalation_reason || lastDecision?.title || 'Policy threshold check'}.`;
    const localNote = claim?.summary_local_language ? ` ${claim.summary_local_language}` : '';
    speakText(`${statusText}${localNote}`, claim?.original_language || 'en-IN', {
      onStart: () => setSpeaking(true),
      onEnd: () => setSpeaking(false),
    });
  };

  return (
    <div className="bg-white border border-[#E5E1D8] rounded-2xl p-4 sm:p-6 shadow-sm">
      <div className="flex flex-wrap items-center justify-between gap-3 pb-4 border-b border-[#E5E1D8]">
        <div className="flex items-center gap-2.5">
          <div className="w-9 h-9 rounded-xl bg-[#E8F5E9] text-[#1B5E20] flex items-center justify-center">
            <Brain className="w-5 h-5" />
          </div>
          <div>
            <h3 className="font-bold text-base sm:text-lg text-[#1F2937]">
              LangGraph Agent Execution Trace
            </h3>
            <p className="text-xs text-gray-500">
              Step-by-step Plan, 5 Real Verification Tool Calls, Observations & Decision
            </p>
          </div>
        </div>

        <button
          type="button"
          onClick={handleListenDecision}
          className="inline-flex items-center gap-2 px-3.5 py-2 rounded-xl bg-[#FEF3C7] text-[#92400E] border border-[#F59E0B]/40 font-semibold text-xs sm:text-sm hover:bg-amber-200 transition"
        >
          {speaking ? <VolumeX className="w-4 h-4" /> : <Volume2 className="w-4 h-4" />}
          {speaking ? 'Stop Audio' : 'Listen to Decision'}
        </button>
      </div>

      <div className="mt-5 space-y-4">
        {traces.map((step, idx) => {
          const style = PHASE_STYLES[step.phase] || PHASE_STYLES.OBSERVATION;
          const Icon = style.icon;
          const isLast = idx === traces.length - 1;

          return (
            <div key={step.id || `${step.step_order}-${idx}`} className="relative pl-8">
              {!isLast && (
                <div className="absolute left-3.5 top-7 bottom-[-18px] w-0.5 bg-[#E5E1D8]" />
              )}
              <div className="absolute left-0 top-1 w-7 h-7 rounded-full bg-[#FAF8F3] border border-[#E5E1D8] flex items-center justify-center">
                <Icon className="w-3.5 h-3.5 text-[#1B5E20]" />
              </div>

              <div className="bg-[#FAF8F3] border border-[#E5E1D8] rounded-xl p-3 sm:p-3.5">
                <div className="flex flex-wrap items-center gap-2 mb-1.5">
                  <span className={`text-[11px] font-bold px-2 py-0.5 rounded-md border ${style.badge}`}>
                    {style.label}
                  </span>
                  {step.tool_name && (
                    <code className="text-xs font-mono bg-white px-2 py-0.5 rounded border border-[#E5E1D8] text-[#1B5E20]">
                      {step.tool_name}
                    </code>
                  )}
                  {step.ai_engine && (
                    <span className="ml-auto text-[11px] font-medium px-2 py-0.5 rounded-full bg-white border border-[#E5E1D8] text-gray-600">
                      Engine: {step.ai_engine}
                    </span>
                  )}
                </div>

                <div className="font-semibold text-sm text-[#1F2937]">{step.title}</div>

                {step.detail && typeof step.detail === 'object' && Object.keys(step.detail).length > 0 && (
                  <pre className="mt-2 text-[11px] sm:text-xs font-mono bg-white border border-[#E5E1D8] rounded-lg p-2.5 overflow-x-auto text-gray-700 leading-relaxed">
                    {JSON.stringify(step.detail, null, 2)}
                  </pre>
                )}
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}

