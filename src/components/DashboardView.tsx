import React, { useMemo } from 'react';
import {
  Flame,
  Target,
  Brain,
  Trophy,
  ArrowRight,
  Clock,
  CheckCircle2,
  AlertTriangle,
  Sparkles,
  Code2,
  BookOpen,
} from 'lucide-react';
import type { QuestionBank, UserProgress } from '../types';
import { computeStreak, todayKey } from '../lib/storage';

interface DashboardViewProps {
  bank: QuestionBank;
  progress: UserProgress;
  onStartSet: (setKey: string) => void;
  onStartTopic: (topic: string) => void;
  onStartReview: () => void;
  onStartExam: () => void;
  onOpenGuide: () => void;
  onQuickSprint: (mode: 'unseen' | 'coding' | 'wrong') => void;
  onUpdateExamDate: (date: string) => void;
}

const TOPICS_ORDER = [
  '语法基础与表达式',
  '分支与循环',
  '函数与递归',
  '数组与字符串',
  '指针专题',
  '结构体与链表',
  '综合程序补全',
];

export const DashboardView: React.FC<DashboardViewProps> = ({
  bank,
  progress,
  onStartSet,
  onStartTopic,
  onStartReview,
  onStartExam,
  onOpenGuide,
  onQuickSprint,
  onUpdateExamDate,
}) => {
  const stats = useMemo(() => {
    const now = Date.now();
    let answered = 0;
    let correct = 0;
    let wrong = 0;
    let dueCount = 0;
    let starredCount = 0;

    const topicStats: Record<string, { total: number; answered: number; correct: number; wrong: number }> = {};
    const setStats: Record<string, { total: number; answered: number; correct: number; wrong: number }> = {};

    for (const q of bank.questions) {
      if (!topicStats[q.topic]) topicStats[q.topic] = { total: 0, answered: 0, correct: 0, wrong: 0 };
      if (!setStats[q.setKey]) setStats[q.setKey] = { total: 0, answered: 0, correct: 0, wrong: 0 };
      topicStats[q.topic].total++;
      setStats[q.setKey].total++;

      const rec = progress.records[q.id];
      if (rec) {
        if (rec.starred) starredCount++;
        if (rec.status !== 'unseen') {
          answered++;
          topicStats[q.topic].answered++;
          setStats[q.setKey].answered++;
        }
        if (rec.status === 'correct') {
          correct++;
          topicStats[q.topic].correct++;
          setStats[q.setKey].correct++;
        } else if (rec.status === 'wrong') {
          wrong++;
          topicStats[q.topic].wrong++;
          setStats[q.setKey].wrong++;
        }
        if (rec.fsrs && rec.fsrs.dueAt <= now) {
          dueCount++;
        }
      }
    }

    const todayDone = progress.dailyActivity[todayKey()] || 0;
    const streak = computeStreak(progress.dailyActivity);
    const total = bank.questions.length;
    const masteryPct = total > 0 ? Math.round((correct / total) * 100) : 0;
    const accuracyPct = answered > 0 ? Math.round((correct / answered) * 100) : 0;

    // Days left until examDate (guarded against empty/invalid date input)
    const examMs = progress.settings.examDate ? new Date(`${progress.settings.examDate}T09:00:00`).getTime() : NaN;
    const daysLeft = Number.isFinite(examMs) ? Math.max(0, Math.ceil((examMs - now) / (24 * 60 * 60 * 1000))) : 0;

    // Weakest topic (lowest accuracy among topics with >=1 wrong or lowest completion)
    let weakestTopic = '指针专题';
    let lowestScore = 999;
    for (const t of TOPICS_ORDER) {
      const st = topicStats[t];
      if (!st || st.total === 0) continue;
      const ratio = st.correct / st.total - st.wrong * 0.03;
      if (ratio < lowestScore) {
        lowestScore = ratio;
        weakestTopic = t;
      }
    }

    // Last 28 days activity heatmap
    const heatmap: { date: string; count: number }[] = [];
    const cur = new Date();
    for (let i = 27; i >= 0; i--) {
      const d = new Date(cur);
      d.setDate(d.getDate() - i);
      const k = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
      heatmap.push({ date: k, count: progress.dailyActivity[k] || 0 });
    }

    return {
      total,
      answered,
      correct,
      wrong,
      dueCount,
      starredCount,
      todayDone,
      streak,
      masteryPct,
      accuracyPct,
      daysLeft,
      weakestTopic,
      topicStats,
      setStats,
      heatmap,
    };
  }, [bank, progress]);

  const dailyPct = Math.min(100, Math.round((stats.todayDone / Math.max(1, progress.settings.dailyGoal)) * 100));

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 py-6 space-y-6">
      {/* Hero Banner */}
      <section
        className="rounded-2xl p-6 sm:p-7 border relative overflow-hidden"
        style={{
          backgroundColor: 'var(--bg-surface)',
          borderColor: 'var(--border-subtle)',
          boxShadow: 'var(--shadow-card)',
        }}
      >
        <div
          className="absolute right-0 top-0 w-72 h-72 rounded-full pointer-events-none opacity-[0.07] -translate-y-1/3 translate-x-1/4"
          style={{ background: 'radial-gradient(circle, var(--brand) 0%, transparent 70%)' }}
        />
        <div className="relative flex flex-col lg:flex-row lg:items-center justify-between gap-6">
          <div className="space-y-2.5 max-w-2xl">
            <div className="inline-flex items-center gap-2 text-xs font-semibold px-2.5 py-1 rounded-full"
              style={{ backgroundColor: 'var(--brand-soft)', color: 'var(--brand-ink)' }}>
              <Sparkles className="w-3.5 h-3.5" />
              <span>浙江大学 · 2026 秋冬 C 程序设计基础（倪王泽）全册 22 套 · {stats.total} 题</span>
            </div>
            <h1 className="text-2xl sm:text-3xl font-bold tracking-tight" style={{ color: 'var(--ink-primary)' }}>
              期末冲刺指挥台
            </h1>
            <p className="text-sm sm:text-[15px]" style={{ color: 'var(--ink-secondary)' }}>
              已完整收录题集 1、作业 01–12、练习 02–10 全套原题与逐题精解，支持云端真实 GCC 9.2/14.2 判题与 FSRS 艾宾浩斯遗忘曲线调度。
            </p>
            <div className="flex flex-wrap items-center gap-2.5 pt-1">
              <button
                onClick={() => onQuickSprint('unseen')}
                className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl text-sm font-semibold text-white transition-all hover:opacity-95 active:scale-[0.99] cursor-pointer"
                style={{ backgroundColor: 'var(--brand)' }}
              >
                <span>继续刷未做题</span>
                <ArrowRight className="w-4 h-4" />
              </button>
              <button
                onClick={() => onQuickSprint('coding')}
                className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl text-sm font-semibold border transition-colors cursor-pointer"
                style={{
                  backgroundColor: 'var(--bg-subtle)',
                  borderColor: 'var(--border-strong)',
                  color: 'var(--ink-primary)',
                }}
              >
                <Code2 className="w-4 h-4" style={{ color: 'var(--accent)' }} />
                <span>编程 / 函数 / 程序填空专项</span>
              </button>
              <button
                onClick={onStartExam}
                className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl text-sm font-semibold border transition-colors cursor-pointer"
                style={{
                  backgroundColor: 'transparent',
                  borderColor: 'var(--border-strong)',
                  color: 'var(--ink-primary)',
                }}
              >
                <Clock className="w-4 h-4" style={{ color: 'var(--brand)' }} />
                <span>开启全真期末模拟考</span>
              </button>
            </div>
          </div>

          {/* Exam Countdown + Daily Goal Card */}
          <div className="flex flex-row sm:flex-row gap-3 shrink-0">
            <div
              className="rounded-xl p-4 border min-w-[148px] flex flex-col justify-between"
              style={{ backgroundColor: 'var(--bg-canvas)', borderColor: 'var(--border-subtle)' }}
            >
              <div className="flex items-center justify-between text-xs" style={{ color: 'var(--ink-muted)' }}>
                <span>期末倒计时</span>
                <Clock className="w-3.5 h-3.5" style={{ color: 'var(--accent)' }} />
              </div>
              <div className="my-1.5 flex items-baseline gap-1">
                <span className="text-3xl font-bold font-mono" style={{ color: 'var(--accent)' }}>
                  {stats.daysLeft}
                </span>
                <span className="text-xs font-medium" style={{ color: 'var(--ink-secondary)' }}>天</span>
              </div>
              <input
                type="date"
                value={progress.settings.examDate}
                onChange={(e) => onUpdateExamDate(e.target.value)}
                title="点击修改你的期末考试日期"
                className="text-[11px] font-mono bg-transparent border-none outline-none p-0 cursor-pointer"
                style={{ color: 'var(--ink-muted)' }}
              />
            </div>

            <div
              className="rounded-xl p-4 border min-w-[155px] flex flex-col justify-between"
              style={{ backgroundColor: 'var(--bg-canvas)', borderColor: 'var(--border-subtle)' }}
            >
              <div className="flex items-center justify-between text-xs" style={{ color: 'var(--ink-muted)' }}>
                <span>今日目标</span>
                <Target className="w-3.5 h-3.5" style={{ color: 'var(--brand)' }} />
              </div>
              <div className="my-1.5 flex items-baseline gap-1.5">
                <span className="text-3xl font-bold font-mono" style={{ color: 'var(--brand)' }}>
                  {stats.todayDone}
                </span>
                <span className="text-xs font-mono" style={{ color: 'var(--ink-muted)' }}>
                  / {progress.settings.dailyGoal} 题
                </span>
              </div>
              <div className="w-full h-1.5 rounded-full overflow-hidden" style={{ backgroundColor: 'var(--border-subtle)' }}>
                <div
                  className="h-full rounded-full transition-all duration-500"
                  style={{ width: `${dailyPct}%`, backgroundColor: 'var(--brand)' }}
                />
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* Official Exam Notice Strip (CS1002G Ni Wangze) */}
      <section
        onClick={onOpenGuide}
        className="rounded-xl px-4 py-3 border flex flex-col sm:flex-row sm:items-center justify-between gap-2 cursor-pointer transition-colors hover:border-[var(--accent)]"
        style={{ backgroundColor: 'var(--accent-soft)', borderColor: 'var(--accent)' }}
      >
        <div className="flex flex-wrap items-center gap-2 text-xs">
          <span className="font-bold px-2 py-0.5 rounded text-white" style={{ backgroundColor: 'var(--accent)' }}>
            本班正式考情
          </span>
          <span className="font-semibold" style={{ color: 'var(--ink-primary)' }}>
            2027-01-15（周五）13:00–15:00 紫金港机房闭卷机考：40分钟理论（设最低斩杀线）+ 80分钟实验（2程序填空+1编程）· 平时50%+期末50%
          </span>
        </div>
        <span className="text-xs font-bold shrink-0" style={{ color: 'var(--accent)' }}>
          查看完整考纲与作业 DDL →
        </span>
      </section>

      {/* 4 Key KPI Tiles */}
      <section className="grid grid-cols-2 lg:grid-cols-4 gap-3.5">
        <div
          className="rounded-xl p-4 border"
          style={{ backgroundColor: 'var(--bg-surface)', borderColor: 'var(--border-subtle)', boxShadow: 'var(--shadow-card)' }}
        >
          <div className="flex items-center justify-between text-xs" style={{ color: 'var(--ink-muted)' }}>
            <span>全册掌握度</span>
            <Trophy className="w-4 h-4" style={{ color: 'var(--ok)' }} />
          </div>
          <div className="mt-2 flex items-baseline gap-2">
            <span className="text-2xl font-bold font-mono">{stats.masteryPct}%</span>
            <span className="text-xs font-mono" style={{ color: 'var(--ink-muted)' }}>
              {stats.correct} / {stats.total}
            </span>
          </div>
          <div className="mt-1 text-xs" style={{ color: 'var(--ink-secondary)' }}>
            已做 {stats.answered} 题 · 正确率 {stats.accuracyPct}%
          </div>
        </div>

        <button
          onClick={onStartReview}
          className="text-left rounded-xl p-4 border transition-all hover:border-[var(--brand)] cursor-pointer"
          style={{ backgroundColor: 'var(--bg-surface)', borderColor: 'var(--border-subtle)', boxShadow: 'var(--shadow-card)' }}
        >
          <div className="flex items-center justify-between text-xs" style={{ color: 'var(--ink-muted)' }}>
            <span>FSRS 待复习队列</span>
            <Brain className="w-4 h-4" style={{ color: 'var(--brand)' }} />
          </div>
          <div className="mt-2 flex items-baseline gap-2">
            <span className="text-2xl font-bold font-mono" style={{ color: stats.dueCount > 0 ? 'var(--brand)' : 'var(--ink-primary)' }}>
              {stats.dueCount}
            </span>
            <span className="text-xs" style={{ color: 'var(--ink-muted)' }}>道到期</span>
          </div>
          <div className="mt-1 text-xs" style={{ color: 'var(--brand-ink)' }}>
            点击进入遗忘曲线复习 →
          </div>
        </button>

        <button
          onClick={() => onQuickSprint('wrong')}
          className="text-left rounded-xl p-4 border transition-all hover:border-[var(--err)] cursor-pointer"
          style={{ backgroundColor: 'var(--bg-surface)', borderColor: 'var(--border-subtle)', boxShadow: 'var(--shadow-card)' }}
        >
          <div className="flex items-center justify-between text-xs" style={{ color: 'var(--ink-muted)' }}>
            <span>当前错题本</span>
            <AlertTriangle className="w-4 h-4" style={{ color: 'var(--err)' }} />
          </div>
          <div className="mt-2 flex items-baseline gap-2">
            <span className="text-2xl font-bold font-mono" style={{ color: stats.wrong > 0 ? 'var(--err)' : 'var(--ink-primary)' }}>
              {stats.wrong}
            </span>
            <span className="text-xs" style={{ color: 'var(--ink-muted)' }}>题待攻克</span>
          </div>
          <div className="mt-1 text-xs" style={{ color: 'var(--ink-secondary)' }}>
            已收藏 {stats.starredCount} 道重点题
          </div>
        </button>

        <div
          className="rounded-xl p-4 border"
          style={{ backgroundColor: 'var(--bg-surface)', borderColor: 'var(--border-subtle)', boxShadow: 'var(--shadow-card)' }}
        >
          <div className="flex items-center justify-between text-xs" style={{ color: 'var(--ink-muted)' }}>
            <span>连续冲刺天数</span>
            <Flame className="w-4 h-4" style={{ color: 'var(--accent)' }} />
          </div>
          <div className="mt-2 flex items-baseline gap-2">
            <span className="text-2xl font-bold font-mono">{stats.streak}</span>
            <span className="text-xs" style={{ color: 'var(--ink-muted)' }}>天 Streak</span>
          </div>
          <div className="mt-2 flex items-center gap-[3px]">
            {stats.heatmap.slice(-14).map((cell) => {
              const lvl =
                cell.count === 0 ? 0 : cell.count < 10 ? 1 : cell.count < 25 ? 2 : 3;
              const bg =
                lvl === 0
                  ? 'var(--bg-subtle)'
                  : lvl === 1
                  ? 'rgba(14,107,107,0.32)'
                  : lvl === 2
                  ? 'rgba(14,107,107,0.65)'
                  : 'var(--brand)';
              return (
                <div
                  key={cell.date}
                  title={`${cell.date}: ${cell.count} 题`}
                  className="h-3 flex-1 rounded-[3px]"
                  style={{ backgroundColor: bg }}
                />
              );
            })}
          </div>
        </div>
      </section>

      {/* Topic Mastery Breakdown */}
      <section
        className="rounded-2xl p-5 sm:p-6 border"
        style={{ backgroundColor: 'var(--bg-surface)', borderColor: 'var(--border-subtle)', boxShadow: 'var(--shadow-card)' }}
      >
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 mb-4">
          <div>
            <h2 className="text-base font-bold" style={{ color: 'var(--ink-primary)' }}>
              期末七大核心考纲掌握图谱
            </h2>
            <p className="text-xs mt-0.5" style={{ color: 'var(--ink-muted)' }}>
              点击任意专题直接进入专项突击；建议优先强化「{stats.weakestTopic}」
            </p>
          </div>
          <button
            onClick={() => onStartTopic(stats.weakestTopic)}
            className="self-start sm:self-auto text-xs font-semibold px-3 py-1.5 rounded-lg transition-colors cursor-pointer"
            style={{ backgroundColor: 'var(--accent-soft)', color: 'var(--accent)' }}
          >
            一键突击薄弱专题：{stats.weakestTopic} →
          </button>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-3">
          {TOPICS_ORDER.map((topic) => {
            const st = stats.topicStats[topic] || { total: 0, answered: 0, correct: 0, wrong: 0 };
            const pct = st.total > 0 ? Math.round((st.correct / st.total) * 100) : 0;
            const wrongPct = st.total > 0 ? Math.round((st.wrong / st.total) * 100) : 0;
            return (
              <button
                key={topic}
                onClick={() => onStartTopic(topic)}
                className="text-left p-3.5 rounded-xl border transition-all hover:border-[var(--brand)] hover:-translate-y-0.5 cursor-pointer"
                style={{ backgroundColor: 'var(--bg-canvas)', borderColor: 'var(--border-subtle)' }}
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="text-sm font-semibold truncate" style={{ color: 'var(--ink-primary)' }}>
                    {topic}
                  </span>
                  <span className="text-xs font-mono font-semibold" style={{ color: 'var(--brand)' }}>
                    {pct}%
                  </span>
                </div>
                <div className="mt-2.5 w-full h-1.5 rounded-full overflow-hidden flex" style={{ backgroundColor: 'var(--border-subtle)' }}>
                  <div style={{ width: `${pct}%`, backgroundColor: 'var(--ok)' }} />
                  <div style={{ width: `${wrongPct}%`, backgroundColor: 'var(--err)' }} />
                </div>
                <div className="mt-2 flex items-center justify-between text-[11px] font-mono" style={{ color: 'var(--ink-muted)' }}>
                  <span>共 {st.total} 题</span>
                  <span>
                    对 {st.correct} · 错 {st.wrong}
                  </span>
                </div>
              </button>
            );
          })}
        </div>
      </section>

      {/* All 22 PTA Problem Sets Grid */}
      <section className="space-y-3.5">
        <div className="flex items-center justify-between">
          <div>
            <h2 className="text-base font-bold flex items-center gap-2" style={{ color: 'var(--ink-primary)' }}>
              <BookOpen className="w-4 h-4" style={{ color: 'var(--brand)' }} />
              <span>全册 22 套 PTA 原题集（按课程进度排列）</span>
            </h2>
            <p className="text-xs mt-0.5" style={{ color: 'var(--ink-muted)' }}>
              含完整补全的作业 08–12 与练习 09–10，点选任意题集立即进入刷题模式
            </p>
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-3.5">
          {bank.sets.map((s) => {
            const st = stats.setStats[s.key] || { total: s.count, answered: 0, correct: 0, wrong: 0 };
            const pct = st.total > 0 ? Math.round((st.correct / st.total) * 100) : 0;
            const isCodingOnly = (s.byType.coding || 0) + (s.byType.function || 0) + (s.byType.code_blank || 0) === s.count;

            return (
              <button
                key={s.id}
                onClick={() => onStartSet(s.key)}
                className="group text-left rounded-xl p-4 border transition-all hover:border-[var(--brand)] hover:-translate-y-0.5 cursor-pointer flex flex-col justify-between"
                style={{
                  backgroundColor: 'var(--bg-surface)',
                  borderColor: 'var(--border-subtle)',
                  boxShadow: 'var(--shadow-card)',
                }}
              >
                <div>
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-2">
                      <span className="font-bold text-[15px]" style={{ color: 'var(--ink-primary)' }}>
                        {s.key}
                      </span>
                      {s.isNew && (
                        <span
                          className="text-[10px] font-semibold px-1.5 py-0.5 rounded-md"
                          style={{ backgroundColor: 'var(--accent-soft)', color: 'var(--accent)' }}
                        >
                          新补全
                        </span>
                      )}
                      {isCodingOnly && (
                        <span
                          className="text-[10px] font-semibold px-1.5 py-0.5 rounded-md"
                          style={{ backgroundColor: 'var(--brand-soft)', color: 'var(--brand-ink)' }}
                        >
                          上机实战
                        </span>
                      )}
                    </div>
                    {pct === 100 ? (
                      <CheckCircle2 className="w-4 h-4 shrink-0" style={{ color: 'var(--ok)' }} />
                    ) : (
                      <span className="text-xs font-mono" style={{ color: 'var(--ink-muted)' }}>
                        {st.correct}/{s.count}
                      </span>
                    )}
                  </div>
                  <p className="text-xs mt-1.5 line-clamp-1" style={{ color: 'var(--ink-secondary)' }}>
                    {s.subtitle}
                  </p>
                </div>

                <div className="mt-3.5 space-y-2">
                  <div className="flex flex-wrap gap-1">
                    {Object.entries(s.byType).map(([tp, c]) => {
                      const lbl: Record<string, string> = {
                        tf: '判断',
                        single: '单选',
                        multi: '多选',
                        blank: '填空',
                        code_blank: '程填',
                        function: '函数',
                        coding: '编程',
                      };
                      return (
                        <span
                          key={tp}
                          className="text-[10px] font-mono px-1.5 py-0.5 rounded"
                          style={{ backgroundColor: 'var(--bg-subtle)', color: 'var(--ink-secondary)' }}
                        >
                          {lbl[tp] || tp} {c}
                        </span>
                      );
                    })}
                  </div>
                  <div className="w-full h-1 rounded-full overflow-hidden" style={{ backgroundColor: 'var(--bg-subtle)' }}>
                    <div
                      className="h-full rounded-full transition-all duration-300"
                      style={{ width: `${pct}%`, backgroundColor: pct === 100 ? 'var(--ok)' : 'var(--brand)' }}
                    />
                  </div>
                </div>
              </button>
            );
          })}
        </div>
      </section>
    </div>
  );
};
