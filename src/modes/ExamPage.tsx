import React, { useEffect, useMemo, useState } from 'react';
import { Clock, Flag, CheckCircle2, XCircle, ArrowRight, Search, RotateCcw } from 'lucide-react';
import type {
  ActiveExamSession,
  ExamAttempt,
  ExamPresetId,
  Question,
  QuestionRecord,
  StudyGraph,
} from '../types';
import { MarkdownView } from '../components/MarkdownView';
import { CodingWorkspace } from '../components/CodingWorkspace';
import { getEffectiveRecord } from '../lib/storage';

export type ExamSubTab = 'mock' | 'dossier' | 'handbook';

interface ExamPageProps {
  questions: Question[];
  graph: StudyGraph | null;
  records: Record<string, QuestionRecord>;
  examHistory: ExamAttempt[];
  activeExam: ActiveExamSession | null;
  onUpdateActiveExam: (session: ActiveExamSession | null) => void;
  theme: 'light' | 'dark';
  editorFontSize: number;
  onEditorFontSizeChange: (n: number) => void;
  initialSubTab?: ExamSubTab;
  autoStartPreset?: ExamPresetId | null;
  onConsumeAutoStart?: () => void;
  onFinishExam: (attempt: ExamAttempt) => void;
  onJumpToQuestion: (qid: string) => void;
  onOpenConcept: (conceptId: string) => void;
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

function gradeObjective(q: Question, ans: string | string[] | undefined): boolean {
  if (ans === undefined || ans === '') return false;
  if (q.type === 'tf' || q.type === 'single') {
    return String(ans).toUpperCase() === String(q.answer || '').toUpperCase();
  }
  if (q.type === 'multi') {
    const a = [...(Array.isArray(ans) ? ans : [])].sort().join('');
    const e = [...(Array.isArray(q.answer) ? q.answer : String(q.answer || '').split(''))].sort().join('');
    return a.length > 0 && a === e;
  }
  if (q.type === 'blank' || q.type === 'code_blank') {
    const exp = Array.isArray(q.answer) ? q.answer : [String(q.answer || '')];
    const got = Array.isArray(ans) ? ans : [String(ans)];
    return exp.length > 0 && exp.every((e, i) => normStr(got[i] || '').replace(/;+$/, '') === normStr(String(e)).replace(/;+$/, ''));
  }
  return false;
}

function formatClock(sec: number): string {
  const s = Math.max(0, Math.floor(sec));
  const mm = String(Math.floor(s / 60)).padStart(2, '0');
  const ss = String(s % 60).padStart(2, '0');
  return `${mm}:${ss}`;
}

interface HandbookEntry {
  topic: string;
  conceptId: string;
  syntax: string;
  example: string;
  output: string;
  pitfall: string;
}

const C99_HANDBOOK: HandbookEntry[] = [
  {
    topic: '指针自增四连',
    conceptId: 'u_ptr_ops',
    syntax: '*p++  vs  (*p)++  vs  *++p  vs  ++*p',
    example: 'int a[]={10,20}, *p=a;\nint v = (*p)++; // v=10, a[0]=11, p不动',
    output: 'v=10, a[0]=11',
    pitfall: '*p++ 动指针不动值；(*p)++ 动值不动指针。',
  },
  {
    topic: '数组指针与指针数组',
    conceptId: 'u_ptr_arr_str',
    syntax: 'int (*p)[3]  vs  int *p[3]',
    example: 'int m[2][3]={{1,2,3},{4,5,6}};\nint (*p)[3] = m; // p+1 跨一行',
    output: '*(*(p+1)+2) == 6',
    pitfall: '无括号 [] 先结合是数组；有括号 (*p) 才是行指针。',
  },
  {
    topic: '字符常量与字符串大小',
    conceptId: 'u_ident_const',
    syntax: "sizeof('a')  vs  sizeof(\"a\")  vs  strlen(\"a\")",
    example: "printf(\"%d %d %d\", (int)sizeof('a'), (int)sizeof(\"a\"), (int)strlen(\"a\"));",
    output: '4 2 1（int=4 平台）',
    pitfall: "C 语言中 'a' 类型是 int（不是 char），\"a\" 末尾带 '\\0'。",
  },
  {
    topic: '结构体访问与安全读行',
    conceptId: 'u_struct_access',
    syntax: 's.x / p->x / while((ch=getchar())!="\\n" && ch!=EOF); fgets(...)',
    example: 'scanf("%d", &n);\nwhile ((ch = getchar()) != \'\\n\' && ch != EOF) {}\nfgets(s, sizeof s, stdin); s[strcspn(s, "\\r\\n")] = \'\\0\';',
    output: '安全读取带空格整行',
    pitfall: '别用废弃 gets()，也别写 scanf("%d\\n") 吞掉下行前导空格。',
  },
  {
    topic: '递归逆序输出与边界 0',
    conceptId: 'u_rec_branch',
    syntax: 'if (n >= 2) dectobin(n / 2); printf("%d", n % 2);',
    example: 'dectobin(13); // 1101\ndectobin(0);  // 0',
    output: '1101 / 0',
    pitfall: '先递归后打印在弹栈时输出高位；用 n>=2 可自然兼容 n=0。',
  },
  {
    topic: 'static 静态局部变量',
    conceptId: 'u_scope_static',
    syntax: 'static int count = 0;',
    example: 'int f(int a){ static int b=0; b+=a; return b; }',
    output: 'f(1)=1, f(2)=3, f(3)=6',
    pitfall: '程序启动前初始化一次并跨调用保持；默认初值为 0。',
  },
  {
    topic: '带参宏双层括号',
    conceptId: 'u_macros_trap',
    syntax: '#define SQ(x) ((x) * (x))',
    example: '#define X (Y + 2)\nint v = 5 * X;',
    output: '无优先级抢占',
    pitfall: '宏名与 ( 间定义时不能有空格，行尾绝不加分号，勿传 i++。',
  },
  {
    topic: '逻辑短路与关系连写',
    conceptId: 'u_logic_rel',
    syntax: '(x >= y && y >= z)  |  (a && ++b)',
    example: 'int a = 0, b = 5;\nint t = (a && ++b); // b 仍为 5',
    output: 't=0, b=5',
    pitfall: '5>3>1 等于 (1)>1 = 0；&& 语法高于 ||，但 1 || (0&&++x) 短路右侧。',
  },
  {
    topic: '单链表后插与删除顺序',
    conceptId: 'u_linked_list',
    syntax: 's->next = p->next; p->next = s;',
    example: 'Node *q = p->next; p->next = q->next; free(q); q = NULL;',
    output: '无断链、无自环、无悬空',
    pitfall: '先连后继再改前驱；释放整表须先暂存 next 再 free。',
  },
  {
    topic: '顺时针螺旋矩阵转向',
    conceptId: 'u_arr2d_spiral',
    syntax: 'dr={0,1,0,-1}, dc={1,0,-1,0}; d = (d + 1) % 4;',
    example: 'if (nr<0||nr>=n||nc<0||nc>=n||vis[nr][nc]) d=(d+1)%4;',
    output: '1 2 3 6 9 8 7 4 5',
    pitfall: '外圈靠越界转向，内圈靠 vis[nr][nc] 转向，最后一步输出完立刻停止。',
  },
];

export const ExamPage: React.FC<ExamPageProps> = ({
  questions,
  graph,
  records,
  examHistory,
  activeExam,
  onUpdateActiveExam,
  theme,
  editorFontSize,
  onEditorFontSizeChange,
  initialSubTab = 'mock',
  autoStartPreset,
  onConsumeAutoStart,
  onFinishExam,
  onJumpToQuestion,
  onOpenConcept,
}) => {
  const [subTab, setSubTab] = useState<ExamSubTab>(initialSubTab);
  const [curIdx, setCurIdx] = useState(0);
  const [nowMs, setNowMs] = useState(() => Date.now());
  const [handbookQuery, setHandbookQuery] = useState('');
  const [buildError, setBuildError] = useState<string | null>(null);

  useEffect(() => {
    setSubTab(initialSubTab);
  }, [initialSubTab]);

  const qmap = useMemo(() => {
    const m = new Map<string, Question>();
    for (const q of questions) m.set(q.id, q);
    return m;
  }, [questions]);

  const canonicalQuestions = useMemo(
    () => questions.filter((q) => (q.canonicalId || q.id) === q.id),
    [questions]
  );

  // Absolute-deadline timer (survives reload / sleep cleanly!)
  useEffect(() => {
    if (!activeExam || activeExam.submitted) return;
    const t = window.setInterval(() => {
      setNowMs(Date.now());
    }, 1000);
    return () => window.clearInterval(t);
  }, [activeExam]);

  const remainingSec = activeExam && !activeExam.submitted
    ? Math.max(0, Math.ceil((activeExam.endsAt - nowMs) / 1000))
    : 0;

  // Auto-submit when deadline reaches 0
  useEffect(() => {
    if (activeExam && !activeExam.submitted && nowMs >= activeExam.endsAt) {
      finalizeExam(activeExam);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [nowMs, activeExam]);

  const startExam = (preset: ExamPresetId) => {
    setBuildError(null);
    const tfs = canonicalQuestions.filter((q) => q.type === 'tf');
    const scs = canonicalQuestions.filter((q) => q.type === 'single');
    const mcs = canonicalQuestions.filter((q) => q.type === 'multi');
    const blanks = canonicalQuestions.filter((q) => q.type === 'blank');
    const codeBlanksAll = canonicalQuestions.filter((q) => q.type === 'code_blank' && q.codeTemplate && q.testpoints?.length > 0);
    const codingsAll = canonicalQuestions.filter((q) => q.type === 'coding' && q.testpoints?.length > 0);

    let paper: Question[] = [];
    let title = '';
    let limitSec = 40 * 60;
    let isLabExam = false;

    if (preset === 'quiz_theory_40') {
      // Mirrors verified PTA 阶段测试3 理论部分: 20 TF + 10 Single + 3 Code-Blank (40m)
      title = '12/23 小测理论模拟（40 分钟 · 参考阶段测试 3 结构）';
      limitSec = 40 * 60;
      paper = [...pickRandom(tfs, 20), ...pickRandom(scs, 10), ...pickRandom(codeBlanksAll, 3)];
    } else if (preset === 'quiz_lab_30') {
      // Mirrors TA 12/14 notice (Struct 1 + Recursion 1 + Pointer 1) & 阶段测试3 编程结构 (2 function + 1 coding, 30m)
      title = '12/23 小测上机模拟（30 分钟 · 结构体 / 递归 / 指针各一题）';
      limitSec = 30 * 60;
      isLabExam = true;
      const structCodings = canonicalQuestions.filter(
        (q) => q.quizRole === 'quiz_lab_struct' && q.type === 'coding' && q.testpoints?.length > 0
      );
      const recFuncs = canonicalQuestions.filter(
        (q) => q.quizRole === 'quiz_lab_recursion' && q.type === 'function' && q.testpoints?.length > 0
      );
      const ptrFuncs = canonicalQuestions.filter(
        (q) => q.quizRole === 'quiz_lab_pointer' && q.type === 'function' && q.testpoints?.length > 0
      );
      if (!structCodings.length || !recFuncs.length || !ptrFuncs.length) {
        setBuildError('题库尚未加载完成，请稍候 1 秒后再试。');
        return;
      }
      paper = [...pickRandom(ptrFuncs, 1), ...pickRandom(recFuncs, 1), ...pickRandom(structCodings, 1)];
    } else if (preset === 'final_theory_40') {
      title = '期末理论全真模拟（40 分钟 · 全学期去重）';
      limitSec = 40 * 60;
      paper = [...pickRandom(tfs, 20), ...pickRandom(scs, 20), ...pickRandom(mcs, 2), ...pickRandom(blanks, 4)];
    } else if (preset === 'final_lab_80') {
      // Strict 2 code_blank + 1 full coding (NEVER substitutes function!)
      title = '期末上机全真模拟（80 分钟 · 2 程序填空 + 1 编程）';
      limitSec = 80 * 60;
      isLabExam = true;
      const lateCodings = codingsAll.filter((q) =>
        ['作业07', '作业08', '作业09', '作业10', '作业11', '作业12', '练习07', '练习08'].includes(q.setKey)
      );
      const codingPool = lateCodings.length > 0 ? lateCodings : codingsAll;
      paper = [...pickRandom(codeBlanksAll, 2), ...pickRandom(codingPool, 1)];
    } else {
      title = '错题与核心高频定向复测（40 分钟）';
      limitSec = 40 * 60;
      const priority = canonicalQuestions.filter(
        (q) =>
          ['tf', 'single', 'multi', 'blank'].includes(q.type) &&
          (getEffectiveRecord(records, q)?.status === 'wrong' ||
            ['u_ptr_ops', 'u_ptr_arr_str', 'u_struct_access', 'u_scope_static', 'u_macros_trap', 'u_rec_branch'].includes(
              q.conceptId || ''
            ))
      );
      paper = pickRandom(priority, Math.min(35, priority.length));
    }

    if (paper.length === 0) {
      setBuildError('题库尚未加载完成，请稍后再试。');
      return;
    }

    const now = Date.now();
    setCurIdx(0);
    setNowMs(now);
    onUpdateActiveExam({
      id: `exam_${now}`,
      preset,
      title,
      isLabExam,
      paperIds: paper.map((q) => q.id),
      startedAt: now,
      endsAt: now + limitSec * 1000,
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
    if (autoStartPreset && questions.length > 0) {
      setSubTab('mock');
      startExam(autoStartPreset);
      onConsumeAutoStart?.();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [autoStartPreset, questions.length]);

  const finalizeExam = (session: ActiveExamSession) => {
    if (session.submitted) return;
    const paper = session.paperIds.map((id) => qmap.get(id)).filter((q): q is Question => Boolean(q));
    let score = 0;
    let totalScore = 0;
    let correctCount = 0;
    const topicBreakdown: Record<string, { correct: number; total: number }> = {};
    const wrongIds: string[] = [];

    for (const q of paper) {
      const pts = session.isLabExam
        ? q.type === 'coding'
          ? 40
          : 30
        : q.type === 'code_blank'
        ? 6
        : q.type === 'blank'
        ? 3
        : q.type === 'single' || q.type === 'multi'
        ? 2
        : 1;
      totalScore += pts;
      if (!topicBreakdown[q.topic]) topicBreakdown[q.topic] = { correct: 0, total: 0 };
      topicBreakdown[q.topic].total++;

      const ok = session.isLabExam
        ? Boolean(session.labScores[q.id]?.ac)
        : gradeObjective(q, session.answers[q.id]);

      if (ok) {
        score += pts;
        correctCount++;
        topicBreakdown[q.topic].correct++;
      } else {
        wrongIds.push(q.id);
      }
    }

    const attempt: ExamAttempt = {
      id: session.id,
      preset: session.preset,
      title: session.title,
      createdAt: Date.now(),
      durationSec: Math.min(session.limitSec, Math.max(1, Math.round((Date.now() - session.startedAt) / 1000))),
      score,
      totalScore,
      correctCount,
      totalCount: paper.length,
      topicBreakdown,
      wrongIds,
    };

    onUpdateActiveExam({ ...session, submitted: true, result: attempt });
    onFinishExam(attempt);
  };

  // ==================== ACTIVE EXAM FOCUS MODE ====================
  if (activeExam) {
    const paper = activeExam.paperIds.map((id) => qmap.get(id)).filter((q): q is Question => Boolean(q));
    const currentQ = paper[Math.min(curIdx, Math.max(0, paper.length - 1))];

    if (activeExam.submitted && activeExam.result) {
      const res = activeExam.result;
      const reviewCount = res.wrongIds.length;
      return (
        <div className="mx-auto w-full px-5 sm:px-10 py-10 pb-20 space-y-8" style={{ maxWidth: 'var(--page-max)' }}>
          <div className="space-y-2 pb-6 border-b" style={{ borderColor: 'var(--rule)' }}>
            <div className="text-[13.5px]" style={{ color: 'var(--ink-secondary)' }}>
              {res.title} · 用时 {formatClock(res.durationSec)}
            </div>
            <h1 className="text-[28px] sm:text-[34px] font-semibold tracking-[-0.02em] m-0" style={{ color: 'var(--ink)' }}>
              {reviewCount === 0
                ? '这次模拟全部答对。'
                : `这次有 ${reviewCount} 道题值得回看。`}
            </h1>
            <p className="text-[15.5px] m-0" style={{ color: 'var(--ink-secondary)' }}>
              答对 {res.correctCount} / {res.totalCount} 题（参考卷面 {res.score} / {res.totalScore} 分）。
              {activeExam.preset === 'final_theory_40' && ' 理论成绩有学校统一最低要求，请以课程通知为准。'}
            </p>
            <div className="pt-3 flex flex-wrap gap-3">
              <button
                type="button"
                onClick={() => onUpdateActiveExam(null)}
                className="px-4 py-2 rounded-[8px] text-[14px] font-medium cursor-pointer"
                style={{ backgroundColor: 'var(--action-bg)', color: 'var(--action-fg)' }}
              >
                返回考试列表
              </button>
              <button
                type="button"
                onClick={() => startExam(activeExam.preset)}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-[8px] border text-[14px] cursor-pointer"
                style={{ borderColor: 'var(--rule-strong)', color: 'var(--ink)' }}
              >
                <RotateCcw className="w-3.5 h-3.5" />
                <span>重抽一套同规格试卷</span>
              </button>
            </div>
          </div>

          {reviewCount > 0 && (
            <div className="space-y-3">
              <h2 className="text-[18px] font-semibold m-0" style={{ color: 'var(--ink)' }}>
                待回看题目
              </h2>
              <div className="divide-y border-t border-b" style={{ borderColor: 'var(--rule)' }}>
                {res.wrongIds.map((wid) => {
                  const q = qmap.get(wid);
                  if (!q) return null;
                  const unjudged = activeExam.isLabExam && !activeExam.labScores[wid];
                  return (
                    <div key={wid} className="py-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                      <div className="space-y-0.5 min-w-0">
                        <div className="flex flex-wrap items-center gap-2 text-[14.5px]">
                          <span className="font-mono font-semibold" style={{ color: 'var(--ink)' }}>
                            {q.setKey}，{q.label}
                          </span>
                          <span className="text-[13px]" style={{ color: 'var(--ink-secondary)' }}>
                            {q.kind}
                          </span>
                          {unjudged && (
                            <span className="text-[12px] px-2 py-0.5 rounded-[5px]" style={{ backgroundColor: 'var(--quiz-bg)', color: 'var(--quiz-fg)' }}>
                              未提交判题
                            </span>
                          )}
                        </div>
                        <div className="text-[13.5px] truncate" style={{ color: 'var(--ink-secondary)' }}>
                          {q.title || q.stem.replace(/\s+/g, ' ').slice(0, 72)}
                        </div>
                      </div>
                      <button
                        type="button"
                        onClick={() => {
                          onUpdateActiveExam(null);
                          onJumpToQuestion(q.id);
                        }}
                        className="inline-flex items-center gap-1 text-[13.5px] font-medium cursor-pointer hover:underline shrink-0"
                        style={{ color: 'var(--selected-fg)' }}
                      >
                        <span>看看错在哪里</span>
                        <ArrowRight className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  );
                })}
              </div>
            </div>
          )}
        </div>
      );
    }

    // Active live exam runner
    return (
      <div className="mx-auto w-full px-5 sm:px-8 lg:px-10 py-6 pb-20 space-y-6" style={{ maxWidth: 'var(--studio-max)' }}>
        {/* Clean minimal exam top bar */}
        <div
          className="flex flex-wrap items-center justify-between gap-3 pb-4 border-b"
          style={{ borderColor: 'var(--rule)' }}
        >
          <div>
            <div className="text-[15px] font-semibold" style={{ color: 'var(--ink)' }}>
              {activeExam.title}
            </div>
            <div className="text-[12.5px]" style={{ color: 'var(--ink-secondary)' }}>
              第 {curIdx + 1} / {paper.length} 题 · 草稿与截止时间自动保存在本机，刷新不会重置计时
            </div>
          </div>

          <div className="flex items-center gap-3">
            <span
              className="inline-flex items-center gap-1.5 font-mono text-[16px] font-semibold tabular-nums px-3 py-1 rounded-[7px] border"
              style={{
                backgroundColor: remainingSec < 300 ? 'var(--wrong-bg)' : 'var(--surface)',
                borderColor: remainingSec < 300 ? 'var(--wrong-border)' : 'var(--rule-strong)',
                color: remainingSec < 300 ? 'var(--wrong-fg)' : 'var(--ink)',
              }}
            >
              <Clock className="w-4 h-4" />
              <span>剩余 {formatClock(remainingSec)}</span>
            </span>

            <button
              type="button"
              onClick={() => finalizeExam(activeExam)}
              className="px-4 py-1.5 rounded-[8px] text-[14px] font-medium cursor-pointer"
              style={{ backgroundColor: 'var(--action-bg)', color: 'var(--action-fg)' }}
            >
              交卷
            </button>
          </div>
        </div>

        {/* Question number strip */}
        <div className="flex flex-wrap gap-1.5">
          {paper.map((q, idx) => {
            const answered = activeExam.isLabExam
              ? Boolean(activeExam.labScores[q.id]?.ac)
              : activeExam.answers[q.id] !== undefined &&
                (Array.isArray(activeExam.answers[q.id])
                  ? (activeExam.answers[q.id] as string[]).some((x) => x.trim().length > 0)
                  : String(activeExam.answers[q.id]).length > 0);
            const active = idx === curIdx;
            const flagged = activeExam.flagged[q.id];
            return (
              <button
                key={q.id}
                type="button"
                onClick={() => setCurIdx(idx)}
                className="font-mono text-[13px] min-w-[34px] h-[32px] px-2 rounded-[6px] border cursor-pointer tabular-nums"
                style={{
                  backgroundColor: active
                    ? 'var(--action-bg)'
                    : answered
                    ? 'var(--selected-bg)'
                    : 'var(--surface)',
                  borderColor: flagged
                    ? 'var(--quiz-border)'
                    : active
                    ? 'var(--action-bg)'
                    : answered
                    ? 'var(--selected-border)'
                    : 'var(--rule)',
                  color: active
                    ? 'var(--action-fg)'
                    : answered
                    ? 'var(--selected-fg)'
                    : 'var(--ink-secondary)',
                }}
              >
                {idx + 1}
              </button>
            );
          })}
        </div>

        {/* Current Exam Question */}
        {currentQ && (
          <div className="space-y-4">
            <div className="flex items-center justify-between text-[13.5px]" style={{ color: 'var(--ink-secondary)' }}>
              <span>
                第 {curIdx + 1} 题 · {currentQ.kind}
                {currentQ.title ? ` · ${currentQ.title}` : ''}
              </span>
              <button
                type="button"
                onClick={() =>
                  onUpdateActiveExam({
                    ...activeExam,
                    flagged: { ...activeExam.flagged, [currentQ.id]: !activeExam.flagged[currentQ.id] },
                  })
                }
                className="inline-flex items-center gap-1 px-2.5 py-1 rounded-[6px] border text-[12.5px] cursor-pointer"
                style={{
                  backgroundColor: activeExam.flagged[currentQ.id] ? 'var(--quiz-bg)' : 'transparent',
                  borderColor: activeExam.flagged[currentQ.id] ? 'var(--quiz-border)' : 'var(--rule)',
                  color: activeExam.flagged[currentQ.id] ? 'var(--quiz-fg)' : 'var(--ink-secondary)',
                }}
              >
                <Flag className="w-3.5 h-3.5" />
                <span>{activeExam.flagged[currentQ.id] ? '已标记' : '标记待查'}</span>
              </button>
            </div>

            {activeExam.isLabExam ? (
              <CodingWorkspace
                question={currentQ}
                savedCode={activeExam.labCodes[currentQ.id]}
                savedBlanks={activeExam.labBlanks[currentQ.id]}
                theme={theme}
                editorFontSize={editorFontSize}
                onEditorFontSizeChange={onEditorFontSizeChange}
                onSaveCode={(code) =>
                  onUpdateActiveExam({
                    ...activeExam,
                    labCodes: { ...activeExam.labCodes, [currentQ.id]: code },
                  })
                }
                onSaveBlanks={(blanks) =>
                  onUpdateActiveExam({
                    ...activeExam,
                    labBlanks: { ...activeExam.labBlanks, [currentQ.id]: blanks },
                  })
                }
                onRecordResult={(ok, verdict) =>
                  onUpdateActiveExam({
                    ...activeExam,
                    labScores: { ...activeExam.labScores, [currentQ.id]: { ac: ok, verdict } },
                  })
                }
                examMode={true}
              />
            ) : (
              <div
                className="rounded-[12px] border p-6 space-y-5 max-w-3xl"
                style={{ backgroundColor: 'var(--surface)', borderColor: 'var(--rule)' }}
              >
                <MarkdownView content={currentQ.stem} />

                {(currentQ.type === 'tf' || currentQ.type === 'single' || currentQ.type === 'multi') && (
                  <div className="space-y-2">
                    {(currentQ.type === 'tf'
                      ? [
                          { key: 'T', text: '正确（T）' },
                          { key: 'F', text: '错误（F）' },
                        ]
                      : currentQ.options
                    ).map((opt) => {
                      const curAns = activeExam.answers[currentQ.id];
                      const isMulti = currentQ.type === 'multi';
                      const selected = isMulti
                        ? Array.isArray(curAns) && curAns.includes(opt.key)
                        : curAns === opt.key;
                      return (
                        <button
                          key={opt.key}
                          type="button"
                          onClick={() => {
                            let nextVal: string | string[] = opt.key;
                            if (isMulti) {
                              const prev = Array.isArray(curAns) ? curAns : [];
                              nextVal = prev.includes(opt.key)
                                ? prev.filter((x) => x !== opt.key)
                                : [...prev, opt.key];
                            }
                            onUpdateActiveExam({
                              ...activeExam,
                              answers: { ...activeExam.answers, [currentQ.id]: nextVal },
                            });
                          }}
                          className="w-full text-left rounded-[8px] border px-4 py-2.5 flex items-baseline gap-3 cursor-pointer"
                          style={{
                            backgroundColor: selected ? 'var(--selected-bg)' : 'var(--canvas)',
                            borderColor: selected ? 'var(--selected-border)' : 'var(--rule)',
                            color: selected ? 'var(--selected-fg)' : 'var(--ink)',
                          }}
                        >
                          <span className="font-mono font-semibold shrink-0">{opt.key}.</span>
                          <div className="min-w-0">
                            <MarkdownView content={opt.text} />
                          </div>
                        </button>
                      );
                    })}
                  </div>
                )}

                {(currentQ.type === 'blank' || currentQ.type === 'code_blank') && (
                  <div className="space-y-3">
                    {currentQ.codeTemplate && (
                      <pre
                        className="rounded-[8px] border p-3.5 font-mono text-[13.5px] leading-[1.65] overflow-x-auto m-0"
                        style={{ backgroundColor: 'var(--code-bg)', borderColor: 'var(--code-border)' }}
                      >
                        <code>{currentQ.codeTemplate}</code>
                      </pre>
                    )}
                    {Array.from({
                      length: currentQ.blankCount || (Array.isArray(currentQ.answer) ? currentQ.answer.length : 1),
                    }).map((_, idx) => {
                      const arr = Array.isArray(activeExam.answers[currentQ.id])
                        ? [...(activeExam.answers[currentQ.id] as string[])]
                        : [];
                      return (
                        <div key={idx} className="flex items-center gap-3">
                          <span className="font-mono text-[13px] shrink-0" style={{ color: 'var(--ink-secondary)' }}>
                            第 {idx + 1} 空
                          </span>
                          <input
                            type="text"
                            value={arr[idx] || ''}
                            onChange={(e) => {
                              arr[idx] = e.target.value;
                              onUpdateActiveExam({
                                ...activeExam,
                                answers: { ...activeExam.answers, [currentQ.id]: arr },
                              });
                            }}
                            placeholder={`填写第 ${idx + 1} 空…`}
                            className="flex-1 rounded-[7px] border px-3 py-2 font-mono text-[14px]"
                            style={{ backgroundColor: 'var(--canvas)', borderColor: 'var(--rule-strong)', color: 'var(--ink)' }}
                          />
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>
            )}

            <div className="flex items-center justify-between pt-3 max-w-3xl">
              <button
                type="button"
                disabled={curIdx <= 0}
                onClick={() => setCurIdx((i) => Math.max(0, i - 1))}
                className="px-3.5 py-1.5 rounded-[8px] border text-[13.5px] cursor-pointer disabled:opacity-40"
                style={{ borderColor: 'var(--rule-strong)', color: 'var(--ink)' }}
              >
                上一题
              </button>
              <button
                type="button"
                disabled={curIdx >= paper.length - 1}
                onClick={() => setCurIdx((i) => Math.min(paper.length - 1, i + 1))}
                className="px-3.5 py-1.5 rounded-[8px] border text-[13.5px] cursor-pointer disabled:opacity-40"
                style={{ borderColor: 'var(--rule-strong)', color: 'var(--ink)' }}
              >
                下一题
              </button>
            </div>
          </div>
        )}
      </div>
    );
  }

  // ==================== EXAM HUB + DOSSIER + C99 HANDBOOK ====================
  const dossier = graph?.examDossier;
  const filteredHandbook = C99_HANDBOOK.filter((item) => {
    const q = handbookQuery.trim().toLowerCase();
    if (!q) return true;
    return `${item.topic} ${item.syntax} ${item.example} ${item.pitfall}`.toLowerCase().includes(q);
  });

  return (
    <div className="mx-auto w-full px-5 sm:px-10 lg:px-12 py-8 pb-24 space-y-10" style={{ maxWidth: 'var(--page-max)' }}>
      {/* Quiet Sub-Tab Bar */}
      <div className="flex flex-wrap items-center justify-between gap-4 pb-5 border-b" style={{ borderColor: 'var(--rule)' }}>
        <h1 className="text-[26px] sm:text-[30px] font-semibold tracking-[-0.02em] m-0" style={{ color: 'var(--ink)' }}>
          考试与资料
        </h1>

        <div className="inline-flex items-center gap-1" role="tablist">
          {(
            [
              ['mock', '模拟考试'],
              ['dossier', '课程安排与考情'],
              ['handbook', 'C99 速查'],
            ] as [ExamSubTab, string][]
          ).map(([id, label]) => (
            <button
              key={id}
              type="button"
              role="tab"
              aria-selected={subTab === id}
              onClick={() => setSubTab(id)}
              className="px-3.5 py-1.5 rounded-[8px] text-[14.5px] font-medium cursor-pointer transition-colors"
              style={{
                backgroundColor: subTab === id ? 'var(--selected-bg)' : 'transparent',
                color: subTab === id ? 'var(--selected-fg)' : 'var(--ink-secondary)',
              }}
            >
              {label}
            </button>
          ))}
        </div>
      </div>

      {buildError && (
        <div
          className="rounded-[8px] border px-4 py-2.5 text-[14px]"
          style={{ backgroundColor: 'var(--wrong-bg)', borderColor: 'var(--wrong-border)', color: 'var(--wrong-fg)' }}
        >
          {buildError}
        </div>
      )}

      {/* TAB 1: TIMED EXAM TIMETABLE */}
      {subTab === 'mock' && (
        <div className="space-y-12 max-w-4xl">
          {/* Exam 1: Dec 23 Final Quiz */}
          <section className="space-y-4">
            <div className="flex flex-wrap items-baseline justify-between gap-2">
              <h2 className="text-[20px] font-semibold m-0" style={{ color: 'var(--ink)' }}>
                12 月 23 日 · 阶段测试 4（本学期最后一次小测）
              </h2>
              <span className="text-[13px]" style={{ color: 'var(--quiz-fg)' }}>
                周三实验课第 7–8 节 · 紫金港机房
              </span>
            </div>
            <p className="text-[14px] m-0" style={{ color: 'var(--ink-secondary)' }}>
              考点范围来自助教 12/14 群公告；下方模拟时长与题量结构参考 PTA 阶段测试 3 历史卷面。
            </p>

            <div className="divide-y border-t border-b" style={{ borderColor: 'var(--rule)' }}>
              <div className="py-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div className="space-y-0.5">
                  <div className="text-[16px] font-medium" style={{ color: 'var(--ink)' }}>
                    小测理论 · 40 分钟
                  </div>
                  <div className="text-[14px]" style={{ color: 'var(--ink-secondary)' }}>
                    全学期内容去重抽题：20 判断 + 10 单选 + 3 程序填空
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => startExam('quiz_theory_40')}
                  className="px-4 py-2 rounded-[8px] text-[14px] font-medium cursor-pointer shrink-0"
                  style={{ backgroundColor: 'var(--action-bg)', color: 'var(--action-fg)' }}
                >
                  开始模拟
                </button>
              </div>

              <div className="py-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div className="space-y-0.5">
                  <div className="text-[16px] font-medium" style={{ color: 'var(--ink)' }}>
                    小测上机 · 30 分钟
                  </div>
                  <div className="text-[14px]" style={{ color: 'var(--ink-secondary)' }}>
                    精准抽取指针函数 1 题 + 递归函数 1 题 + 结构体编程 1 题（在线 GCC 实测判题）
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => startExam('quiz_lab_30')}
                  className="px-4 py-2 rounded-[8px] text-[14px] font-medium cursor-pointer shrink-0"
                  style={{ backgroundColor: 'var(--action-bg)', color: 'var(--action-fg)' }}
                >
                  开始模拟
                </button>
              </div>
            </div>
          </section>

          {/* Exam 2: Jan 15 Final Exam */}
          <section className="space-y-4">
            <div className="flex flex-wrap items-baseline justify-between gap-2">
              <h2 className="text-[20px] font-semibold m-0" style={{ color: 'var(--ink)' }}>
                1 月 15 日 · 期末闭卷机考
              </h2>
              <span className="text-[13px]" style={{ color: 'var(--ink-secondary)' }}>
                周五 13:00–15:00 · Dev-C++ 6.5 / MinGW GCC 10.2
              </span>
            </div>

            <div className="divide-y border-t border-b" style={{ borderColor: 'var(--rule)' }}>
              <div className="py-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div className="space-y-0.5">
                  <div className="text-[16px] font-medium" style={{ color: 'var(--ink)' }}>
                    期末理论 · 40 分钟
                  </div>
                  <div className="text-[14px]" style={{ color: 'var(--ink-secondary)' }}>
                    全学期内容去重抽题（20 判断 + 20 单选 + 2 多选 + 4 填空）；理论成绩有最低要求，到时自动交卷
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => startExam('final_theory_40')}
                  className="px-4 py-2 rounded-[8px] border text-[14px] font-medium cursor-pointer shrink-0"
                  style={{ borderColor: 'var(--rule-strong)', color: 'var(--ink)', backgroundColor: 'var(--surface)' }}
                >
                  开始模拟
                </button>
              </div>

              <div className="py-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div className="space-y-0.5">
                  <div className="text-[16px] font-medium" style={{ color: 'var(--ink)' }}>
                    期末上机 · 80 分钟
                  </div>
                  <div className="text-[14px]" style={{ color: 'var(--ink-secondary)' }}>
                    严格两道程序填空题加一道完整编程题（在线 GCC 实测判题）
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => startExam('final_lab_80')}
                  className="px-4 py-2 rounded-[8px] border text-[14px] font-medium cursor-pointer shrink-0"
                  style={{ borderColor: 'var(--rule-strong)', color: 'var(--ink)', backgroundColor: 'var(--surface)' }}
                >
                  开始模拟
                </button>
              </div>

              <div className="py-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div className="space-y-0.5">
                  <div className="text-[16px] font-medium" style={{ color: 'var(--ink)' }}>
                    错题与易错点定向复测 · 40 分钟
                  </div>
                  <div className="text-[14px]" style={{ color: 'var(--ink-secondary)' }}>
                    优先汇总你答错过的题以及指针、结构体、static、宏展开等高频失分点
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => startExam('weak_targeted')}
                  className="px-4 py-2 rounded-[8px] border text-[14px] font-medium cursor-pointer shrink-0"
                  style={{ borderColor: 'var(--rule-strong)', color: 'var(--ink)', backgroundColor: 'var(--surface)' }}
                >
                  开始复测
                </button>
              </div>
            </div>
          </section>

          {/* Past Simulation History */}
          {examHistory.length > 0 && (
            <section className="space-y-3">
              <h2 className="text-[18px] font-semibold m-0" style={{ color: 'var(--ink)' }}>
                最近模拟记录
              </h2>
              <div className="divide-y border-t border-b text-[14px]" style={{ borderColor: 'var(--rule)' }}>
                {examHistory.slice(0, 6).map((ex) => (
                  <div key={ex.id} className="py-3 flex flex-wrap items-center justify-between gap-2">
                    <div>
                      <span className="font-medium" style={{ color: 'var(--ink)' }}>
                        {ex.title}
                      </span>
                      <span className="ml-2 text-[13px]" style={{ color: 'var(--ink-muted)' }}>
                        {new Date(ex.createdAt).toLocaleDateString('zh-CN')}
                      </span>
                    </div>
                    <div className="font-mono tabular-nums" style={{ color: 'var(--ink-secondary)' }}>
                      答对 {ex.correctCount}/{ex.totalCount} · 用时 {formatClock(ex.durationSec)}
                    </div>
                  </div>
                ))}
              </div>
            </section>
          )}
        </div>
      )}

      {/* TAB 2: VERIFIED COURSE DOSSIER & TIMELINE */}
      {subTab === 'dossier' && dossier && (
        <div className="space-y-12 max-w-4xl">
          <section className="space-y-4">
            <h2 className="text-[20px] font-semibold m-0" style={{ color: 'var(--ink)' }}>
              近期课程与考试时间轴
            </h2>
            <div className="divide-y border-t border-b" style={{ borderColor: 'var(--rule)' }}>
              {dossier.upcomingSchedule.map((item, idx) => (
                <div key={idx} className="py-3.5 grid grid-cols-1 sm:grid-cols-12 gap-2 items-baseline">
                  <div className="sm:col-span-4 font-mono text-[13.5px] tabular-nums" style={{ color: 'var(--ink-secondary)' }}>
                    {item.date}
                  </div>
                  <div className="sm:col-span-6 text-[15px]" style={{ color: 'var(--ink)' }}>
                    {item.event}
                  </div>
                  <div className="sm:col-span-2 text-left sm:text-right text-[12px]" style={{ color: 'var(--ink-muted)' }}>
                    {item.sourceType || '课程记录'}
                  </div>
                </div>
              ))}
            </div>
          </section>

          <section className="grid grid-cols-1 md:grid-cols-2 gap-8 pt-2">
            <div className="space-y-2.5">
              <h3 className="text-[18px] font-semibold m-0" style={{ color: 'var(--ink)' }}>
                {dossier.nextQuiz.title}
              </h3>
              <p className="text-[14px] m-0" style={{ color: 'var(--quiz-fg)' }}>
                {dossier.nextQuiz.timeText}
              </p>
              <p className="text-[14.5px] leading-[1.75] m-0" style={{ color: 'var(--ink)' }}>
                <strong>理论：</strong>{dossier.nextQuiz.theoryScope}
              </p>
              <p className="text-[14.5px] leading-[1.75] m-0" style={{ color: 'var(--ink)' }}>
                <strong>上机：</strong>{dossier.nextQuiz.labScope}
              </p>
              <p className="text-[12.5px] m-0" style={{ color: 'var(--ink-muted)' }}>
                信息来源：{dossier.nextQuiz.source}
              </p>
            </div>

            <div className="space-y-2.5">
              <h3 className="text-[18px] font-semibold m-0" style={{ color: 'var(--ink)' }}>
                {dossier.finalExam.title}
              </h3>
              <p className="text-[14px] m-0" style={{ color: 'var(--selected-fg)' }}>
                {dossier.finalExam.timeText}
              </p>
              <p className="text-[14.5px] leading-[1.75] m-0" style={{ color: 'var(--ink)' }}>
                <strong>总评构成：</strong>{dossier.finalExam.grading}
              </p>
              <p className="text-[14.5px] leading-[1.75] m-0" style={{ color: 'var(--ink)' }}>
                <strong>考试结构：</strong>{dossier.finalExam.structure}
              </p>
              <p className="text-[14.5px] leading-[1.75] m-0" style={{ color: 'var(--ink)' }}>
                <strong>考察范围：</strong>{dossier.finalExam.scope}
              </p>
            </div>
          </section>

          <section className="space-y-4 pt-4 border-t" style={{ borderColor: 'var(--rule)' }}>
            <h2 className="text-[20px] font-semibold m-0" style={{ color: 'var(--ink)' }}>
              12 月 15 日习题复盘课要点（倪王泽）
            </h2>
            <div className="space-y-5">
              {dossier.lecture1215Highlights.map((h, i) => (
                <div key={i} className="space-y-1">
                  <div className="text-[16px] font-semibold" style={{ color: 'var(--ink)' }}>
                    {h.title}
                  </div>
                  <p className="text-[14.5px] leading-[1.8] m-0" style={{ color: 'var(--ink-secondary)' }}>
                    {h.detail}
                  </p>
                </div>
              ))}
            </div>
          </section>
        </div>
      )}

      {/* TAB 3: COMPACT SEARCHABLE C99 HANDBOOK */}
      {subTab === 'handbook' && (
        <div className="space-y-6 max-w-4xl">
          <div className="relative max-w-md">
            <Search className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2" style={{ color: 'var(--ink-muted)' }} />
            <input
              type="text"
              value={handbookQuery}
              onChange={(e) => setHandbookQuery(e.target.value)}
              placeholder="搜索写法，例如：*p++、fgets、static、宏、螺旋…"
              className="w-full rounded-[8px] border pl-9 pr-3 py-2 text-[14.5px]"
              style={{ backgroundColor: 'var(--surface)', borderColor: 'var(--rule-strong)', color: 'var(--ink)' }}
            />
          </div>

          {filteredHandbook.length === 0 ? (
            <p className="text-[15px]" style={{ color: 'var(--ink-secondary)' }}>
              没找到这个写法。试试「指针」、「static」或「fgets」。
            </p>
          ) : (
            <div className="divide-y border-t border-b" style={{ borderColor: 'var(--rule)' }}>
              {filteredHandbook.map((entry) => (
                <div key={entry.topic} className="py-5 space-y-2.5">
                  <div className="flex flex-wrap items-baseline justify-between gap-2">
                    <div className="flex flex-wrap items-baseline gap-3">
                      <h3 className="text-[17px] font-semibold m-0" style={{ color: 'var(--ink)' }}>
                        {entry.topic}
                      </h3>
                      <code className="font-mono text-[13.5px]" style={{ color: 'var(--selected-fg)' }}>
                        {entry.syntax}
                      </code>
                    </div>
                    <button
                      type="button"
                      onClick={() => onOpenConcept(entry.conceptId)}
                      className="text-[13px] cursor-pointer hover:underline"
                      style={{ color: 'var(--selected-fg)' }}
                    >
                      去概念实验 →
                    </button>
                  </div>

                  <pre
                    className="rounded-[8px] border p-3 font-mono text-[13.5px] leading-[1.6] m-0 overflow-x-auto"
                    style={{ backgroundColor: 'var(--code-bg)', borderColor: 'var(--code-border)', color: 'var(--ink)' }}
                  >
                    <code>{entry.example}</code>
                  </pre>

                  <div className="flex flex-col sm:flex-row sm:items-baseline justify-between gap-2 text-[13.5px]">
                    <span className="font-mono" style={{ color: 'var(--correct-fg)' }}>
                      结果：{entry.output}
                    </span>
                    <span style={{ color: 'var(--ink-secondary)' }}>
                      易混点：{entry.pitfall}
                    </span>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}
    </div>
  );
};
