import React, { useEffect, useMemo, useState } from 'react';
import {
  ChevronLeft,
  ChevronRight,
  Star,
  Shuffle,
  PanelLeft,
  CheckCircle2,
  XCircle,
  Play,
  Loader2,
  Sparkles,
  StickyNote,
  ExternalLink,
  Keyboard,
} from 'lucide-react';
import type { FSRSRating, JudgeResponse, ProblemSetMeta, Question, QuestionRecord } from '../types';
import { MarkdownView } from './MarkdownView';
import { CodingWorkspace } from './CodingWorkspace';
import { previewFSRSIntervals } from '../lib/fsrs';

export interface PracticeFilters {
  setKey: string;   // 'ALL' or specific setKey
  topic: string;    // 'ALL' or topic
  qtype: string;    // 'ALL' | 'coding_all' | 'tf' | 'single' | 'multi' | 'blank' | 'code_blank' | 'function' | 'coding'
  status: string;   // 'ALL' | 'unseen' | 'wrong' | 'starred' | 'correct' | 'due'
}

interface PracticeViewProps {
  questions: Question[];
  sets: ProblemSetMeta[];
  records: Record<string, QuestionRecord>;
  filters: PracticeFilters;
  onFiltersChange: (f: PracticeFilters) => void;
  activeQuestionId: string | null;
  onActiveQuestionChange: (id: string) => void;
  theme: 'light' | 'dark';
  editorFontSize: number;
  onEditorFontSizeChange: (n: number) => void;
  autoAdvance: boolean;
  onSubmitObjective: (q: Question, userAns: string | string[], isCorrect: boolean) => void;
  onRecordCodingResult: (q: Question, isCorrect: boolean, verdict: string) => void;
  onSaveCode: (qid: string, code: string) => void;
  onSaveBlanks: (qid: string, blanks: string[]) => void;
  onToggleStar: (qid: string) => void;
  onSaveNote: (qid: string, note: string) => void;
  onRateFSRS: (qid: string, rating: FSRSRating) => void;
}

const TOPICS = [
  'ALL',
  '语法基础与表达式',
  '分支与循环',
  '函数与递归',
  '数组与字符串',
  '指针专题',
  '结构体与链表',
  '综合程序补全',
];

function normBlank(s: string): string {
  return s.trim().replace(/\s+/g, ' ');
}

