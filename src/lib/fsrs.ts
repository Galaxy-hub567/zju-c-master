import type { FSRSCard, FSRSRating } from '../types';

// Streamlined FSRS-4.5 DSR (Difficulty, Stability, Retrievability) scheduler
// Tuned for intense 2-4 week university final exam preparation
const W = {
  initStability: [0.007, 0.5, 1.5, 4.0], // days: ~10m (Again), 12h (Hard), 1.5d (Good), 4d (Easy)
  initDifficulty: [7.8, 6.2, 4.8, 3.0],
  desiredRetention: 0.9,
};

const DAY_MS = 24 * 60 * 60 * 1000;

export function retrievability(card: FSRSCard, now = Date.now()): number {
  const elapsedDays = Math.max(0, (now - card.lastReviewedAt) / DAY_MS);
  const s = Math.max(0.005, card.stability);
  return Math.pow(1 + elapsedDays / (9 * s), -1);
}

export function scheduleFSRS(prev: FSRSCard | undefined, rating: FSRSRating, now = Date.now()): FSRSCard {
  const idx = rating - 1;
  if (!prev || prev.reps === 0) {
    const s = W.initStability[idx];
    const d = W.initDifficulty[idx];
    return {
      stability: s,
      difficulty: d,
      reps: 1,
      lapses: rating === 1 ? 1 : 0,
      lastReviewedAt: now,
      dueAt: now + Math.round(s * DAY_MS),
      lastRating: rating,
    };
  }

  const r = retrievability(prev, now);
  // Update difficulty (mean reversion toward 5.0)
  const deltaD = -0.65 * (rating - 3);
  const nextD = Math.min(10, Math.max(1, prev.difficulty + deltaD + 0.1 * (5 - prev.difficulty)));

  let nextS: number;
  let nextLapses = prev.lapses;

  if (rating === 1) {
    // Lapse -> short re-learning step (~10 min)
    nextS = Math.max(0.007, Math.min(0.25, prev.stability * 0.25));
    nextLapses += 1;
  } else {
    // Stability increase proportional to difficulty & forgetting bonus
    const hardPenalty = rating === 2 ? 0.8 : 1.0;
    const easyBonus = rating === 4 ? 1.45 : 1.0;
    const factor = (11 - nextD) * 0.32 * Math.pow(Math.max(0.1, prev.stability), -0.15) * (Math.exp(0.9 * (1 - r)) - 0.1);
    const mult = Math.max(1.2, 1 + factor * hardPenalty * easyBonus);
    nextS = Math.min(30, Math.max(0.35, prev.stability * mult));
  }

  return {
    stability: Number(nextS.toFixed(4)),
    difficulty: Number(nextD.toFixed(2)),
    reps: prev.reps + 1,
    lapses: nextLapses,
    lastReviewedAt: now,
    dueAt: now + Math.round(nextS * DAY_MS),
    lastRating: rating,
  };
}

export function formatInterval(stabilityDays: number): string {
  const mins = Math.round(stabilityDays * 24 * 60);
  if (mins < 60) return `${Math.max(1, mins)} 分钟后`;
  const hrs = Math.round(stabilityDays * 24);
  if (hrs < 24) return `${hrs} 小时后`;
  const days = Math.round(stabilityDays * 10) / 10;
  return `${days % 1 === 0 ? Math.round(days) : days} 天后`;
}

export function previewFSRSIntervals(prev: FSRSCard | undefined): Record<FSRSRating, string> {
  const now = Date.now();
  return {
    1: formatInterval(scheduleFSRS(prev, 1, now).stability),
    2: formatInterval(scheduleFSRS(prev, 2, now).stability),
    3: formatInterval(scheduleFSRS(prev, 3, now).stability),
    4: formatInterval(scheduleFSRS(prev, 4, now).stability),
  };
}
