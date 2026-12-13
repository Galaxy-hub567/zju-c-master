export type QuestionType = 'tf' | 'single' | 'multi' | 'blank' | 'code_blank' | 'function' | 'coding';

export interface QuestionOption {
  key: string;
  text: string;
}

export interface SampleCase {
  input: string;
  output: string;
}

export interface Testpoint {
  id: number;
  name: string;
  input: string;
  expectedOutput: string;
  score: number;
}

export interface Question {
  id: string;
  setId: string;
  setKey: string;
  setOrder: number;
  ptaUrl: string;
  kind: string;
  type: QuestionType;
  subtype?: string;
  label: string;
  num: number;
  title: string;
  score: number;
  topic: string;
  keyPoint: string;
  stem: string;
  options: QuestionOption[];
  answer: string | string[] | null;
  blankCount: number;
  codeTemplate: string;
  starterCode: string;
  inputSpec: string;
  outputSpec: string;
  interfaceSpec: string;
  judgeTemplate: string;
  samples: SampleCase[];
  testpoints: Testpoint[];
  referenceCode: string;
  explanation: string;
  algorithm: string;
  snippet: string;
  edgeTest: string;
  images: string[];
  runnableSnippet: string;
}

export interface ProblemSetMeta {
  id: string;
  key: string;
  order: number;
  title: string;
  subtitle: string;
  problemSetId: string;
  url: string;
  count: number;
  byType: Record<string, number>;
  isNew: boolean;
}

export interface QuestionBank {
  meta: {
    course: string;
    totalSets: number;
    totalQuestions: number;
    topicCounts: Record<string, number>;
    typeCounts: Record<string, number>;
    builtAt: string;
  };
  sets: ProblemSetMeta[];
  questions: Question[];
}

export type FSRSRating = 1 | 2 | 3 | 4; // 1=Again, 2=Hard, 3=Good, 4=Easy

export interface FSRSCard {
  stability: number;      // days
  difficulty: number;     // 1..10
  reps: number;
  lapses: number;
  lastReviewedAt: number; // epoch ms
  dueAt: number;          // epoch ms
  lastRating: FSRSRating;
}

export interface QuestionRecord {
  status: 'unseen' | 'correct' | 'wrong';
  attempts: number;
  wrongCount: number;
  lastAnswer?: string | string[];
  lastCode?: string;
  lastBlanks?: string[];
  lastJudgeVerdict?: string;
  updatedAt: number;
  starred?: boolean;
  note?: string;
  fsrs?: FSRSCard;
}

export interface ExamAttempt {
  id: string;
  createdAt: number;
  durationSec: number;
  score: number;
  totalScore: number;
  correctCount: number;
  totalCount: number;
  topicBreakdown: Record<string, { correct: number; total: number }>;
  wrongIds: string[];
}

export interface UserSettings {
  theme: 'light' | 'dark';
  examDate: string;      // YYYY-MM-DD
  dailyGoal: number;
  soundEnabled: boolean;
  autoAdvance: boolean;
  editorFontSize: number;
  customGroupNotes?: string;
}

export interface UserProgress {
  records: Record<string, QuestionRecord>;
  dailyActivity: Record<string, number>; // YYYY-MM-DD -> count
  exams: ExamAttempt[];
  settings: UserSettings;
}

export interface JudgeTestResult {
  id: number;
  name: string;
  status: string;
  label: string;
  detail?: string;
  input?: string;
  actualOutput?: string;
  expectedOutput?: string;
  score: number;
  maxScore: number;
  timeMs: number;
  memoryKb: number;
}

export interface JudgeResponse {
  id?: string;
  provider?: string;
  status: string;
  label: string;
  detail?: string;
  score?: number;
  totalScore?: number;
  maxTimeMs?: number;
  maxMemoryKb?: number;
  compileLog?: string;
  stdout?: string;
  stderr?: string;
  timeMs?: number;
  memoryKb?: number;
  results?: JudgeTestResult[];
  error?: string;
}

export type AppTab = 'dashboard' | 'practice' | 'review' | 'exam' | 'guide' | 'cheatsheet';
