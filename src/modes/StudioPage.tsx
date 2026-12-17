import React, { useEffect, useMemo, useState } from 'react';
import {
  Play,
  Loader2,
  CheckCircle2,
  XCircle,
  ArrowRight,
  ChevronRight,
  Eye,
  EyeOff,
  Columns2,
} from 'lucide-react';
import type {
  ConceptUnit,
  JudgeResponse,
  Question,
  QuestionBank,
  QuestionRecord,
  SiblingGroup,
  StudyGraph,
} from '../types';
import { ConceptInstrument } from '../instruments';
import { MarkdownView } from '../components/MarkdownView';
import { apiVerifySnippet } from '../lib/judgeClient';
import { getEffectiveRecord } from '../lib/storage';

interface StudioPageProps {
  graph: StudyGraph | null;
  bank: QuestionBank | null;
  activeConceptId: string;
  onSelectConcept: (id: string) => void;
  records: Record<string, QuestionRecord>;
  onSubmitObjective: (q: Question, userAns: string | string[], isCorrect: boolean) => void;
  onOpenQuestionInPractice: (qid: string, conceptId?: string) => void;
}

export const StudioPage: React.FC<StudioPageProps> = ({
  graph,
  bank,
  activeConceptId,
  onSelectConcept,
  records,
  onSubmitObjective,
  onOpenQuestionInPractice,
}) => {
  const [demoRunning, setDemoRunning] = useState(false);
  const [demoGccResult, setDemoGccResult] = useState<JudgeResponse | null>(null);
  const [activeSiblingGroupIdx, setActiveSiblingGroupIdx] = useState(0);
  const [sibPairIndices, setSibPairIndices] = useState<[number, number]>([0, 1]);
  const [showSibAnswers, setShowSibAnswers] = useState(false);
  const [sibRunLeft, setSibRunLeft] = useState<{ loading: boolean; res: JudgeResponse | null }>({ loading: false, res: null });
  const [sibRunRight, setSibRunRight] = useState<{ loading: boolean; res: JudgeResponse | null }>({ loading: false, res: null });

  // Inline quick check state
  const [qcIndex, setQcIndex] = useState(0);
  const [qcDraft, setQcDraft] = useState<string>('');
  const [qcChecked, setQcChecked] = useState(false);
  const [qcCorrect, setQcCorrect] = useState(false);

  const qmap = useMemo(() => {
    const m = new Map<string, Question>();
    if (bank) for (const q of bank.questions) m.set(q.id, q);
    return m;
  }, [bank]);

  const concept: ConceptUnit | null = useMemo(() => {
    if (!graph) return null;
    return graph.concepts.find((c) => c.id === activeConceptId) || graph.concepts[0] || null;
  }, [graph, activeConceptId]);

  const chapter = useMemo(() => {
    if (!graph || !concept) return null;
    return graph.chapters.find((ch) => ch.id === concept.chapterId) || null;
  }, [graph, concept]);

  const conceptSiblingGroups: SiblingGroup[] = useMemo(() => {
    if (!graph || !concept) return [];
    const ids = new Set(concept.siblingGroupIds || []);
    return (graph.siblingGroups || []).filter((sg) => ids.has(sg.id));
  }, [graph, concept]);

  const activeSiblingGroup = conceptSiblingGroups[Math.min(activeSiblingGroupIdx, Math.max(0, conceptSiblingGroups.length - 1))] || null;

  // Quick-check pool: pick up to 5 canonical objective questions in this concept, preferring ones NOT in the currently displayed sibling group
  const quickCheckQuestions = useMemo(() => {
    if (!concept || !bank) return [];
    const shownSibIds = new Set(activeSiblingGroup?.questionIds || []);
    const allObj = concept.canonicalQuestionIds
      .map((id) => qmap.get(id))
      .filter((q): q is Question => q !== undefined && (q.type === 'single' || q.type === 'tf'));
    const fresh = allObj.filter((q) => !shownSibIds.has(q.id));
    const ordered = [...fresh, ...allObj.filter((q) => shownSibIds.has(q.id))];
    return ordered.slice(0, 5);
  }, [concept, bank, qmap, activeSiblingGroup]);

  const currentQc = quickCheckQuestions[qcIndex] || null;

  // Reset transient state when switching concept
  useEffect(() => {
    setDemoGccResult(null);
    setDemoRunning(false);
    setActiveSiblingGroupIdx(0);
    setSibPairIndices([0, 1]);
    setShowSibAnswers(false);
    setSibRunLeft({ loading: false, res: null });
    setSibRunRight({ loading: false, res: null });
    setQcIndex(0);
    setQcDraft('');
    setQcChecked(false);
    setQcCorrect(false);
  }, [activeConceptId]);

  // Reset sibling run results when switching sibling group or pair
  useEffect(() => {
    setSibRunLeft({ loading: false, res: null });
    setSibRunRight({ loading: false, res: null });
  }, [activeSiblingGroupIdx, sibPairIndices]);

  // Reset quick check draft when changing question index
  useEffect(() => {
    setQcDraft('');
    setQcChecked(false);
    setQcCorrect(false);
  }, [qcIndex]);

  if (!graph || !concept) {
    return (
      <div className="mx-auto px-6 py-16 text-[15px]" style={{ maxWidth: 'var(--page-max)', color: 'var(--ink-secondary)' }}>
        正在加载概念目录…
      </div>
    );
  }

  const runVerifiedDemoOnGcc = async () => {
    setDemoRunning(true);
    setDemoGccResult(null);
    try {
      const res = await apiVerifySnippet(concept.verifiedDemo.code);
      setDemoGccResult(res);
    } catch (e) {
      setDemoGccResult({ status: 'ERR', label: '暂时无法连接编译服务', detail: String(e) });
    } finally {
      setDemoRunning(false);
    }
  };

  const runSiblingSnippet = async (side: 'left' | 'right', q: Question | undefined) => {
    if (!q?.runnableSnippet) return;
    const setter = side === 'left' ? setSibRunLeft : setSibRunRight;
    setter({ loading: true, res: null });
    try {
      const res = await apiVerifySnippet(q.runnableSnippet);
      setter({ loading: false, res });
    } catch (e) {
      setter({ loading: false, res: { status: 'ERR', label: '暂时无法连接编译服务', detail: String(e) } });
    }
  };

  const handleCheckQc = () => {
    if (!currentQc || !qcDraft) return;
    const expected = String(currentQc.answer || '').toUpperCase();
    const ok = qcDraft.toUpperCase() === expected;
    setQcChecked(true);
    setQcCorrect(ok);
    onSubmitObjective(currentQc, qcDraft, ok);
  };

  const leftSibQ = activeSiblingGroup ? qmap.get(activeSiblingGroup.questionIds[sibPairIndices[0]] || '') : undefined;
  const rightSibQ = activeSiblingGroup ? qmap.get(activeSiblingGroup.questionIds[sibPairIndices[1]] || '') : undefined;

  const formatAnswerText = (q: Question) => {
    if (q.type === 'tf') return q.answer === 'T' ? '正确（T）' : '错误（F）';
    if (Array.isArray(q.answer)) return q.answer.join(' / ');
    return String(q.answer || '见参考代码');
  };

  return (
    <div className="mx-auto w-full px-5 sm:px-8 lg:px-12 py-8 pb-24" style={{ maxWidth: 'var(--studio-max)' }}>
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-10 items-start">
        {/* Quiet Left Concept Index (Book Sidebar) */}
        <aside className="lg:col-span-3 lg:sticky lg:top-[84px] lg:max-h-[calc(100vh-110px)] lg:overflow-y-auto pr-2">
          <div className="lg:hidden mb-4">
            <label className="block text-[13px] mb-1.5" style={{ color: 'var(--ink-secondary)' }}>
              切换概念单元
            </label>
            <select
              value={concept.id}
              onChange={(e) => onSelectConcept(e.target.value)}
              className="w-full rounded-[8px] border px-3 py-2 text-[14.5px]"
              style={{ backgroundColor: 'var(--surface)', borderColor: 'var(--rule-strong)', color: 'var(--ink)' }}
            >
              {graph.chapters.map((ch) => (
                <optgroup key={ch.id} label={ch.title}>
                  {graph.concepts
                    .filter((c) => c.chapterId === ch.id)
                    .map((c) => (
                      <option key={c.id} value={c.id}>
                        {c.questionTitle || c.title}
                      </option>
                    ))}
                </optgroup>
              ))}
            </select>
          </div>

          <nav className="hidden lg:block space-y-6" aria-label="概念目录">
            {graph.chapters.map((ch) => {
              const items = graph.concepts.filter((c) => c.chapterId === ch.id);
              return (
                <div key={ch.id}>
                  <div className="flex items-center justify-between gap-2 mb-1.5 px-2">
                    <span className="text-[12.5px] font-semibold" style={{ color: 'var(--ink-secondary)' }}>
                      {ch.title}
                    </span>
                    {ch.quizPriority && (
                      <span className="text-[11px]" style={{ color: 'var(--quiz-fg)' }}>
                        12/23
                      </span>
                    )}
                  </div>
                  <div className="space-y-0.5">
                    {items.map((c) => {
                      const active = c.id === concept.id;
                      return (
                        <button
                          key={c.id}
                          type="button"
                          onClick={() => onSelectConcept(c.id)}
                          className="w-full text-left px-2.5 py-1.5 rounded-[7px] text-[13.5px] leading-[1.45] cursor-pointer transition-colors"
                          style={{
                            backgroundColor: active ? 'var(--selected-bg)' : 'transparent',
                            color: active ? 'var(--selected-fg)' : 'var(--ink)',
                            fontWeight: active ? 600 : 400,
                          }}
                        >
                          {c.questionTitle || c.title}
                        </button>
                      );
                    })}
                  </div>
                </div>
              );
            })}
          </nav>
        </aside>

        {/* Main Continuous Editorial Reading Flow */}
        <article className="lg:col-span-9 space-y-12 min-w-0">
          {/* 1. Header & Core Invariant */}
          <header className="space-y-3 pb-8 border-b" style={{ borderColor: 'var(--rule)' }}>
            <div className="flex flex-wrap items-center gap-2 text-[13.5px]" style={{ color: 'var(--ink-secondary)' }}>
              <span>{chapter?.title}</span>
              <ChevronRight className="w-3.5 h-3.5" />
              <span>{concept.quizTag}</span>
              {concept.foldedDuplicateCount > 0 && (
                <span>
                  · 已合并 {concept.foldedDuplicateCount} 道重复题（唯一 {concept.uniqueQuestionCount} 题）
                </span>
              )}
            </div>

            <h1 className="text-[28px] sm:text-[34px] font-semibold tracking-[-0.02em] leading-[1.3] m-0" style={{ color: 'var(--ink)' }}>
              {concept.questionTitle || concept.title}
            </h1>

            <p className="text-[16.5px] leading-[1.75] m-0 max-w-3xl" style={{ color: 'var(--ink-secondary)' }}>
              {concept.tagline}
            </p>

            <div className="pt-3 max-w-3xl">
              <p className="text-[16px] leading-[1.85] m-0" style={{ color: 'var(--ink)' }}>
                {concept.invariant}
              </p>
            </div>
          </header>

          {/* 2. Bespoke Interactive Instrument (only rendered when bound to a real visualizer) */}
          {concept.visualizerId && (
            <section className="space-y-3" id="studio-instrument">
              <div className="flex items-baseline justify-between gap-2">
                <h2 className="text-[20px] font-semibold m-0" style={{ color: 'var(--ink)' }}>
                  先动手试一遍
                </h2>
                <span className="text-[13px]" style={{ color: 'var(--ink-secondary)' }}>
                  纯本地确定性状态推演，零等待
                </span>
              </div>
              <ConceptInstrument visualizerId={concept.visualizerId} />
            </section>
          )}

          {/* 3. Minimal C Contrast Table (Side-by-Side Idioms + Live GCC Verification) */}
          <section className="space-y-5">
            <div>
              <h2 className="text-[20px] font-semibold m-0" style={{ color: 'var(--ink)' }}>
                只改几个字符，结果怎么变？
              </h2>
              <p className="text-[14.5px] mt-1 mb-0" style={{ color: 'var(--ink-secondary)' }}>
                把最容易混在一起的写法并排对照；注意区分 C99 标准语义与 PTA 应试习惯。
              </p>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {concept.contrastRows.map((row, idx) => (
                <div
                  key={idx}
                  className="rounded-[12px] border p-4 flex flex-col justify-between gap-3"
                  style={{ backgroundColor: 'var(--surface)', borderColor: 'var(--rule)' }}
                >
                  <div className="space-y-2.5">
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-mono text-[14.5px] font-semibold" style={{ color: 'var(--ink)' }}>
                        {row.label}
                      </span>
                      {row.standardTag && (
                        <span
                          className="text-[11.5px] font-medium px-2 py-0.5 rounded-[5px]"
                          style={{
                            backgroundColor:
                              row.standardTag === '未定义行为'
                                ? 'var(--wrong-bg)'
                                : row.standardTag === 'PTA 应试' || row.standardTag === '平台相关'
                                ? 'var(--quiz-bg)'
                                : 'var(--surface-subtle)',
                            color:
                              row.standardTag === '未定义行为'
                                ? 'var(--wrong-fg)'
                                : row.standardTag === 'PTA 应试' || row.standardTag === '平台相关'
                                ? 'var(--quiz-fg)'
                                : 'var(--ink-secondary)',
                          }}
                        >
                          {row.standardTag}
                        </span>
                      )}
                    </div>

                    <pre
                      className="rounded-[8px] border p-3 font-mono text-[13.5px] leading-[1.65] m-0 overflow-x-auto"
                      style={{ backgroundColor: 'var(--code-bg)', borderColor: 'var(--code-border)', color: 'var(--ink)' }}
                    >
                      <code>{row.code}</code>
                    </pre>

                    <div className="text-[13px]">
                      <span
                        className="inline-block px-2 py-0.5 rounded-[5px] font-medium"
                        style={{ backgroundColor: 'var(--diff-bg)', color: 'var(--selected-fg)' }}
                      >
                        关键差异：{row.tokenDiff}
                      </span>
                    </div>
                  </div>

                  <div className="pt-2.5 border-t space-y-1 text-[13.5px]" style={{ borderColor: 'var(--rule)' }}>
                    <div className="font-medium" style={{ color: 'var(--ink)' }}>
                      结果：{row.result}
                    </div>
                    <div style={{ color: 'var(--ink-secondary)' }}>{row.why}</div>
                  </div>
                </div>
              ))}
            </div>

            {/* Verified C99 Demo Runner */}
            <div
              className="rounded-[12px] border p-4 sm:p-5 space-y-3"
              style={{ backgroundColor: 'var(--surface)', borderColor: 'var(--rule)' }}
            >
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="text-[14.5px] font-medium" style={{ color: 'var(--ink)' }}>
                  {concept.verifiedDemo.title}
                </div>
                <button
                  type="button"
                  onClick={runVerifiedDemoOnGcc}
                  disabled={demoRunning}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-[8px] text-[13.5px] font-medium cursor-pointer disabled:opacity-50"
                  style={{ backgroundColor: 'var(--action-bg)', color: 'var(--action-fg)' }}
                >
                  {demoRunning ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Play className="w-3.5 h-3.5" />}
                  <span>{demoRunning ? '正在 GCC 运行…' : '用在线 GCC 运行这段代码'}</span>
                </button>
              </div>

              <pre
                className="rounded-[8px] border p-3.5 font-mono text-[13.5px] leading-[1.65] m-0 overflow-x-auto"
                style={{ backgroundColor: 'var(--code-bg)', borderColor: 'var(--code-border)', color: 'var(--ink)' }}
              >
                <code>{concept.verifiedDemo.code}</code>
              </pre>

              {/* Honest provenance separation: Local TCC pre-verified vs Live GCC run */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-[13px]">
                <div
                  className="rounded-[8px] border p-3"
                  style={{ backgroundColor: 'var(--canvas)', borderColor: 'var(--rule)' }}
                >
                  <div className="text-[12px] mb-1" style={{ color: 'var(--ink-secondary)' }}>
                    示例输出（{concept.verifiedDemo.verifiedBy}，尚未在线运行）
                  </div>
                  <pre className="font-mono text-[13px] m-0 whitespace-pre-wrap" style={{ color: 'var(--ink)' }}>
                    {concept.verifiedDemo.verifiedStdout}
                  </pre>
                </div>

                {demoGccResult && (
                  <div
                    className="rounded-[8px] border p-3"
                    style={{
                      backgroundColor: demoGccResult.status === 'OK' ? 'var(--correct-bg)' : 'var(--wrong-bg)',
                      borderColor: demoGccResult.status === 'OK' ? 'var(--correct-border)' : 'var(--wrong-border)',
                    }}
                  >
                    <div
                      className="text-[12px] font-medium mb-1"
                      style={{ color: demoGccResult.status === 'OK' ? 'var(--correct-fg)' : 'var(--wrong-fg)' }}
                    >
                      {demoGccResult.status === 'OK'
                        ? `本次运行：GCC C99（${demoGccResult.provider || '云端'} · ${demoGccResult.timeMs ?? 0}ms）`
                        : demoGccResult.label}
                    </div>
                    <pre className="font-mono text-[13px] m-0 whitespace-pre-wrap" style={{ color: 'var(--ink)' }}>
                      {demoGccResult.status === 'OK'
                        ? demoGccResult.stdout || '(无输出)'
                        : demoGccResult.compileLog || demoGccResult.stderr || demoGccResult.detail || '暂时无法连接编译服务。'}
                    </pre>
                  </div>
                )}
              </div>
            </div>
          </section>

          {/* 4. REAL PTA SIBLING QUESTIONS SIDE-BY-SIDE COMPARISON WORKBENCH */}
          {conceptSiblingGroups.length > 0 && bank && activeSiblingGroup && (
            <section className="space-y-5 pt-4 border-t" style={{ borderColor: 'var(--rule)' }}>
              <div className="flex flex-wrap items-baseline justify-between gap-3">
                <div>
                  <h2 className="text-[20px] font-semibold m-0 flex items-center gap-2" style={{ color: 'var(--ink)' }}>
                    <Columns2 className="w-5 h-5" style={{ color: 'var(--selected-fg)' }} />
                    <span>换成真实 PTA 原题并排比对</span>
                  </h2>
                  <p className="text-[14.5px] mt-1 mb-0" style={{ color: 'var(--ink-secondary)' }}>
                    把本考点下最像、最容易做混的真实 PTA 原题放在一起，一眼看清命题人改了哪一处。
                  </p>
                </div>

                <button
                  type="button"
                  onClick={() => setShowSibAnswers((v) => !v)}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-[8px] border text-[13.5px] cursor-pointer"
                  style={{ borderColor: 'var(--rule-strong)', color: 'var(--ink)' }}
                >
                  {showSibAnswers ? <EyeOff className="w-3.5 h-3.5" /> : <Eye className="w-3.5 h-3.5" />}
                  <span>{showSibAnswers ? '隐藏参考答案' : '显示参考答案与解析'}</span>
                </button>
              </div>

              {/* Group switcher if concept has multiple curated sibling groups */}
              {conceptSiblingGroups.length > 1 && (
                <div className="flex flex-wrap gap-2">
                  {conceptSiblingGroups.map((sg, idx) => (
                    <button
                      key={sg.id}
                      type="button"
                      onClick={() => {
                        setActiveSiblingGroupIdx(idx);
                        setSibPairIndices([0, Math.min(1, sg.questionIds.length - 1)]);
                      }}
                      className="text-[13.5px] px-3 py-1.5 rounded-[8px] border cursor-pointer"
                      style={{
                        backgroundColor: activeSiblingGroupIdx === idx ? 'var(--selected-bg)' : 'transparent',
                        borderColor: activeSiblingGroupIdx === idx ? 'var(--selected-border)' : 'var(--rule)',
                        color: activeSiblingGroupIdx === idx ? 'var(--selected-fg)' : 'var(--ink-secondary)',
                      }}
                    >
                      {sg.title}（{sg.questionIds.length} 题）
                    </button>
                  ))}
                </div>
              )}

              {/* Focus summary + Pair selector when group has 3-4 questions */}
              <div
                className="rounded-[10px] border px-4 py-3.5 space-y-2.5"
                style={{ backgroundColor: 'var(--surface)', borderColor: 'var(--rule)' }}
              >
                <div className="text-[14.5px] font-semibold" style={{ color: 'var(--ink)' }}>
                  {activeSiblingGroup.title}
                </div>
                <div className="text-[14px] leading-[1.7]" style={{ color: 'var(--ink-secondary)' }}>
                  比对要点：{activeSiblingGroup.comparisonFocus}
                </div>

                {activeSiblingGroup.questionIds.length > 2 && (
                  <div className="flex flex-wrap items-center gap-2 pt-1 text-[12.5px]">
                    <span style={{ color: 'var(--ink-secondary)' }}>选择左右对照的两题：</span>
                    {activeSiblingGroup.questionIds.map((qid, idx) => {
                      const q = qmap.get(qid);
                      const isL = sibPairIndices[0] === idx;
                      const isR = sibPairIndices[1] === idx;
                      return (
                        <button
                          key={qid}
                          type="button"
                          onClick={() => {
                            if (isL || isR) return;
                            setSibPairIndices([sibPairIndices[1], idx]);
                          }}
                          className="px-2.5 py-1 rounded-[6px] border cursor-pointer font-mono"
                          style={{
                            backgroundColor: isL || isR ? 'var(--selected-bg)' : 'var(--canvas)',
                            borderColor: isL || isR ? 'var(--selected-border)' : 'var(--rule)',
                            color: isL || isR ? 'var(--selected-fg)' : 'var(--ink-secondary)',
                          }}
                        >
                          {isL ? '左 · ' : isR ? '右 · ' : ''}
                          {q ? `${q.setKey} ${q.label}` : qid}
                        </button>
                      );
                    })}
                  </div>
                )}
              </div>

              {/* Side-by-Side 2 Real PTA Questions */}
              <div className="grid grid-cols-1 xl:grid-cols-2 gap-5">
                {[
                  { side: 'left' as const, q: leftSibQ, runState: sibRunLeft },
                  { side: 'right' as const, q: rightSibQ, runState: sibRunRight },
                ].map(({ side, q, runState }) => {
                  if (!q) return null;
                  return (
                    <div
                      key={`${side}-${q.id}`}
                      className="rounded-[12px] border p-5 flex flex-col justify-between gap-4"
                      style={{ backgroundColor: 'var(--surface)', borderColor: 'var(--rule)' }}
                    >
                      <div className="space-y-3">
                        <div className="flex items-center justify-between gap-3 pb-2.5 border-b" style={{ borderColor: 'var(--rule)' }}>
                          <div className="text-[13.5px] font-medium min-w-0 truncate" style={{ color: 'var(--ink-secondary)' }}>
                            <span className="font-mono font-semibold" style={{ color: 'var(--selected-fg)' }}>
                              {q.setKey} · {q.label}
                            </span>
                            {q.title &&
                              ['coding', 'function', 'code_blank'].includes(q.type) && (
                                <span className="ml-2" style={{ color: 'var(--ink)' }}>
                                  {q.title}
                                </span>
                              )}
                          </div>
                          <span className="text-[12px] whitespace-nowrap shrink-0" style={{ color: 'var(--ink-muted)' }}>
                            {q.kind}
                          </span>
                        </div>

                        <MarkdownView content={q.stem} className="sibling-prose" />

                        {q.options && q.options.length > 0 && (
                          <div className="space-y-1.5 pt-1">
                            {q.options.map((opt) => {
                              const isAns = showSibAnswers && String(q.answer || '').includes(opt.key);
                              return (
                                <div
                                  key={opt.key}
                                  className="rounded-[7px] border px-3 py-1.5 text-[14px] flex items-baseline gap-2"
                                  style={{
                                    backgroundColor: isAns ? 'var(--correct-bg)' : 'var(--canvas)',
                                    borderColor: isAns ? 'var(--correct-border)' : 'var(--rule)',
                                    color: isAns ? 'var(--correct-fg)' : 'var(--ink)',
                                  }}
                                >
                                  <span className="font-mono font-semibold shrink-0">{opt.key}.</span>
                                  <div className="min-w-0 flex-1">
                                    <MarkdownView content={opt.text} />
                                  </div>
                                </div>
                              );
                            })}
                          </div>
                        )}

                        {showSibAnswers && (
                          <div
                            className="rounded-[8px] border p-3.5 space-y-1.5 text-[13.5px]"
                            style={{ backgroundColor: 'var(--correct-bg)', borderColor: 'var(--correct-border)' }}
                          >
                            <div className="font-semibold" style={{ color: 'var(--correct-fg)' }}>
                              参考答案：{formatAnswerText(q)}
                            </div>
                            {q.explanation && (
                              <div style={{ color: 'var(--ink)' }}>
                                <MarkdownView content={q.explanation} />
                              </div>
                            )}
                          </div>
                        )}

                        {runState.res && (
                          <div
                            className="rounded-[8px] border p-3 font-mono text-[12.5px]"
                            style={{
                              backgroundColor: runState.res.status === 'OK' ? 'var(--code-bg)' : 'var(--wrong-bg)',
                              borderColor: runState.res.status === 'OK' ? 'var(--code-border)' : 'var(--wrong-border)',
                            }}
                          >
                            <div className="text-[11.5px] mb-1" style={{ color: 'var(--ink-secondary)' }}>
                              {runState.res.status === 'OK'
                                ? `本次运行：GCC C99（${runState.res.provider || '云端'}）`
                                : runState.res.label}
                            </div>
                            <pre className="m-0 whitespace-pre-wrap" style={{ color: 'var(--ink)' }}>
                              {runState.res.stdout || runState.res.compileLog || runState.res.stderr || '(无输出)'}
                            </pre>
                          </div>
                        )}
                      </div>

                      <div className="pt-3 border-t flex flex-wrap items-center justify-between gap-2" style={{ borderColor: 'var(--rule)' }}>
                        {q.runnableSnippet ? (
                          <button
                            type="button"
                            onClick={() => runSiblingSnippet(side, q)}
                            disabled={runState.loading}
                            className="inline-flex items-center gap-1.5 text-[13px] font-medium cursor-pointer hover:underline disabled:opacity-50"
                            style={{ color: 'var(--selected-fg)' }}
                          >
                            {runState.loading ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Play className="w-3.5 h-3.5" />}
                            <span>{side === 'left' ? '运行左边代码' : '运行右边代码'}</span>
                          </button>
                        ) : (
                          <span className="text-[12px]" style={{ color: 'var(--ink-muted)' }}>
                            {q.type === 'coding' || q.type === 'function' || q.type === 'code_blank'
                              ? '含完整在线判题环境'
                              : '概念辨析题'}
                          </span>
                        )}

                        <button
                          type="button"
                          onClick={() => onOpenQuestionInPractice(q.id, concept.id)}
                          className="inline-flex items-center gap-1 text-[13px] font-medium cursor-pointer hover:underline"
                          style={{ color: 'var(--ink)' }}
                        >
                          <span>去练习这道题</span>
                          <ArrowRight className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            </section>
          )}

          {/* 5. Common Pitfalls */}
          <section className="space-y-3 pt-4 border-t max-w-3xl" style={{ borderColor: 'var(--rule)' }}>
            <h2 className="text-[19px] font-semibold m-0" style={{ color: 'var(--ink)' }}>
              最容易丢分的三个细节
            </h2>
            <ul className="space-y-2.5 pl-5 m-0 text-[15px] leading-[1.75]" style={{ color: 'var(--ink)' }}>
              {concept.pitfalls.map((p, i) => (
                <li key={i}>{p}</li>
              ))}
            </ul>
          </section>

          {/* 6. Inline Quick Check — "自己试一道" */}
          <section className="space-y-4 pt-6 border-t" style={{ borderColor: 'var(--rule)' }}>
            <div className="flex flex-wrap items-baseline justify-between gap-3">
              <div>
                <h2 className="text-[20px] font-semibold m-0" style={{ color: 'var(--ink)' }}>
                  自己试一道
                </h2>
                <p className="text-[14px] mt-1 mb-0" style={{ color: 'var(--ink-secondary)' }}>
                  {currentQc
                    ? `直接用本概念的去重原题检验理解（第 ${qcIndex + 1} / ${quickCheckQuestions.length} 题）`
                    : '本单元以交互实验与概念对照为主，你可以直接进入全册练习。'}
                </p>
              </div>
              {concept.uniqueQuestionCount > 0 && (
                <button
                  type="button"
                  onClick={() => {
                    const firstId = concept.canonicalQuestionIds[0];
                    if (firstId) onOpenQuestionInPractice(firstId, concept.id);
                  }}
                  className="inline-flex items-center gap-1 text-[14px] font-medium cursor-pointer hover:underline"
                  style={{ color: 'var(--selected-fg)' }}
                >
                  <span>练完本概念全部 {concept.uniqueQuestionCount} 道唯一题</span>
                  <ArrowRight className="w-3.5 h-3.5" />
                </button>
              )}
            </div>

            {currentQc && (
              <div
                className="rounded-[12px] border p-5 sm:p-6 space-y-4 max-w-3xl"
                style={{ backgroundColor: 'var(--surface)', borderColor: 'var(--rule)' }}
              >
                <div className="flex items-center justify-between text-[13px]" style={{ color: 'var(--ink-secondary)' }}>
                  <span className="font-mono">
                    {currentQc.setKey}，{currentQc.label} · {currentQc.kind}
                  </span>
                  {getEffectiveRecord(records, currentQc)?.status === 'correct' && (
                    <span style={{ color: 'var(--correct-fg)' }}>之前答对过</span>
                  )}
                </div>

                <MarkdownView content={currentQc.stem} />

                <div className="space-y-2">
                  {(currentQc.type === 'tf'
                    ? [
                        { key: 'T', text: '正确（T）' },
                        { key: 'F', text: '错误（F）' },
                      ]
                    : currentQc.options
                  ).map((opt) => {
                    const selected = qcDraft === opt.key;
                    const expected = String(currentQc.answer || '').toUpperCase();
                    const isAns = opt.key === expected;

                    let bg = 'var(--canvas)';
                    let border = 'var(--rule)';
                    let fg = 'var(--ink)';
                    let statusText = '';

                    if (!qcChecked && selected) {
                      bg = 'var(--selected-bg)';
                      border = 'var(--selected-border)';
                      fg = 'var(--selected-fg)';
                    } else if (qcChecked && isAns) {
                      bg = 'var(--correct-bg)';
                      border = 'var(--correct-border)';
                      fg = 'var(--correct-fg)';
                      statusText = '正确答案';
                    } else if (qcChecked && selected && !isAns) {
                      bg = 'var(--wrong-bg)';
                      border = 'var(--wrong-border)';
                      fg = 'var(--wrong-fg)';
                      statusText = '你的答案';
                    }

                    return (
                      <button
                        key={opt.key}
                        type="button"
                        disabled={qcChecked}
                        onClick={() => setQcDraft(opt.key)}
                        className="w-full text-left rounded-[8px] border px-3.5 py-2.5 flex items-baseline justify-between gap-3 cursor-pointer disabled:cursor-default transition-colors"
                        style={{ backgroundColor: bg, borderColor: border, color: fg }}
                      >
                        <div className="flex items-baseline gap-2.5 min-w-0">
                          <span className="font-mono font-semibold shrink-0">{opt.key}.</span>
                          <div className="min-w-0">
                            <MarkdownView content={opt.text} />
                          </div>
                        </div>
                        {statusText && (
                          <span className="inline-flex items-center gap-1 text-[12px] font-semibold shrink-0">
                            {isAns ? <CheckCircle2 className="w-3.5 h-3.5" /> : <XCircle className="w-3.5 h-3.5" />}
                            <span>{statusText}</span>
                          </span>
                        )}
                      </button>
                    );
                  })}
                </div>

                <div className="flex flex-wrap items-center justify-between gap-3 pt-2">
                  {!qcChecked ? (
                    <button
                      type="button"
                      disabled={!qcDraft}
                      onClick={handleCheckQc}
                      className="px-4 py-2 rounded-[8px] text-[14px] font-medium cursor-pointer disabled:opacity-40"
                      style={{ backgroundColor: 'var(--action-bg)', color: 'var(--action-fg)' }}
                    >
                      检查答案
                    </button>
                  ) : (
                    <div className="flex flex-wrap items-center gap-4">
                      {!qcCorrect && concept.visualizerId && (
                        <button
                          type="button"
                          onClick={() => document.getElementById('studio-instrument')?.scrollIntoView({ behavior: 'smooth' })}
                          className="text-[14px] font-medium cursor-pointer hover:underline"
                          style={{ color: 'var(--selected-fg)' }}
                        >
                          回到刚才的内存图
                        </button>
                      )}
                      {qcIndex < quickCheckQuestions.length - 1 ? (
                        <button
                          type="button"
                          onClick={() => setQcIndex((i) => i + 1)}
                          className="px-4 py-2 rounded-[8px] text-[14px] font-medium cursor-pointer"
                          style={{ backgroundColor: 'var(--action-bg)', color: 'var(--action-fg)' }}
                        >
                          再试一道
                        </button>
                      ) : (
                        <button
                          type="button"
                          onClick={() => onOpenQuestionInPractice(currentQc.id, concept.id)}
                          className="px-4 py-2 rounded-[8px] text-[14px] font-medium cursor-pointer"
                          style={{ backgroundColor: 'var(--action-bg)', color: 'var(--action-fg)' }}
                        >
                          去练习更多本概念原题
                        </button>
                      )}
                    </div>
                  )}
                </div>

                {qcChecked && currentQc.explanation && (
                  <div
                    className="rounded-[8px] border p-4 text-[14px] leading-[1.75]"
                    style={{ backgroundColor: 'var(--canvas)', borderColor: 'var(--rule)', color: 'var(--ink)' }}
                  >
                    <MarkdownView content={currentQc.explanation} />
                  </div>
                )}
              </div>
            )}
          </section>
        </article>
      </div>
    </div>
  );
};
