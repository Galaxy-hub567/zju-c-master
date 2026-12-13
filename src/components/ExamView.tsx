import React, { useEffect, useMemo, useState } from 'react';
import { Clock, Flag, CheckCircle2, XCircle, Award, Play, RotateCcw, AlertTriangle, ArrowRight, Laptop, ShieldAlert } from 'lucide-react';
import type { ExamAttempt, Question, QuestionRecord } from '../types';
import { MarkdownView } from './MarkdownView';
import { CodingWorkspace } from './CodingWorkspace';

export type ExamPreset = 'theory_40' | 'lab_80' | 'objective_sprint' | 'weak_targeted';

interface ExamViewProps {
  questions: Question[];
  records: Record<string, QuestionRecord>;
  examHistory: ExamAttempt[];
  theme: 'light' | 'dark';
  editorFontSize: number;
  onEditorFontSizeChange: (n: number) => void;
  autoStartPreset?: ExamPreset | null;
  onConsumeAutoStart?: () => void;
  onFinishExam: (attempt: ExamAttempt) => void;
  onJumpToQuestion: (q: Question) => void;
}

interface ActiveExam {
  preset: ExamPreset;
  title: string;
  isLabExam: boolean;
  paper: Question[];
  startedAt: number;
  limitSec: number;
  answers: Record<string, string | string[]>;
  labScores: Record<string, { ac: boolean; verdict: string }>;
  labCodes: Record<string, string>;
  labBlanks: Record<string, string[]>;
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
  theme,
  editorFontSize,
  onEditorFontSizeChange,
  autoStartPreset,
  onConsumeAutoStart,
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

    let paper: Question[] = [];
    let title = '';
    let limitSec = 2400;
    let isLabExam = false;

