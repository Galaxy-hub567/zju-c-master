import React from 'react';
import { ArrowRight, Calendar } from 'lucide-react';
import type { ExamTarget, QuestionBank, StudyGraph, UserProgress } from '../types';
import { PointerBench } from '../instruments';

interface HomePageProps {
  graph: StudyGraph | null;
  bank: QuestionBank | null;
  progress: UserProgress;
  examTarget: ExamTarget;
  onChangeTarget: (t: ExamTarget) => void;
  onOpenConcept: (conceptId: string) => void;
  onOpenTrackPractice: (trackId: 'track_pointer' | 'track_recursion' | 'track_struct') => void;
  onOpenPractice: (opts?: { qid?: string; qtype?: string; status?: string }) => void;
  onOpenExam: (preset?: 'quiz_theory_40' | 'quiz_lab_30' | 'final_theory_40' | 'final_lab_80') => void;
}

const QUIZ_TRACK_PREVIEW: {
  trackId: 'track_struct' | 'track_recursion' | 'track_pointer';
  conceptId: string;
  label: string;
  taskTitle: string;
  guideLine: string;
  fallbackCount: number;
}[] = [
  {
    trackId: 'track_struct',
    conceptId: 'u_struct_access',
    label: '结构体',
    taskTitle: '找出总分最高的学生',
    guideLine: '先看看结构体数组怎么遍历、交换，以及为什么混用输入会吞空行',
    fallbackCount: 8,
  },
  {
    trackId: 'track_recursion',
    conceptId: 'u_rec_branch',
    label: '递归函数',
    taskTitle: '把十进制数写成二进制',
    guideLine: '先看看每次调用在栈里留下了什么，为什么先递归后打印刚好正序',
    fallbackCount: 15,
  },
  {
    trackId: 'track_pointer',
    conceptId: 'u_ptr_ops',
    label: '指针',
    taskTitle: '用指针回传区间最值',
    guideLine: '先看看函数怎样通过 *p 改动外面的变量，以及字符指针如何收尾',
    fallbackCount: 14,
  },
];

const FINAL_PATH_PREVIEW: {
  title: string;
  subtitle: string;
  guideLine: string;
  actionLabel: string;
  kind: 'theory' | 'blank' | 'coding';
}[] = [
  {
    title: '全册理论 · 40 分钟',
    subtitle: '先稳住理论基本盘',
    guideLine: '覆盖 8 章核心易错点（表达式、分支循环、static、宏展开、数组与指针），按去重原题限时检验',
    actionLabel: '开始理论模拟',
    kind: 'theory',
  },
  {
    title: '程序填空 · 两道上机',
    subtitle: '从代码骨架反推空缺',
    guideLine: '练熟练习 09、练习 10 与作业 12 填空大闯关，先理解整体意图再对照填空写法',
    actionLabel: '专练程序填空',
    kind: 'blank',
  },
  {
    title: '完整编程 · 80 分钟',
    subtitle: '保底题先拿满，难题套模板',
    guideLine: '重点掌握螺旋矩阵转向、递推求和防超时、结构体排序与指针字符串切片',
    actionLabel: '开始 80 分钟上机',
    kind: 'coding',
  },
];

