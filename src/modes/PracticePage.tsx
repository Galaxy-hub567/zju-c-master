import React, { useEffect, useMemo, useState } from 'react';
import {
  ChevronLeft,
  ChevronRight,
  Star,
  PanelLeft,
  CheckCircle2,
  XCircle,
  Play,
  Loader2,
  StickyNote,
  ExternalLink,
  BookOpen,
} from 'lucide-react';
import type {
  FSRSRating,
  JudgeResponse,
  ProblemSetMeta,
  Question,
  QuestionRecord,
  StudyGraph,
} from '../types';
import { MarkdownView } from '../components/MarkdownView';
import { CodingWorkspace } from '../components/CodingWorkspace';
import { previewFSRSIntervals } from '../lib/fsrs';
import { apiVerifySnippet } from '../lib/judgeClient';
import { getEffectiveRecord } from '../lib/storage';

export interface PracticeFilters {
  status: 'ALL' | 'due' | 'wrong' | 'starred' | 'unseen' | 'correct';
  trackId: 'ALL' | 'track_struct' | 'track_recursion' | 'track_pointer';
  conceptId: string; // 'ALL' or conceptId
  setKey: string;    // 'ALL' or setKey
  qtype: string;     // 'ALL' | 'coding_all' | 'tf' | 'single' | 'multi' | 'blank' | 'code_blank' | 'function' | 'coding'
}

interface PracticePageProps {
  questions: Question[];
  sets: ProblemSetMeta[];
  graph: StudyGraph | null;
  records: Record<string, QuestionRecord>;
  filters: PracticeFilters;
  onFiltersChange: (f: PracticeFilters) => void;
  foldDuplicates: boolean;
  onToggleFoldDuplicates: () => void;
  activeQuestionId: string | null;
  onActiveQuestionChange: (id: string) => void;
  theme: 'light' | 'dark';
  editorFontSize: number;
  onEditorFontSizeChange: (n: number) => void;
  onSubmitObjective: (q: Question, userAns: string | string[], isCorrect: boolean) => void;
  onRecordCodingResult: (q: Question, isCorrect: boolean, verdict: string) => void;
  onSaveCode: (qid: string, code: string) => void;
  onSaveBlanks: (qid: string, blanks: string[]) => void;
  onToggleStar: (q: Question) => void;
  onSaveNote: (q: Question, note: string) => void;
  onRateFSRS: (q: Question, rating: FSRSRating) => void;
  onOpenConcept: (conceptId: string) => void;
}

function normBlank(s: string): string {
  return s.trim().replace(/\s+/g, ' ');
}