    if (preset === 'theory_40') {
      title = '倪王泽班 · 期末理论闭卷全真卷（40 分钟）';
      limitSec = 40 * 60;
      paper = [
        ...pickRandom(tfs, 20),
        ...pickRandom(scs, 20),
        ...pickRandom(mcs, 2),
        ...pickRandom(blanks, 4),
      ];
    } else if (preset === 'lab_80') {
      title = '倪王泽班 · 期末实验上机全真卷（80 分钟 · 2 程序填空 + 1 编程）';
      limitSec = 80 * 60;
      isLabExam = true;
      // Pick 2 executable code_blank problems (from 练习09 / 练习10 / 作业06-12 with testpoints) + 1 core coding/function problem
      const labBlanks = questions.filter(
        (q) => q.type === 'code_blank' && q.codeTemplate && q.testpoints && q.testpoints.length > 0
      );
      const labCodings = questions.filter(
        (q) =>
          (q.type === 'coding' || q.type === 'function') &&
          q.testpoints &&
          q.testpoints.length > 0 &&
          ['作业07', '作业08', '作业09', '作业10', '作业11', '作业12', '练习07', '练习08'].includes(q.setKey)
      );
      paper = [...pickRandom(labBlanks, 2), ...pickRandom(labCodings, 1)];
    } else if (preset === 'objective_sprint') {
      title = '考前 30 分钟客观题极速摸底卷';
      limitSec = 30 * 60;
      paper = [...pickRandom(tfs, 15), ...pickRandom(scs, 20)];
    } else {
      title = '指针 / 结构体 / 递归 & 历史错题定向强化卷';
      limitSec = 50 * 60;
      const priority = questions.filter(
        (q) =>
          ['tf', 'single', 'multi', 'blank'].includes(q.type) &&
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
      isLabExam,
      paper,
      startedAt: Date.now(),
      limitSec,
      answers: {},
      labScores: {},
      labCodes: {},
      labBlanks: {},
      flagged: {},
      submitted: false,
    });
  };

  useEffect(() => {
    if (autoStartPreset) {
      startExam(autoStartPreset);
      onConsumeAutoStart?.();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [autoStartPreset]);

  const handleSubmitExam = () => {
    if (!exam || exam.submitted) return;
    let score = 0;
    let totalScore = 0;
    let correctCount = 0;
    const topicBreakdown: Record<string, { correct: number; total: number }> = {};
    const wrongIds: string[] = [];

    for (const q of exam.paper) {
      const pts = exam.isLabExam
        ? q.type === 'code_blank'
          ? 30
          : 40
        : q.type === 'blank'
        ? 3
        : q.type === 'single'
        ? 2
        : q.type === 'multi'
        ? 2
        : 1;
      totalScore += pts;
      if (!topicBreakdown[q.topic]) topicBreakdown[q.topic] = { correct: 0, total: 0 };
      topicBreakdown[q.topic].total++;

      const ok = exam.isLabExam
        ? Boolean(exam.labScores[q.id]?.ac)
        : gradeQuestion(q, exam.answers[q.id]);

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
      <div className="max-w-6xl mx-auto px-4 sm:px-6 py-6 space-y-6">
        <div
          className="rounded-2xl p-6 sm:p-7 border space-y-2"
          style={{ backgroundColor: 'var(--bg-surface)', borderColor: 'var(--border-subtle)', boxShadow: 'var(--shadow-card)' }}
        >
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h1 className="text-xl sm:text-2xl font-bold flex items-center gap-2">
              <Award className="w-6 h-6" style={{ color: 'var(--brand)' }} />
              <span>浙大 C 程序设计 · 全真期末模拟考场</span>
            </h1>
            <span
              className="text-xs font-mono font-bold px-2.5 py-1 rounded-full"
              style={{ backgroundColor: 'var(--accent-soft)', color: 'var(--accent)' }}
            >
              实考时间：2027-01-15 13:00–15:00（理论 40m + 实验 80m）
            </span>
          </div>
          <p className="text-sm" style={{ color: 'var(--ink-secondary)' }}>
            严格对标倪王泽老师 2026 秋冬教学班真实机考结构（40 分钟闭卷理论考 + 80 分钟 2 道程序填空 + 1 道编程题实验考），全册 22 套动态抽题、真实云端 GCC 判题与自动错题收录。
          </p>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {[
            {
              id: 'theory_40' as ExamPreset,
              badge: '一比一复刻 · 40 分钟理论考',
              title: '倪王泽班 · 理论闭卷全真模拟（斩杀线检测）',
              desc: '20 判断 + 20 单选 + 2 多选 + 4 程序阅读填空，全学期范围随机组卷。40 分钟倒计时，练足速度并检验是否稳过学校理论最低斩杀线！',
              color: 'var(--brand)',
            },
            {
              id: 'lab_80' as ExamPreset,
              badge: '一比一复刻 · 80 分钟实验上机考',
              title: '倪王泽班 · 实验机考全真模拟（2 程填 + 1 编程）',
              desc: '精准模拟紫金港机房 80 分钟实验考：2 道程序填空题（练习 09/10 同款完形填空）+ 1 道核心编程/函数大题，内置 CodeMirror 6 + 云端 GCC 真实测试点判题！',
              color: 'var(--accent)',
            },
            {
              id: 'weak_targeted' as ExamPreset,
              badge: '拉分压轴 · 50 分钟',
              title: '指针 / 结构体 / 递归 & 历史错题定向卷',
              desc: '针对本班区别于大 C 班的全册压轴板块（指针进阶、结构体链表、递归宏定义）及个人历史错题定向强化。',
              color: 'var(--err)',
            },
            {
              id: 'objective_sprint' as ExamPreset,
              badge: '考前热身 · 30 分钟',
              title: '客观题极速摸底卷（35 题）',
              desc: '15 判断 + 20 单选，碎片时间快速刷新手感、检查全册基础语法盲区。',
              color: '#6366f1',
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
                {card.id === 'lab_80' ? <Laptop className="w-4 h-4" /> : <Play className="w-4 h-4" />}
                <span>立即进入考场</span>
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
                      通过 {ex.correctCount}/{ex.totalCount} 题 · 用时 {Math.floor(ex.durationSec / 60)} 分 {ex.durationSec % 60} 秒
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
    const grade = pct >= 90 ? 'A+ 满绩稳了' : pct >= 80 ? 'A 优秀水平' : pct >= 60 ? 'B+ 已过及格线，继续提速' : '高危警示：低于安全线！';

    return (
      <div className="max-w-5xl mx-auto px-4 sm:px-6 py-6 space-y-5">
        <div
          className="rounded-2xl p-6 border flex flex-col sm:flex-row sm:items-center justify-between gap-4"
          style={{ backgroundColor: 'var(--bg-surface)', borderColor: 'var(--border-subtle)', boxShadow: 'var(--shadow-card)' }}
        >
          <div className="space-y-1.5">
            <span
              className="text-xs font-bold px-2.5 py-0.5 rounded-full"
              style={{
                backgroundColor: pct >= 60 ? 'var(--brand-soft)' : 'var(--err-soft)',
                color: pct >= 60 ? 'var(--brand-ink)' : 'var(--err)',
              }}
            >
              {grade}
            </span>
            <h1 className="text-2xl font-bold">
              模考得分：<span className="font-mono" style={{ color: pct >= 60 ? 'var(--brand)' : 'var(--err)' }}>{pct}</span> / 100
            </h1>
            <p className="text-xs" style={{ color: 'var(--ink-secondary)' }}>
              卷面原始分 {res.score}/{res.totalScore} · 通过 {res.correctCount}/{res.totalCount} 题 · 未通过题目已自动加入全局错题本
            </p>
            {exam.preset === 'theory_40' && pct < 60 && (
              <div className="inline-flex items-center gap-1.5 text-xs font-semibold pt-1" style={{ color: 'var(--err)' }}>
                <ShieldAlert className="w-4 h-4" />
                <span>警告：本场理论模考低于安全阈值，请注意学校理论考最低斩杀线要求！</span>
              </div>
            )}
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
            <span>本场未通过题目复盘 ({res.wrongIds.length} 题)</span>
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
                {!exam.isLabExam && (
                  <div className="flex flex-wrap gap-3 text-xs font-mono pt-1">
                    <span style={{ color: 'var(--err)' }}>
                      你的作答：{Array.isArray(exam.answers[q.id]) ? (exam.answers[q.id] as string[]).join(' / ') : exam.answers[q.id] || '(未作答)'}
                    </span>
                    <span style={{ color: 'var(--ok)' }}>
                      标准答案：{Array.isArray(q.answer) ? q.answer.join(' / ') : q.answer}
                    </span>
                  </div>
                )}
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

  // Active Exam Header
  const q = exam.paper[curIdx];
  const mins = String(Math.floor(remainingSec / 60)).padStart(2, '0');
  const secs = String(remainingSec % 60).padStart(2, '0');

  // Active 80-Minute Real Lab Exam UI (2 Code-Blanks + 1 Coding with Full IDE)
  if (exam.isLabExam) {
    const acCount = exam.paper.filter((item) => exam.labScores[item.id]?.ac).length;
    return (
      <div className="max-w-[1600px] mx-auto px-3 sm:px-5 py-4 space-y-3">
        <div
          className="rounded-xl px-4 py-2.5 border flex flex-wrap items-center justify-between gap-3"
          style={{ backgroundColor: 'var(--bg-surface)', borderColor: 'var(--border-subtle)' }}
        >
          <div className="flex flex-wrap items-center gap-2">
            <span className="text-sm font-bold">{exam.title}</span>
            <div className="flex items-center gap-1.5 ml-2">
              {exam.paper.map((item, idx) => {
                const st = exam.labScores[item.id];
                const active = idx === curIdx;
                return (
                  <button
                    key={item.id}
                    onClick={() => setCurIdx(idx)}
                    className="px-3 py-1 rounded-lg text-xs font-bold border inline-flex items-center gap-1.5 cursor-pointer"
                    style={{
                      backgroundColor: active ? 'var(--brand)' : st?.ac ? 'var(--ok-soft)' : 'var(--bg-canvas)',
                      borderColor: active ? 'var(--brand)' : st?.ac ? 'var(--ok)' : 'var(--border-strong)',
                      color: active ? '#fff' : st?.ac ? 'var(--ok)' : 'var(--ink-primary)',
                    }}
                  >
                    <span>
                      第 {idx + 1} 题 · {item.type === 'code_blank' ? '程序填空 (30分)' : '编程大题 (40分)'}
                    </span>
                    {st?.ac && <CheckCircle2 className="w-3.5 h-3.5" />}
                  </button>
                );
              })}
            </div>
          </div>
          <div className="flex items-center gap-3">
            <span className="text-xs font-mono" style={{ color: 'var(--ink-muted)' }}>
              已 AC {acCount}/{exam.paper.length}
            </span>
            <div
              className="inline-flex items-center gap-1.5 px-3 py-1 rounded-lg font-mono text-sm font-bold"
              style={{
                backgroundColor: remainingSec < 600 ? 'var(--err-soft)' : 'var(--bg-subtle)',
                color: remainingSec < 600 ? 'var(--err)' : 'var(--ink-primary)',
              }}
            >
              <Clock className="w-4 h-4" />
              <span>{mins}:{secs}</span>
            </div>
            <button
              onClick={handleSubmitExam}
              className="px-4 py-1.5 rounded-lg text-xs font-bold text-white cursor-pointer"
              style={{ backgroundColor: 'var(--ok)' }}
            >
              结束机考并结算
            </button>
          </div>
        </div>

        <CodingWorkspace
          question={q}
          record={{
            status: exam.labScores[q.id]?.ac ? 'correct' : 'unseen',
            attempts: 0,
            wrongCount: 0,
            updatedAt: Date.now(),
            lastCode: exam.labCodes[q.id] ?? q.starterCode,
            lastBlanks: exam.labBlanks[q.id],
          }}
          theme={theme}
          fontSize={editorFontSize}
          onFontSizeChange={onEditorFontSizeChange}
          onSaveCode={(code) =>
            setExam((prev) => (prev ? { ...prev, labCodes: { ...prev.labCodes, [q.id]: code } } : prev))
          }
          onSaveBlanks={(blanks) =>
            setExam((prev) => (prev ? { ...prev, labBlanks: { ...prev.labBlanks, [q.id]: blanks } } : prev))
          }
          onSaveNote={() => {}}
          onRecordResult={(ac, verdict) =>
            setExam((prev) =>
              prev
                ? {
                    ...prev,
                    labScores: {
                      ...prev.labScores,
                      [q.id]: { ac: prev.labScores[q.id]?.ac || ac, verdict },
                    },
                  }
                : prev
            )
          }
          onRateFSRS={() => {}}
        />
      </div>
    );
  }

  // Active Objective / Theory Exam UI
  const ans = exam.answers[q.id];
  const answeredCount = exam.paper.filter((item) => {
    const a = exam.answers[item.id];
    return Array.isArray(a) ? a.some((x) => x.trim() !== '') : Boolean(a);
  }).length;

  return (
    <div className="max-w-6xl mx-auto px-4 sm:px-6 py-4 space-y-4">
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
            <span>{mins}:{secs}</span>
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