export const HomePage: React.FC<HomePageProps> = ({
  graph,
  bank,
  progress,
  examTarget,
  onChangeTarget,
  onOpenConcept,
  onOpenTrackPractice,
  onOpenPractice,
  onOpenExam,
}) => {
  const orderedChapters = React.useMemo(() => {
    if (!graph) return [];
    const list = [...graph.chapters];
    if (examTarget === 'quiz_1223') {
      return list.sort((a, b) => Number(b.quizPriority) - Number(a.quizPriority) || a.order - b.order);
    }
    // Final exam: natural course progression (basics -> control -> functions -> macros -> arrays -> pointers -> recursion -> structs)
    const finalOrder = ['ch_basics', 'ch_control', 'ch_functions', 'ch_recursion', 'ch_macros', 'ch_arrays', 'ch_pointers', 'ch_structs'];
    return list.sort((a, b) => finalOrder.indexOf(a.id) - finalOrder.indexOf(b.id));
  }, [graph, examTarget]);

  const conceptsByChapter = React.useMemo(() => {
    const map = new Map<string, NonNullable<StudyGraph['concepts']>>();
    if (!graph) return map;
    for (const c of graph.concepts) {
      const arr = map.get(c.chapterId) || [];
      arr.push(c);
      map.set(c.chapterId, arr);
    }
    return map;
  }, [graph]);

  const lastQuestion = React.useMemo(() => {
    if (!bank || !progress.lastQuestionId) return null;
    return bank.questions.find((q) => q.id === progress.lastQuestionId) || null;
  }, [bank, progress.lastQuestionId]);

  const answeredCount = React.useMemo(() => {
    return Object.values(progress.records).filter((r) => r.status !== 'unseen').length;
  }, [progress.records]);

  const trackCounts = React.useMemo(() => {
    const map: Record<string, number> = {};
    if (graph) {
      for (const t of graph.quizLabTracks) map[t.id] = t.questionIds.length;
    }
    return map;
  }, [graph]);

  return (
    <div className="mx-auto w-full px-5 sm:px-10 lg:px-12 pb-20" style={{ maxWidth: 'var(--page-max)' }}>
      {/* ==================== FIRST VIEWPORT: THESIS + LIVE POINTER BENCH ==================== */}
      <section className="pt-8 sm:pt-12 pb-12 sm:pb-16 border-b" style={{ borderColor: 'var(--rule)' }}>
        <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 mb-6">
          <div className="max-w-2xl">
            <h1
              className="text-[30px] sm:text-[40px] font-semibold tracking-[-0.02em] leading-[1.24] m-0"
              style={{ color: 'var(--ink)' }}
            >
              <code className="font-mono font-semibold">*p++</code>，加一的到底是谁？
            </h1>
            <p className="text-[16.5px] sm:text-[17.5px] mt-2.5 mb-0" style={{ color: 'var(--ink-secondary)' }}>
              给它加一对括号，再看看指针和数组有什么不同。
            </p>
          </div>

          {/* Quiet Dual-Target Switcher (no countdown widgets, no pressure wall) */}
          <div className="flex items-center gap-2 shrink-0 self-start sm:self-auto">
            <span className="text-[13px]" style={{ color: 'var(--ink-secondary)' }}>
              正在准备
            </span>
            <div
              className="inline-flex rounded-[8px] border p-0.5"
              style={{ borderColor: 'var(--rule-strong)', backgroundColor: 'var(--surface)' }}
              role="group"
              aria-label="切换备考目标"
            >
              <button
                type="button"
                onClick={() => onChangeTarget('quiz_1223')}
                aria-pressed={examTarget === 'quiz_1223'}
                className="inline-flex items-center gap-1.5 px-3 py-1 rounded-[6px] text-[13.5px] font-medium cursor-pointer transition-colors"
                style={{
                  backgroundColor: examTarget === 'quiz_1223' ? 'var(--quiz-bg)' : 'transparent',
                  color: examTarget === 'quiz_1223' ? 'var(--quiz-fg)' : 'var(--ink-secondary)',
                }}
              >
                <Calendar className="w-3.5 h-3.5" />
                <span>小测 12/23</span>
              </button>
              <button
                type="button"
                onClick={() => onChangeTarget('final_0115')}
                aria-pressed={examTarget === 'final_0115'}
                className="px-3 py-1 rounded-[6px] text-[13.5px] font-medium cursor-pointer transition-colors"
                style={{
                  backgroundColor: examTarget === 'final_0115' ? 'var(--selected-bg)' : 'transparent',
                  color: examTarget === 'final_0115' ? 'var(--selected-fg)' : 'var(--ink-secondary)',
                }}
              >
                期末 1/15
              </button>
            </div>
          </div>
        </div>

        {/* Immediate interactive instrument — zero network wait! */}
        <PointerBench compact={true} onExploreMore={() => onOpenConcept('u_ptr_ops')} />

        {/* Quiet continuation strip if user has prior work */}
        {(lastQuestion || answeredCount > 0) && (
          <div className="mt-5 flex flex-wrap items-center justify-between gap-3 text-[14px]" style={{ color: 'var(--ink-secondary)' }}>
            <span>
              {lastQuestion
                ? `上次停在：${lastQuestion.setKey} ${lastQuestion.label}${lastQuestion.title ? ` · ${lastQuestion.title}` : ''}`
                : `已练习 ${answeredCount} 道题`}
            </span>
            <div className="flex items-center gap-5">
              {lastQuestion && (
                <button
                  type="button"
                  onClick={() => onOpenPractice({ qid: lastQuestion.id })}
                  className="inline-flex items-center gap-1 font-medium cursor-pointer hover:underline"
                  style={{ color: 'var(--selected-fg)' }}
                >
                  <span>继续上次的题</span>
                  <ArrowRight className="w-3.5 h-3.5" />
                </button>
              )}
              <button
                type="button"
                onClick={() => onOpenPractice({ status: 'wrong' })}
                className="cursor-pointer hover:underline"
                style={{ color: 'var(--ink-secondary)' }}
              >
                回顾错题
              </button>
            </div>
          </div>
        )}
      </section>

      {/* ==================== SECTION 2: TARGET-DRIVEN EXAM TRACKS ==================== */}
      <section className="py-12 sm:py-16 border-b" style={{ borderColor: 'var(--rule)' }}>
        {examTarget === 'quiz_1223' ? (
          <>
            <div className="flex flex-col sm:flex-row sm:items-baseline justify-between gap-3 mb-8">
              <div>
                <h2 className="text-[22px] sm:text-[26px] font-semibold tracking-[-0.015em] m-0" style={{ color: 'var(--ink)' }}>
                  12 月 23 日，上机要写三道题。
                </h2>
                <p className="text-[15px] mt-1.5 mb-0" style={{ color: 'var(--ink-secondary)' }}>
                  理论考察课程全部内容；上机明确覆盖结构体、递归函数、指针各一题。
                </p>
              </div>
              <div className="flex items-center gap-4 text-[14px] shrink-0">
                <button
                  type="button"
                  onClick={() => onOpenExam('quiz_lab_30')}
                  className="font-medium cursor-pointer hover:underline"
                  style={{ color: 'var(--selected-fg)' }}
                >
                  模拟三题上机（30 分钟）→
                </button>
                <button
                  type="button"
                  onClick={() => onOpenExam('quiz_theory_40')}
                  className="cursor-pointer hover:underline"
                  style={{ color: 'var(--ink-secondary)' }}
                >
                  全册理论模拟
                </button>
              </div>
            </div>

            {/* Clean three-column editorial layout — NO rainbow boxes, NO nested shadows */}
            <div className="grid grid-cols-1 md:grid-cols-3 gap-8 md:gap-10">
              {QUIZ_TRACK_PREVIEW.map((item) => {
                const count = trackCounts[item.trackId] ?? item.fallbackCount;
                return (
                  <div
                    key={item.trackId}
                    className="pt-5 border-t flex flex-col justify-between gap-5"
                    style={{ borderColor: 'var(--rule-strong)' }}
                  >
                    <div className="space-y-2.5">
                      <div className="flex items-baseline justify-between gap-2">
                        <span className="text-[13.5px] font-medium" style={{ color: 'var(--quiz-fg)' }}>
                          {item.label}
                        </span>
                        <span className="text-[13px] tabular-nums" style={{ color: 'var(--ink-muted)' }}>
                          {count} 道原题
                        </span>
                      </div>
                      <h3 className="text-[19px] font-semibold m-0 leading-[1.4]" style={{ color: 'var(--ink)' }}>
                        {item.taskTitle}
                      </h3>
                      <p className="text-[14.5px] leading-[1.7] m-0" style={{ color: 'var(--ink-secondary)' }}>
                        {item.guideLine}
                      </p>
                    </div>

                    <div className="flex items-center gap-5 text-[14px]">
                      <button
                        type="button"
                        onClick={() => onOpenConcept(item.conceptId)}
                        className="font-medium cursor-pointer hover:underline"
                        style={{ color: 'var(--selected-fg)' }}
                      >
                        先看演示
                      </button>
                      <button
                        type="button"
                        onClick={() => onOpenTrackPractice(item.trackId)}
                        className="inline-flex items-center gap-1 font-medium cursor-pointer hover:underline"
                        style={{ color: 'var(--ink)' }}
                      >
                        <span>直接做题</span>
                        <ArrowRight className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          </>
        ) : (
          <>
            <div className="flex flex-col sm:flex-row sm:items-baseline justify-between gap-3 mb-8">
              <div>
                <h2 className="text-[22px] sm:text-[26px] font-semibold tracking-[-0.015em] m-0" style={{ color: 'var(--ink)' }}>
                  1 月 15 日，40 分钟理论加 80 分钟上机。
                </h2>
                <p className="text-[15px] mt-1.5 mb-0" style={{ color: 'var(--ink-secondary)' }}>
                  覆盖全学期全部授课内容；理论成绩有学校统一最低要求，上机为两道程序填空加一道编程题。
                </p>
              </div>
              <button
                type="button"
                onClick={() => onOpenExam('final_theory_40')}
                className="text-[14px] font-medium cursor-pointer hover:underline shrink-0"
                style={{ color: 'var(--selected-fg)' }}
              >
                进入考试与课程安排 →
              </button>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-3 gap-8 md:gap-10">
              {FINAL_PATH_PREVIEW.map((item) => (
                <div
                  key={item.kind}
                  className="pt-5 border-t flex flex-col justify-between gap-5"
                  style={{ borderColor: 'var(--rule-strong)' }}
                >
                  <div className="space-y-2">
                    <span className="text-[13.5px] font-medium" style={{ color: 'var(--selected-fg)' }}>
                      {item.title}
                    </span>
                    <h3 className="text-[19px] font-semibold m-0 leading-[1.4]" style={{ color: 'var(--ink)' }}>
                      {item.subtitle}
                    </h3>
                    <p className="text-[14.5px] leading-[1.7] m-0" style={{ color: 'var(--ink-secondary)' }}>
                      {item.guideLine}
                    </p>
                  </div>

                  <div>
                    <button
                      type="button"
                      onClick={() => {
                        if (item.kind === 'theory') onOpenExam('final_theory_40');
                        else if (item.kind === 'blank') onOpenPractice({ qtype: 'code_blank' });
                        else onOpenExam('final_lab_80');
                      }}
                      className="inline-flex items-center gap-1.5 text-[14px] font-medium cursor-pointer hover:underline"
                      style={{ color: 'var(--selected-fg)' }}
                    >
                      <span>{item.actionLabel}</span>
                      <ArrowRight className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>
              ))}
            </div>
          </>
        )}
      </section>

      {/* ==================== SECTION 3: BOOK-STYLE CONCEPT TABLE OF CONTENTS ==================== */}
      <section className="pt-12 sm:pt-16">
        <div className="flex flex-col sm:flex-row sm:items-baseline justify-between gap-3 mb-10">
          <div>
            <h2 className="text-[22px] sm:text-[26px] font-semibold tracking-[-0.015em] m-0" style={{ color: 'var(--ink)' }}>
              按概念对照学习
            </h2>
            <p className="text-[15px] mt-1.5 mb-0" style={{ color: 'var(--ink-secondary)' }}>
              {graph
                ? `已将全册 ${graph.meta.totalRawQuestions} 道原题去重合并为 ${graph.meta.totalUniqueQuestions} 道唯一题，并整理出 ${graph.meta.siblingGroupCount || 35} 组相近考点原题对照。`
                : '正在整理全册概念目录与兄弟题对照…'}
            </p>
          </div>
          <button
            type="button"
            onClick={() => onOpenPractice()}
            className="text-[14px] cursor-pointer hover:underline shrink-0"
            style={{ color: 'var(--ink-secondary)' }}
          >
            打开完整原题练习 →
          </button>
        </div>

        <div className="space-y-10">
          {orderedChapters.map((ch) => {
            const concepts = conceptsByChapter.get(ch.id) || [];
            return (
              <div
                key={ch.id}
                className="grid grid-cols-1 lg:grid-cols-12 gap-4 lg:gap-10 pt-6 border-t"
                style={{ borderColor: 'var(--rule)' }}
              >
                {/* Left: Chapter heading */}
                <div className="lg:col-span-4 space-y-1.5">
                  <div className="flex flex-wrap items-center gap-2">
                    <h3 className="text-[18px] font-semibold m-0" style={{ color: 'var(--ink)' }}>
                      {ch.title}
                    </h3>
                    {examTarget === 'quiz_1223' && ch.quizPriority && (
                      <span
                        className="text-[12px] font-medium px-2 py-0.5 rounded-[5px]"
                        style={{ backgroundColor: 'var(--quiz-bg)', color: 'var(--quiz-fg)' }}
                      >
                        12/23 上机
                      </span>
                    )}
                  </div>
                  <p className="text-[13.5px] leading-[1.65] m-0" style={{ color: 'var(--ink-secondary)' }}>
                    {ch.summary}
                  </p>
                </div>

                {/* Right: Quiet book-like rows of questions to understand */}
                <div className="lg:col-span-8 divide-y" style={{ borderColor: 'var(--rule)' }}>
                  {concepts.map((c) => {
                    const isLastRead = progress.lastConceptId === c.id;
                    const sibCount = c.siblingGroupIds?.length || 0;
                    return (
                      <button
                        key={c.id}
                        type="button"
                        onClick={() => onOpenConcept(c.id)}
                        className="w-full text-left py-3.5 px-2 -mx-2 rounded-[8px] flex flex-col sm:flex-row sm:items-baseline justify-between gap-2 cursor-pointer transition-colors hover:bg-[var(--surface-subtle)]"
                      >
                        <div className="space-y-0.5">
                          <div className="text-[16px] font-medium flex flex-wrap items-center gap-2" style={{ color: 'var(--ink)' }}>
                            <span>{c.questionTitle || c.title}</span>
                            {isLastRead && (
                              <span className="text-[12px] font-normal" style={{ color: 'var(--selected-fg)' }}>
                                上次看到这里
                              </span>
                            )}
                          </div>
                          <div className="text-[13.5px]" style={{ color: 'var(--ink-secondary)' }}>
                            {c.tagline}
                          </div>
                        </div>

                        <div className="flex items-center gap-3 text-[12.5px] shrink-0 tabular-nums" style={{ color: 'var(--ink-muted)' }}>
                          {c.visualizerId && (
                            <span style={{ color: 'var(--selected-fg)' }}>交互实验</span>
                          )}
                          {sibCount > 0 && <span>{sibCount} 组原题对照</span>}
                          <span>
                            {c.uniqueQuestionCount > 0
                              ? `${c.uniqueQuestionCount} 题`
                              : '微课'}
                          </span>
                        </div>
                      </button>
                    );
                  })}
                </div>
              </div>
            );
          })}
        </div>
      </section>
    </div>
  );
};
