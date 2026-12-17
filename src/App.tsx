import React, { useCallback, useEffect, useState } from 'react';
import { Search, Sun, Moon, Settings } from 'lucide-react';
import type {
  ActiveExamSession,
  AppMode,
  ExamAttempt,
  ExamPresetId,
  ExamTarget,
  FSRSRating,
  Question,
  QuestionBank,
  QuestionRecord,
  StudyGraph,
  UserProgress,
  UserSettings,
} from './types';
import {
  createEmptyProgress,
  loadProgress,
  playFeedbackTone,
  saveProgress,
  saveProgressNow,
  todayKey,
} from './lib/storage';
import { scheduleFSRS } from './lib/fsrs';
import { HomePage } from './modes/HomePage';
import { StudioPage } from './modes/StudioPage';
import { PracticePage, type PracticeFilters } from './modes/PracticePage';
import { ExamPage, type ExamSubTab } from './modes/ExamPage';
import { CommandPalette } from './components/CommandPalette';
import { SettingsModal } from './components/SettingsModal';

interface ParsedRoute {
  mode: AppMode;
  conceptId?: string;
  questionId?: string;
  examSubTab?: ExamSubTab;
}

function parseHash(hash: string): ParsedRoute {
  const clean = (hash || '#/').replace(/^#/, '');
  const [pathPart] = clean.split('?');
  const segs = pathPart.split('/').filter(Boolean);
  if (segs[0] === 'studio') {
    return { mode: 'studio', conceptId: segs[1] || 'u_ptr_ops' };
  }
  if (segs[0] === 'practice') {
    return { mode: 'practice', questionId: segs[1] };
  }
  if (segs[0] === 'exam') {
    const sub = segs[1] === 'dossier' || segs[1] === 'handbook' ? segs[1] : 'mock';
    return { mode: 'exam', examSubTab: sub };
  }
  return { mode: 'home' };
}

function writeHash(path: string) {
  if (window.location.hash !== `#${path}`) {
    window.location.hash = `#${path}`;
  }
}

export default function App() {
  const [graph, setGraph] = useState<StudyGraph | null>(null);
  const [bank, setBank] = useState<QuestionBank | null>(null);
  const [bankError, setBankError] = useState<string | null>(null);
  const [progress, setProgress] = useState<UserProgress>(() => loadProgress());

  const initialRoute = parseHash(window.location.hash);
  const [mode, setMode] = useState<AppMode>(initialRoute.mode);
  const [activeConceptId, setActiveConceptId] = useState<string>(
    initialRoute.conceptId || progress.lastConceptId || 'u_ptr_ops'
  );
  const [activeQuestionId, setActiveQuestionId] = useState<string | null>(
    initialRoute.questionId || progress.lastQuestionId || null
  );
  const [examSubTab, setExamSubTab] = useState<ExamSubTab>(initialRoute.examSubTab || 'mock');
  const [pendingExamPreset, setPendingExamPreset] = useState<ExamPresetId | null>(null);

  const [filters, setFilters] = useState<PracticeFilters>({
    status: 'ALL',
    trackId: 'ALL',
    conceptId: 'ALL',
    setKey: 'ALL',
    qtype: 'ALL',
  });

  const [paletteOpen, setPaletteOpen] = useState(false);
  const [settingsOpen, setSettingsOpen] = useState(false);

  // Apply light/dark theme class on <html>
  useEffect(() => {
    const root = document.documentElement;
    if (progress.settings.theme === 'dark') root.classList.add('dark');
    else root.classList.remove('dark');
  }, [progress.settings.theme]);

  // Debounced local persistence
  useEffect(() => {
    saveProgress(progress);
  }, [progress]);

  // Non-blocking progressive loading: study-graph (~120KB) & bank (~1.6MB) load independently!
  // HomePage & PointerBench are usable IMMEDIATELY on first paint even before either fetch finishes.
  useEffect(() => {
    const baseUrl = (import.meta.env.BASE_URL || './').replace(/\/?$/, '/');

    fetch(`${baseUrl}data/study-graph.json`)
      .then((r) => (r.ok ? r.json() : Promise.reject(new Error(`HTTP ${r.status}`))))
      .then((g: StudyGraph) => setGraph(g))
      .catch(() => {
        // Soft degrade: Home pointer bench remains operational
      });

    fetch(`${baseUrl}data/bank.json`)
      .then((r) => (r.ok ? r.json() : Promise.reject(new Error(`HTTP ${r.status}`))))
      .then((b: QuestionBank) => {
        setBank(b);
        setActiveQuestionId((prev) => prev || b.questions[0]?.id || null);
      })
      .catch(() => {
        setBankError('题库没有加载出来。检查网络后再试一次。');
      });
  }, []);

  // Browser back/forward Hash Router sync
  useEffect(() => {
    const onHashChange = () => {
      const parsed = parseHash(window.location.hash);
      setMode(parsed.mode);
      if (parsed.conceptId) setActiveConceptId(parsed.conceptId);
      if (parsed.questionId) setActiveQuestionId(parsed.questionId);
      if (parsed.examSubTab) setExamSubTab(parsed.examSubTab);
    };
    window.addEventListener('hashchange', onHashChange);
    return () => window.removeEventListener('hashchange', onHashChange);
  }, []);

  // Global Cmd/Ctrl+K search shortcut (disabled during active timed exam!)
  const isExamLive = Boolean(progress.activeExam && !progress.activeExam.submitted);
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (isExamLive) return;
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        setPaletteOpen((v) => !v);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [isExamLive]);

  const navigateMode = useCallback((nextMode: AppMode) => {
    setMode(nextMode);
    if (nextMode === 'home') writeHash('/');
    else if (nextMode === 'studio') writeHash(`/studio/${activeConceptId}`);
    else if (nextMode === 'practice') writeHash(activeQuestionId ? `/practice/${activeQuestionId}` : '/practice');
    else if (nextMode === 'exam') writeHash(`/exam/${examSubTab}`);
    window.scrollTo({ top: 0, behavior: 'auto' });
  }, [activeConceptId, activeQuestionId, examSubTab]);

  const openConcept = useCallback((conceptId: string) => {
    setActiveConceptId(conceptId);
    setMode('studio');
    writeHash(`/studio/${conceptId}`);
    setProgress((prev) => ({ ...prev, lastConceptId: conceptId }));
    window.scrollTo({ top: 0, behavior: 'auto' });
  }, []);

  const openPractice = useCallback((opts?: { qid?: string; qtype?: string; status?: string; conceptId?: string; setKey?: string }) => {
    setFilters((prev) => ({
      status: (opts?.status as PracticeFilters['status']) || (opts?.qid ? 'ALL' : prev.status),
      trackId: 'ALL',
      conceptId: opts?.conceptId || (opts?.qid ? 'ALL' : prev.conceptId),
      setKey: opts?.setKey || (opts?.qid ? 'ALL' : prev.setKey),
      qtype: opts?.qtype || (opts?.qid ? 'ALL' : prev.qtype),
    }));
    if (opts?.qid) {
      setActiveQuestionId(opts.qid);
      writeHash(`/practice/${opts.qid}`);
    } else {
      writeHash('/practice');
    }
    setMode('practice');
    window.scrollTo({ top: 0, behavior: 'auto' });
  }, []);

  const openTrackPractice = useCallback(
    (trackId: 'track_struct' | 'track_recursion' | 'track_pointer') => {
      const tr = graph?.quizLabTracks.find((t) => t.id === trackId);
      const firstId = tr?.questionIds[0];
      setFilters({
        status: 'ALL',
        trackId,
        conceptId: 'ALL',
        setKey: 'ALL',
        qtype: 'ALL',
      });
      if (firstId) {
        setActiveQuestionId(firstId);
        writeHash(`/practice/${firstId}`);
      } else {
        writeHash('/practice');
      }
      setMode('practice');
      window.scrollTo({ top: 0, behavior: 'auto' });
    },
    [graph]
  );

  const openExamWithPreset = useCallback((preset?: ExamPresetId) => {
    setExamSubTab('mock');
    setMode('exam');
    writeHash('/exam/mock');
    if (preset) setPendingExamPreset(preset);
    window.scrollTo({ top: 0, behavior: 'auto' });
  }, []);

  const updateSettings = useCallback((patch: Partial<UserSettings>) => {
    setProgress((prev) => ({
      ...prev,
      settings: { ...prev.settings, ...patch },
    }));
  }, []);

  const bumpDaily = (prev: UserProgress): Record<string, number> => {
    const k = todayKey();
    return { ...prev.dailyActivity, [k]: (prev.dailyActivity[k] || 0) + 1 };
  };

  const ensureRec = (old: QuestionRecord | undefined): QuestionRecord => ({
    status: 'unseen',
    attempts: 0,
    wrongCount: 0,
    updatedAt: Date.now(),
    ...old,
  });

  // Single-attempt canonical-synced objective submission
  const handleSubmitObjective = useCallback(
    (q: Question, userAns: string | string[], isCorrect: boolean) => {
      playFeedbackTone(isCorrect ? 'ok' : 'err', progress.settings.soundEnabled);
      const canonId = q.canonicalId || q.id;
      const syncIds = q.duplicateIds && q.duplicateIds.length > 0 ? q.duplicateIds : [q.id];
      setProgress((prev) => {
        const baseRec = prev.records[canonId] || prev.records[q.id];
        const preFsrs = baseRec?.fsrs;
        const nextFsrs = scheduleFSRS(preFsrs, isCorrect ? 3 : 1);
        const now = Date.now();
        const nextRecords = { ...prev.records };
        for (const id of syncIds) {
          const old = ensureRec(nextRecords[id]);
          nextRecords[id] = {
            ...old,
            status: isCorrect ? 'correct' : 'wrong',
            attempts: old.attempts + (id === canonId || id === q.id ? 1 : 0),
            wrongCount: old.wrongCount + (!isCorrect && (id === canonId || id === q.id) ? 1 : 0),
            lastAnswer: userAns,
            updatedAt: now,
            preAttemptFsrs: preFsrs,
            fsrs: nextFsrs,
          };
        }
        return {
          ...prev,
          lastQuestionId: q.id,
          dailyActivity: bumpDaily(prev),
          records: nextRecords,
        };
      });
    },
    [progress.settings.soundEnabled]
  );

  // Recalculates FSRS cleanly from preAttemptFsrs so manual adjustments NEVER double-step!
  const handleRateFSRS = useCallback((q: Question, rating: FSRSRating) => {
    const canonId = q.canonicalId || q.id;
    const syncIds = q.duplicateIds && q.duplicateIds.length > 0 ? q.duplicateIds : [q.id];
    setProgress((prev) => {
      const baseRec = prev.records[canonId] || prev.records[q.id];
      const nextFsrs = scheduleFSRS(baseRec?.preAttemptFsrs, rating);
      const now = Date.now();
      const nextRecords = { ...prev.records };
      for (const id of syncIds) {
        const old = ensureRec(nextRecords[id]);
        nextRecords[id] = {
          ...old,
          updatedAt: now,
          fsrs: nextFsrs,
        };
      }
      return { ...prev, records: nextRecords };
    });
  }, []);

  const handleRecordCodingResult = useCallback(
    (q: Question, isCorrect: boolean, verdict: string) => {
      playFeedbackTone(isCorrect ? 'ok' : 'err', progress.settings.soundEnabled);
      const canonId = q.canonicalId || q.id;
      const syncIds = q.duplicateIds && q.duplicateIds.length > 0 ? q.duplicateIds : [q.id];
      setProgress((prev) => {
        const baseRec = prev.records[canonId] || prev.records[q.id];
        const preFsrs = baseRec?.fsrs;
        const nextFsrs = scheduleFSRS(preFsrs, isCorrect ? 3 : 1);
        const now = Date.now();
        const nextRecords = { ...prev.records };
        for (const id of syncIds) {
          const old = ensureRec(nextRecords[id]);
          nextRecords[id] = {
            ...old,
            status: isCorrect ? 'correct' : 'wrong',
            attempts: old.attempts + 1,
            wrongCount: old.wrongCount + (isCorrect ? 0 : 1),
            lastJudgeVerdict: verdict,
            updatedAt: now,
            preAttemptFsrs: preFsrs,
            fsrs: nextFsrs,
          };
        }
        return { ...prev, lastQuestionId: q.id, dailyActivity: bumpDaily(prev), records: nextRecords };
      });
    },
    [progress.settings.soundEnabled]
  );

  // Per-question code/blank draft save (never overwrites across distinct templates)
  const handleSaveCode = useCallback((qid: string, code: string) => {
    setProgress((prev) => ({
      ...prev,
      lastQuestionId: qid,
      records: {
        ...prev.records,
        [qid]: { ...ensureRec(prev.records[qid]), lastCode: code, updatedAt: Date.now() },
      },
    }));
  }, []);

  const handleSaveBlanks = useCallback((qid: string, blanks: string[]) => {
    setProgress((prev) => ({
      ...prev,
      lastQuestionId: qid,
      records: {
        ...prev.records,
        [qid]: { ...ensureRec(prev.records[qid]), lastBlanks: blanks, updatedAt: Date.now() },
      },
    }));
  }, []);

  const handleToggleStar = useCallback((q: Question) => {
    const syncIds = q.duplicateIds && q.duplicateIds.length > 0 ? q.duplicateIds : [q.id];
    setProgress((prev) => {
      const curStar = Boolean(prev.records[q.id]?.starred || prev.records[q.canonicalId || q.id]?.starred);
      const nextRecords = { ...prev.records };
      for (const id of syncIds) {
        nextRecords[id] = { ...ensureRec(nextRecords[id]), starred: !curStar, updatedAt: Date.now() };
      }
      return { ...prev, records: nextRecords };
    });
  }, []);

  const handleSaveNote = useCallback((q: Question, note: string) => {
    setProgress((prev) => ({
      ...prev,
      records: {
        ...prev.records,
        [q.id]: { ...ensureRec(prev.records[q.id]), note, updatedAt: Date.now() },
      },
    }));
  }, []);

  const handleUpdateActiveExam = useCallback((session: ActiveExamSession | null) => {
    setProgress((prev) => {
      const next = { ...prev, activeExam: session };
      saveProgressNow(next);
      return next;
    });
  }, []);

  const handleFinishExam = useCallback((attempt: ExamAttempt) => {
    setProgress((prev) => {
      const nextRecords = { ...prev.records };
      for (const wid of attempt.wrongIds) {
        const old = ensureRec(nextRecords[wid]);
        nextRecords[wid] = {
          ...old,
          status: 'wrong',
          attempts: old.attempts + 1,
          wrongCount: old.wrongCount + 1,
          updatedAt: Date.now(),
          preAttemptFsrs: old.fsrs,
          fsrs: scheduleFSRS(old.fsrs, 1),
        };
      }
      return {
        ...prev,
        dailyActivity: bumpDaily(prev),
        records: nextRecords,
        exams: [attempt, ...prev.exams].slice(0, 30),
      };
    });
  }, []);

  const navItems: { id: AppMode; label: string }[] = [
    { id: 'home', label: '首页' },
    { id: 'studio', label: '概念实验' },
    { id: 'practice', label: '练习' },
    { id: 'exam', label: '考试与资料' },
  ];

  return (
    <div className="min-h-screen flex flex-col" style={{ backgroundColor: 'var(--canvas)', color: 'var(--ink)' }}>
      {/* Quiet Responsive Header — clean 2-row on narrow mobile, single 64px row on desktop */}
      {!isExamLive && (
        <header
          className="sticky top-0 z-30 border-b"
          style={{ backgroundColor: 'var(--surface)', borderColor: 'var(--rule)' }}
        >
          <div
            className="mx-auto px-4 sm:px-8 lg:px-12 py-2 md:py-0 md:h-[64px] flex flex-wrap md:flex-nowrap items-center justify-between gap-y-2 gap-x-4"
            style={{ maxWidth: 'var(--studio-max)' }}
          >
            {/* Brand: restrained monograph mark */}
            <button
              type="button"
              onClick={() => navigateMode('home')}
              className="flex items-baseline gap-2.5 cursor-pointer bg-transparent border-none p-0 text-left shrink-0 whitespace-nowrap"
            >
              <span className="text-[17px] font-semibold tracking-[-0.015em]" style={{ color: 'var(--ink)' }}>
                C 程序设计
              </span>
              <span className="hidden sm:inline text-[12.5px]" style={{ color: 'var(--ink-muted)' }}>
                浙江大学 CS1002G
              </span>
            </button>

            {/* Quiet utility tools (right side on row 1 on mobile, far right on desktop) */}
            <div className="flex items-center gap-1.5 shrink-0 md:order-3">
              <button
                type="button"
                onClick={() => setPaletteOpen(true)}
                className="inline-flex items-center gap-2 px-2.5 py-1.5 rounded-[8px] border text-[13.5px] cursor-pointer whitespace-nowrap"
                style={{
                  backgroundColor: 'var(--canvas)',
                  borderColor: 'var(--rule)',
                  color: 'var(--ink-secondary)',
                }}
                aria-label="搜索概念与原题"
              >
                <Search className="w-3.5 h-3.5" />
                <span className="hidden md:inline">搜索</span>
                <span className="hidden md:inline kbd-key">⌘K</span>
              </button>

              <button
                type="button"
                onClick={() =>
                  updateSettings({ theme: progress.settings.theme === 'dark' ? 'light' : 'dark' })
                }
                className="p-2 rounded-[8px] border cursor-pointer"
                style={{
                  backgroundColor: 'var(--surface)',
                  borderColor: 'var(--rule)',
                  color: 'var(--ink-secondary)',
                }}
                aria-label={progress.settings.theme === 'dark' ? '切换到日间纸白模式' : '切换到夜间石板灰模式'}
                title={progress.settings.theme === 'dark' ? '日间纸白模式' : '夜间石板灰模式'}
              >
                {progress.settings.theme === 'dark' ? <Sun className="w-4 h-4" /> : <Moon className="w-4 h-4" />}
              </button>

              <button
                type="button"
                onClick={() => setSettingsOpen(true)}
                className="p-2 rounded-[8px] border cursor-pointer"
                style={{
                  backgroundColor: 'var(--surface)',
                  borderColor: 'var(--rule)',
                  color: 'var(--ink-secondary)',
                }}
                aria-label="打开设置"
                title="阅读与备份设置"
              >
                <Settings className="w-4 h-4" />
              </button>
            </div>

            {/* Strictly 4 primary navigation modes (full-width clean row 2 on mobile, centered on desktop) */}
            <nav
              className="w-full md:w-auto flex items-center justify-between md:justify-center gap-1 sm:gap-2 md:order-2 pt-1.5 md:pt-0 border-t md:border-t-0"
              style={{ borderColor: 'var(--rule)' }}
              aria-label="主导航"
            >
              {navItems.map((item) => {
                const active = mode === item.id;
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => navigateMode(item.id)}
                    aria-current={active ? 'page' : undefined}
                    className="px-2.5 sm:px-3 py-1.5 rounded-[8px] text-[13.5px] sm:text-[14.5px] cursor-pointer transition-colors whitespace-nowrap"
                    style={{
                      backgroundColor: active ? 'var(--selected-bg)' : 'transparent',
                      color: active ? 'var(--selected-fg)' : 'var(--ink-secondary)',
                      fontWeight: active ? 600 : 500,
                    }}
                  >
                    {item.label}
                  </button>
                );
              })}
            </nav>
          </div>
        </header>
      )}

      {/* Main Content */}
      <main className="flex-1">
        {mode === 'home' && (
          <HomePage
            graph={graph}
            bank={bank}
            progress={progress}
            examTarget={progress.settings.examTarget}
            onChangeTarget={(t: ExamTarget) => updateSettings({ examTarget: t })}
            onOpenConcept={openConcept}
            onOpenTrackPractice={openTrackPractice}
            onOpenPractice={openPractice}
            onOpenExam={openExamWithPreset}
          />
        )}

        {mode === 'studio' && (
          <StudioPage
            graph={graph}
            bank={bank}
            activeConceptId={activeConceptId}
            onSelectConcept={openConcept}
            records={progress.records}
            onSubmitObjective={handleSubmitObjective}
            onOpenQuestionInPractice={(qid, cid) => openPractice({ qid, conceptId: cid || 'ALL' })}
          />
        )}

        {mode === 'practice' && (
          bankError ? (
            <div className="mx-auto px-6 py-16 text-center space-y-3" style={{ maxWidth: 'var(--page-max)' }}>
              <p className="text-[15.5px]" style={{ color: 'var(--wrong-fg)' }}>{bankError}</p>
              <button
                type="button"
                onClick={() => window.location.reload()}
                className="px-4 py-2 rounded-[8px] text-[14px] font-medium cursor-pointer"
                style={{ backgroundColor: 'var(--action-bg)', color: 'var(--action-fg)' }}
              >
                重新加载
              </button>
            </div>
          ) : !bank ? (
            <div className="mx-auto px-6 py-16 text-[15px]" style={{ maxWidth: 'var(--page-max)', color: 'var(--ink-secondary)' }}>
              正在加载题库…
            </div>
          ) : (
            <PracticePage
              questions={bank.questions}
              sets={bank.sets}
              graph={graph}
              records={progress.records}
              filters={filters}
              onFiltersChange={setFilters}
              foldDuplicates={progress.settings.foldDuplicates}
              onToggleFoldDuplicates={() =>
                updateSettings({ foldDuplicates: !progress.settings.foldDuplicates })
              }
              activeQuestionId={activeQuestionId}
              onActiveQuestionChange={(id) => {
                setActiveQuestionId(id);
                writeHash(`/practice/${id}`);
                setProgress((prev) => ({ ...prev, lastQuestionId: id }));
              }}
              theme={progress.settings.theme}
              editorFontSize={progress.settings.editorFontSize}
              onEditorFontSizeChange={(n) => updateSettings({ editorFontSize: n })}
              onSubmitObjective={handleSubmitObjective}
              onRecordCodingResult={handleRecordCodingResult}
              onSaveCode={handleSaveCode}
              onSaveBlanks={handleSaveBlanks}
              onToggleStar={handleToggleStar}
              onSaveNote={handleSaveNote}
              onRateFSRS={handleRateFSRS}
              onOpenConcept={openConcept}
            />
          )
        )}

        {mode === 'exam' && (
          <ExamPage
            questions={bank?.questions || []}
            graph={graph}
            records={progress.records}
            examHistory={progress.exams}
            activeExam={progress.activeExam || null}
            onUpdateActiveExam={handleUpdateActiveExam}
            theme={progress.settings.theme}
            editorFontSize={progress.settings.editorFontSize}
            onEditorFontSizeChange={(n) => updateSettings({ editorFontSize: n })}
            initialSubTab={examSubTab}
            autoStartPreset={pendingExamPreset}
            onConsumeAutoStart={() => setPendingExamPreset(null)}
            onFinishExam={handleFinishExam}
            onJumpToQuestion={(qid) => openPractice({ qid })}
            onOpenConcept={openConcept}
          />
        )}
      </main>

      <CommandPalette
        open={paletteOpen}
        onClose={() => setPaletteOpen(false)}
        graph={graph}
        questions={bank?.questions || []}
        sets={bank?.sets || []}
        records={progress.records}
        onSelectConcept={openConcept}
        onSelectQuestion={(q) => openPractice({ qid: q.id })}
        onSelectSet={(setKey) => openPractice({ setKey })}
      />

      <SettingsModal
        open={settingsOpen}
        onClose={() => setSettingsOpen(false)}
        progress={progress}
        onUpdateSettings={updateSettings}
        onImportProgress={(imported) => {
          setProgress({
            ...createEmptyProgress(),
            ...imported,
            settings: { ...createEmptyProgress().settings, ...(imported.settings || {}) },
          });
        }}
        onResetAll={() => {
          const empty = createEmptyProgress();
          setProgress(empty);
          saveProgressNow(empty);
        }}
      />
    </div>
  );
}
