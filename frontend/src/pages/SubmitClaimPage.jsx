import React, { useRef, useState } from 'react';
import exifr from 'exifr';
import {
  AlertTriangle,
  Camera,
  CheckCircle2,
  Cpu,
  FileText,
  Globe,
  HelpCircle,
  Loader2,
  MapPin,
  Mic,
  MicOff,
  PhoneCall,
  Sparkles,
  UserPlus,
  Volume2,
  VolumeX,
} from 'lucide-react';
import { api } from '../api/client';
import { useAuth } from '../context/AuthContext';
import {
  ALL_22_LANGUAGES,
  CROP_CARDS,
  DAMAGE_CARDS,
  QUICK_LANGUAGES,
  SAMPLE_VOICE_PROMPTS,
} from '../constants/languages';
import { speakText, stopSpeaking } from '../utils/tts';
import ClaimReceiptCard from '../components/ClaimReceiptCard';
import AgentTraceTimeline from '../components/AgentTraceTimeline';
import HelplineModal from '../components/HelplineModal';

export default function SubmitClaimPage() {
  const { user } = useAuth();
  const recognitionRef = useRef(null);

  const [aiProvider, setAiProvider] = useState('auto');
  const [language, setLanguage] = useState('auto');
  const [listening, setListening] = useState(false);
  const [transcript, setTranscript] = useState('');
  const [selectedCropHint, setSelectedCropHint] = useState('');
  const [selectedDamageHint, setSelectedDamageHint] = useState('');

  const [helperMode, setHelperMode] = useState(false);
  const [helperName, setHelperName] = useState('');

  const [file, setFile] = useState(null);
  const [filePreview, setFilePreview] = useState('');
  const [gpsMeta, setGpsMeta] = useState({
    lat: null,
    lng: null,
    capturedAt: null,
    source: '',
  });

  const [extracting, setExtracting] = useState(false);
  const [confirming, setConfirming] = useState(false);
  const [error, setError] = useState('');
  const [textFallbackOpen, setTextFallbackOpen] = useState(false);
  const [helplineOpen, setHelplineOpen] = useState(false);
  const [speakingSummary, setSpeakingSummary] = useState(false);

  // "What the Agent Understood" review state
  const [understood, setUnderstood] = useState(null);
  const [metaResult, setMetaResult] = useState(null);

  // Final submitted result
  const [submittedResult, setSubmittedResult] = useState(null);

  const handleToggleSpeech = () => {
    setError('');
    if (listening && recognitionRef.current) {
      recognitionRef.current.stop();
      setListening(false);
      return;
    }

    const SpeechRecognition = window.SpeechRecognition || window.webkitSpeechRecognition;
    if (!SpeechRecognition) {
      setError('Live microphone speech recognition is not supported in this browser. Use the Text Fallback box below or upload an audio clip.');
      setTextFallbackOpen(true);
      return;
    }

    const rec = new SpeechRecognition();
    rec.continuous = true;
    rec.interimResults = true;
    rec.lang = language === 'auto' ? 'en-IN' : language;

    rec.onresult = (event) => {
      let full = '';
      for (let i = 0; i < event.results.length; i++) {
        full += event.results[i][0].transcript + ' ';
      }
      setTranscript(full.trim());
    };

    rec.onerror = (event) => {
      setListening(false);
      if (event.error !== 'aborted') {
        setError(`Voice recognition issue (${event.error}). Switched to Text Fallback so you can type or tap Crop cards.`);
        setTextFallbackOpen(true);
      }
    };

    rec.onend = () => setListening(false);

    recognitionRef.current = rec;
    rec.start();
    setListening(true);
  };

  const handleFileChange = async (e) => {
    const picked = e.target.files?.[0];
    if (!picked) return;
    setFile(picked);
    if (picked.type.startsWith('image/')) {
      setFilePreview(URL.createObjectURL(picked));
      try {
        const exif = await exifr.parse(picked, { gps: true });
        if (exif?.latitude != null && exif?.longitude != null) {
          setGpsMeta({
            lat: Number(exif.latitude.toFixed(6)),
            lng: Number(exif.longitude.toFixed(6)),
            capturedAt: exif.DateTimeOriginal
              ? new Date(exif.DateTimeOriginal).toISOString()
              : new Date(picked.lastModified).toISOString(),
            source: 'Photo EXIF GPS',
          });
        } else {
          setGpsMeta((prev) => ({
            ...prev,
            capturedAt: new Date(picked.lastModified).toISOString(),
            source: prev.lat ? prev.source : 'EXIF GPS missing (tap Use Current GPS)',
          }));
        }
      } catch {
        setGpsMeta((prev) => ({ ...prev, source: 'Could not read EXIF' }));
      }
    } else {
      setFilePreview('');
    }
  };

  const handleUseBrowserGps = () => {
    if (!navigator.geolocation) {
      setError('Geolocation is not supported in this browser.');
      return;
    }
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        setGpsMeta({
          lat: Number(pos.coords.latitude.toFixed(6)),
          lng: Number(pos.coords.longitude.toFixed(6)),
          capturedAt: new Date().toISOString(),
          source: 'Browser GPS',
        });
      },
      (err) => {
        setError(`Could not capture GPS location (${err.message}).`);
      },
      { enableHighAccuracy: true, timeout: 8000 }
    );
  };

  const composeTranscriptWithHints = () => {
    const parts = [];
    if (transcript.trim()) parts.push(transcript.trim());
    if (selectedCropHint) parts.push(`Crop selected: ${selectedCropHint}.`);
    if (selectedDamageHint) parts.push(`Damage cause selected: ${selectedDamageHint}.`);
    return parts.join(' ').trim();
  };

  const handleExtract = async (e) => {
    if (e) e.preventDefault();
    setError('');
    setSubmittedResult(null);

    const combinedText = composeTranscriptWithHints();
    if (!combinedText && !file) {
      setError('Please speak your crop problem, tap Crop/Damage icon cards, or upload a photo/PDF.');
      return;
    }

    setExtracting(true);
    try {
      const formData = new FormData();
      formData.append('transcript', combinedText);
      formData.append('language', language);
      formData.append('ai_provider', aiProvider);
      const inferredModality = file
        ? file.type.startsWith('image/')
          ? 'image'
          : file.type === 'application/pdf'
          ? 'pdf'
          : 'voice'
        : textFallbackOpen
        ? 'text'
        : 'voice';
      formData.append('modality', inferredModality);

      if (gpsMeta.lat != null && gpsMeta.lng != null) {
        formData.append('browser_lat', String(gpsMeta.lat));
        formData.append('browser_lng', String(gpsMeta.lng));
      }
      if (gpsMeta.capturedAt) {
        formData.append('photo_captured_at', gpsMeta.capturedAt);
      }
      if (file) {
        formData.append('file', file);
      }

      const res = await api.post('/claims/extract', formData, {
        headers: { 'Content-Type': 'multipart/form-data' },
      });

      const ext = res.data.extracted;
      if (selectedCropHint) ext.crop_type = selectedCropHint;
      if (selectedDamageHint) ext.damage_cause = selectedDamageHint;

      setUnderstood(ext);
      setMetaResult({
        ai_provider_used: res.data.ai_provider_used,
        ai_model_used: res.data.ai_model_used,
        fallback_triggered: res.data.fallback_triggered,
        provider_errors: res.data.provider_errors || [],
        media: res.data.media || {},
        modality: inferredModality,
      });

      if (res.data.fallback_triggered || ext.confidence_score < 0.6) {
        setTextFallbackOpen(true);
      }
    } catch (err) {
      setError(err.response?.data?.error || 'Could not process input. Please review the Text Fallback Form below.');
      setTextFallbackOpen(true);
      setUnderstood({
        farmer_id_or_name: user?.name || 'Ramesh Chandra Swain',
        village_or_district: user?.village ? `${user.village}, ${user.district || 'Cuttack'}` : 'Niali, Cuttack',
        original_language: language,
        original_transcript: combinedText || 'Manual entry',
        crop_type: selectedCropHint || 'Paddy',
        damage_cause: selectedDamageHint || 'Flood',
        affected_area_acres: 1.0,
        estimated_loss_inr: 6500,
        damage_severity: 'medium',
        incident_date: new Date().toISOString().slice(0, 10),
        bill_or_receipt_amount: 0,
        summary_english: 'Manual fallback claim entry.',
        summary_local_language: '',
        confidence_score: 0.55,
        extraction_warnings: ['AI extraction timed out or failed; entered Text Fallback mode.'],
      });
      setMetaResult({
        ai_provider_used: 'fallback',
        ai_model_used: 'manual-text-fallback',
        fallback_triggered: true,
        media: {},
        modality: 'text',
      });
    } finally {
      setExtracting(false);
    }
  };

  const handleConfirmAndRunAgent = async (e) => {
    e.preventDefault();
    if (!understood) return;
    setConfirming(true);
    setError('');
    try {
      const payload = {
        ...understood,
        input_modality: metaResult?.modality || 'voice',
        submitted_by_helper: helperMode,
        helper_name: helperMode ? helperName || 'Village Helper' : null,
        photo_path: metaResult?.media?.photo_path || null,
        photo_gps_lat: metaResult?.media?.photo_gps_lat ?? gpsMeta.lat,
        photo_gps_lng: metaResult?.media?.photo_gps_lng ?? gpsMeta.lng,
        photo_captured_at: metaResult?.media?.photo_captured_at ?? gpsMeta.capturedAt,
        ai_provider_preference: aiProvider,
        ai_provider_used: metaResult?.ai_provider_used || aiProvider,
        ai_model_used: metaResult?.ai_model_used || 'langgraph',
      };

      const res = await api.post('/claims/confirm', payload);
      setSubmittedResult(res.data);
      window.scrollTo({ top: 0, behavior: 'smooth' });
    } catch (err) {
      setError(err.response?.data?.error || 'Failed to submit verified claim.');
    } finally {
      setConfirming(false);
    }
  };

  const handleListenSummary = () => {
    if (!understood) return;
    if (speakingSummary) {
      stopSpeaking();
      setSpeakingSummary(false);
      return;
    }
    const script = understood.summary_local_language
      ? `${understood.summary_local_language}. Farmer ${understood.farmer_id_or_name}, ${understood.affected_area_acres} acres of ${understood.crop_type} damaged by ${understood.damage_cause} in ${understood.village_or_district}.`
      : `I understood: Farmer ${understood.farmer_id_or_name}, ${understood.affected_area_acres} acres of ${understood.crop_type} damaged by ${understood.damage_cause} in ${understood.village_or_district}. Estimated loss ${understood.estimated_loss_inr} rupees.`;
    speakText(script, understood.original_language || language, {
      onStart: () => setSpeakingSummary(true),
      onEnd: () => setSpeakingSummary(false),
    });
  };

  return (
    <div className="max-w-4xl mx-auto space-y-6">
      {/* If Claim is Submitted -> Show Receipt Card + Agent Execution Trace */}
      {submittedResult && (
        <div className="space-y-5">
          <div className="flex flex-wrap items-center justify-between gap-3 bg-[#E8F5E9] border border-[#1B5E20]/25 rounded-2xl px-4 py-3">
            <div className="flex items-center gap-2 text-[#1B5E20] font-bold text-sm sm:text-base">
              <CheckCircle2 className="w-5 h-5" />
              LangGraph Workflow Complete — Claim Saved & Verified!
            </div>
            <button
              type="button"
              onClick={() => {
                setSubmittedResult(null);
                setUnderstood(null);
                setTranscript('');
                setFile(null);
                setFilePreview('');
              }}
              className="px-4 py-2 rounded-xl bg-[#1B5E20] text-white font-bold text-xs sm:text-sm"
            >
              + File Another Claim
            </button>
          </div>
          <ClaimReceiptCard claim={submittedResult.claim} />
          <AgentTraceTimeline traces={submittedResult.traces} claim={submittedResult.claim} />
        </div>
      )}

      {/* Top Controls: AI Engine + Assisted Helper Mode */}
      {!submittedResult && (
        <>
          <div className="bg-white border border-[#E5E1D8] rounded-3xl p-4 sm:p-6 shadow-sm space-y-5">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <h1 className="text-xl sm:text-2xl font-extrabold text-[#1F2937]">
                  Speak or Upload Crop Damage Claim
                </h1>
                <p className="text-xs sm:text-sm text-gray-600">
                  Zero-typing village intake — speak in any Indian language or tap picture cards below.
                </p>
              </div>

              {/* AI Engine Selector Pill */}
              <div className="flex items-center gap-1.5 bg-[#FAF8F3] border border-[#E5E1D8] rounded-2xl p-1">
                <Cpu className="w-4 h-4 text-[#1B5E20] ml-2" />
                {[
                  { id: 'auto', label: 'Auto AI' },
                  { id: 'opensource', label: 'Open-Source' },
                  { id: 'gemini', label: 'Gemini' },
                ].map((opt) => (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() => setAiProvider(opt.id)}
                    className={`px-3 py-1.5 rounded-xl text-xs font-bold transition ${
                      aiProvider === opt.id
                        ? 'bg-[#1B5E20] text-white shadow-sm'
                        : 'text-gray-600 hover:text-[#1B5E20]'
                    }`}
                  >
                    {opt.label}
                  </button>
                ))}
              </div>
            </div>

            {/* Language Selector Chips + Full 22 Languages Dropdown */}
            <div className="space-y-2.5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <label className="inline-flex items-center gap-1.5 text-xs font-bold text-gray-700 uppercase tracking-wide">
                  <Globe className="w-4 h-4 text-[#1B5E20]" />
                  Choose Language (Default: Auto-Detect Any Language)
                </label>
                <select
                  value={language}
                  onChange={(e) => setLanguage(e.target.value)}
                  className="text-xs font-semibold px-3 py-1.5 rounded-xl border border-[#E5E1D8] bg-[#FAF8F3] text-[#1F2937]"
                >
                  {ALL_22_LANGUAGES.map((l) => (
                    <option key={l.code} value={l.code}>
                      {l.label} ({l.native})
                    </option>
                  ))}
                </select>
              </div>

              <div className="flex flex-wrap gap-1.5">
                {QUICK_LANGUAGES.map((l) => (
                  <button
                    key={l.code}
                    type="button"
                    onClick={() => setLanguage(l.code)}
                    className={`px-3 py-1.5 rounded-full text-xs font-bold border transition ${
                      language === l.code
                        ? 'bg-[#1B5E20] text-white border-[#1B5E20] shadow-sm'
                        : 'bg-[#FAF8F3] text-gray-700 border-[#E5E1D8] hover:border-[#1B5E20]'
                    }`}
                  >
                    {l.native}
                  </button>
                ))}
              </div>
            </div>

            {/* Assisted Helper Mode Toggle */}
            <div className="bg-[#FAF8F3] border border-[#E5E1D8] rounded-2xl p-3.5 flex flex-wrap items-center justify-between gap-3">
              <label className="flex items-center gap-2.5 cursor-pointer select-none">
                <input
                  type="checkbox"
                  checked={helperMode}
                  onChange={(e) => setHelperMode(e.target.checked)}
                  className="w-5 h-5 accent-[#1B5E20] rounded"
                />
                <UserPlus className="w-4 h-4 text-[#D97706]" />
                <span className="text-xs sm:text-sm font-bold text-[#1F2937]">
                  Assisted Helper Mode (Gram Sathi / Family / CSC Operator filing for farmer)
                </span>
              </label>

              {helperMode && (
                <input
                  type="text"
                  value={helperName}
                  onChange={(e) => setHelperName(e.target.value)}
                  placeholder="Helper Name (e.g., Bikash Panda - Gram Sathi)"
                  className="flex-1 min-w-[220px] px-3 py-2 rounded-xl border border-[#E5E1D8] bg-white text-xs sm:text-sm"
                />
              )}
            </div>

            {/* Huge Circular Press-to-Speak Microphone Button */}
            <div className="bg-gradient-to-b from-[#E8F5E9]/70 to-[#FAF8F3] border border-[#1B5E20]/20 rounded-3xl p-5 sm:p-6 flex flex-col items-center text-center space-y-4">
              <button
                type="button"
                onClick={handleToggleSpeech}
                className={`w-28 h-28 sm:w-32 sm:h-32 rounded-full flex flex-col items-center justify-center gap-1.5 font-extrabold text-white shadow-xl transition transform active:scale-95 ${
                  listening
                    ? 'bg-[#B91C1C] ring-8 ring-red-200 animate-pulse'
                    : 'bg-[#1B5E20] hover:bg-[#2E7D32] ring-8 ring-[#E8F5E9]'
                }`}
              >
                {listening ? <MicOff className="w-10 h-10" /> : <Mic className="w-10 h-10 text-[#FCD34D]" />}
                <span className="text-xs uppercase tracking-wider">
                  {listening ? 'Tap to Stop' : 'Press to Speak'}
                </span>
              </button>

              <p className="text-xs sm:text-sm text-gray-700 max-w-md">
                Speak naturally: your name, village, crop, acres damaged, and what happened.
                <br />
                <span className="text-xs text-gray-500">Or tap a sample village voice prompt to test immediately:</span>
              </p>

              <div className="flex flex-wrap justify-center gap-2">
                {SAMPLE_VOICE_PROMPTS.map((sample) => (
                  <button
                    key={sample.label}
                    type="button"
                    onClick={() => {
                      setLanguage(sample.lang);
                      setTranscript(sample.text);
                    }}
                    className="px-3 py-1.5 rounded-full bg-white border border-[#E5E1D8] hover:border-[#1B5E20] text-xs font-semibold text-[#1B5E20] shadow-sm"
                  >
                    🎙️ {sample.label}
                  </button>
                ))}
              </div>

              {/* Live Transcript / Text Fallback Area */}
              <div className="w-full text-left space-y-2">
                <div className="flex items-center justify-between">
                  <label className="text-xs font-bold text-gray-700">
                    Spoken Transcript / Text Fallback Input (Any Script or Transliterated)
                  </label>
                  <button
                    type="button"
                    onClick={() => setTextFallbackOpen((v) => !v)}
                    className="text-xs font-bold text-[#D97706] hover:underline"
                  >
                    {textFallbackOpen ? 'Hide Fallback Help' : 'Voice Failed? Text Fallback'}
                  </button>
                </div>
                <textarea
                  rows={3}
                  value={transcript}
                  onChange={(e) => setTranscript(e.target.value)}
                  placeholder="Speak using the green mic button above, or type/paste in Odia, Hindi, Telugu, English, or transliterated text..."
                  className="w-full px-4 py-3 rounded-2xl border border-[#E5E1D8] bg-white text-sm focus:outline-none focus:ring-2 focus:ring-[#1B5E20]"
                />
              </div>
            </div>

            {/* Big Visual Crop & Damage Icon Cards (Zero-Typing) */}
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div className="space-y-2">
                <div className="text-xs font-bold uppercase text-gray-700">1. Tap Crop (Optional Visual Hint)</div>
                <div className="grid grid-cols-3 gap-2">
                  {CROP_CARDS.map((c) => (
                    <button
                      key={c.value}
                      type="button"
                      onClick={() => setSelectedCropHint((prev) => (prev === c.value ? '' : c.value))}
                      className={`p-2.5 rounded-2xl border text-center transition ${
                        selectedCropHint === c.value
                          ? 'bg-[#E8F5E9] border-[#1B5E20] ring-2 ring-[#1B5E20]/30'
                          : 'bg-[#FAF8F3] border-[#E5E1D8] hover:border-[#1B5E20]'
                      }`}
                    >
                      <div className="text-2xl">{c.emoji}</div>
                      <div className="text-xs font-bold text-[#1F2937] mt-1">{c.label}</div>
                      <div className="text-[10px] text-gray-500">{c.local}</div>
                    </button>
                  ))}
                </div>
              </div>

              <div className="space-y-2">
                <div className="text-xs font-bold uppercase text-gray-700">2. Tap Damage Cause</div>
                <div className="grid grid-cols-3 gap-2">
                  {DAMAGE_CARDS.map((d) => (
                    <button
                      key={d.value}
                      type="button"
                      onClick={() => setSelectedDamageHint((prev) => (prev === d.value ? '' : d.value))}
                      className={`p-2.5 rounded-2xl border text-center transition ${
                        selectedDamageHint === d.value
                          ? 'bg-[#FEF3C7] border-[#D97706] ring-2 ring-[#D97706]/30'
                          : 'bg-[#FAF8F3] border-[#E5E1D8] hover:border-[#D97706]'
                      }`}
                    >
                      <div className="text-2xl">{d.emoji}</div>
                      <div className="text-xs font-bold text-[#1F2937] mt-1">{d.label}</div>
                      <div className="text-[10px] text-gray-500">{d.local}</div>
                    </button>
                  ))}
                </div>
              </div>
            </div>

            {/* Photo / PDF / Audio Upload + GPS Verification */}
            <div className="bg-[#FAF8F3] border border-[#E5E1D8] rounded-2xl p-4 space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="text-xs font-bold uppercase text-gray-700">
                  3. Upload Crop Photo / PDF Input Bill / Audio (Optional)
                </div>
                <button
                  type="button"
                  onClick={handleUseBrowserGps}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-white border border-[#E5E1D8] hover:border-[#1B5E20] text-xs font-bold text-[#1B5E20]"
                >
                  <MapPin className="w-3.5 h-3.5" />
                  Attach Current GPS
                </button>
              </div>

              <div className="flex flex-wrap items-center gap-3">
                <label className="cursor-pointer inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-white border border-[#E5E1D8] hover:border-[#1B5E20] text-xs sm:text-sm font-bold text-[#1F2937] shadow-sm">
                  <Camera className="w-4 h-4 text-[#1B5E20]" />
                  {file ? file.name : 'Choose Photo, PDF Bill, or Audio'}
                  <input
                    type="file"
                    accept="image/*,application/pdf,audio/*"
                    onChange={handleFileChange}
                    className="hidden"
                  />
                </label>

                {gpsMeta.lat != null && (
                  <span className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-[#E8F5E9] text-[#15803D] text-xs font-bold">
                    <MapPin className="w-3.5 h-3.5" />
                    {gpsMeta.source}: {gpsMeta.lat}, {gpsMeta.lng}
                  </span>
                )}
              </div>

              {filePreview && (
                <img
                  src={filePreview}
                  alt="Uploaded crop damage preview"
                  className="h-36 rounded-xl object-cover border border-[#E5E1D8]"
                />
              )}
            </div>

            {error && (
              <div className="bg-amber-50 border border-amber-300 rounded-2xl p-4 flex flex-wrap items-center justify-between gap-3">
                <div className="flex items-start gap-2.5 text-xs sm:text-sm text-[#92400E] font-medium">
                  <AlertTriangle className="w-5 h-5 shrink-0 mt-0.5 text-[#D97706]" />
                  <span>{error}</span>
                </div>
                <button
                  type="button"
                  onClick={() => setHelplineOpen(true)}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-[#D97706] text-white font-bold text-xs"
                >
                  <PhoneCall className="w-3.5 h-3.5" />
                  Call Helpline
                </button>
              </div>
            )}

            <button
              type="button"
              onClick={handleExtract}
              disabled={extracting}
              className="w-full py-4 rounded-2xl bg-[#1B5E20] hover:bg-[#2E7D32] text-white font-extrabold text-base sm:text-lg shadow-lg flex items-center justify-center gap-2.5 transition disabled:opacity-60"
            >
              {extracting ? <Loader2 className="w-5 h-5 animate-spin" /> : <Sparkles className="w-5 h-5 text-[#FCD34D]" />}
              {extracting ? 'Understanding Your Input...' : 'Analyze with Kissan Vani AI'}
            </button>
          </div>

          {/* Step 2: "What the Agent Understood" Confirmation & Text Fallback Form */}
          {understood && (
            <form
              onSubmit={handleConfirmAndRunAgent}
              className="bg-white border-2 border-[#D97706]/50 rounded-3xl p-5 sm:p-6 shadow-md space-y-5"
            >
              <div className="flex flex-wrap items-center justify-between gap-3 pb-3 border-b border-[#E5E1D8]">
                <div>
                  <div className="inline-flex items-center gap-1.5 text-xs font-extrabold uppercase tracking-wider text-[#D97706]">
                    <FileText className="w-4 h-4" />
                    {textFallbackOpen ? 'Editable Text Fallback & Confirmation' : 'What the Agent Understood'}
                  </div>
                  <h2 className="text-lg sm:text-xl font-extrabold text-[#1F2937] mt-0.5">
                    Please Review & Correct Any Mistakes Before Submitting
                  </h2>
                </div>

                <div className="flex items-center gap-2">
                  <span
                    className={`px-3 py-1 rounded-full text-xs font-bold border ${
                      understood.confidence_score >= 0.75
                        ? 'bg-[#E8F5E9] text-[#15803D] border-emerald-200'
                        : 'bg-[#FEF3C7] text-[#B45309] border-amber-300'
                    }`}
                  >
                    Confidence: {Math.round((understood.confidence_score || 0) * 100)}%
                  </span>
                  <button
                    type="button"
                    onClick={handleListenSummary}
                    className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-[#D97706] text-white font-bold text-xs shadow hover:bg-[#B45309]"
                  >
                    {speakingSummary ? <VolumeX className="w-4 h-4" /> : <Volume2 className="w-4 h-4" />}
                    {speakingSummary ? 'Stop' : 'Listen'}
                  </button>
                </div>
              </div>

              {metaResult?.fallback_triggered && (
                <div className="bg-amber-50 border border-amber-300 rounded-xl p-3.5 flex flex-wrap items-center justify-between gap-2 text-xs text-[#92400E]">
                  <span className="flex items-center gap-2 font-semibold">
                    <HelpCircle className="w-4 h-4 text-[#D97706] shrink-0" />
                    Automatic Text Fallback active: please verify the fields below or call the Farmer Helpline if you need assistance.
                  </span>
                  <button
                    type="button"
                    onClick={() => setHelplineOpen(true)}
                    className="px-3 py-1.5 rounded-lg bg-[#D97706] text-white font-bold"
                  >
                    1800-180-1551
                  </button>
                </div>
              )}

              {understood.summary_local_language && (
                <div className="bg-[#E8F5E9]/70 border border-[#1B5E20]/20 rounded-xl p-3.5 text-sm text-[#1B5E20] font-semibold">
                  <div className="text-[11px] uppercase tracking-wider opacity-80 mb-0.5">
                    Summary in Farmer Language ({understood.original_language})
                  </div>
                  {understood.summary_local_language}
                </div>
              )}

              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4 text-sm">
                <div>
                  <label className="block text-xs font-bold text-gray-700 mb-1">Farmer Name / ID</label>
                  <input
                    type="text"
                    required
                    value={understood.farmer_id_or_name}
                    onChange={(e) => setUnderstood({ ...understood, farmer_id_or_name: e.target.value })}
                    className="w-full px-3 py-2.5 rounded-xl border border-[#E5E1D8] bg-[#FAF8F3]"
                  />
                </div>

                <div>
                  <label className="block text-xs font-bold text-gray-700 mb-1">Village / District</label>
                  <input
                    type="text"
                    required
                    value={understood.village_or_district}
                    onChange={(e) => setUnderstood({ ...understood, village_or_district: e.target.value })}
                    className="w-full px-3 py-2.5 rounded-xl border border-[#E5E1D8] bg-[#FAF8F3]"
                  />
                </div>

                <div>
                  <label className="block text-xs font-bold text-gray-700 mb-1">Crop Type</label>
                  <select
                    value={understood.crop_type}
                    onChange={(e) => setUnderstood({ ...understood, crop_type: e.target.value })}
                    className="w-full px-3 py-2.5 rounded-xl border border-[#E5E1D8] bg-[#FAF8F3]"
                  >
                    {['Paddy', 'Wheat', 'Cotton', 'Vegetables', 'Pulses', 'Sugarcane', 'Other'].map((c) => (
                      <option key={c} value={c}>{c}</option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-bold text-gray-700 mb-1">Damage Cause</label>
                  <select
                    value={understood.damage_cause}
                    onChange={(e) => setUnderstood({ ...understood, damage_cause: e.target.value })}
                    className="w-full px-3 py-2.5 rounded-xl border border-[#E5E1D8] bg-[#FAF8F3]"
                  >
                    {['Flood', 'Cyclone', 'Drought', 'Pest', 'Hailstorm', 'Unseasonal Rain', 'Other'].map((d) => (
                      <option key={d} value={d}>{d}</option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-bold text-gray-700 mb-1">Affected Acres</label>
                  <input
                    type="number"
                    step="0.1"
                    min="0.05"
                    required
                    value={understood.affected_area_acres}
                    onChange={(e) => setUnderstood({ ...understood, affected_area_acres: e.target.value })}
                    className="w-full px-3 py-2.5 rounded-xl border border-[#E5E1D8] bg-[#FAF8F3]"
                  />
                </div>

                <div>
                  <label className="block text-xs font-bold text-gray-700 mb-1">Damage Severity</label>
                  <select
                    value={understood.damage_severity}
                    onChange={(e) => setUnderstood({ ...understood, damage_severity: e.target.value })}
                    className="w-full px-3 py-2.5 rounded-xl border border-[#E5E1D8] bg-[#FAF8F3]"
                  >
                    {['low', 'medium', 'high', 'severe'].map((s) => (
                      <option key={s} value={s}>{s.toUpperCase()}</option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-bold text-gray-700 mb-1">Incident Date</label>
                  <input
                    type="date"
                    required
                    value={understood.incident_date}
                    onChange={(e) => setUnderstood({ ...understood, incident_date: e.target.value })}
                    className="w-full px-3 py-2.5 rounded-xl border border-[#E5E1D8] bg-[#FAF8F3]"
                  />
                </div>

                <div>
                  <label className="block text-xs font-bold text-gray-700 mb-1">Estimated Loss (INR)</label>
                  <input
                    type="number"
                    min="0"
                    value={understood.estimated_loss_inr}
                    onChange={(e) => setUnderstood({ ...understood, estimated_loss_inr: e.target.value })}
                    className="w-full px-3 py-2.5 rounded-xl border border-[#E5E1D8] bg-[#FAF8F3]"
                  />
                </div>

                <div>
                  <label className="block text-xs font-bold text-gray-700 mb-1">Bill / Input Receipt (INR)</label>
                  <input
                    type="number"
                    min="0"
                    value={understood.bill_or_receipt_amount}
                    onChange={(e) => setUnderstood({ ...understood, bill_or_receipt_amount: e.target.value })}
                    className="w-full px-3 py-2.5 rounded-xl border border-[#E5E1D8] bg-[#FAF8F3]"
                  />
                </div>
              </div>

              <div className="flex flex-wrap items-center justify-between gap-3 pt-2">
                <div className="text-xs text-gray-500">
                  AI Engine: <strong className="uppercase">{metaResult?.ai_provider_used}</strong> ({metaResult?.ai_model_used})
                </div>
                <button
                  type="submit"
                  disabled={confirming}
                  className="px-6 py-3.5 rounded-2xl bg-[#1B5E20] hover:bg-[#2E7D32] text-white font-extrabold text-sm sm:text-base shadow-lg inline-flex items-center gap-2 transition disabled:opacity-60"
                >
                  {confirming ? <Loader2 className="w-5 h-5 animate-spin" /> : <CheckCircle2 className="w-5 h-5 text-[#FCD34D]" />}
                  {confirming ? 'Running 5 LangGraph Tools...' : 'Confirm & Run 5-Tool Verification'}
                </button>
              </div>
            </form>
          )}
        </>
      )}

      <HelplineModal open={helplineOpen} onClose={() => setHelplineOpen(false)} />
    </div>
  );
}

