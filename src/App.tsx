import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  LayoutDashboard,
  Zap,
  Brain,
  GraduationCap,
  BookMarked,
  Megaphone,
  Search,
  Sun,
  Moon,
  Settings,
  Terminal,
  Loader2,
} from 'lucide-react';
import type { AppTab, ExamAttempt, FSRSRating, Question, QuestionBank, UserProgress, UserSettings } from './types';
import { createEmptyProgress, loadProgress, playFeedbackTone, saveProgress, todayKey } from './lib/storage';
import { scheduleFSRS } from './lib/fsrs';
import { DashboardView } from './components/DashboardView';
import { PracticeView, type PracticeFilters } from './components/PracticeView';
import { ReviewView } from './components/ReviewView';
import { ExamView, type ExamPreset } from './components/ExamView';
import { CourseGuideView } from './components/CourseGuideView';
import { CheatsheetView } from './components/CheatsheetView';
import { CommandPalette } from './components/CommandPalette';
import { SettingsModal } from './components/SettingsModal';

export default function App() {
  const [bank, setBank] = useState<QuestionBank | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [tab, setTab] = useState<AppTab>('dashboard');
  const [progress, setProgress] = useState<UserProgress>(() => loadProgress());
  const [filters, setFilters] = useState<PracticeFilters>({
    setKey: 'ALL',
    topic: 'ALL',
    qtype: 'ALL',
    status: 'ALL',
  });
  const [activeQuestionId, setActiveQuestionId] = useState<string | null>(null);
  const [paletteOpen, setPaletteOpen] = useState(false);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [pendingExamPreset, setPendingExamPreset] = useState<ExamPreset | null>(null);

  // Apply theme class to document root
  useEffect(() => {
    const root = document.documentElement;
    if (progress.settings.theme === 'dark') root.classList.add('dark');
    else root.classList.remove('dark');
  }, [progress.settings.theme]);

  // Persist progress cleanly
  useEffect(() => {
    saveProgress(progress);
  }, [progress]);

  // Load unified 769-question bank (works cleanly on both root domain & GitHub Pages subpath)
  useEffect(() => {
    const baseUrl = (import.meta.env.BASE_URL || './').replace(/\/?$/, '/');
    fetch(`${baseUrl}data/bank.json`)
      .then((r) => {
        if (!r.ok) throw new Error(`HTTP ${r.status}`);
        return r.json();
      })
      .then((data: QuestionBank) => {
        setBank(data);
        if (data.questions.length > 0) {
          setActiveQuestionId((prev) => prev || data.questions[0].id);
        }
      })
      .catch((e) => setLoadError(String(e)));
  }, []);

  // Global Cmd/Ctrl + K command palette
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        setPaletteOpen((v) => !v);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  const updateSettings = useCallback((patch: Partial<UserSettings>) => {
    setProgress((prev) => ({
      ...prev,
      settings: { ...prev.settings, ...patch },
    }));
  }, []);

  const bumpDailyActivity = (prev: UserProgress): Record<string, number> => {
    const k = todayKey();
    return { ...prev.dailyActivity, [k]: (prev.dailyActivity[k] || 0) + 1 };
  };

  const handleSubmitObjective = useCallback(
    (q: Question, userAns: string | string[], isCorrect: boolean) => {
      playFeedbackTone(isCorrect ? 'ok' : 'err', progress.settings.soundEnabled);
      setProgress((prev) => {
        const old = prev.records[q.id];
        const autoRating: FSRSRating = isCorrect ? 3 : 1;
        return {
          ...prev,
          dailyActivity: bumpDailyActivity(prev),
          records: {
            ...prev.records,
            [q.id]: {
              ...old,
              status: isCorrect ? 'correct' : 'wrong',
              attempts: (old?.attempts || 0) + 1,
              wrongCount: (old?.wrongCount || 0) + (isCorrect ? 0 : 1),
              lastAnswer: userAns,
              updatedAt: Date.now(),
              fsrs: scheduleFSRS(old?.fsrs, autoRating),
            },
          },
        };
      });
    },
    [progress.settings.soundEnabled]
  );

  const handleRecordCodingResult = useCallback(
    (q: Question, isCorrect: boolean, verdict: string) => {
      playFeedbackTone(isCorrect ? 'ok' : 'err', progress.settings.soundEnabled);
      setProgress((prev) => {
        const old = prev.records[q.id];
        return {
          ...prev,
          dailyActivity: bumpDailyActivity(prev),
          records: {
            ...prev.records,
            [q.id]: {
              ...old,
              status: isCorrect ? 'correct' : 'wrong',
              attempts: (old?.attempts || 0) + 1,
              wrongCount: (old?.wrongCount || 0) + (isCorrect ? 0 : 1),
              lastJudgeVerdict: verdict,
              updatedAt: Date.now(),
              fsrs: scheduleFSRS(old?.fsrs, isCorrect ? 3 : 1),
            },
          },
        };
      });
    },
    [progress.settings.soundEnabled]
  );

  const ensureRec = (old: UserProgress['records'][string] | undefined) => ({
    status: 'unseen' as const,
    attempts: 0,
    wrongCount: 0,
    ...old,
  });

  const handleSaveCode = useCallback((qid: string, code: string) => {
    setProgress((prev) => ({
      ...prev,
      records: {
        ...prev.records,
        [qid]: {
          ...ensureRec(prev.records[qid]),
          lastCode: code,
          updatedAt: Date.now(),
        },
      },
    }));
  }, []);

  const handleSaveBlanks = useCallback((qid: string, blanks: string[]) => {
    setProgress((prev) => ({
      ...prev,
      records: {
        ...prev.records,
        [qid]: {
          ...ensureRec(prev.records[qid]),
          lastBlanks: blanks,
          updatedAt: Date.now(),
        },
      },
    }));
  }, []);

  const handleToggleStar = useCallback((qid: string) => {
    setProgress((prev) => {
      const old = ensureRec(prev.records[qid]);
      return {
        ...prev,
        records: {
          ...prev.records,
          [qid]: {
            ...old,
            starred: !old.starred,
            updatedAt: Date.now(),
          },
        },
      };
    });
  }, []);

  const handleSaveNote = useCallback((qid: string, note: string) => {
    setProgress((prev) => ({
      ...prev,
      records: {
        ...prev.records,
        [qid]: {
          ...ensureRec(prev.records[qid]),
          note,
          updatedAt: Date.now(),
        },
      },
    }));
  }, []);

  const handleRateFSRS = useCallback((qid: string, rating: FSRSRating) => {
    setProgress((prev) => {
      const old = prev.records[qid];
      return {
        ...prev,
        records: {
          ...prev.records,
          [qid]: {
            ...ensureRec(old),
            status: old?.status && old.status !== 'unseen' ? old.status : 'correct',
            attempts: Math.max(1, old?.attempts || 0),
            updatedAt: Date.now(),
            fsrs: scheduleFSRS(old?.fsrs, rating),
          },
        },
      };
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
          fsrs: scheduleFSRS(old.fsrs, 1),
        };
      }
      const k = todayKey();
      return {
        ...prev,
        dailyActivity: { ...prev.dailyActivity, [k]: (prev.dailyActivity[k] || 0) + attempt.totalCount },
        records: nextRecords,
        exams: [attempt, ...prev.exams].slice(0, 30),
      };
    });
  }, []);

  const dueCount = useMemo(() => {
    const now = Date.now();
    return Object.values(progress.records).filter((r) => r.fsrs && r.fsrs.dueAt <= now).length;
  }, [progress.records]);

  const jumpToQuestion = (q: Question, statusFilter = 'ALL') => {
    setFilters({ setKey: 'ALL', topic: 'ALL', qtype: 'ALL', status: statusFilter });
    setActiveQuestionId(q.id);
    setTab('practice');
  };

  if (loadError) {
    return (
      <div className="min-h-screen flex items-center justify-center p-6">
        <div className="max-w-md text-center space-y-2">
          <h1 className="text-lg font-bold">题库加载失败</h1>
          <p className="text-xs font-mono" style={{ color: 'var(--err)' }}>{loadError}</p>
        </div>
      </div>
    );
  }

  if (!bank) {
    return (
      <div className="min-h-screen flex flex-col items-center justify-center gap-3">
        <Loader2 className="w-7 h-7 animate-spin" style={{ color: 'var(--brand)' }} />
        <p className="text-sm font-medium" style={{ color: 'var(--ink-secondary)' }}>
          正在加载浙大 C 程序设计全册 22 套 · 769 道真题库…
        </p>
      </div>
    );
  }

  const navItems: { id: AppTab; label: string; icon: React.ComponentType<{ className?: string }>; badge?: number }[] = [
    { id: 'dashboard', label: '总览看板', icon: LayoutDashboard },
    { id: 'practice', label: '极速刷题', icon: Zap },
    { id: 'review', label: '智能复习', icon: Brain, badge: dueCount || undefined },
    { id: 'exam', label: '模拟考场', icon: GraduationCap },
    { id: 'guide', label: '考情与资料', icon: Megaphone },
    { id: 'cheatsheet', label: '考前速记', icon: BookMarked },
  ];

  return (
    <div className="min-h-screen flex flex-col">
      {/* Top Navigation Shell */}
      <header
        className="sticky top-0 z-30 h-14 border-b px-3 sm:px-6 flex items-center justify-between gap-3"
        style={{
          backgroundColor: progress.settings.theme === 'dark' ? 'rgba(11, 15, 21, 0.88)' : 'rgba(247, 246, 242, 0.88)',
          backdropFilter: 'blur(12px)',
          borderColor: 'var(--border-subtle)',
        }}
      >
        {/* Brand */}
        <button
          onClick={() => setTab('dashboard')}
          className="flex items-center gap-2.5 shrink-0 cursor-pointer"
        >
          <div
            className="w-8 h-8 rounded-lg flex items-center justify-center text-white font-mono font-extrabold text-sm shadow-sm"
            style={{ backgroundColor: 'var(--brand)' }}
          >
            C
          </div>
          <div className="hidden sm:block text-left leading-tight">
            <div className="text-sm font-extrabold tracking-tight" style={{ color: 'var(--ink-primary)' }}>
              C·Master
            </div>
            <div className="text-[10px] font-medium" style={{ color: 'var(--ink-muted)' }}>
              浙大 PTA 全册期末工坊
            </div>
          </div>
        </button>

        {/* Primary Tabs */}
        <nav className="flex items-center gap-1 overflow-x-auto no-scrollbar">
          {navItems.map((item) => {
            const Icon = item.icon;
            const active = tab === item.id;
            return (
              <button
                key={item.id}
                onClick={() => setTab(item.id)}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs sm:text-[13px] font-semibold transition-all whitespace-nowrap cursor-pointer"
                style={{
                  backgroundColor: active ? 'var(--brand-soft)' : 'transparent',
                  color: active ? 'var(--brand-ink)' : 'var(--ink-secondary)',
                }}
              >
                <Icon className="w-4 h-4" />
                <span>{item.label}</span>
                {item.badge !== undefined && (
                  <span
                    className="px-1.5 py-0.2 rounded-full text-[10px] font-mono font-bold text-white"
                    style={{ backgroundColor: 'var(--accent)' }}
                  >
                    {item.badge}
                  </span>
                )}
              </button>
            );
          })}
        </nav>

        {/* Right Utility Controls */}
        <div className="flex items-center gap-1.5 shrink-0">
          <button
            onClick={() => setPaletteOpen(true)}
            className="inline-flex items-center gap-2 px-2.5 py-1.5 rounded-lg border text-xs transition-colors cursor-pointer"
            style={{
              backgroundColor: 'var(--bg-surface)',
              borderColor: 'var(--border-strong)',
              color: 'var(--ink-muted)',
            }}
            title="全站毫秒级检索 (Ctrl+K)"
          >
            <Search className="w-3.5 h-3.5" />
            <span className="hidden md:inline">搜题 / 知识点</span>
            <span className="kbd-badge hidden sm:inline-flex">⌘K</span>
          </button>

          <span
            className="hidden xl:inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-[11px] font-mono"
            style={{ backgroundColor: 'var(--ok-soft)', color: 'var(--ok)' }}
            title="云端三引擎冗余 GCC C99 在线编译判题就绪"
          >
            <Terminal className="w-3 h-3" />
            GCC C99
          </span>

          <button
            onClick={() => updateSettings({ theme: progress.settings.theme === 'dark' ? 'light' : 'dark' })}
            className="p-2 rounded-lg border cursor-pointer"
            style={{ backgroundColor: 'var(--bg-surface)', borderColor: 'var(--border-subtle)', color: 'var(--ink-secondary)' }}
            title="切换护眼纸感浅色 / 深夜聚焦暗色"
          >
            {progress.settings.theme === 'dark' ? <Sun className="w-4 h-4" /> : <Moon className="w-4 h-4" />}
          </button>

          <button
            onClick={() => setSettingsOpen(true)}
            className="p-2 rounded-lg border cursor-pointer"
            style={{ backgroundColor: 'var(--bg-surface)', borderColor: 'var(--border-subtle)', color: 'var(--ink-secondary)' }}
            title="偏好设置与进度备份"
          >
            <Settings className="w-4 h-4" />
          </button>
        </div>
      </header>

      {/* Main Content */}
      <main className="flex-1">
        {tab === 'dashboard' && (
          <DashboardView
            bank={bank}
            progress={progress}
            onStartSet={(setKey) => {
              setFilters({ setKey, topic: 'ALL', qtype: 'ALL', status: 'ALL' });
              const first = bank.questions.find((q) => q.setKey === setKey);
              if (first) setActiveQuestionId(first.id);
              setTab('practice');
            }}
            onStartTopic={(topic) => {
              setFilters({ setKey: 'ALL', topic, qtype: 'ALL', status: 'ALL' });
              const first = bank.questions.find((q) => q.topic === topic);
              if (first) setActiveQuestionId(first.id);
              setTab('practice');
            }}
            onStartReview={() => setTab('review')}
            onStartExam={() => setTab('exam')}
            onOpenGuide={() => setTab('guide')}
            onQuickSprint={(mode) => {
              if (mode === 'coding') {
                setFilters({ setKey: 'ALL', topic: 'ALL', qtype: 'coding_all', status: 'ALL' });
              } else if (mode === 'wrong') {
                setFilters({ setKey: 'ALL', topic: 'ALL', qtype: 'ALL', status: 'wrong' });
              } else {
                setFilters({ setKey: 'ALL', topic: 'ALL', qtype: 'ALL', status: 'unseen' });
              }
              setTab('practice');
            }}
            onUpdateExamDate={(examDate) => updateSettings({ examDate })}
          />
        )}

        {tab === 'practice' && (
          <PracticeView
            questions={bank.questions}
            sets={bank.sets}
            records={progress.records}
            filters={filters}
            onFiltersChange={setFilters}
            activeQuestionId={activeQuestionId}
            onActiveQuestionChange={setActiveQuestionId}
            theme={progress.settings.theme}
            editorFontSize={progress.settings.editorFontSize}
            onEditorFontSizeChange={(editorFontSize) => updateSettings({ editorFontSize })}
            autoAdvance={progress.settings.autoAdvance}
            onSubmitObjective={handleSubmitObjective}
            onRecordCodingResult={handleRecordCodingResult}
            onSaveCode={handleSaveCode}
            onSaveBlanks={handleSaveBlanks}
            onToggleStar={handleToggleStar}
            onSaveNote={handleSaveNote}
            onRateFSRS={handleRateFSRS}
          />
        )}

        {tab === 'review' && (
          <ReviewView
            questions={bank.questions}
            records={progress.records}
            onJumpToQuestion={(q, st) => jumpToQuestion(q, st || 'ALL')}
            onLaunchQueue={(st) => {
              setFilters({ setKey: 'ALL', topic: 'ALL', qtype: 'ALL', status: st });
              setTab('practice');
            }}
          />
        )}

        {tab === 'exam' && (
          <ExamView
            questions={bank.questions}
            records={progress.records}
            examHistory={progress.exams}
            theme={progress.settings.theme}
            editorFontSize={progress.settings.editorFontSize}
            onEditorFontSizeChange={(editorFontSize) => updateSettings({ editorFontSize })}
            autoStartPreset={pendingExamPreset}
            onConsumeAutoStart={() => setPendingExamPreset(null)}
            onFinishExam={handleFinishExam}
            onJumpToQuestion={(q) => jumpToQuestion(q, 'ALL')}
          />
        )}

        {tab === 'guide' && (
          <CourseGuideView
            questions={bank.questions}
            customGroupNotes={progress.settings.customGroupNotes || ''}
            onUpdateCustomNotes={(customGroupNotes) => updateSettings({ customGroupNotes })}
            onJumpToSet={(setKey) => {
              setFilters({ setKey, topic: 'ALL', qtype: 'ALL', status: 'ALL' });
              const first = bank.questions.find((q) => q.setKey === setKey);
              if (first) setActiveQuestionId(first.id);
              setTab('practice');
            }}
            onJumpToQuestion={(q) => jumpToQuestion(q, 'ALL')}
            onStartTheoryExam={() => {
              setPendingExamPreset('theory_40');
              setTab('exam');
            }}
            onStartLabExam={() => {
              setPendingExamPreset('lab_80');
              setTab('exam');
            }}
          />
        )}

        {tab === 'cheatsheet' && (
          <CheatsheetView questions={bank.questions} onJumpToQuestion={(q) => jumpToQuestion(q, 'ALL')} />
        )}
      </main>

      <CommandPalette
        open={paletteOpen}
        onClose={() => setPaletteOpen(false)}
        questions={bank.questions}
        sets={bank.sets}
        records={progress.records}
        onSelectQuestion={(q) => jumpToQuestion(q, 'ALL')}
        onSelectSet={(setKey) => {
          setFilters({ setKey, topic: 'ALL', qtype: 'ALL', status: 'ALL' });
          const first = bank.questions.find((q) => q.setKey === setKey);
          if (first) setActiveQuestionId(first.id);
          setTab('practice');
        }}
      />

      <SettingsModal
        open={settingsOpen}
        onClose={() => setSettingsOpen(false)}
        progress={progress}
        onUpdateSettings={updateSettings}
        onImportProgress={(p) => setProgress(p)}
        onResetAll={() => setProgress(createEmptyProgress())}
      />
    </div>
  );
}
