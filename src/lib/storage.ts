import type { ExamTarget, Question, QuestionRecord, UserProgress, UserSettings } from '../types';

const STORAGE_KEY = 'zju_c_master_v1';

function defaultExamTarget(): ExamTarget {
  // Default to upcoming Dec 23 quiz until Dec 24, then automatically switch default to Jan 15 final
  const quizCutoff = new Date('2026-12-24T00:00:00+08:00').getTime();
  return Date.now() < quizCutoff ? 'quiz_1223' : 'final_0115';
}

export const DEFAULT_SETTINGS: UserSettings = {
  theme: 'light',
  examTarget: defaultExamTarget(),
  examDate: '2027-01-15',
  dailyGoal: 30,
  soundEnabled: false,
  autoAdvance: false,
  foldDuplicates: true,
  editorFontSize: 15,
  customGroupNotes: '',
};

export function createEmptyProgress(): UserProgress {
  return {
    records: {},
    dailyActivity: {},
    exams: [],
    settings: { ...DEFAULT_SETTINGS },
    lastConceptId: 'u_ptr_ops',
    activeExam: null,
  };
}

export function loadProgress(): UserProgress {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return createEmptyProgress();
    const parsed = JSON.parse(raw) as Partial<UserProgress>;
    return {
      records: parsed.records || {},
      dailyActivity: parsed.dailyActivity || {},
      exams: Array.isArray(parsed.exams) ? parsed.exams : [],
      settings: { ...DEFAULT_SETTINGS, ...(parsed.settings || {}) },
      lastConceptId: parsed.lastConceptId || 'u_ptr_ops',
      lastQuestionId: parsed.lastQuestionId,
      activeExam: parsed.activeExam || null,
    };
  } catch {
    return createEmptyProgress();
  }
}

let saveTimer: number | null = null;
export function saveProgress(progress: UserProgress): void {
  if (saveTimer !== null) {
    window.clearTimeout(saveTimer);
  }
  saveTimer = window.setTimeout(() => {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(progress));
    } catch {
      // ignore storage quota errors
    }
    saveTimer = null;
  }, 180);
}

export function saveProgressNow(progress: UserProgress): void {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(progress));
  } catch {
    // ignore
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
  const cur = new Date();
  for (let i = 0; i < 365; i++) {
    const d = new Date(cur);
    d.setDate(d.getDate() - i);
    const k = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
    if ((dailyActivity[k] || 0) > 0) {
      streak++;
    } else if (i === 0) {
      continue;
    } else {
      break;
    }
  }
  return streak;
}

/**
 * Look up a question's study record, transparently falling back to its canonicalId
 * so answering one duplicate automatically reflects across all occurrences.
 */
export function getEffectiveRecord(
  records: Record<string, QuestionRecord>,
  q: Pick<Question, 'id' | 'canonicalId'>
): QuestionRecord | undefined {
  const direct = records[q.id];
  const canonId = q.canonicalId || q.id;
  if (canonId === q.id) return direct;
  const canon = records[canonId];
  if (!direct) return canon;
  if (!canon) return direct;
  // Keep per-question code/blank drafts from direct, but unify status/FSRS/starred from whichever is newer
  const newer = (canon.updatedAt || 0) >= (direct.updatedAt || 0) ? canon : direct;
  return {
    ...newer,
    lastCode: direct.lastCode ?? canon.lastCode,
    lastBlanks: direct.lastBlanks ?? canon.lastBlanks,
    note: direct.note || canon.note,
    starred: Boolean(direct.starred || canon.starred),
  };
}

export function playFeedbackTone(kind: 'ok' | 'err', enabled: boolean): void {
  if (!enabled || typeof window === 'undefined') return;
  try {
    const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx) return;
    const ctx = new AudioCtx();
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.connect(gain);
    gain.connect(ctx.destination);
    if (kind === 'ok') {
      osc.type = 'sine';
      osc.frequency.setValueAtTime(523.25, ctx.currentTime);
      osc.frequency.setValueAtTime(659.25, ctx.currentTime + 0.06);
      gain.gain.setValueAtTime(0.05, ctx.currentTime);
      gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.16);
      osc.start();
      osc.stop(ctx.currentTime + 0.16);
    } else {
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(220, ctx.currentTime);
      gain.gain.setValueAtTime(0.05, ctx.currentTime);
      gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.15);
      osc.start();
      osc.stop(ctx.currentTime + 0.15);
    }
  } catch {
    // ignore autoplay restriction
  }
}