export const PracticePage: React.FC<PracticePageProps> = ({
  questions,
  sets,
  graph,
  records,
  filters,
  onFiltersChange,
  foldDuplicates,
  onToggleFoldDuplicates,
  activeQuestionId,
  onActiveQuestionChange,
  theme,
  editorFontSize,
  onEditorFontSizeChange,
  onSubmitObjective,
  onRecordCodingResult,
  onSaveCode,
  onSaveBlanks,
  onToggleStar,
  onSaveNote,
  onRateFSRS,
  onOpenConcept,
}) => {
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [draftChoice, setDraftChoice] = useState<string | string[]>('');
  const [draftBlanks, setDraftBlanks] = useState<string[]>([]);
  const [checked, setChecked] = useState(false);
  const [isRight, setIsRight] = useState(false);
  const [ratedThisAttempt, setRatedThisAttempt] = useState<FSRSRating | null>(null);
  const [showNote, setShowNote] = useState(false);
  const [showDupList, setShowDupList] = useState(false);
  const [snippetRunning, setSnippetRunning] = useState(false);
  const [snippetResult, setSnippetResult] = useState<JudgeResponse | null>(null);

  const qmap = useMemo(() => {
    const m = new Map<string, Question>();
    for (const q of questions) m.set(q.id, q);
    return m;
  }, [questions]);

  const trackIdSets = useMemo(() => {
    const out: Record<string, Set<string>> = {};
    if (graph) {
      for (const tr of graph.quizLabTracks) {
        out[tr.id] = new Set(tr.questionIds);
      }
    }
    return out;
  }, [graph]);

  const dupGroupMap = useMemo(() => {
    const m = new Map<string, { id: string; setKey: string; label: string }[]>();
    if (graph) {
      for (const g of graph.duplicateGroups) {
        for (const id of g.ids) m.set(id, g.occurrences);
      }
    }
    return m;
  }, [graph]);

  // Quick status counts (computed over canonical pool when foldDuplicates is ON)
  const counts = useMemo(() => {
    const now = Date.now();
    let due = 0;
    let wrong = 0;
    let starred = 0;
    let unseen = 0;
    const pool = foldDuplicates ? questions.filter((q) => (q.canonicalId || q.id) === q.id) : questions;
    for (const q of pool) {
      const rec = getEffectiveRecord(records, q);
      if (!rec || rec.status === 'unseen') unseen++;
      if (rec?.status === 'wrong') wrong++;
      if (rec?.starred) starred++;
      if (rec?.fsrs && rec.fsrs.dueAt <= now) due++;
    }
    return { total: pool.length, due, wrong, starred, unseen };
  }, [questions, records, foldDuplicates]);

  const filteredList = useMemo(() => {
    const now = Date.now();
    // If filtering by a specific original PTA set, show all items of that set even when foldDuplicates is on
    const applyFold = foldDuplicates && filters.setKey === 'ALL';
    let list = questions.filter((q) => {
      if (applyFold && (q.canonicalId || q.id) !== q.id) return false;
      if (filters.setKey !== 'ALL' && q.setKey !== filters.setKey) return false;
      if (filters.conceptId !== 'ALL' && q.conceptId !== filters.conceptId) return false;
      if (filters.trackId !== 'ALL') {
        const setIds = trackIdSets[filters.trackId];
        if (!setIds || !setIds.has(q.id)) return false;
      }
      if (filters.qtype === 'coding_all') {
        if (!['code_blank', 'function', 'coding'].includes(q.type)) return false;
      } else if (filters.qtype !== 'ALL' && q.type !== filters.qtype) {
        return false;
      }
      const rec = getEffectiveRecord(records, q);
      if (filters.status === 'unseen' && rec && rec.status !== 'unseen') return false;
      if (filters.status === 'wrong' && rec?.status !== 'wrong') return false;
      if (filters.status === 'correct' && rec?.status !== 'correct') return false;
      if (filters.status === 'starred' && !rec?.starred) return false;
      if (filters.status === 'due' && !(rec?.fsrs && rec.fsrs.dueAt <= now)) return false;
      return true;
    });

    // If a quiz track is selected, preserve its curated pedagogical order!
    if (filters.trackId !== 'ALL' && graph) {
      const tr = graph.quizLabTracks.find((t) => t.id === filters.trackId);
      if (tr) {
        const ord = new Map(tr.questionIds.map((id, i) => [id, i]));
        list = [...list].sort((a, b) => (ord.get(a.id) ?? 999) - (ord.get(b.id) ?? 999));
      }
    }
    return list;
  }, [questions, filters, records, foldDuplicates, trackIdSets, graph]);

  const currentIdx = useMemo(() => {
    if (!filteredList.length) return -1;
    const idx = filteredList.findIndex((q) => q.id === activeQuestionId);
    if (idx >= 0) return idx;
    // Try canonical match when toggling duplicate folding
    if (activeQuestionId) {
      const target = qmap.get(activeQuestionId);
      if (target?.canonicalId) {
        const cIdx = filteredList.findIndex((q) => q.id === target.canonicalId);
        if (cIdx >= 0) return cIdx;
      }
    }
    return 0;
  }, [filteredList, activeQuestionId, qmap]);

  const current = currentIdx >= 0 ? filteredList[currentIdx] : null;
  const currentRecord = current ? getEffectiveRecord(records, current) : undefined;
  const isLabType = current ? ['code_blank', 'function', 'coding'].includes(current.type) : false;

  useEffect(() => {
    if (current && current.id !== activeQuestionId) {
      onActiveQuestionChange(current.id);
    }
  }, [current, activeQuestionId, onActiveQuestionChange]);

  useEffect(() => {
    if (!current) return;
    setChecked(false);
    setIsRight(false);
    setRatedThisAttempt(null);
    setSnippetResult(null);
    setShowDupList(false);
    const rec = getEffectiveRecord(records, current);
    setShowNote(Boolean(rec?.note));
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

  const checkObjective = () => {
    if (!current || checked) return;
    let ok = false;
    let submitted: string | string[] = draftChoice;

    if (current.type === 'tf' || current.type === 'single') {
      const val = String(draftChoice || '').toUpperCase();
      if (!val) return;
      submitted = val;
      ok = val === String(current.answer || '').toUpperCase();
    } else if (current.type === 'multi') {
      const arr = Array.isArray(draftChoice) ? [...draftChoice].sort() : [];
      if (!arr.length) return;
      submitted = arr;
      const exp = Array.isArray(current.answer)
        ? [...current.answer].sort().join('')
        : String(current.answer || '').split('').sort().join('');
      ok = arr.join('') === exp;
    } else if (current.type === 'blank') {
      const exp = Array.isArray(current.answer) ? current.answer : [String(current.answer || '')];
      submitted = draftBlanks;
      ok =
        exp.length > 0 &&
        exp.every((e, i) => normBlank(draftBlanks[i] || '').replace(/;+$/, '') === normBlank(String(e)).replace(/;+$/, ''));
    }

    setChecked(true);
    setIsRight(ok);
    onSubmitObjective(current, submitted, ok);
  };

  // Safe keyboard shortcuts (ignored inside inputs, CodeMirror, or IME composition)
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.isComposing || e.metaKey || e.ctrlKey || e.altKey) return;
      const target = e.target as HTMLElement | null;
      if (
        target &&
        (target.tagName === 'INPUT' ||
          target.tagName === 'TEXTAREA' ||
          target.tagName === 'SELECT' ||
          target.isContentEditable ||
          target.closest('.cm-editor'))
      ) {
        return;
      }
      if (!current) return;
      const k = e.key.toLowerCase();
      if (k === 'n' || e.key === 'ArrowRight') {
        e.preventDefault();
        goDelta(1);
      } else if (k === 'p' || e.key === 'ArrowLeft') {
        e.preventDefault();
        goDelta(-1);
      } else if (k === 's') {
        e.preventDefault();
        onToggleStar(current);
      } else if (!isLabType && !checked) {
        if (current.type === 'tf' && (k === '1' || k === '2')) {
          setDraftChoice(k === '1' ? 'T' : 'F');
        } else if (current.type === 'single' && ['1', '2', '3', '4'].includes(k)) {
          const opt = current.options[Number(k) - 1];
          if (opt) setDraftChoice(opt.key);
        } else if (e.key === 'Enter' && current.type !== 'blank') {
          e.preventDefault();
          checkObjective();
        }
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [current, currentIdx, filteredList, checked, draftChoice, isLabType]);

  const runObjSnippet = async () => {
    if (!current?.runnableSnippet) return;
    setSnippetRunning(true);
    setSnippetResult(null);
    try {
      const res = await apiVerifySnippet(current.runnableSnippet);
      setSnippetResult(res);
    } catch (e) {
      setSnippetResult({ status: 'ERR', label: '暂时无法连接编译服务', detail: String(e) });
    } finally {
      setSnippetRunning(false);
    }
  };

  const activeConceptObj = useMemo(() => {
    if (!graph || !current?.conceptId) return null;
    return graph.concepts.find((c) => c.id === current.conceptId) || null;
  }, [graph, current]);

  const otherOccurrences = useMemo(() => {
    if (!current) return [];
    const list = dupGroupMap.get(current.id) || [];
    return list.filter((o) => o.id !== current.id);
  }, [current, dupGroupMap]);

  const fsrsPreview = useMemo(() => {
    // Preview relative to preAttemptFsrs so manual adjustments are truthful
    return previewFSRSIntervals(currentRecord?.preAttemptFsrs);
  }, [currentRecord?.preAttemptFsrs]);

  const emptyMessage = useMemo(() => {
    if (filters.status === 'due') return '今天没有到期的题。可以切回「全部题目」继续上次的练习。';
    if (filters.status === 'wrong') return '这里会保留你上一次答错的题。目前没有未消灭的错题。';
    if (filters.status === 'starred') return '遇到想再看一遍的题，点「收藏」就能在这里找到。';
    return '当前筛选条件下没有题目，试着放宽章节或题型筛选。';
  }, [filters.status]);

  const doneInList = useMemo(() => {
    return filteredList.filter((q) => {
      const r = getEffectiveRecord(records, q);
      return r && r.status !== 'unseen';
    }).length;
  }, [filteredList, records]);

  return (
    <div className="mx-auto w-full px-5 sm:px-8 lg:px-10 py-6 pb-20" style={{ maxWidth: 'var(--studio-max)' }}>
      {/* ==================== TOP CALM FILTER BAR ==================== */}
      <div className="space-y-3 pb-5 border-b" style={{ borderColor: 'var(--rule)' }}>
        {/* Row 1: Primary queues (All / Due / Wrong / Starred / Unseen) + Quiz Lab Tracks */}
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-1.5" role="tablist" aria-label="练习队列">
            {(
              [
                ['ALL', `全部题目 (${counts.total})`],
                ['due', `到期复习 (${counts.due})`],
                ['wrong', `上次答错 (${counts.wrong})`],
                ['starred', `已收藏 (${counts.starred})`],
                ['unseen', `未做 (${counts.unseen})`],
              ] as [PracticeFilters['status'], string][]
            ).map(([k, label]) => {
              const active = filters.status === k && filters.trackId === 'ALL';
              return (
                <button
                  key={k}
                  type="button"
                  onClick={() => onFiltersChange({ ...filters, status: k, trackId: 'ALL' })}
                  className="px-3 py-1.5 rounded-[8px] text-[13.5px] font-medium cursor-pointer transition-colors"
                  style={{
                    backgroundColor: active ? 'var(--selected-bg)' : 'transparent',
                    color: active ? 'var(--selected-fg)' : 'var(--ink-secondary)',
                  }}
                >
                  {label}
                </button>
              );
            })}
          </div>

          {/* Quiz 12/23 Lab Track quick switches */}
          <div className="flex flex-wrap items-center gap-1.5">
            <span className="text-[12.5px] mr-1" style={{ color: 'var(--ink-muted)' }}>
              12/23 上机专项：
            </span>
            {(
              [
                ['track_struct', '结构体 (8)'],
                ['track_recursion', '递归 (15)'],
                ['track_pointer', '指针 (14)'],
              ] as [PracticeFilters['trackId'], string][]
            ).map(([tid, label]) => {
              const active = filters.trackId === tid;
              return (
                <button
                  key={tid}
                  type="button"
                  onClick={() =>
                    onFiltersChange({
                      ...filters,
                      trackId: active ? 'ALL' : tid,
                      status: 'ALL',
                      conceptId: 'ALL',
                      setKey: 'ALL',
                      qtype: 'ALL',
                    })
                  }
                  className="px-2.5 py-1 rounded-[7px] border text-[13px] font-medium cursor-pointer transition-colors"
                  style={{
                    backgroundColor: active ? 'var(--quiz-bg)' : 'transparent',
                    borderColor: active ? 'var(--quiz-border)' : 'var(--rule)',
                    color: active ? 'var(--quiz-fg)' : 'var(--ink-secondary)',
                  }}
                >
                  {label}
                </button>
              );
            })}
          </div>
        </div>

        {/* Row 2: Secondary facets + Deduplication toggle */}
        <div className="flex flex-wrap items-center justify-between gap-3 text-[13.5px]">
          <div className="flex flex-wrap items-center gap-2.5">
            <button
              type="button"
              onClick={() => setDrawerOpen((v) => !v)}
              className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-[7px] border cursor-pointer"
              style={{
                backgroundColor: drawerOpen ? 'var(--selected-bg)' : 'var(--surface)',
                borderColor: drawerOpen ? 'var(--selected-border)' : 'var(--rule-strong)',
                color: drawerOpen ? 'var(--selected-fg)' : 'var(--ink)',
              }}
            >
              <PanelLeft className="w-3.5 h-3.5" />
              <span>题目目录</span>
            </button>

            <select
              aria-label="按概念筛选"
              value={filters.conceptId}
              onChange={(e) => onFiltersChange({ ...filters, conceptId: e.target.value, trackId: 'ALL' })}
              className="rounded-[7px] border px-2.5 py-1.5 text-[13.5px]"
              style={{ backgroundColor: 'var(--surface)', borderColor: 'var(--rule-strong)', color: 'var(--ink)' }}
            >
              <option value="ALL">概念：全部</option>
              {graph?.chapters.map((ch) => (
                <optgroup key={ch.id} label={ch.title}>
                  {graph.concepts
                    .filter((c) => c.chapterId === ch.id && c.uniqueQuestionCount > 0)
                    .map((c) => (
                      <option key={c.id} value={c.id}>
                        {c.questionTitle || c.title} ({c.uniqueQuestionCount})
                      </option>
                    ))}
                </optgroup>
              ))}
            </select>

            <select
              aria-label="按题型筛选"
              value={filters.qtype}
              onChange={(e) => onFiltersChange({ ...filters, qtype: e.target.value })}
              className="rounded-[7px] border px-2.5 py-1.5 text-[13.5px]"
              style={{ backgroundColor: 'var(--surface)', borderColor: 'var(--rule-strong)', color: 'var(--ink)' }}
            >
              <option value="ALL">题型：全部</option>
              <option value="coding_all">全部上机题（填空/函数/编程）</option>
              <option value="tf">判断题</option>
              <option value="single">单选题</option>
              <option value="multi">多选题</option>
              <option value="blank">填空题</option>
              <option value="code_blank">程序填空题</option>
              <option value="function">函数题</option>
              <option value="coding">编程题</option>
            </select>

            <select
              aria-label="按原题集筛选"
              value={filters.setKey}
              onChange={(e) => onFiltersChange({ ...filters, setKey: e.target.value, trackId: 'ALL' })}
              className="rounded-[7px] border px-2.5 py-1.5 text-[13.5px]"
              style={{ backgroundColor: 'var(--surface)', borderColor: 'var(--rule-strong)', color: 'var(--ink)' }}
            >
              <option value="ALL">原题集：全部 22 套</option>
              {sets.map((s) => (
                <option key={s.id} value={s.key}>
                  {s.key}（{s.count} 题）
                </option>
              ))}
            </select>
          </div>

          {/* Transparent Duplicate Folding Toggle */}
          <button
            type="button"
            onClick={onToggleFoldDuplicates}
            className="inline-flex items-center gap-2 text-[13px] cursor-pointer px-2.5 py-1.5 rounded-[7px] border"
            style={{
              backgroundColor: 'var(--surface)',
              borderColor: 'var(--rule)',
              color: 'var(--ink-secondary)',
            }}
            title={
              foldDuplicates
                ? '已自动合并跨题集完全重复的题（687 道唯一题），答对一道自动同步所有重复出处'
                : '当前展示全部 769 道原题（包含跨题集重复出现的题目）'
            }
          >
            <span>合并重复题</span>
            <span
              className="font-semibold px-1.5 py-0.5 rounded-[4px] text-[11.5px]"
              style={{
                backgroundColor: foldDuplicates ? 'var(--selected-bg)' : 'var(--surface-subtle)',
                color: foldDuplicates ? 'var(--selected-fg)' : 'var(--ink-secondary)',
              }}
            >
              {foldDuplicates ? '开 · 687 题' : '关 · 769 题'}
            </span>
          </button>
        </div>
      </div>

      {/* Quiet 3px Task Progress Strip */}
      {filteredList.length > 0 && (
        <div className="pt-4 pb-6 space-y-1.5">
          <div className="flex items-center justify-between text-[13px] tabular-nums" style={{ color: 'var(--ink-secondary)' }}>
            <span>
              第 {currentIdx + 1} / {filteredList.length} 题
              {filters.trackId !== 'ALL' && graph && (
                <span className="ml-2" style={{ color: 'var(--quiz-fg)' }}>
                  · {graph.quizLabTracks.find((t) => t.id === filters.trackId)?.title}
                </span>
              )}
            </span>
            <span>当前队列已练 {doneInList} 题</span>
          </div>
          <div className="h-[3px] w-full rounded-full overflow-hidden" style={{ backgroundColor: 'var(--rule)' }}>
            <div
              className="h-full trace-glide"
              style={{
                width: `${Math.round(((currentIdx + 1) / filteredList.length) * 100)}%`,
                backgroundColor: 'var(--action-bg)',
              }}
            />
          </div>
        </div>
      )}

      {/* ==================== MAIN CONTENT AREA ==================== */}
      {!current ? (
        <div className="py-16 text-center space-y-4">
          <p className="text-[16px] m-0" style={{ color: 'var(--ink-secondary)' }}>
            {emptyMessage}
          </p>
          <button
            type="button"
            onClick={() =>
              onFiltersChange({
                status: 'ALL',
                trackId: 'ALL',
                conceptId: 'ALL',
                setKey: 'ALL',
                qtype: 'ALL',
              })
            }
            className="px-4 py-2 rounded-[8px] text-[14px] font-medium cursor-pointer"
            style={{ backgroundColor: 'var(--action-bg)', color: 'var(--action-fg)' }}
          >
            回到全部题目
          </button>
        </div>
      ) : (
        <div className={`grid grid-cols-1 ${drawerOpen ? 'lg:grid-cols-12' : ''} gap-6 items-start`}>
          {/* Collapsible Question Index Rail */}
          {drawerOpen && (
            <aside
              className="lg:col-span-3 rounded-[12px] border p-3 max-h-[70vh] overflow-y-auto space-y-1"
              style={{ backgroundColor: 'var(--surface)', borderColor: 'var(--rule)' }}
            >
              {filteredList.map((q, idx) => {
                const rec = getEffectiveRecord(records, q);
                const active = q.id === current.id;
                return (
                  <button
                    key={q.id}
                    type="button"
                    onClick={() => onActiveQuestionChange(q.id)}
                    className="w-full text-left px-2.5 py-2 rounded-[7px] text-[13px] flex items-center justify-between gap-2 cursor-pointer"
                    style={{
                      backgroundColor: active ? 'var(--selected-bg)' : 'transparent',
                      color: active ? 'var(--selected-fg)' : 'var(--ink)',
                    }}
                  >
                    <span className="truncate">
                      <span className="font-mono text-[12px] mr-1.5 opacity-75">{idx + 1}.</span>
                      {q.setKey} {q.label} {q.title ? `· ${q.title}` : ''}
                    </span>
                    <span
                      className="w-2 h-2 rounded-full shrink-0"
                      style={{
                        backgroundColor:
                          rec?.status === 'correct'
                            ? 'var(--correct-fg)'
                            : rec?.status === 'wrong'
                            ? 'var(--wrong-fg)'
                            : 'var(--rule-strong)',
                      }}
                    />
                  </button>
                );
              })}
            </aside>
          )}

          {/* Active Question Workspace */}
          <div className={drawerOpen ? 'lg:col-span-9 min-w-0' : 'min-w-0'}>
            {/* Question Metadata Header */}
            <div className="flex flex-wrap items-center justify-between gap-3 mb-5">
              <div className="space-y-1">
                <div className="flex flex-wrap items-center gap-2.5 text-[14px]">
                  <span className="font-mono font-semibold" style={{ color: 'var(--ink)' }}>
                    {current.setKey}，{current.label}
                  </span>
                  <span style={{ color: 'var(--ink-secondary)' }}>{current.kind}</span>
                  {current.title && (
                    <span className="font-medium" style={{ color: 'var(--ink)' }}>
                      {current.title}
                    </span>
                  )}
                  {otherOccurrences.length > 0 && (
                    <button
                      type="button"
                      onClick={() => setShowDupList((v) => !v)}
                      className="text-[12.5px] cursor-pointer hover:underline"
                      style={{ color: 'var(--selected-fg)' }}
                    >
                      还出现在 {otherOccurrences[0].setKey} {otherOccurrences[0].label}
                      {otherOccurrences.length > 1 ? ` 等 ${otherOccurrences.length} 处` : ''}
                    </button>
                  )}
                </div>

                {showDupList && otherOccurrences.length > 0 && (
                  <div className="text-[12.5px]" style={{ color: 'var(--ink-secondary)' }}>
                    相同原题出处：{otherOccurrences.map((o) => `${o.setKey} ${o.label}`).join('、')}（答对任意一处均自动同步）
                  </div>
                )}
              </div>

              <div className="flex flex-wrap items-center gap-2 text-[13.5px]">
                {activeConceptObj && (
                  <button
                    type="button"
                    onClick={() => onOpenConcept(activeConceptObj.id)}
                    className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-[7px] border cursor-pointer"
                    style={{ borderColor: 'var(--rule)', color: 'var(--selected-fg)', backgroundColor: 'var(--surface)' }}
                  >
                    <BookOpen className="w-3.5 h-3.5" />
                    <span>查看概念对照</span>
                  </button>
                )}

                <button
                  type="button"
                  onClick={() => onToggleStar(current)}
                  className="inline-flex items-center gap-1 px-2.5 py-1 rounded-[7px] border cursor-pointer"
                  style={{
                    backgroundColor: currentRecord?.starred ? 'var(--quiz-bg)' : 'var(--surface)',
                    borderColor: currentRecord?.starred ? 'var(--quiz-border)' : 'var(--rule)',
                    color: currentRecord?.starred ? 'var(--quiz-fg)' : 'var(--ink-secondary)',
                  }}
                >
                  <Star className={`w-3.5 h-3.5 ${currentRecord?.starred ? 'fill-current' : ''}`} />
                  <span>{currentRecord?.starred ? '已收藏' : '收藏'}</span>
                </button>

                <button
                  type="button"
                  onClick={() => setShowNote((v) => !v)}
                  className="inline-flex items-center gap-1 px-2.5 py-1 rounded-[7px] border cursor-pointer"
                  style={{
                    backgroundColor: showNote ? 'var(--surface-subtle)' : 'var(--surface)',
                    borderColor: 'var(--rule)',
                    color: 'var(--ink-secondary)',
                  }}
                >
                  <StickyNote className="w-3.5 h-3.5" />
                  <span>笔记</span>
                </button>

                {current.ptaUrl && (
                  <a
                    href={current.ptaUrl}
                    target="_blank"
                    rel="noreferrer"
                    className="inline-flex items-center gap-1 px-2.5 py-1 rounded-[7px] border no-underline"
                    style={{ borderColor: 'var(--rule)', color: 'var(--ink-secondary)', backgroundColor: 'var(--surface)' }}
                  >
                    <span>PTA</span>
                    <ExternalLink className="w-3 h-3" />
                  </a>
                )}
              </div>
            </div>

            {showNote && (
              <div className="mb-5 max-w-3xl">
                <textarea
                  value={currentRecord?.note || ''}
                  onChange={(e) => onSaveNote(current, e.target.value)}
                  placeholder="记下这道题的易错点或自己的推导过程（自动保存到本机）…"
                  rows={2}
                  className="w-full rounded-[8px] border p-3 text-[14px] resize-y"
                  style={{ backgroundColor: 'var(--surface)', borderColor: 'var(--rule-strong)', color: 'var(--ink)' }}
                />
              </div>
            )}

            {/* Lab IDE vs Objective Editorial Reader */}
            {isLabType ? (
              <CodingWorkspace
                question={current}
                record={currentRecord}
                savedCode={records[current.id]?.lastCode}
                savedBlanks={records[current.id]?.lastBlanks}
                theme={theme}
                editorFontSize={editorFontSize}
                onEditorFontSizeChange={onEditorFontSizeChange}
                onSaveCode={(code) => onSaveCode(current.id, code)}
                onSaveBlanks={(blanks) => onSaveBlanks(current.id, blanks)}
                onSaveNote={(note) => onSaveNote(current, note)}
                onRecordResult={(ok, verdict) => onRecordCodingResult(current, ok, verdict)}
                onRateFSRS={(rt) => onRateFSRS(current, rt)}
              />
            ) : (
              <div className="max-w-3xl space-y-6">
                <div
                  className="rounded-[12px] border p-6 sm:p-7 space-y-5"
                  style={{ backgroundColor: 'var(--surface)', borderColor: 'var(--rule)' }}
                >
                  <MarkdownView content={current.stem} />

                  {/* Optional runnable snippet on objective code-reading questions */}
                  {current.runnableSnippet && (
                    <div className="space-y-2.5">
                      <button
                        type="button"
                        onClick={runObjSnippet}
                        disabled={snippetRunning}
                        className="inline-flex items-center gap-1.5 text-[13.5px] font-medium px-3 py-1.5 rounded-[8px] border cursor-pointer disabled:opacity-50"
                        style={{ borderColor: 'var(--rule-strong)', color: 'var(--selected-fg)', backgroundColor: 'var(--canvas)' }}
                      >
                        {snippetRunning ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Play className="w-3.5 h-3.5" />}
                        <span>{snippetRunning ? '正在 GCC 运行…' : '用在线 GCC 运行这段代码'}</span>
                      </button>

                      {snippetResult && (
                        <div
                          className="rounded-[8px] border p-3.5 font-mono text-[13px]"
                          style={{
                            backgroundColor: snippetResult.status === 'OK' ? 'var(--code-bg)' : 'var(--wrong-bg)',
                            borderColor: snippetResult.status === 'OK' ? 'var(--code-border)' : 'var(--wrong-border)',
                          }}
                        >
                          <div className="text-[12px] mb-1" style={{ color: 'var(--ink-secondary)' }}>
                            {snippetResult.status === 'OK'
                              ? `本次运行：GCC C99（${snippetResult.provider || '云端'} · ${snippetResult.timeMs ?? 0}ms）`
                              : snippetResult.label}
                          </div>
                          <pre className="m-0 whitespace-pre-wrap" style={{ color: 'var(--ink)' }}>
                            {snippetResult.stdout || snippetResult.compileLog || snippetResult.stderr || '(无输出)'}
                          </pre>
                        </div>
                      )}
                    </div>
                  )}

                  {/* Options / Blank inputs */}
                  {(current.type === 'tf' || current.type === 'single' || current.type === 'multi') && (
                    <div className="space-y-2.5 pt-1">
                      {(current.type === 'tf'
                        ? [
                            { key: 'T', text: '正确（T）' },
                            { key: 'F', text: '错误（F）' },
                          ]
                        : current.options
                      ).map((opt) => {
                        const isMulti = current.type === 'multi';
                        const selected = isMulti
                          ? Array.isArray(draftChoice) && draftChoice.includes(opt.key)
                          : draftChoice === opt.key;
                        const expList = Array.isArray(current.answer)
                          ? current.answer.map((x) => String(x).toUpperCase())
                          : String(current.answer || '').toUpperCase().split('');
                        const isAns = current.type === 'tf' || current.type === 'single'
                          ? opt.key === String(current.answer || '').toUpperCase()
                          : expList.includes(opt.key);

                        let bg = 'var(--canvas)';
                        let border = 'var(--rule)';
                        let fg = 'var(--ink)';
                        let badge = '';

                        if (!checked && selected) {
                          bg = 'var(--selected-bg)';
                          border = 'var(--selected-border)';
                          fg = 'var(--selected-fg)';
                        } else if (checked && isAns) {
                          bg = 'var(--correct-bg)';
                          border = 'var(--correct-border)';
                          fg = 'var(--correct-fg)';
                          badge = '正确答案';
                        } else if (checked && selected && !isAns) {
                          bg = 'var(--wrong-bg)';
                          border = 'var(--wrong-border)';
                          fg = 'var(--wrong-fg)';
                          badge = '你的答案';
                        }

                        return (
                          <button
                            key={opt.key}
                            type="button"
                            disabled={checked}
                            onClick={() => {
                              if (isMulti) {
                                const prev = Array.isArray(draftChoice) ? draftChoice : [];
                                setDraftChoice(prev.includes(opt.key) ? prev.filter((x) => x !== opt.key) : [...prev, opt.key]);
                              } else {
                                setDraftChoice(opt.key);
                              }
                            }}
                            className="w-full text-left rounded-[9px] border px-4 py-3 flex items-baseline justify-between gap-3 cursor-pointer disabled:cursor-default transition-colors"
                            style={{ backgroundColor: bg, borderColor: border, color: fg }}
                          >
                            <div className="flex items-baseline gap-3 min-w-0">
                              <span className="font-mono font-semibold shrink-0">{opt.key}.</span>
                              <div className="min-w-0">
                                <MarkdownView content={opt.text} />
                              </div>
                            </div>
                            {badge && (
                              <span className="inline-flex items-center gap-1 text-[12.5px] font-semibold shrink-0">
                                {isAns ? <CheckCircle2 className="w-4 h-4" /> : <XCircle className="w-4 h-4" />}
                                <span>{badge}</span>
                              </span>
                            )}
                          </button>
                        );
                      })}
                    </div>
                  )}

                  {current.type === 'blank' && (
                    <div className="space-y-3 pt-1">
                      {draftBlanks.map((val, idx) => (
                        <div key={idx} className="flex items-center gap-3">
                          <span className="font-mono text-[13.5px] shrink-0" style={{ color: 'var(--ink-secondary)' }}>
                            第 {idx + 1} 空
                          </span>
                          <input
                            type="text"
                            disabled={checked}
                            value={val}
                            onChange={(e) => {
                              const next = [...draftBlanks];
                              next[idx] = e.target.value;
                              setDraftBlanks(next);
                            }}
                            onKeyDown={(e) => {
                              if (e.key === 'Enter' && !checked) checkObjective();
                            }}
                            placeholder="输入答案…"
                            className="flex-1 rounded-[7px] border px-3 py-2 font-mono text-[14.5px]"
                            style={{ backgroundColor: 'var(--canvas)', borderColor: 'var(--rule-strong)', color: 'var(--ink)' }}
                          />
                        </div>
                      ))}
                    </div>
                  )}

                  {/* Submit / Post-check action bar */}
                  <div className="pt-2 flex flex-wrap items-center justify-between gap-3">
                    {!checked ? (
                      <button
                        type="button"
                        onClick={checkObjective}
                        disabled={
                          current.type === 'blank'
                            ? draftBlanks.every((b) => !b.trim())
                            : Array.isArray(draftChoice)
                            ? draftChoice.length === 0
                            : !draftChoice
                        }
                        className="px-5 py-2 rounded-[8px] text-[14.5px] font-medium cursor-pointer disabled:opacity-40"
                        style={{ backgroundColor: 'var(--action-bg)', color: 'var(--action-fg)' }}
                      >
                        检查答案
                      </button>
                    ) : (
                      <div className="flex items-center gap-2 text-[14.5px] font-medium">
                        {isRight ? (
                          <span className="inline-flex items-center gap-1.5" style={{ color: 'var(--correct-fg)' }}>
                            <CheckCircle2 className="w-4 h-4" />
                            回答正确
                          </span>
                        ) : (
                          <span className="inline-flex items-center gap-1.5" style={{ color: 'var(--wrong-fg)' }}>
                            <XCircle className="w-4 h-4" />
                            参考答案：
                            <code className="font-mono">
                              {Array.isArray(current.answer) ? current.answer.join(' / ') : String(current.answer || '')}
                            </code>
                          </span>
                        )}
                      </div>
                    )}

                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={() => goDelta(-1)}
                        disabled={currentIdx <= 0}
                        className="inline-flex items-center gap-1 px-3 py-1.5 rounded-[8px] border text-[13.5px] cursor-pointer disabled:opacity-40"
                        style={{ borderColor: 'var(--rule-strong)', color: 'var(--ink)' }}
                      >
                        <ChevronLeft className="w-4 h-4" />
                        <span>上一题</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => goDelta(1)}
                        disabled={currentIdx >= filteredList.length - 1}
                        className="inline-flex items-center gap-1 px-3 py-1.5 rounded-[8px] border text-[13.5px] cursor-pointer disabled:opacity-40"
                        style={{ borderColor: 'var(--rule-strong)', color: 'var(--ink)' }}
                      >
                        <span>下一题</span>
                        <ChevronRight className="w-4 h-4" />
                      </button>
                    </div>
                  </div>
                </div>

                {/* Explanation + Single-Attempt Gentle Memory Rating */}
                {checked && (
                  <div
                    className="rounded-[12px] border p-5 sm:p-6 space-y-5"
                    style={{ backgroundColor: 'var(--surface)', borderColor: 'var(--rule)' }}
                  >
                    {current.explanation && (
                      <div className="space-y-1.5">
                        <div className="text-[13.5px] font-semibold" style={{ color: 'var(--ink-secondary)' }}>
                          解析
                        </div>
                        <MarkdownView content={current.explanation} />
                      </div>
                    )}

                    <div className="pt-4 border-t space-y-2.5" style={{ borderColor: 'var(--rule)' }}>
                      <div className="text-[13.5px]" style={{ color: 'var(--ink-secondary)' }}>
                        下次再遇到这道题，你觉得自己还记得吗？（可选调整复习间隔）
                      </div>
                      <div className="flex flex-wrap gap-2">
                        {(
                          [
                            [1, '没记住'],
                            [2, '有点吃力'],
                            [3, '记得'],
                            [4, '很熟悉'],
                          ] as [FSRSRating, string][]
                        ).map(([r, label]) => {
                          const active = ratedThisAttempt === r;
                          return (
                            <button
                              key={r}
                              type="button"
                              onClick={() => {
                                setRatedThisAttempt(r);
                                onRateFSRS(current, r);
                              }}
                              className="px-3 py-1.5 rounded-[8px] border text-[13px] cursor-pointer transition-colors"
                              style={{
                                backgroundColor: active ? 'var(--selected-bg)' : 'var(--canvas)',
                                borderColor: active ? 'var(--selected-border)' : 'var(--rule)',
                                color: active ? 'var(--selected-fg)' : 'var(--ink)',
                              }}
                            >
                              {label}
                              <span className="ml-1.5 text-[11.5px] opacity-75">· {fsrsPreview[r]}</span>
                            </button>
                          );
                        })}
                      </div>
                    </div>
                  </div>
                )}
              </div>
            )}

            {/* Bottom Navigation for Lab Problems */}
            {isLabType && (
              <div className="mt-6 flex items-center justify-between pt-4 border-t" style={{ borderColor: 'var(--rule)' }}>
                <button
                  type="button"
                  onClick={() => goDelta(-1)}
                  disabled={currentIdx <= 0}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-[8px] border text-[14px] cursor-pointer disabled:opacity-40"
                  style={{ borderColor: 'var(--rule-strong)', color: 'var(--ink)', backgroundColor: 'var(--surface)' }}
                >
                  <ChevronLeft className="w-4 h-4" />
                  <span>上一题</span>
                </button>
                <span className="text-[13px] font-mono tabular-nums" style={{ color: 'var(--ink-secondary)' }}>
                  {currentIdx + 1} / {filteredList.length}
                </span>
                <button
                  type="button"
                  onClick={() => goDelta(1)}
                  disabled={currentIdx >= filteredList.length - 1}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-[8px] border text-[14px] cursor-pointer disabled:opacity-40"
                  style={{ borderColor: 'var(--rule-strong)', color: 'var(--ink)', backgroundColor: 'var(--surface)' }}
                >
                  <span>下一题</span>
                  <ChevronRight className="w-4 h-4" />
                </button>
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
};
