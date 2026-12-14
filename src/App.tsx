import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { decodeAudioFile, MicrophoneCapture } from './audio/capture';
import { classifyMeow } from './audio/classifier';
import { extractAcousticFeatures } from './audio/dsp';
import {
  DEMO_PRESETS,
  encodeWavBlob,
  synthesizeDemoCatAudio,
} from './audio/synthesizer';
import type {
  AcousticFeatures,
  AnalysisResult,
  CatProfile,
  DemoPresetId,
  HistoryEntry,
  IntentId,
} from './audio/types';
import { AcousticCanvas } from './components/AcousticCanvas';
import { AnalysisDashboard } from './components/AnalysisDashboard';
import { CaptureStudio } from './components/CaptureStudio';
import { Header } from './components/Header';
import { HistoryPanel } from './components/HistoryPanel';
import { ProfileModal } from './components/ProfileModal';
import { ResearchModal } from './components/ResearchModal';
import {
  buildCalibrationPrototype,
  createHistoryEntry,
  createProfile,
  loadActiveProfileId,
  loadHistory,
  loadProfiles,
  saveActiveProfileId,
  saveHistory,
  saveProfiles,
} from './storage/profiles';

export function App() {
  const [profiles, setProfiles] = useState<CatProfile[]>(() => loadProfiles());
  const [activeProfileId, setActiveProfileId] = useState<string>(() =>
    loadActiveProfileId(profiles)
  );
  const [history, setHistory] = useState<HistoryEntry[]>(() => loadHistory());

  const [currentFeatures, setCurrentFeatures] = useState<AcousticFeatures | null>(null);
  const [currentResult, setCurrentResult] = useState<AnalysisResult | null>(null);
  const [activeSourceLabel, setActiveSourceLabel] = useState<string | null>(null);
  const [audioUrl, setAudioUrl] = useState<string | null>(null);
  const [taughtIntentForCurrent, setTaughtIntentForCurrent] = useState<IntentId | null>(null);

  const [isRecording, setIsRecording] = useState(false);
  const [autoDetect, setAutoDetect] = useState(false);
  const [recordingSeconds, setRecordingSeconds] = useState(0);
  const [liveLevel, setLiveLevel] = useState(0);
  const [liveBins, setLiveBins] = useState<Uint8Array | null>(null);
  const [micError, setMicError] = useState<string | null>(null);
  const [isBusy, setIsBusy] = useState(false);

  const [showHistory, setShowHistory] = useState(false);
  const [showProfileModal, setShowProfileModal] = useState(false);
  const [showResearchModal, setShowResearchModal] = useState(false);

  const micRef = useRef<MicrophoneCapture | null>(null);
  const micBusyRef = useRef(false);
  const unmountedRef = useRef(false);
  const autoDetectRef = useRef(autoDetect);
  const timerRef = useRef<number | null>(null);
  const prevAudioUrlRef = useRef<string | null>(null);
  const taughtProtoIdRef = useRef<string | null>(null);

  const activeProfile = useMemo(
    () => profiles.find((p) => p.id === activeProfileId) ?? profiles[0],
    [profiles, activeProfileId]
  );

  // Keep latest autoDetect value accessible during async mic startup
  useEffect(() => {
    autoDetectRef.current = autoDetect;
  }, [autoDetect]);

  // Cleanup object URLs, timers, and active microphone stream on unmount
  useEffect(() => {
    unmountedRef.current = false;
    return () => {
      unmountedRef.current = true;
      if (prevAudioUrlRef.current) {
        URL.revokeObjectURL(prevAudioUrlRef.current);
        prevAudioUrlRef.current = null;
      }
      if (timerRef.current) {
        clearInterval(timerRef.current);
        timerRef.current = null;
      }
      if (micRef.current) {
        void micRef.current.stop();
        micRef.current = null;
      }
    };
  }, []);

  const analyzePcm = useCallback(
    (pcm: Float32Array, sampleRate: number, sourceLabel: string, profileOverride?: CatProfile) => {
      const targetProfile = profileOverride ?? activeProfile;
      const features = extractAcousticFeatures(pcm, sampleRate);
      const result = classifyMeow(features, targetProfile.prototypes);

      const blob = encodeWavBlob(pcm, sampleRate);
      const url = URL.createObjectURL(blob);
      if (prevAudioUrlRef.current) {
        URL.revokeObjectURL(prevAudioUrlRef.current);
      }
      prevAudioUrlRef.current = url;

      setAudioUrl(url);
      setCurrentFeatures(features);
      setCurrentResult(result);
      setActiveSourceLabel(sourceLabel);
      setTaughtIntentForCurrent(null);
      taughtProtoIdRef.current = null;

      const entry = createHistoryEntry(result, targetProfile, sourceLabel);
      setHistory((prev) => {
        const next = [entry, ...prev].slice(0, 40);
        saveHistory(next);
        return next;
      });
    },
    [activeProfile]
  );

  const analyzePcmRef = useRef(analyzePcm);
  useEffect(() => {
    analyzePcmRef.current = analyzePcm;
  }, [analyzePcm]);

  // Re-run classification cleanly when switching cat profiles on an existing clip
  const handleSelectProfile = (id: string) => {
    setActiveProfileId(id);
    saveActiveProfileId(id);
    const nextProf = profiles.find((p) => p.id === id);
    if (nextProf && currentFeatures) {
      setCurrentResult(classifyMeow(currentFeatures, nextProf.prototypes));
      setTaughtIntentForCurrent(null);
      taughtProtoIdRef.current = null;
    }
  };

  // Seed initial demo analysis on first load so the UI immediately showcases live telemetry
  useEffect(() => {
    const initial = synthesizeDemoCatAudio('trill');
    const features = extractAcousticFeatures(initial.pcm, initial.sampleRate);
    const result = classifyMeow(features, activeProfile.prototypes);
    const url = URL.createObjectURL(encodeWavBlob(initial.pcm, initial.sampleRate));
    if (prevAudioUrlRef.current) {
      URL.revokeObjectURL(prevAudioUrlRef.current);
    }
    prevAudioUrlRef.current = url;
    setAudioUrl(url);
    setCurrentFeatures(features);
    setCurrentResult(result);
    setActiveSourceLabel('Greeting Trill');
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const handleSelectDemo = (presetId: DemoPresetId) => {
    setMicError(null);
    const meta = DEMO_PRESETS.find((d) => d.id === presetId);
    const { pcm, sampleRate } = synthesizeDemoCatAudio(presetId);
    analyzePcm(pcm, sampleRate, meta?.label ?? presetId);
  };

  const handleUploadFile = async (file: File) => {
    setMicError(null);
    setIsBusy(true);
    try {
      const { pcm, sampleRate } = await decodeAudioFile(file);
      analyzePcm(pcm, sampleRate, file.name);
    } catch (err) {
      setMicError(
        err instanceof Error
          ? `Could not decode "${file.name}": ${err.message}`
          : 'Could not decode that audio file format.'
      );
    } finally {
      setIsBusy(false);
    }
  };

  const handleToggleRecord = async () => {
    if (micBusyRef.current) return;
    micBusyRef.current = true;
    setMicError(null);
    setIsBusy(true);

    try {
      if (isRecording && micRef.current) {
        if (timerRef.current) {
          clearInterval(timerRef.current);
          timerRef.current = null;
        }
        setIsRecording(false);
        setLiveLevel(0);
        setLiveBins(null);

        const activeCapture = micRef.current;
        micRef.current = null;
        const { pcm, sampleRate } = await activeCapture.stop();
        if (!autoDetectRef.current && pcm.length > sampleRate * 0.12) {
          analyzePcmRef.current(pcm, sampleRate, 'Live Mic Recording');
        } else if (!autoDetectRef.current) {
          setMicError('Recording was too short — hold record for at least half a second.');
        }
        return;
      }

      const capture = new MicrophoneCapture({
        onLevel: (rms) => setLiveLevel(rms),
        onFrequencyData: (bins) => setLiveBins(bins),
        onAutoMeowCaptured: (pcm, sr) => {
          analyzePcmRef.current(pcm, sr, 'Auto-Detected Meow');
        },
        onError: (msg) => setMicError(msg),
      });
      const initialAutoDetect = autoDetectRef.current;
      await capture.start(initialAutoDetect);
      if (unmountedRef.current) {
        await capture.stop();
        return;
      }
      // Sync in case user toggled Auto-Detect while permission prompt was open
      if (autoDetectRef.current !== initialAutoDetect) {
        capture.setAutoDetect(autoDetectRef.current);
      }
      micRef.current = capture;
      setIsRecording(true);
      setRecordingSeconds(0);
      timerRef.current = window.setInterval(() => {
        setRecordingSeconds((s) => s + 1);
      }, 1000);
    } catch (err) {
      setIsRecording(false);
      setMicError(
        err instanceof Error
          ? `Microphone error: ${err.message}. Try uploading an audio file or using a synthesized preset.`
          : 'Microphone access denied.'
      );
    } finally {
      micBusyRef.current = false;
      setIsBusy(false);
    }
  };

  const handleToggleAutoDetect = (enabled: boolean) => {
    setAutoDetect(enabled);
    if (micRef.current) {
      micRef.current.setAutoDetect(enabled);
    }
  };

  const handleTeachIntent = (intentId: IntentId) => {
    if (!currentFeatures) return;
    const proto = buildCalibrationPrototype(currentFeatures, intentId);
    const existingProtoId = taughtProtoIdRef.current;
    const updatedProfiles = profiles.map((p) => {
      if (p.id !== activeProfile.id) return p;
      const nextProtos = existingProtoId
        ? p.prototypes.map((item) => (item.id === existingProtoId ? { ...proto, id: existingProtoId } : item))
        : [...p.prototypes, proto];
      // If existingProtoId wasn't found (e.g. after reset), append
      const hasProto = existingProtoId ? nextProtos.some((item) => item.id === existingProtoId) : true;
      return {
        ...p,
        prototypes: hasProto ? nextProtos : [...p.prototypes, proto],
      };
    });
    if (!existingProtoId) {
      taughtProtoIdRef.current = proto.id;
    }
    setProfiles(updatedProfiles);
    saveProfiles(updatedProfiles);

    const updatedActive = updatedProfiles.find((p) => p.id === activeProfile.id)!;
    setCurrentResult(classifyMeow(currentFeatures, updatedActive.prototypes));
    setTaughtIntentForCurrent(intentId);
  };

  const handleAddProfile = (name: string, breed?: string, notes?: string) => {
    const newProf = createProfile(name, breed, notes);
    const next = [...profiles, newProf];
    setProfiles(next);
    saveProfiles(next);
    setActiveProfileId(newProf.id);
    saveActiveProfileId(newProf.id);
    if (currentFeatures) {
      setCurrentResult(classifyMeow(currentFeatures, newProf.prototypes));
      setTaughtIntentForCurrent(null);
      taughtProtoIdRef.current = null;
    }
  };

  const handleDeleteProfile = (id: string) => {
    if (profiles.length <= 1) return;
    const next = profiles.filter((p) => p.id !== id);
    setProfiles(next);
    saveProfiles(next);
    if (activeProfileId === id) {
      const fallbackId = next[0].id;
      setActiveProfileId(fallbackId);
      saveActiveProfileId(fallbackId);
      if (currentFeatures) {
        setCurrentResult(classifyMeow(currentFeatures, next[0].prototypes));
      }
      setTaughtIntentForCurrent(null);
      taughtProtoIdRef.current = null;
    }
  };

  const handleResetCalibration = (id: string) => {
    const next = profiles.map((p) => (p.id === id ? { ...p, prototypes: [] } : p));
    setProfiles(next);
    saveProfiles(next);
    if (id === activeProfile.id && currentFeatures) {
      setCurrentResult(classifyMeow(currentFeatures, []));
      setTaughtIntentForCurrent(null);
      taughtProtoIdRef.current = null;
    }
  };

  const handleDeleteHistory = (id: string) => {
    const next = history.filter((h) => h.id !== id);
    setHistory(next);
    saveHistory(next);
  };

  const handleClearHistory = () => {
    setHistory([]);
    saveHistory([]);
  };

  return (
    <div className="min-h-screen pb-14">
      <Header
        profiles={profiles}
        activeProfile={activeProfile}
        onSelectProfile={handleSelectProfile}
        onOpenProfileModal={() => setShowProfileModal(true)}
        onOpenResearch={() => setShowResearchModal(true)}
        historyCount={history.length}
        showHistory={showHistory}
        onToggleHistory={() => setShowHistory((v) => !v)}
      />

      <main className="mx-auto max-w-7xl space-y-5 px-4 pt-5 sm:px-6">
        <CaptureStudio
          isRecording={isRecording}
          autoDetect={autoDetect}
          recordingSeconds={recordingSeconds}
          liveLevel={liveLevel}
          activeSourceLabel={activeSourceLabel}
          micError={micError}
          isBusy={isBusy}
          onToggleRecord={handleToggleRecord}
          onToggleAutoDetect={handleToggleAutoDetect}
          onUploadFile={handleUploadFile}
          onSelectDemo={handleSelectDemo}
        />

        {showHistory && (
          <HistoryPanel
            entries={history}
            activeCatId={activeProfile.id}
            onDeleteEntry={handleDeleteHistory}
            onClearAll={handleClearHistory}
          />
        )}

        <AcousticCanvas
          features={currentFeatures}
          audioUrl={audioUrl}
          isRecording={isRecording}
          liveBins={liveBins}
        />

        {currentResult && (
          <AnalysisDashboard
            result={currentResult}
            activeProfile={activeProfile}
            taughtIntentForCurrent={taughtIntentForCurrent}
            onTeachIntent={handleTeachIntent}
          />
        )}
      </main>

      {showProfileModal && (
        <ProfileModal
          profiles={profiles}
          activeProfileId={activeProfile.id}
          onClose={() => setShowProfileModal(false)}
          onSelectProfile={handleSelectProfile}
          onAddProfile={handleAddProfile}
          onDeleteProfile={handleDeleteProfile}
          onResetCalibration={handleResetCalibration}
        />
      )}

      {showResearchModal && (
        <ResearchModal onClose={() => setShowResearchModal(false)} />
      )}
    </div>
  );
}

export default App;
