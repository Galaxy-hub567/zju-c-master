import React, { useEffect, useMemo, useState } from 'react';
import { Clock, Flag, CheckCircle2, XCircle, Award, Play, RotateCcw, AlertTriangle, ArrowRight } from 'lucide-react';
import type { ExamAttempt, Question, QuestionRecord } from '../types';
import { MarkdownView } from './MarkdownView';

interface ExamViewProps {
  questions: Question[];
  records: Record<string, QuestionRecord>;
  examHistory: ExamAttempt[];
  onFinishExam: (attempt: ExamAttempt) => void;
  onJumpToQuestion: (q: Question) => void;
}

type ExamPreset = 'standard' | 'objective_sprint' | 'weak_targeted';

interface ActiveExam {
  preset: ExamPreset;
  title: string;
  paper: Question[];
  startedAt: number;
  limitSec: number;
  answers: Record<string, string | string[]>;
  flagged: Record<string, boolean>;
  submitted: boolean;
  result?: ExamAttempt;
}

function pickRandom<T>(arr: T[], n: number): T[] {
  const copy = [...arr];
  for (let i = copy.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy.slice(0, n);
}

function normStr(s: string): string {
  return s.trim().replace(/\s+/g, ' ');
}

function gradeQuestion(q: Question, ans: string | string[] | undefined): boolean {
  if (ans === undefined || ans === '') return false;
  if (q.type === 'tf' || q.type === 'single') {
    return String(ans).toUpperCase() === String(q.answer).toUpperCase();
  }
  if (q.type === 'multi') {
    const a = [...(Array.isArray(ans) ? ans : [])].sort().join('');
    const e = [...(Array.isArray(q.answer) ? q.answer : String(q.answer || '').split(''))].sort().join('');
    return a.length > 0 && a === e;
  }
  if (q.type === 'blank' || q.type === 'code_blank') {
    const exp = Array.isArray(q.answer) ? q.answer : [String(q.answer || '')];
    const got = Array.isArray(ans) ? ans : [String(ans)];
    return exp.length > 0 && exp.every((e, i) => normStr(got[i] || '').replace(/;+$/, '') === normStr(e).replace(/;+$/, ''));
  }
  return false;
}

export const ExamView: React.FC<ExamViewProps> = ({
  questions,
  records,
  examHistory,
  onFinishExam,
  onJumpToQuestion,
}) => {
  const [exam, setExam] = useState<ActiveExam | null>(null);
  const [curIdx, setCurIdx] = useState(0);
  const [nowSec, setNowSec] = useState(() => Math.floor(Date.now() / 1000));

  useEffect(() => {
    if (!exam || exam.submitted) return;
    const t = setInterval(() => setNowSec(Math.floor(Date.now() / 1000)), 1000);
    return () => clearInterval(t);
  }, [exam]);

  const startExam = (preset: ExamPreset) => {
    const tfs = questions.filter((q) => q.type === 'tf');
    const scs = questions.filter((q) => q.type === 'single');
    const mcs = questions.filter((q) => q.type === 'multi');
    const blanks = questions.filter((q) => q.type === 'blank');
    const cblanks = questions.filter((q) => q.type === 'code_blank' && q.blankCount > 0 && q.blankCount <= 6);

    let paper: Question[] = [];
    let title = '';
    let limitSec = 3600;

    if (preset === 'standard') {
      title = '浙大 C 语言期末全真模拟卷（客观 + 程序填空）';
      limitSec = 90 * 60;
      paper = [
        ...pickRandom(tfs, 20),
        ...pickRandom(scs, 25),
        ...pickRandom(mcs, 3),
        ...pickRandom(blanks, 5),
        ...pickRandom(cblanks, 4),
      ];
    } else if (preset === 'objective_sprint') {
      title = '考前 30 分钟客观题极速摸底卷';
      limitSec = 30 * 60;
      paper = [...pickRandom(tfs, 15), ...pickRandom(scs, 20)];
    } else {
      title = '高危错题与压轴章节定向强化卷';
      limitSec = 60 * 60;
      const priority = questions.filter(
        (q) =>
          ['tf', 'single', 'multi', 'blank', 'code_blank'].includes(q.type) &&
          (records[q.id]?.status === 'wrong' ||
            ['指针专题', '结构体与链表', '函数与递归'].includes(q.topic))
      );
      paper = pickRandom(priority, Math.min(40, priority.length));
    }

    setCurIdx(0);
    setNowSec(Math.floor(Date.now() / 1000));
    setExam({
      preset,
      title,
      paper,
      startedAt: Date.now(),
      limitSec,
      answers: {},
      flagged: {},
      submitted: false,
    });
  };

  const handleSubmitExam = () => {
    if (!exam || exam.submitted) return;
    let score = 0;
    let totalScore = 0;
    let correctCount = 0;
    const topicBreakdown: Record<string, { correct: number; total: number }> = {};
    const wrongIds: string[] = [];

    for (const q of exam.paper) {
      const pts = q.type === 'code_blank' ? 5 : q.type === 'blank' ? 3 : q.type === 'single' ? 2 : 1;
      totalScore += pts;
      if (!topicBreakdown[q.topic]) topicBreakdown[q.topic] = { correct: 0, total: 0 };
      topicBreakdown[q.topic].total++;

      const ok = gradeQuestion(q, exam.answers[q.id]);
      if (ok) {
        score += pts;
        correctCount++;
        topicBreakdown[q.topic].correct++;
      } else {
        wrongIds.push(q.id);
      }
    }

    const attempt: ExamAttempt = {
      id: `exam_${Date.now()}`,
      createdAt: Date.now(),
      durationSec: Math.max(1, Math.round((Date.now() - exam.startedAt) / 1000)),
      score,
      totalScore,
      correctCount,
      totalCount: exam.paper.length,
      topicBreakdown,
      wrongIds,
    };

    setExam({ ...exam, submitted: true, result: attempt });
    onFinishExam(attempt);
  };

  const remainingSec = useMemo(() => {
    if (!exam) return 0;
    const elapsed = Math.max(0, nowSec - Math.floor(exam.startedAt / 1000));
    return Math.max(0, exam.limitSec - elapsed);
  }, [exam, nowSec]);

  useEffect(() => {
    if (exam && !exam.submitted && remainingSec === 0) {
      handleSubmitExam();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [remainingSec]);

  if (!exam) {
    return (
      <div className="max-w-5xl mx-auto px-4 sm:px-6 py-6 space-y-6">
        <div
          className="rounded-2xl p-6 sm:p-7 border space-y-2"
          style={{ backgroundColor: 'var(--bg-surface)', borderColor: 'var(--border-subtle)', boxShadow: 'var(--shadow-card)' }}
        >
          <h1 className="text-xl sm:text-2xl font-bold flex items-center gap-2">
            <Award className="w-6 h-6" style={{ color: 'var(--brand)' }} />
            <span>全真期末模拟考场</span>
          </h1>
          <p className="text-sm" style={{ color: 'var(--ink-secondary)' }}>
            严格按浙大 C 程序设计基础期末题型权重从全册 22 套题库中动态抽题组卷。交卷前锁定答案，交卷后自动生成分章节诊断报告并将全部错题一键同步至错题本。
          </p>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          {[
            {
              id: 'standard' as ExamPreset,
              badge: '推荐 · 90 分钟',
              title: '全真期末综合卷',
              desc: '20 判断 + 25 单选 + 3 多选 + 5 填空 + 4 程序填空，高度贴合浙大期末理论机考节奏。',
              color: 'var(--brand)',
            },
            {
              id: 'objective_sprint' as ExamPreset,
              badge: '快节奏 · 30 分钟',
              title: '客观题极速摸底卷',
              desc: '15 判断 + 20 单选，适合睡前或课间快速检验全册基础概念掌握度。',
              color: 'var(--accent)',
            },
            {
              id: 'weak_targeted' as ExamPreset,
              badge: '高分冲刺 · 60 分钟',
              title: '指针/结构体/错题定向卷',
              desc: '优先抽取你的历史错题以及指针、递归、结构体与链表等期末拉分压轴板块。',
              color: 'var(--err)',
            },
          ].map((card) => (
            <div
              key={card.id}
              className="rounded-2xl p-5 border flex flex-col justify-between gap-4"
              style={{ backgroundColor: 'var(--bg-surface)', borderColor: 'var(--border-subtle)', boxShadow: 'var(--shadow-card)' }}
            >
              <div className="space-y-2">
                <span
                  className="inline-block text-[11px] font-bold px-2.5 py-0.5 rounded-full"
                  style={{ backgroundColor: 'var(--bg-subtle)', color: card.color }}
                >
                  {card.badge}
                </span>
                <h2 className="text-base font-bold">{card.title}</h2>
                <p className="text-xs leading-relaxed" style={{ color: 'var(--ink-secondary)' }}>
                  {card.desc}
                </p>
              </div>
              <button
                onClick={() => startExam(card.id)}
                className="w-full py-2.5 rounded-xl text-sm font-semibold text-white inline-flex items-center justify-center gap-2 cursor-pointer hover:opacity-95"
                style={{ backgroundColor: card.color }}
              >
                <Play className="w-4 h-4" />
                <span>立即开考</span>
              </button>
            </div>
          ))}
        </div>

        {/* Past Exam Records */}
        {examHistory.length > 0 && (
          <div
            className="rounded-2xl p-5 border space-y-3"
            style={{ backgroundColor: 'var(--bg-surface)', borderColor: 'var(--border-subtle)' }}
          >
            <h2 className="text-sm font-bold">历史模考成绩单 ({examHistory.length})</h2>
            <div className="space-y-2">
              {examHistory.slice(0, 6).map((ex) => {
                const pct = Math.round((ex.score / Math.max(1, ex.totalScore)) * 100);
                return (
                  <div
                    key={ex.id}
                    className="flex flex-wrap items-center justify-between gap-2 px-3.5 py-2.5 rounded-xl border text-xs"
                    style={{ backgroundColor: 'var(--bg-canvas)', borderColor: 'var(--border-subtle)' }}
                  >
                    <span className="font-mono" style={{ color: 'var(--ink-muted)' }}>
                      {new Date(ex.createdAt).toLocaleString('zh-CN')}
                    </span>
                    <span className="font-semibold">
                      答对 {ex.correctCount}/{ex.totalCount} 题 · 用时 {Math.floor(ex.durationSec / 60)} 分 {ex.durationSec % 60} 秒
                    </span>
                    <span
                      className="font-mono font-bold px-2 py-0.5 rounded-md"
                      style={{
                        backgroundColor: pct >= 85 ? 'var(--ok-soft)' : pct >= 60 ? 'var(--warn-soft)' : 'var(--err-soft)',
                        color: pct >= 85 ? 'var(--ok)' : pct >= 60 ? 'var(--warn)' : 'var(--err)',
                      }}
                    >
                      折合 {pct} 分 ({ex.score}/{ex.totalScore})
                    </span>
                  </div>
                );
              })}
            </div>
          </div>
        )}
      </div>
    );
  }

  // Submitted Diagnostic Report
  if (exam.submitted && exam.result) {
    const res = exam.result;
    const pct = Math.round((res.score / Math.max(1, res.totalScore)) * 100);
    const grade = pct >= 90 ? 'A+ 满绩稳了' : pct >= 80 ? 'A 优秀水平' : pct >= 70 ? 'B+ 仍有提分空间' : '需重点查漏补缺';

    return (
      <div className="max-w-5xl mx-auto px-4 sm:px-6 py-6 space-y-5">
        <div
          className="rounded-2xl p-6 border flex flex-col sm:flex-row sm:items-center justify-between gap-4"
          style={{ backgroundColor: 'var(--bg-surface)', borderColor: 'var(--border-subtle)', boxShadow: 'var(--shadow-card)' }}
        >
          <div className="space-y-1.5">
            <span className="text-xs font-bold px-2.5 py-0.5 rounded-full" style={{ backgroundColor: 'var(--brand-soft)', color: 'var(--brand-ink)' }}>
              {grade}
            </span>
            <h1 className="text-2xl font-bold">
              模考得分：<span className="font-mono" style={{ color: 'var(--brand)' }}>{pct}</span> / 100
            </h1>
            <p className="text-xs" style={{ color: 'var(--ink-secondary)' }}>
              卷面原始分 {res.score}/{res.totalScore} · 答对 {res.correctCount}/{res.totalCount} 题 · 错题已自动加入全局错题本
            </p>
          </div>
          <div className="flex items-center gap-2">
            <button
              onClick={() => setExam(null)}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl border text-sm font-semibold cursor-pointer"
              style={{ borderColor: 'var(--border-strong)' }}
            >
              <RotateCcw className="w-4 h-4" />
              返回考场大厅
            </button>
          </div>
        </div>

        {/* Topic Breakdown */}
        <div
          className="rounded-2xl p-5 border space-y-3"
          style={{ backgroundColor: 'var(--bg-surface)', borderColor: 'var(--border-subtle)' }}
        >
          <h2 className="text-sm font-bold">各章节得分诊断</h2>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
            {Object.entries(res.topicBreakdown).map(([topic, stat]) => {
              const tp = Math.round((stat.correct / Math.max(1, stat.total)) * 100);
              return (
                <div
                  key={topic}
                  className="p-3 rounded-xl border"
                  style={{ backgroundColor: 'var(--bg-canvas)', borderColor: 'var(--border-subtle)' }}
                >
                  <div className="flex items-center justify-between text-xs font-semibold">
                    <span>{topic}</span>
                    <span className="font-mono" style={{ color: tp >= 80 ? 'var(--ok)' : 'var(--err)' }}>
                      {stat.correct}/{stat.total} ({tp}%)
                    </span>
                  </div>
                  <div className="mt-2 h-1.5 rounded-full overflow-hidden" style={{ backgroundColor: 'var(--border-subtle)' }}>
                    <div
                      className="h-full rounded-full"
                      style={{ width: `${tp}%`, backgroundColor: tp >= 80 ? 'var(--ok)' : 'var(--err)' }}
                    />
                  </div>
                </div>
              );
            })}
          </div>
        </div>

        {/* Detailed Question Review */}
        <div className="space-y-3">
          <h2 className="text-sm font-bold flex items-center gap-1.5">
            <AlertTriangle className="w-4 h-4" style={{ color: 'var(--err)' }} />
            <span>本场错题逐题复盘 ({res.wrongIds.length} 题)</span>
          </h2>
          {exam.paper
            .filter((q) => res.wrongIds.includes(q.id))
            .map((q) => (
              <div
                key={q.id}
                className="rounded-xl p-4 border space-y-2"
                style={{ backgroundColor: 'var(--bg-surface)', borderColor: 'var(--border-subtle)' }}
              >
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2 text-xs">
                    <XCircle className="w-4 h-4" style={{ color: 'var(--err)' }} />
                    <span className="font-mono font-bold">{q.setKey} · {q.label}</span>
                    <span style={{ color: 'var(--ink-muted)' }}>{q.kind} · {q.topic}</span>
                  </div>
                  <button
                    onClick={() => onJumpToQuestion(q)}
                    className="text-xs font-semibold inline-flex items-center gap-1 cursor-pointer"
                    style={{ color: 'var(--brand)' }}
                  >
                    精刷此题 <ArrowRight className="w-3.5 h-3.5" />
                  </button>
                </div>
                <MarkdownView content={q.stem} className="text-sm" />
                <div className="flex flex-wrap gap-3 text-xs font-mono pt-1">
                  <span style={{ color: 'var(--err)' }}>
                    你的作答：{Array.isArray(exam.answers[q.id]) ? (exam.answers[q.id] as string[]).join(' / ') : exam.answers[q.id] || '(未作答)'}
                  </span>
                  <span style={{ color: 'var(--ok)' }}>
                    标准答案：{Array.isArray(q.answer) ? q.answer.join(' / ') : q.answer}
                  </span>
                </div>
                {q.explanation && (
                  <p className="text-xs pt-1" style={{ color: 'var(--ink-secondary)' }}>
                    解析：{q.explanation}
                  </p>
                )}
              </div>
            ))}
        </div>
      </div>
    );
  }

  // Active Exam UI
  const q = exam.paper[curIdx];
  const ans = exam.answers[q.id];
  const mins = String(Math.floor(remainingSec / 60)).padStart(2, '0');
  const secs = String(remainingSec % 60).padStart(2, '0');
  const answeredCount = exam.paper.filter((item) => {
    const a = exam.answers[item.id];
    return Array.isArray(a) ? a.some((x) => x.trim() !== '') : Boolean(a);
  }).length;

  return (
    <div className="max-w-6xl mx-auto px-4 sm:px-6 py-4 space-y-4">
      {/* Exam Sticky Top Bar */}
      <div
        className="rounded-xl px-4 py-3 border flex flex-wrap items-center justify-between gap-3"
        style={{ backgroundColor: 'var(--bg-surface)', borderColor: 'var(--border-subtle)' }}
      >
        <div>
          <h1 className="text-sm font-bold">{exam.title}</h1>
          <p className="text-xs" style={{ color: 'var(--ink-muted)' }}>
            已作答 {answeredCount} / {exam.paper.length} 题
          </p>
        </div>
        <div className="flex items-center gap-3">
          <div
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg font-mono text-sm font-bold"
            style={{
              backgroundColor: remainingSec < 300 ? 'var(--err-soft)' : 'var(--bg-subtle)',
              color: remainingSec < 300 ? 'var(--err)' : 'var(--ink-primary)',
            }}
          >
            <Clock className="w-4 h-4" />
            <span>
              {mins}:{secs}
            </span>
          </div>
          <button
            onClick={handleSubmitExam}
            className="px-4 py-1.5 rounded-lg text-xs font-bold text-white cursor-pointer"
            style={{ backgroundColor: 'var(--brand)' }}
          >
            交卷并阅卷
          </button>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-[240px_1fr] gap-4 items-start">
        {/* PTA-Style Answer Sheet Grid */}
        <aside
          className="rounded-2xl p-4 border space-y-3"
          style={{ backgroundColor: 'var(--bg-surface)', borderColor: 'var(--border-subtle)' }}
        >
          <div className="text-xs font-bold flex items-center justify-between">
            <span>答题卡</span>
            <span className="font-mono text-[11px]" style={{ color: 'var(--ink-muted)' }}>
              {curIdx + 1}/{exam.paper.length}
            </span>
          </div>
          <div className="grid grid-cols-5 gap-1.5">
            {exam.paper.map((item, idx) => {
              const a = exam.answers[item.id];
              const done = Array.isArray(a) ? a.some((x) => x.trim() !== '') : Boolean(a);
              const flagged = exam.flagged[item.id];
              const active = idx === curIdx;
              return (
                <button
                  key={item.id}
                  onClick={() => setCurIdx(idx)}
                  className="h-8 rounded-lg text-xs font-mono font-bold border relative cursor-pointer"
                  style={{
                    backgroundColor: active
                      ? 'var(--brand)'
                      : done
                      ? 'var(--brand-soft)'
                      : 'var(--bg-canvas)',
                    borderColor: active ? 'var(--brand)' : flagged ? 'var(--accent)' : 'var(--border-subtle)',
                    color: active ? '#fff' : done ? 'var(--brand-ink)' : 'var(--ink-secondary)',
                  }}
                >
                  {idx + 1}
                  {flagged && (
                    <span
                      className="absolute top-0.5 right-0.5 w-1.5 h-1.5 rounded-full"
                      style={{ backgroundColor: 'var(--accent)' }}
                    />
                  )}
                </button>
              );
            })}
          </div>
        </aside>

        {/* Active Exam Question Card */}
        <div
          className="rounded-2xl p-6 border space-y-5"
          style={{ backgroundColor: 'var(--bg-surface)', borderColor: 'var(--border-subtle)', boxShadow: 'var(--shadow-card)' }}
        >
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2 text-xs">
              <span className="font-mono font-bold px-2 py-0.5 rounded" style={{ backgroundColor: 'var(--brand-soft)', color: 'var(--brand-ink)' }}>
                第 {curIdx + 1} 题
              </span>
              <span style={{ color: 'var(--ink-muted)' }}>
                {q.kind} · 来自 {q.setKey} {q.label}
              </span>
            </div>
            <button
              onClick={() =>
                setExam((prev) =>
                  prev ? { ...prev, flagged: { ...prev.flagged, [q.id]: !prev.flagged[q.id] } } : prev
                )
              }
              className="inline-flex items-center gap-1 text-xs px-2.5 py-1 rounded-lg border cursor-pointer"
              style={{
                borderColor: exam.flagged[q.id] ? 'var(--accent)' : 'var(--border-strong)',
                color: exam.flagged[q.id] ? 'var(--accent)' : 'var(--ink-secondary)',
              }}
            >
              <Flag className="w-3.5 h-3.5" />
              <span>{exam.flagged[q.id] ? '已标记待查' : '标记待查'}</span>
            </button>
          </div>

          <MarkdownView content={q.stem} />

          {q.type === 'tf' && (
            <div className="grid grid-cols-2 gap-3">
              {['T', 'F'].map((k) => (
                <button
                  key={k}
                  onClick={() => setExam((prev) => (prev ? { ...prev, answers: { ...prev.answers, [q.id]: k } } : prev))}
                  className="p-3.5 rounded-xl border-2 font-semibold text-sm text-left cursor-pointer"
                  style={{
                    borderColor: ans === k ? 'var(--brand)' : 'var(--border-subtle)',
                    backgroundColor: ans === k ? 'var(--brand-soft)' : 'var(--bg-canvas)',
                  }}
                >
                  {k === 'T' ? 'T · 正确' : 'F · 错误'}
                </button>
              ))}
            </div>
          )}

          {(q.type === 'single' || q.type === 'multi') && (
            <div className="space-y-2">
              {q.options.map((opt) => {
                const selected = q.type === 'multi' ? Array.isArray(ans) && ans.includes(opt.key) : ans === opt.key;
                return (
                  <button
                    key={opt.key}
                    onClick={() =>
                      setExam((prev) => {
                        if (!prev) return prev;
                        if (q.type === 'single') {
                          return { ...prev, answers: { ...prev.answers, [q.id]: opt.key } };
                        }
                        const cur = Array.isArray(prev.answers[q.id]) ? (prev.answers[q.id] as string[]) : [];
                        const next = cur.includes(opt.key) ? cur.filter((x) => x !== opt.key) : [...cur, opt.key];
                        return { ...prev, answers: { ...prev.answers, [q.id]: next } };
                      })
                    }
                    className="w-full text-left px-4 py-3 rounded-xl border-[1.5px] flex items-start gap-3 cursor-pointer"
                    style={{
                      borderColor: selected ? 'var(--brand)' : 'var(--border-subtle)',
                      backgroundColor: selected ? 'var(--brand-soft)' : 'var(--bg-canvas)',
                    }}
                  >
                    <span className="font-mono font-bold text-xs mt-0.5">{opt.key}.</span>
                    <MarkdownView content={opt.text} className="text-sm flex-1" />
                  </button>
                );
              })}
            </div>
          )}

          {(q.type === 'blank' || q.type === 'code_blank') && (
            <div className="space-y-2.5">
              {Array.from({ length: q.blankCount || (Array.isArray(q.answer) ? q.answer.length : 1) }).map((_, i) => {
                const arr = Array.isArray(ans) ? ans : [];
                return (
                  <div key={i} className="flex items-center gap-2">
                    <span className="text-xs font-mono font-bold w-14 shrink-0" style={{ color: 'var(--brand-ink)' }}>
                      空 ({i + 1})
                    </span>
                    <input
                      value={arr[i] || ''}
                      onChange={(e) => {
                        const n = q.blankCount || (Array.isArray(q.answer) ? q.answer.length : 1);
                        const next = Array.from({ length: n }, (_, k) => arr[k] || '');
                        next[i] = e.target.value;
                        setExam((prev) => (prev ? { ...prev, answers: { ...prev.answers, [q.id]: next } } : prev));
                      }}
                      className="flex-1 px-3 py-2 rounded-lg border font-mono text-xs outline-none"
                      style={{ backgroundColor: 'var(--bg-canvas)', borderColor: 'var(--border-strong)', color: 'var(--ink-primary)' }}
                    />
                  </div>
                );
              })}
            </div>
          )}

          <div className="pt-3 border-t flex items-center justify-between" style={{ borderColor: 'var(--border-subtle)' }}>
            <button
              onClick={() => setCurIdx((i) => Math.max(0, i - 1))}
              disabled={curIdx === 0}
              className="px-4 py-2 rounded-xl border text-xs font-semibold disabled:opacity-40 cursor-pointer"
              style={{ borderColor: 'var(--border-strong)' }}
            >
              上一题
            </button>
            {curIdx < exam.paper.length - 1 ? (
              <button
                onClick={() => setCurIdx((i) => i + 1)}
                className="px-4 py-2 rounded-xl text-xs font-semibold text-white cursor-pointer"
                style={{ backgroundColor: 'var(--brand)' }}
              >
                下一题
              </button>
            ) : (
              <button
                onClick={handleSubmitExam}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl text-xs font-bold text-white cursor-pointer"
                style={{ backgroundColor: 'var(--ok)' }}
              >
                <CheckCircle2 className="w-4 h-4" />
                完成并交卷
              </button>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
