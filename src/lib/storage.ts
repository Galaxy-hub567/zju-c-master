import type { UserProgress, UserSettings } from '../types';

const STORAGE_KEY = 'zju_c_master_progress_v1';

export const DEFAULT_SETTINGS: UserSettings = {
  theme: 'light',
  examDate: '2027-01-15',
  dailyGoal: 35,
  soundEnabled: true,
  autoAdvance: false,
  editorFontSize: 14,
  customGroupNotes: '',
};

export function createEmptyProgress(): UserProgress {
  return {
    records: {},
    dailyActivity: {},
    exams: [],
    settings: { ...DEFAULT_SETTINGS },
  };
}

export function loadProgress(): UserProgress {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return createEmptyProgress();
    const parsed = JSON.parse(raw);
    const mergedSettings: UserSettings = { ...DEFAULT_SETTINGS, ...(parsed.settings || {}) };
    if (mergedSettings.examDate === '2027-01-10') {
      mergedSettings.examDate = '2027-01-15';
    }
    return {
      records: parsed.records || {},
      dailyActivity: parsed.dailyActivity || {},
      exams: Array.isArray(parsed.exams) ? parsed.exams : [],
      settings: mergedSettings,
    };
  } catch {
    return createEmptyProgress();
  }
}

export function saveProgress(p: UserProgress): void {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(p));
  } catch {
    // ignore quota errors
  }
}

export function todayKey(): string {
  const d = new Date();
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

export function computeStreak(dailyActivity: Record<string, number>): number {
  let streak = 0;
  const d = new Date();
  for (let i = 0; i < 365; i++) {
    const k = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
    if ((dailyActivity[k] || 0) > 0) {
      streak++;
    } else if (i > 0) {
      break;
    }
    d.setDate(d.getDate() - 1);
  }
  return streak;
}

// Subtle, pleasing tactile sound feedback via Web Audio API (zero external assets)
let audioCtx: AudioContext | null = null;

export function playFeedbackTone(kind: 'ok' | 'err' | 'click', enabled: boolean): void {
  if (!enabled || typeof window === 'undefined') return;
  try {
    const Ctx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    if (!Ctx) return;
    if (!audioCtx) audioCtx = new Ctx();
    if (audioCtx.state === 'suspended') audioCtx.resume();

    const now = audioCtx.currentTime;
    const osc = audioCtx.createOscillator();
    const gain = audioCtx.createGain();
    osc.connect(gain);
    gain.connect(audioCtx.destination);

    if (kind === 'ok') {
      osc.type = 'sine';
      osc.frequency.setValueAtTime(587.33, now);       // D5
      osc.frequency.setValueAtTime(880.0, now + 0.07); // A5
      gain.gain.setValueAtTime(0.06, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.22);
      osc.start(now);
      osc.stop(now + 0.23);
    } else if (kind === 'err') {
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(240, now);
      osc.frequency.exponentialRampToValueAtTime(165, now + 0.16);
      gain.gain.setValueAtTime(0.06, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.18);
      osc.start(now);
      osc.stop(now + 0.19);
    } else {
      osc.type = 'sine';
      osc.frequency.setValueAtTime(520, now);
      gain.gain.setValueAtTime(0.025, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.05);
      osc.start(now);
      osc.stop(now + 0.06);
    }
  } catch {
    // ignore audio restrictions
  }
}