export const PracticeView: React.FC<PracticeViewProps> = ({
  questions,
  sets,
  records,
  filters,
  onFiltersChange,
  activeQuestionId,
  onActiveQuestionChange,
  theme,
  editorFontSize,
  onEditorFontSizeChange,
  autoAdvance,
  onSubmitObjective,
  onRecordCodingResult,
  onSaveCode,
  onSaveBlanks,
  onToggleStar,
  onSaveNote,
  onRateFSRS,
}) => {
  const [sidebarOpen, setSidebarOpen] = useState(true);
  const [shuffledIds, setShuffledIds] = useState<string[] | null>(null);
  const [draftChoice, setDraftChoice] = useState<string | string[]>('');
  const [draftBlanks, setDraftBlanks] = useState<string[]>([]);
  const [checked, setChecked] = useState<boolean>(false);
  const [isRight, setIsRight] = useState<boolean>(false);
  const [showNote, setShowNote] = useState<boolean>(false);
  const [snippetRunning, setSnippetRunning] = useState(false);
  const [snippetResult, setSnippetResult] = useState<JudgeResponse | null>(null);

  const filteredList = useMemo(() => {
    const now = Date.now();
    const list = questions.filter((q) => {
      if (filters.setKey !== 'ALL' && q.setKey !== filters.setKey) return false;
      if (filters.topic !== 'ALL' && q.topic !== filters.topic) return false;
      if (filters.qtype === 'coding_all') {
        if (!['code_blank', 'function', 'coding'].includes(q.type)) return false;
      } else if (filters.qtype !== 'ALL' && q.type !== filters.qtype) {
        return false;
      }
      const rec = records[q.id];
      if (filters.status === 'unseen' && rec && rec.status !== 'unseen') return false;
      if (filters.status === 'wrong' && rec?.status !== 'wrong') return false;
      if (filters.status === 'correct' && rec?.status !== 'correct') return false;
      if (filters.status === 'starred' && !rec?.starred) return false;
      if (filters.status === 'due' && !(rec?.fsrs && rec.fsrs.dueAt <= now)) return false;
      return true;
    });
    if (shuffledIds) {
      const order = new Map(shuffledIds.map((id, i) => [id, i]));
      return [...list].sort((a, b) => (order.get(a.id) ?? 99999) - (order.get(b.id) ?? 99999));
    }
    return list;
  }, [questions, filters, records, shuffledIds]);

  const currentIdx = useMemo(() => {
    if (!filteredList.length) return -1;
    const idx = filteredList.findIndex((q) => q.id === activeQuestionId);
    return idx >= 0 ? idx : 0;
  }, [filteredList, activeQuestionId]);

  const current = currentIdx >= 0 ? filteredList[currentIdx] : null;
  const currentRecord = current ? records[current.id] : undefined;

  useEffect(() => {
    if (current && current.id !== activeQuestionId) {
      onActiveQuestionChange(current.id);
    }
  }, [current, activeQuestionId, onActiveQuestionChange]);

  // Reset objective draft state when switching question
  useEffect(() => {
    if (!current) return;
    setChecked(false);
    setIsRight(false);
    setSnippetResult(null);
    setShowNote(Boolean(records[current.id]?.note));
    if (current.type === 'multi') {
      setDraftChoice([]);
    } else if (current.type === 'blank') {
      const n = current.blankCount || (Array.isArray(current.answer) ? current.answer.length : 1);
      setDraftBlanks(Array.from({ length: n }, () => ''));
    } else {
      setDraftChoice('');
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [current?.id]);

  const goDelta = (d: number) => {
    if (!filteredList.length) return;
    const next = Math.max(0, Math.min(filteredList.length - 1, currentIdx + d));
    onActiveQuestionChange(filteredList[next].id);
  };

  const checkObjective = (overrideChoice?: string) => {
    if (!current) return;
    if (current.type === 'tf' || current.type === 'single') {
      const picked = overrideChoice ?? (draftChoice as string);
      if (!picked) return;
      const ok = String(picked).toUpperCase() === String(current.answer).toUpperCase();
      setDraftChoice(picked);
      setChecked(true);
      setIsRight(ok);
      onSubmitObjective(current, picked, ok);
      if (ok && autoAdvance && currentIdx < filteredList.length - 1) {
        setTimeout(() => goDelta(1), 650);
      }
    } else if (current.type === 'multi') {
      const picked = [...(Array.isArray(draftChoice) ? draftChoice : [])].sort();
      if (!picked.length) return;
      const expected = [...(Array.isArray(current.answer) ? current.answer : String(current.answer || '').split(''))].sort();
      const ok = picked.join('') === expected.join('');
      setChecked(true);
      setIsRight(ok);
      onSubmitObjective(current, picked, ok);
    } else if (current.type === 'blank') {
      const expected = Array.isArray(current.answer) ? current.answer : [String(current.answer ?? '')];
      const ok = expected.every((exp, i) => normBlank(draftBlanks[i] || '') === normBlank(exp));
      setChecked(true);
      setIsRight(ok);
      onSubmitObjective(current, draftBlanks, ok);
    }
  };

  // Global keyboard shortcuts for ultra-smooth objective brushing
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const tag = (e.target as HTMLElement)?.tagName;
      if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT' || (e.target as HTMLElement)?.isContentEditable) {
        return;
      }
      if (e.metaKey || e.ctrlKey || e.altKey) return;
      if (!current) return;

      if (e.key === '[') {
        e.preventDefault();
        setSidebarOpen((v) => !v);
        return;
      }
      if (e.key === 'ArrowRight' || e.key.toLowerCase() === 'j') {
        e.preventDefault();
        goDelta(1);
        return;
      }
      if (e.key === 'ArrowLeft' || e.key.toLowerCase() === 'k') {
        e.preventDefault();
        goDelta(-1);
        return;
      }
      if (e.key.toLowerCase() === 's') {
        e.preventDefault();
        onToggleStar(current.id);
        return;
      }

      if (['coding', 'function', 'code_blank'].includes(current.type)) return;

      if (current.type === 'tf' && !checked) {
        if (e.key.toLowerCase() === 't' || e.key === '1') {
          e.preventDefault();
          checkObjective('T');
        } else if (e.key.toLowerCase() === 'f' || e.key === '2') {
          e.preventDefault();
          checkObjective('F');
        }
      } else if (current.type === 'single' && !checked) {
        const keyMap: Record<string, string> = { a: 'A', b: 'B', c: 'C', d: 'D', e: 'E', '1': 'A', '2': 'B', '3': 'C', '4': 'D', '5': 'E' };
        const letter = keyMap[e.key.toLowerCase()];
        if (letter && current.options.some((o) => o.key === letter)) {
          e.preventDefault();
          checkObjective(letter);
        }
      } else if (current.type === 'multi' && !checked) {
        const keyMap: Record<string, string> = { a: 'A', b: 'B', c: 'C', d: 'D', e: 'E', '1': 'A', '2': 'B', '3': 'C', '4': 'D', '5': 'E' };
        const letter = keyMap[e.key.toLowerCase()];
        if (letter && current.options.some((o) => o.key === letter)) {
          e.preventDefault();
          setDraftChoice((prev) => {
            const arr = Array.isArray(prev) ? prev : [];
            return arr.includes(letter) ? arr.filter((x) => x !== letter) : [...arr, letter];
          });
        } else if (e.key === 'Enter') {
          e.preventDefault();
          checkObjective();
        }
      } else if (checked) {
        if (e.key === 'Enter') {
          e.preventDefault();
          goDelta(1);
        } else if (['1', '2', '3', '4'].includes(e.key)) {
          e.preventDefault();
          onRateFSRS(current.id, Number(e.key) as FSRSRating);
          goDelta(1);
        }
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [current, checked, draftChoice, draftBlanks, currentIdx, filteredList]);

  const handleRunObjectiveSnippet = async () => {
    if (!current?.runnableSnippet) return;
    setSnippetRunning(true);
    try {
      const res = await fetch('/api/verify-snippet', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ code: current.runnableSnippet }),
      });
      const data: JudgeResponse = await res.json();
      setSnippetResult(data);
    } catch (e) {
      setSnippetResult({ status: 'ERR', label: '运行失败', detail: String(e) });
    } finally {
      setSnippetRunning(false);
    }
  };

  const fsrsPreview = useMemo(() => previewFSRSIntervals(currentRecord?.fsrs), [currentRecord?.fsrs]);
  const isIDEQuestion = current && ['coding', 'function', 'code_blank'].includes(current.type);

  return (
    <div className="max-w-[1600px] mx-auto px-3 sm:px-5 py-4 space-y-3.5">
      {/* Compact Filter Toolbar */}
      <div
        className="rounded-xl px-3.5 py-2.5 border flex flex-wrap items-center justify-between gap-2.5"
        style={{ backgroundColor: 'var(--bg-surface)', borderColor: 'var(--border-subtle)' }}
      >
        <div className="flex flex-wrap items-center gap-2">
          <button
            onClick={() => setSidebarOpen((v) => !v)}
            className="p-1.5 rounded-lg border transition-colors cursor-pointer"
            style={{
              backgroundColor: sidebarOpen ? 'var(--brand-soft)' : 'transparent',
              borderColor: 'var(--border-strong)',
              color: sidebarOpen ? 'var(--brand-ink)' : 'var(--ink-secondary)',
            }}
            title="展开/折叠题号面板 ([)"
          >
            <PanelLeft className="w-4 h-4" />
          </button>

          <select
            value={filters.setKey}
            onChange={(e) => {
              setShuffledIds(null);
              onFiltersChange({ ...filters, setKey: e.target.value });
            }}
            className="text-xs font-medium px-2.5 py-1.5 rounded-lg border outline-none cursor-pointer"
            style={{ backgroundColor: 'var(--bg-canvas)', borderColor: 'var(--border-strong)', color: 'var(--ink-primary)' }}
          >
            <option value="ALL">全部 22 套题集</option>
            {sets.map((s) => (
              <option key={s.id} value={s.key}>
                {s.key} ({s.count}题)
              </option>
            ))}
          </select>

          <select
            value={filters.topic}
            onChange={(e) => onFiltersChange({ ...filters, topic: e.target.value })}
            className="text-xs font-medium px-2.5 py-1.5 rounded-lg border outline-none cursor-pointer"
            style={{ backgroundColor: 'var(--bg-canvas)', borderColor: 'var(--border-strong)', color: 'var(--ink-primary)' }}
          >
            {TOPICS.map((t) => (
              <option key={t} value={t}>
                {t === 'ALL' ? '全部 7 大专题' : t}
              </option>
            ))}
          </select>

          <select
            value={filters.qtype}
            onChange={(e) => onFiltersChange({ ...filters, qtype: e.target.value })}
            className="text-xs font-medium px-2.5 py-1.5 rounded-lg border outline-none cursor-pointer"
            style={{ backgroundColor: 'var(--bg-canvas)', borderColor: 'var(--border-strong)', color: 'var(--ink-primary)' }}
          >
            <option value="ALL">全部题型</option>
            <option value="tf">判断题</option>
            <option value="single">单选题</option>
            <option value="multi">多选题</option>
            <option value="blank">填空题</option>
            <option value="coding_all">全部编程/函数/程序填空</option>
            <option value="code_blank">程序填空题</option>
            <option value="function">函数题</option>
            <option value="coding">编程题</option>
          </select>

          <select
            value={filters.status}
            onChange={(e) => onFiltersChange({ ...filters, status: e.target.value })}
            className="text-xs font-medium px-2.5 py-1.5 rounded-lg border outline-none cursor-pointer"
            style={{ backgroundColor: 'var(--bg-canvas)', borderColor: 'var(--border-strong)', color: 'var(--ink-primary)' }}
          >
            <option value="ALL">全部状态</option>
            <option value="unseen">仅看未做</option>
            <option value="wrong">仅看错题</option>
            <option value="due">FSRS 到期复习</option>
            <option value="starred">仅看收藏</option>
            <option value="correct">仅看已做对</option>
          </select>

          <button
            onClick={() => {
              if (shuffledIds) {
                setShuffledIds(null);
              } else {
                const ids = filteredList.map((q) => q.id);
                for (let i = ids.length - 1; i > 0; i--) {
                  const j = Math.floor(Math.random() * (i + 1));
                  [ids[i], ids[j]] = [ids[j], ids[i]];
                }
                setShuffledIds(ids);
              }
            }}
            className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border text-xs font-medium cursor-pointer"
            style={{
              backgroundColor: shuffledIds ? 'var(--accent-soft)' : 'transparent',
              borderColor: shuffledIds ? 'var(--accent)' : 'var(--border-strong)',
              color: shuffledIds ? 'var(--accent)' : 'var(--ink-secondary)',
            }}
          >
            <Shuffle className="w-3.5 h-3.5" />
            <span>{shuffledIds ? '已乱序' : '随机乱序'}</span>
          </button>
        </div>

        {/* Prev / Counter / Star / Next */}
        <div className="flex items-center gap-2">
          <span className="text-xs font-mono" style={{ color: 'var(--ink-muted)' }}>
            {filteredList.length > 0 ? `${currentIdx + 1} / ${filteredList.length}` : '0 / 0'}
          </span>
          {current && (
            <button
              onClick={() => onToggleStar(current.id)}
              className="p-1.5 rounded-lg border cursor-pointer"
              style={{ borderColor: 'var(--border-strong)' }}
              title="收藏此题 (S)"
            >
              <Star
                className={`w-4 h-4 ${currentRecord?.starred ? 'fill-amber-400 text-amber-400' : ''}`}
                style={{ color: currentRecord?.starred ? undefined : 'var(--ink-muted)' }}
              />
            </button>
          )}
          <button
            onClick={() => goDelta(-1)}
            disabled={currentIdx <= 0}
            className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border text-xs font-semibold disabled:opacity-40 cursor-pointer"
            style={{ borderColor: 'var(--border-strong)', color: 'var(--ink-primary)' }}
          >
            <ChevronLeft className="w-3.5 h-3.5" />
            上一题
          </button>
          <button
            onClick={() => goDelta(1)}
            disabled={currentIdx < 0 || currentIdx >= filteredList.length - 1}
            className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-xs font-semibold text-white disabled:opacity-40 cursor-pointer"
            style={{ backgroundColor: 'var(--brand)' }}
          >
            下一题
            <ChevronRight className="w-3.5 h-3.5" />
          </button>
        </div>
      </div>

      {/* Main Content Area: Sidebar Drawer + Question Canvas */}
      <div className="flex gap-3.5 items-start">
        {sidebarOpen && (
          <aside
            className="hidden md:flex flex-col w-64 shrink-0 rounded-2xl border overflow-hidden max-h-[calc(100vh-124px)]"
            style={{ backgroundColor: 'var(--bg-surface)', borderColor: 'var(--border-subtle)' }}
          >
            <div
              className="px-3.5 py-2.5 border-b text-xs font-semibold flex items-center justify-between"
              style={{ borderColor: 'var(--border-subtle)', backgroundColor: 'var(--bg-subtle)' }}
            >
              <span>题目导航 ({filteredList.length})</span>
              <span className="font-mono text-[11px]" style={{ color: 'var(--ok)' }}>
                对 {filteredList.filter((q) => records[q.id]?.status === 'correct').length}
              </span>
            </div>
            <div className="flex-1 overflow-y-auto p-2 space-y-1">
              {filteredList.map((q, idx) => {
                const rec = records[q.id];
                const active = current?.id === q.id;
                return (
                  <button
                    key={q.id}
                    onClick={() => onActiveQuestionChange(q.id)}
                    className="w-full text-left px-2.5 py-2 rounded-lg flex items-center gap-2 text-xs transition-colors cursor-pointer"
                    style={{
                      backgroundColor: active ? 'var(--brand-soft)' : 'transparent',
                      color: active ? 'var(--brand-ink)' : 'var(--ink-primary)',
                    }}
                  >
                    <span
                      className="w-2 h-2 rounded-full shrink-0"
                      style={{
                        backgroundColor:
                          rec?.status === 'correct'
                            ? 'var(--ok)'
                            : rec?.status === 'wrong'
                            ? 'var(--err)'
                            : 'var(--border-strong)',
                      }}
                    />
                    <span className="font-mono text-[11px] opacity-70 shrink-0">
                      {idx + 1}. {q.setKey} {q.label}
                    </span>
                    <span className="truncate flex-1">{q.title}</span>
                    {rec?.starred && <Star className="w-3 h-3 shrink-0 fill-amber-400 text-amber-400" />}
                  </button>
                );
              })}
            </div>
          </aside>
        )}

        {/* Active Question Workspace */}
        <div className="flex-1 min-w-0">
          {!current ? (
            <div
              className="rounded-2xl p-12 border text-center space-y-3"
              style={{ backgroundColor: 'var(--bg-surface)', borderColor: 'var(--border-subtle)' }}
            >
              <p className="text-base font-semibold">当前筛选条件下没有题目</p>
              <button
                onClick={() => onFiltersChange({ setKey: 'ALL', topic: 'ALL', qtype: 'ALL', status: 'ALL' })}
                className="px-4 py-2 rounded-xl text-sm font-semibold text-white cursor-pointer"
                style={{ backgroundColor: 'var(--brand)' }}
              >
                重置筛选条件
              </button>
            </div>
          ) : isIDEQuestion ? (
            <CodingWorkspace
              question={current}
              record={currentRecord}
              theme={theme}
              fontSize={editorFontSize}
              onFontSizeChange={onEditorFontSizeChange}
              onSaveCode={(c) => onSaveCode(current.id, c)}
              onSaveBlanks={(b) => onSaveBlanks(current.id, b)}
              onSaveNote={(n) => onSaveNote(current.id, n)}
              onRecordResult={(ok, verdict) => onRecordCodingResult(current, ok, verdict)}
              onRateFSRS={(rt) => onRateFSRS(current.id, rt)}
            />
          ) : (
            /* ULTRA-COMFORTABLE OBJECTIVE QUESTION CARD */
            <div className="max-w-[840px] mx-auto space-y-4">
              <article
                className="rounded-2xl p-6 sm:p-7 border space-y-5"
                style={{
                  backgroundColor: 'var(--bg-surface)',
                  borderColor: 'var(--border-subtle)',
                  boxShadow: 'var(--shadow-card)',
                }}
              >
                {/* Header Badges */}
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex flex-wrap items-center gap-2">
                    <span
                      className="text-xs font-mono font-bold px-2.5 py-1 rounded-lg"
                      style={{ backgroundColor: 'var(--brand-soft)', color: 'var(--brand-ink)' }}
                    >
                      {current.setKey} · {current.label}
                    </span>
                    <span
                      className="text-xs font-medium px-2.5 py-1 rounded-lg"
                      style={{ backgroundColor: 'var(--bg-subtle)', color: 'var(--ink-secondary)' }}
                    >
                      {current.kind} · {current.score} 分
                    </span>
                    <span
                      className="text-xs font-medium px-2.5 py-1 rounded-lg"
                      style={{ backgroundColor: 'var(--accent-soft)', color: 'var(--accent)' }}
                    >
                      {current.topic}
                    </span>
                    {current.keyPoint && (
                      <span className="text-xs" style={{ color: 'var(--ink-muted)' }}>
                        #{current.keyPoint}
                      </span>
                    )}
                  </div>
                  <a
                    href={current.ptaUrl}
                    target="_blank"
                    rel="noreferrer"
                    className="text-xs inline-flex items-center gap-1 hover:underline"
                    style={{ color: 'var(--ink-muted)' }}
                  >
                    PTA 原题集 <ExternalLink className="w-3 h-3" />
                  </a>
                </div>

                {/* Stem */}
                <MarkdownView content={current.stem} className="text-[15.5px]" />

                {/* Inline Cloud GCC Live Snippet Verifier (Killer feature for tracing C MCQs!) */}
                {current.runnableSnippet && (
                  <div className="space-y-2">
                    <button
                      onClick={handleRunObjectiveSnippet}
                      disabled={snippetRunning}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border text-xs font-semibold transition-colors cursor-pointer"
                      style={{
                        backgroundColor: 'var(--bg-subtle)',
                        borderColor: 'var(--border-strong)',
                        color: 'var(--brand-ink)',
                      }}
                    >
                      {snippetRunning ? (
                        <Loader2 className="w-3.5 h-3.5 animate-spin" />
                      ) : (
                        <Play className="w-3.5 h-3.5" />
                      )}
                      <span>在云端 GCC 实测运行题面代码</span>
                    </button>
                    {snippetResult && (
                      <div
                        className="rounded-xl p-3 border font-mono text-xs"
                        style={{ backgroundColor: 'var(--code-bg)', borderColor: 'var(--code-border)' }}
                      >
                        <div className="flex items-center justify-between mb-1 text-[11px]" style={{ color: 'var(--ink-muted)' }}>
                          <span>实际运行输出 ({snippetResult.provider || 'Cloud GCC'})</span>
                          <span>{snippetResult.timeMs || 0} ms</span>
                        </div>
                        <pre className="m-0 whitespace-pre-wrap">
                          {snippetResult.status === 'CE'
                            ? `[编译错误]\n${snippetResult.compileLog}`
                            : snippetResult.stdout || '(无输出)'}
                        </pre>
                      </div>
                    )}
                  </div>
                )}

                {/* Interactive Answer Controls */}
                {current.type === 'tf' && (
                  <div className="grid grid-cols-2 gap-3 pt-1">
                    {[
                      { k: 'T', label: '正确 (True)', hint: 'T / 1' },
                      { k: 'F', label: '错误 (False)', hint: 'F / 2' },
                    ].map((opt) => {
                      const selected = draftChoice === opt.k;
                      const isAns = String(current.answer).toUpperCase() === opt.k;
                      let border = 'var(--border-strong)';
                      let bg = 'var(--bg-canvas)';
                      if (checked) {
                        if (isAns) {
                          border = 'var(--ok)';
                          bg = 'var(--ok-soft)';
                        } else if (selected && !isAns) {
                          border = 'var(--err)';
                          bg = 'var(--err-soft)';
                        }
                      } else if (selected) {
                        border = 'var(--brand)';
                        bg = 'var(--brand-soft)';
                      }
                      return (
                        <button
                          key={opt.k}
                          onClick={() => !checked && checkObjective(opt.k)}
                          disabled={checked}
                          className="p-4 rounded-xl border-2 text-left flex items-center justify-between transition-all cursor-pointer disabled:cursor-default"
                          style={{ borderColor: border, backgroundColor: bg }}
                        >
                          <div className="flex items-center gap-2.5">
                            <span className="font-mono font-bold text-sm">{opt.k}</span>
                            <span className="font-semibold text-sm">{opt.label}</span>
                          </div>
                          <span className="kbd-badge">{opt.hint}</span>
                        </button>
                      );
                    })}
                  </div>
                )}

                {(current.type === 'single' || current.type === 'multi') && (
                  <div className="space-y-2.5 pt-1">
                    {current.options.map((opt, oi) => {
                      const selected =
                        current.type === 'multi'
                          ? Array.isArray(draftChoice) && draftChoice.includes(opt.key)
                          : draftChoice === opt.key;
                      const expectedList = Array.isArray(current.answer)
                        ? current.answer
                        : String(current.answer || '').split('');
                      const isAns = expectedList.includes(opt.key);

                      let border = 'var(--border-subtle)';
                      let bg = 'var(--bg-canvas)';
                      if (checked) {
                        if (isAns) {
                          border = 'var(--ok)';
                          bg = 'var(--ok-soft)';
                        } else if (selected && !isAns) {
                          border = 'var(--err)';
                          bg = 'var(--err-soft)';
                        }
                      } else if (selected) {
                        border = 'var(--brand)';
                        bg = 'var(--brand-soft)';
                      }

                      return (
                        <button
                          key={opt.key}
                          onClick={() => {
                            if (checked) return;
                            if (current.type === 'single') {
                              checkObjective(opt.key);
                            } else {
                              setDraftChoice((prev) => {
                                const arr = Array.isArray(prev) ? prev : [];
                                return arr.includes(opt.key) ? arr.filter((x) => x !== opt.key) : [...arr, opt.key];
                              });
                            }
                          }}
                          disabled={checked}
                          className="w-full text-left px-4 py-3.5 rounded-xl border-[1.5px] flex items-start gap-3 transition-all hover:border-[var(--brand)] cursor-pointer disabled:cursor-default"
                          style={{ borderColor: border, backgroundColor: bg }}
                        >
                          <span
                            className="w-6 h-6 rounded-md font-mono text-xs font-bold flex items-center justify-center shrink-0 mt-0.5 border"
                            style={{
                              backgroundColor: selected || (checked && isAns) ? 'var(--brand)' : 'var(--bg-surface)',
                              borderColor: selected || (checked && isAns) ? 'var(--brand)' : 'var(--border-strong)',
                              color: selected || (checked && isAns) ? '#fff' : 'var(--ink-primary)',
                            }}
                          >
                            {opt.key}
                          </span>
                          <div className="flex-1 min-w-0">
                            <MarkdownView content={opt.text} className="text-[14.5px]" />
                          </div>
                          {!checked && <span className="kbd-badge shrink-0 mt-0.5">{oi + 1}</span>}
                          {checked && isAns && <CheckCircle2 className="w-4 h-4 shrink-0 mt-1" style={{ color: 'var(--ok)' }} />}
                          {checked && selected && !isAns && <XCircle className="w-4 h-4 shrink-0 mt-1" style={{ color: 'var(--err)' }} />}
                        </button>
                      );
                    })}

                    {current.type === 'multi' && !checked && (
                      <div className="pt-1">
                        <button
                          onClick={() => checkObjective()}
                          disabled={!Array.isArray(draftChoice) || draftChoice.length === 0}
                          className="px-5 py-2.5 rounded-xl text-sm font-semibold text-white disabled:opacity-40 cursor-pointer"
                          style={{ backgroundColor: 'var(--brand)' }}
                        >
                          确认提交多选答案 (Enter)
                        </button>
                      </div>
                    )}
                  </div>
                )}

                {current.type === 'blank' && (
                  <div className="space-y-3 pt-1">
                    {draftBlanks.map((val, idx) => {
                      const expected = Array.isArray(current.answer) ? current.answer[idx] : String(current.answer ?? '');
                      const match = checked ? normBlank(val) === normBlank(expected) : null;
                      return (
                        <div key={idx} className="space-y-1">
                          <label className="text-xs font-semibold font-mono" style={{ color: 'var(--brand-ink)' }}>
                            第 {idx + 1} 空
                          </label>
                          <input
                            value={val}
                            disabled={checked}
                            onChange={(e) => {
                              const next = [...draftBlanks];
                              next[idx] = e.target.value;
                              setDraftBlanks(next);
                            }}
                            onKeyDown={(e) => {
                              if (e.key === 'Enter' && !checked) checkObjective();
                            }}
                            placeholder="输入程序运行输出或填空结果..."
                            className="w-full px-3.5 py-2.5 rounded-xl border-2 font-mono text-sm outline-none"
                            style={{
                              backgroundColor: 'var(--bg-canvas)',
                              borderColor:
                                match === true ? 'var(--ok)' : match === false ? 'var(--err)' : 'var(--border-strong)',
                              color: 'var(--ink-primary)',
                            }}
                          />
                        </div>
                      );
                    })}
                    {!checked && (
                      <button
                        onClick={() => checkObjective()}
                        className="px-5 py-2.5 rounded-xl text-sm font-semibold text-white cursor-pointer"
                        style={{ backgroundColor: 'var(--brand)' }}
                      >
                        核对填空答案 (Enter)
                      </button>
                    )}
                  </div>
                )}

                {/* Answer Reveal + Explanation + FSRS Rating Strip */}
                {checked && (
                  <div
                    className="rounded-xl p-4 sm:p-5 border space-y-3.5 mt-2"
                    style={{
                      backgroundColor: isRight ? 'var(--ok-soft)' : 'var(--err-soft)',
                      borderColor: isRight ? 'var(--ok)' : 'var(--err)',
                    }}
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="flex items-center gap-2 font-bold text-sm">
                        {isRight ? (
                          <>
                            <CheckCircle2 className="w-4 h-4" style={{ color: 'var(--ok)' }} />
                            <span style={{ color: 'var(--ok)' }}>回答正确！</span>
                          </>
                        ) : (
                          <>
                            <XCircle className="w-4 h-4" style={{ color: 'var(--err)' }} />
                            <span style={{ color: 'var(--err)' }}>答错了，已自动收录到错题本</span>
                          </>
                        )}
                      </div>
                      <span
                        className="text-xs font-mono font-bold px-2.5 py-1 rounded-md"
                        style={{ backgroundColor: 'var(--bg-surface)', color: 'var(--ink-primary)' }}
                      >
                        标准答案：{Array.isArray(current.answer) ? current.answer.join(' ； ') : current.answer}
                      </span>
                    </div>

                    {current.explanation && (
                      <div
                        className="rounded-lg p-3.5 border"
                        style={{ backgroundColor: 'var(--bg-surface)', borderColor: 'var(--border-subtle)' }}
                      >
                        <div className="flex items-center gap-1.5 text-xs font-bold mb-1.5" style={{ color: 'var(--brand-ink)' }}>
                          <Sparkles className="w-3.5 h-3.5" />
                          <span>逐题精解</span>
                        </div>
                        <MarkdownView content={current.explanation} className="text-sm" />
                      </div>
                    )}

                    {/* FSRS Memory Rating Buttons */}
                    <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
                      <span className="text-xs font-medium" style={{ color: 'var(--ink-secondary)' }}>
                        按记忆流畅度打分（自动排入 FSRS 复习队列，快捷键 1-4）：
                      </span>
                      <div className="flex flex-wrap items-center gap-1.5">
                        {([1, 2, 3, 4] as FSRSRating[]).map((rt) => {
                          const cfg: Record<FSRSRating, { label: string; color: string }> = {
                            1: { label: '1 重来', color: 'var(--err)' },
                            2: { label: '2 困难', color: 'var(--warn)' },
                            3: { label: '3 掌握', color: 'var(--brand)' },
                            4: { label: '4 秒杀', color: 'var(--ok)' },
                          };
                          return (
                            <button
                              key={rt}
                              onClick={() => {
                                onRateFSRS(current.id, rt);
                                goDelta(1);
                              }}
                              className="px-2.5 py-1.5 rounded-lg border text-xs font-semibold transition-all hover:-translate-y-0.5 cursor-pointer"
                              style={{
                                backgroundColor: 'var(--bg-surface)',
                                borderColor: cfg[rt].color,
                                color: cfg[rt].color,
                              }}
                            >
                              {cfg[rt].label}
                              <span className="ml-1 text-[10px] opacity-75">{fsrsPreview[rt]}</span>
                            </button>
                          );
                        })}
                      </div>
                    </div>
                  </div>
                )}

                {/* Collapsible Personal Note */}
                <div className="pt-2 border-t flex items-center justify-between" style={{ borderColor: 'var(--border-subtle)' }}>
                  <button
                    onClick={() => setShowNote((v) => !v)}
                    className="inline-flex items-center gap-1.5 text-xs font-medium cursor-pointer"
                    style={{ color: 'var(--ink-secondary)' }}
                  >
                    <StickyNote className="w-3.5 h-3.5" />
                    <span>{currentRecord?.note ? '编辑本题笔记' : '添加个人易错笔记'}</span>
                  </button>
                  <div className="hidden sm:flex items-center gap-2 text-[11px]" style={{ color: 'var(--ink-muted)' }}>
                    <Keyboard className="w-3.5 h-3.5" />
                    <span>
                      <span className="kbd-badge">A-D</span>/<span className="kbd-badge">T/F</span> 作答 ·{' '}
                      <span className="kbd-badge">J</span>/<span className="kbd-badge">K</span> 切题 ·{' '}
                      <span className="kbd-badge">S</span> 收藏
                    </span>
                  </div>
                </div>

                {showNote && (
                  <textarea
                    value={currentRecord?.note || ''}
                    onChange={(e) => onSaveNote(current.id, e.target.value)}
                    rows={3}
                    placeholder="写下你的避坑笔记，复习时一眼看懂..."
                    className="w-full rounded-xl p-3 text-xs border outline-none resize-y"
                    style={{
                      backgroundColor: 'var(--bg-canvas)',
                      borderColor: 'var(--border-strong)',
                      color: 'var(--ink-primary)',
                    }}
                  />
                )}
              </article>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
