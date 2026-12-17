import type { VisualizerId } from './instruments';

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
  // v2 enriched metadata
  canonicalId?: string;
  duplicateIds?: string[];
  conceptId?: string;
  quizRole?: 'quiz_lab_pointer' | 'quiz_lab_recursion' | 'quiz_lab_struct' | 'quiz_theory' | 'final_lab';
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
    uniqueQuestions?: number;
    duplicateGroups?: number;
    conceptCount?: number;
    topicCounts: Record<string, number>;
    typeCounts: Record<string, number>;
    builtAt: string;
  };
  sets: ProblemSetMeta[];
  questions: Question[];
}

export interface ContrastRow {
  label: string;
  code: string;
  tokenDiff: string;
  result: string;
  why: string;
  standardTag?: 'C99 标准' | 'PTA 应试' | '平台相关' | '未定义行为';
}

export interface VerifiedDemo {
  title: string;
  code: string;
  expectedOutput: string;
  verifiedStdout: string;
  verifiedBy: string;
}

export interface SiblingGroup {
  id: string;
  conceptId: string;
  title: string;
  comparisonFocus: string;
  questionIds: string[];
}

export interface ConceptUnit {
  id: string;
  chapterId: string;
  title: string;
  questionTitle?: string;
  tagline: string;
  quizTag: string;
  visualizerId: VisualizerId | null;
  invariant: string;
  pitfalls: string[];
  contrastRows: ContrastRow[];
  verifiedDemo: VerifiedDemo;
  rawQuestionCount: number;
  uniqueQuestionCount: number;
  foldedDuplicateCount: number;
  canonicalQuestionIds: string[];
  labQuestionIds: string[];
  siblingGroupIds?: string[];
}

export interface StudyChapter {
  id: string;
  order: number;
  title: string;
  shortTitle: string;
  topicName: string;
  quizBadge: string;
  quizPriority: boolean;
  summary: string;
}

export interface QuizLabArchetype {
  name: string;
  pattern: string;
  questionIds: string[];
}

export interface QuizLabTrack {
  id: 'track_pointer' | 'track_recursion' | 'track_struct';
  title: string;
  shortTitle: string;
  accent: string;
  examHint: string;
  topTraps?: string[];
  archetypes: QuizLabArchetype[];
  questionIds: string[];
}

export interface DuplicateGroup {
  canonicalId: string;
  ids: string[];
  occurrences: { id: string; setKey: string; label: string }[];
  type: QuestionType;
  preview: string;
}

export interface ExamDossier {
  course: string;
  teacher: string;
  ta: string;
  nextQuiz: {
    title: string;
    date: string;
    timeText: string;
    source: string;
    theoryScope: string;
    labScope: string;
  };
  finalExam: {
    title: string;
    date: string;
    timeText: string;
    grading: string;
    structure: string;
    scope: string;
  };
  upcomingSchedule: { date: string; event: string; sourceType?: string }[];
  lecture1215Highlights: { title: string; detail: string }[];
}

export interface StudyGraph {
  meta: {
    totalRawQuestions: number;
    totalUniqueQuestions: number;
    foldedDuplicates: number;
    duplicateGroupCount: number;
    chapterCount: number;
    conceptCount: number;
    siblingGroupCount?: number;
    compilerVerified: boolean;
    semanticAuditedBy?: string;
  };
  chapters: StudyChapter[];
  concepts: ConceptUnit[];
  siblingGroups: SiblingGroup[];
  quizLabTracks: QuizLabTrack[];
  duplicateGroups: DuplicateGroup[];
  examDossier: ExamDossier;
}

export type FSRSRating = 1 | 2 | 3 | 4; // 1=没记住, 2=有点吃力, 3=记得, 4=很熟悉

export interface FSRSCard {
  stability: number;
  difficulty: number;
  reps: number;
  lapses: number;
  lastReviewedAt: number;
  dueAt: number;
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
  preAttemptFsrs?: FSRSCard; // Stored before the current attempt so manual rating recalculates once instead of double-stepping
}

export interface ExamAttempt {
  id: string;
  preset: ExamPresetId;
  title: string;
  createdAt: number;
  durationSec: number;
  score: number;
  totalScore: number;
  correctCount: number;
  totalCount: number;
  topicBreakdown: Record<string, { correct: number; total: number }>;
  wrongIds: string[];
}

export type ExamTarget = 'quiz_1223' | 'final_0115';
export type ExamPresetId = 'quiz_theory_40' | 'quiz_lab_30' | 'final_theory_40' | 'final_lab_80' | 'weak_targeted';

export interface ActiveExamSession {
  id: string;
  preset: ExamPresetId;
  title: string;
  isLabExam: boolean;
  paperIds: string[];
  startedAt: number;
  endsAt: number; // Absolute deadline epoch ms — survives reload cleanly
  limitSec: number;
  answers: Record<string, string | string[]>;
  labScores: Record<string, { ac: boolean; verdict: string }>;
  labCodes: Record<string, string>;
  labBlanks: Record<string, string[]>;
  flagged: Record<string, boolean>;
  submitted: boolean;
  result?: ExamAttempt;
}

export interface UserSettings {
  theme: 'light' | 'dark';
  examTarget: ExamTarget;
  examDate: string;
  dailyGoal: number;
  soundEnabled: boolean;
  autoAdvance: boolean;
  foldDuplicates: boolean;
  editorFontSize: number;
  customGroupNotes?: string;
}

export interface UserProgress {
  records: Record<string, QuestionRecord>;
  dailyActivity: Record<string, number>;
  exams: ExamAttempt[];
  settings: UserSettings;
  lastConceptId?: string;
  lastQuestionId?: string;
  activeExam?: ActiveExamSession | null;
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

export type AppMode = 'home' | 'studio' | 'practice' | 'exam';
