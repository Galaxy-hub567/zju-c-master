import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Play,
  Send,
  RotateCcw,
  BookOpen,
  Code2,
  CheckCircle2,
  XCircle,
  AlertCircle,
  Terminal,
  Copy,
  Check,
  Sparkles,
  FileCode2,
  Loader2,
  StickyNote,
} from 'lucide-react';
import type { FSRSRating, JudgeResponse, Question, QuestionRecord } from '../types';
import { MarkdownView } from './MarkdownView';
import { CodeEditor } from './CodeEditor';
import { highlightCCode } from '../lib/markdown';
import { previewFSRSIntervals } from '../lib/fsrs';
import { apiCompileRun, apiJudge } from '../lib/judgeClient';

interface CodingWorkspaceProps {
  question: Question;
  record?: QuestionRecord;
  savedCode?: string;
  savedBlanks?: string[];
  theme: 'light' | 'dark';
  fontSize?: number;
  editorFontSize?: number;
  onFontSizeChange?: (n: number) => void;
  onEditorFontSizeChange?: (n: number) => void;
  onSaveCode: (code: string) => void;
  onSaveBlanks: (blanks: string[]) => void;
  onSaveNote?: (note: string) => void;
  onRecordResult: (isCorrect: boolean, verdict: string) => void;
  onRateFSRS?: (rating: FSRSRating) => void;
  examMode?: boolean;
}

function normalizeBlankExpr(s: string): string {
  return s.trim().replace(/;+$/, '').replace(/\s+/g, '');
}

const VERDICT_META: Record<string, { bg: string; color: string }> = {
  AC: { bg: 'var(--ok-soft)', color: 'var(--ok)' },
  PA: { bg: 'var(--warn-soft)', color: 'var(--warn)' },
  PE: { bg: 'var(--warn-soft)', color: 'var(--warn)' },
  WA: { bg: 'var(--err-soft)', color: 'var(--err)' },
  CE: { bg: 'rgba(124, 58, 237, 0.14)', color: '#8b5cf6' },
  TLE: { bg: 'var(--err-soft)', color: 'var(--err)' },
  SF: { bg: 'var(--err-soft)', color: 'var(--err)' },
  FPE: { bg: 'var(--err-soft)', color: 'var(--err)' },
  NZEC: { bg: 'var(--err-soft)', color: 'var(--err)' },
  OK: { bg: 'var(--ok-soft)', color: 'var(--ok)' },
  ERR: { bg: 'var(--err-soft)', color: 'var(--err)' },
};

function splitProseAndCode(raw: string): { prose: string; code: string } {
  const lines = raw.replace(/\r\n/g, '\n').split('\n');
  const codeLines: string[] = [];
  const proseLines: string[] = [];
  let inProse = false;
  for (const ln of lines) {
    const t = ln.trim();
    if (!t) {
      if (inProse) proseLines.push('');
      else if (codeLines.length) codeLines.push('');
      continue;
    }
    const looksChineseProse =
      /[\u4e00-\u9fff]/.test(t) &&
      !t.startsWith('//') &&
      !t.startsWith('/*') &&
      !t.startsWith('*') &&
      !/[;{}#]/.test(t);
    if (looksChineseProse) {
      inProse = true;
      proseLines.push(t);
    } else if (inProse && /[\u4e00-\u9fff]/.test(t) && !t.includes(';')) {
      proseLines.push(t);
    } else {
      inProse = false;
      codeLines.push(ln);
    }
  }
  return {
    prose: proseLines.join('\n').trim(),
    code: codeLines.join('\n').trim(),
  };
}

export const CodingWorkspace: React.FC<CodingWorkspaceProps> = ({
  question,
  record,
  savedCode,
  savedBlanks,
  theme,
  fontSize: fontSizeProp,
  editorFontSize,
  onFontSizeChange: onFontSizeChangeProp,
  onEditorFontSizeChange,
  onSaveCode,
  onSaveBlanks,
  onSaveNote = () => {},
  onRecordResult,
  onRateFSRS = () => {},
  examMode = false,
}) => {
  const fontSize = editorFontSize ?? fontSizeProp ?? 15;
  const onFontSizeChange = onEditorFontSizeChange ?? onFontSizeChangeProp ?? (() => {});
  const initialCode = savedCode ?? record?.lastCode ?? question.starterCode ?? '';
  const initialBlanks = savedBlanks ?? record?.lastBlanks;
  const isCodeBlank = question.type === 'code_blank';
  const [leftTab, setLeftTab] = useState<'desc' | 'editorial' | 'ref' | 'note'>('desc');
  const [consoleTab, setConsoleTab] = useState<'judge' | 'custom' | 'log'>('judge');
  const [splitPct, setSplitPct] = useState<number>(() => {
    const saved = Number(localStorage.getItem('zju_c_split_pct'));
    return saved >= 30 && saved <= 65 ? saved : 44;
  });

  const [code, setCode] = useState<string>(initialCode);
  const [blanks, setBlanks] = useState<string[]>(() => {
    const n = question.blankCount || (Array.isArray(question.answer) ? question.answer.length : 1);
    if (initialBlanks && initialBlanks.length === n) return initialBlanks;
    return Array.from({ length: n }, () => '');
  });
  const [customStdin, setCustomStdin] = useState<string>(question.samples?.[0]?.input ?? '');
  const [noteDraft, setNoteDraft] = useState<string>(record?.note ?? '');
  const [busy, setBusy] = useState<'run' | 'judge' | null>(null);
  const [judgeRes, setJudgeRes] = useState<JudgeResponse | null>(null);
  const [customRes, setCustomRes] = useState<JudgeResponse | null>(null);
  const [blankCheck, setBlankCheck] = useState<boolean[] | null>(null);
  const [copiedId, setCopiedId] = useState<string | null>(null);

  const containerRef = useRef<HTMLDivElement | null>(null);
  const draggingRef = useRef(false);

  // Reset local workspace state on question change
  useEffect(() => {
    setLeftTab('desc');
    setConsoleTab('judge');
    setJudgeRes(null);
    setCustomRes(null);
    setBlankCheck(null);
    setCode(savedCode ?? record?.lastCode ?? question.starterCode ?? '');
    const n = question.blankCount || (Array.isArray(question.answer) ? question.answer.length : 1);
    const srcBlanks = savedBlanks ?? record?.lastBlanks;
    setBlanks(srcBlanks && srcBlanks.length === n ? srcBlanks : Array.from({ length: n }, () => ''));
    setCustomStdin(question.samples?.[0]?.input ?? '');
    setNoteDraft(record?.note ?? '');
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [question.id]);

  // Split-pane drag handlers
  useEffect(() => {
    const onMove = (e: MouseEvent) => {
      if (!draggingRef.current || !containerRef.current) return;
      const rect = containerRef.current.getBoundingClientRect();
      const pct = ((e.clientX - rect.left) / rect.width) * 100;
      const clamped = Math.max(30, Math.min(65, Math.round(pct * 10) / 10));
      setSplitPct(clamped);
    };
    const onUp = () => {
      if (draggingRef.current) {
        draggingRef.current = false;
        document.body.style.cursor = '';
        localStorage.setItem('zju_c_split_pct', String(splitPct));
      }
    };
    window.addEventListener('mousemove', onMove);
    window.addEventListener('mouseup', onUp);
    return () => {
      window.removeEventListener('mousemove', onMove);
      window.removeEventListener('mouseup', onUp);
    };
  }, [splitPct]);

  const copyText = (txt: string, key: string) => {
    navigator.clipboard?.writeText(txt);
    setCopiedId(key);
    setTimeout(() => setCopiedId(null), 1400);
  };

  // Live assembled code preview for code_blank
  const assembledBlankHtml = useMemo(() => {
    if (!isCodeBlank) return '';
    let tpl = question.codeTemplate || question.starterCode || '';
    blanks.forEach((b, i) => {
      const val = b.trim() ? b : `/* 空(${i + 1}) */`;
      tpl = tpl.replaceAll(`{{BLANK_${i + 1}}}`, val);
    });
    return highlightCCode(tpl);
  }, [isCodeBlank, question.codeTemplate, question.starterCode, blanks]);

  const handleRunCustom = async () => {
    setBusy('run');
    setConsoleTab('custom');
    try {
      const data = await apiCompileRun({
        mode: question.type,
        code,
        blanks: isCodeBlank ? blanks : null,
        judgeTemplate: question.judgeTemplate,
        codeTemplate: question.codeTemplate,
        stdin: customStdin,
      });
      setCustomRes(data);
    } catch (e) {
      setCustomRes({ status: 'ERR', label: '网络请求失败', detail: String(e) });
    } finally {
      setBusy(null);
    }
  };

  const handleSubmitJudge = async () => {
    const ansList = Array.isArray(question.answer) ? question.answer : [];
    // For code_blank, check textual expression match immediately too
    if (isCodeBlank && ansList.length > 0) {
      const checks = blanks.map((b, i) => normalizeBlankExpr(b) === normalizeBlankExpr(ansList[i] || ''));
      setBlankCheck(checks);
      onSaveBlanks(blanks);

      // If problem has no executable testpoints or no codeTemplate, grade by exact blank matching
      if (!question.codeTemplate || !question.testpoints || question.testpoints.length === 0) {
        const allRight = checks.every(Boolean);
        setJudgeRes({
          status: allRight ? 'AC' : 'WA',
          label: allRight ? '答案正确（全部空位匹配）' : `部分或全部空位不匹配（对 ${checks.filter(Boolean).length}/${checks.length}）`,
          score: allRight ? question.score : Math.round((checks.filter(Boolean).length / checks.length) * question.score),
          totalScore: question.score,
          provider: '表达式核验引擎',
        });
        onRecordResult(allRight, allRight ? 'AC' : 'WA');
        return;
      }
    }

    setBusy('judge');
    setConsoleTab('judge');
    try {
      const testpoints =
        question.testpoints && question.testpoints.length > 0
          ? question.testpoints
          : question.samples.map((s, i) => ({
              id: i,
              name: `样例 ${i + 1}`,
              input: s.input,
              expectedOutput: s.output,
              score: Math.max(1, Math.round(question.score / Math.max(1, question.samples.length))),
            }));

      if (testpoints.length === 0) {
        const data = await apiCompileRun({
          mode: question.type,
          code,
          blanks: isCodeBlank ? blanks : null,
          judgeTemplate: question.judgeTemplate,
          codeTemplate: question.codeTemplate,
          stdin: customStdin,
        });
        const ok = data.status === 'OK';
        setJudgeRes({
          ...data,
          status: ok ? 'AC' : data.status,
          label: ok ? '编译运行通过' : data.label,
          score: ok ? question.score : 0,
          totalScore: question.score,
        });
        onRecordResult(ok, ok ? 'AC' : data.status);
        return;
      }

      const data = await apiJudge({
        mode: question.type,
        code,
        blanks: isCodeBlank ? blanks : null,
        judgeTemplate: question.judgeTemplate,
        codeTemplate: question.codeTemplate,
        testpoints,
        totalScore: question.score,
      });
      setJudgeRes(data);
      onRecordResult(data.status === 'AC', data.status);
    } catch (e) {
      setJudgeRes({ status: 'ERR', label: '云端判题服务请求失败', detail: String(e) });
    } finally {
      setBusy(null);
    }
  };

  const fsrsPreview = useMemo(() => previewFSRSIntervals(record?.fsrs), [record?.fsrs]);
  const vMeta = judgeRes ? VERDICT_META[judgeRes.status] || VERDICT_META.WA : null;

  return (
    <div
      ref={containerRef}
      className="flex flex-col lg:flex-row h-[calc(100vh-124px)] min-h-[620px] gap-0 rounded-2xl overflow-hidden border"
      style={{
        backgroundColor: 'var(--bg-surface)',
        borderColor: 'var(--border-subtle)',
        boxShadow: 'var(--shadow-card)',
      }}
    >
      {/* LEFT PANE: Problem Description / Editorial / Reference / Notes */}
      <div
        className="flex flex-col overflow-hidden border-b lg:border-b-0 lg:border-r shrink-0"
        style={{
          width: typeof window !== 'undefined' && window.innerWidth >= 1024 ? `${splitPct}%` : '100%',
          borderColor: 'var(--border-subtle)',
        }}
      >
        <div
          className="flex items-center gap-1 px-3 py-2 border-b shrink-0 overflow-x-auto"
          style={{ borderColor: 'var(--border-subtle)', backgroundColor: 'var(--bg-subtle)' }}
        >
          {[
            { id: 'desc', label: '题目描述', icon: BookOpen },
            ...(examMode
              ? []
              : [
                  { id: 'editorial', label: '思路与结构', icon: Sparkles },
                  { id: 'ref', label: '参考解答', icon: FileCode2 },
                  { id: 'note', label: '笔记', icon: StickyNote },
                ]),
          ].map((tab) => {
            const Icon = tab.icon;
            const active = leftTab === tab.id;
            return (
              <button
                key={tab.id}
                onClick={() => setLeftTab(tab.id as typeof leftTab)}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold transition-all whitespace-nowrap cursor-pointer"
                style={{
                  backgroundColor: active ? 'var(--bg-surface)' : 'transparent',
                  color: active ? 'var(--brand-ink)' : 'var(--ink-secondary)',
                  boxShadow: active ? '0 1px 2px rgba(0,0,0,0.06)' : 'none',
                }}
              >
                <Icon className="w-3.5 h-3.5" />
                <span>{tab.label}</span>
              </button>
            );
          })}
        </div>

        <div className="flex-1 overflow-y-auto p-5 space-y-5">
          {leftTab === 'desc' && (
            <>
              <div>
                <div className="flex flex-wrap items-center gap-2 mb-2">
                  <span
                    className="text-xs font-mono font-semibold px-2 py-0.5 rounded-md"
                    style={{ backgroundColor: 'var(--brand-soft)', color: 'var(--brand-ink)' }}
                  >
                    {question.setKey} · {question.label}
                  </span>
                  <span
                    className="text-xs font-medium px-2 py-0.5 rounded-md"
                    style={{ backgroundColor: 'var(--bg-subtle)', color: 'var(--ink-secondary)' }}
                  >
                    {question.kind} · {question.score} 分
                  </span>
                  <span
                    className="text-xs font-medium px-2 py-0.5 rounded-md"
                    style={{ backgroundColor: 'var(--accent-soft)', color: 'var(--accent)' }}
                  >
                    {question.topic}
                  </span>
                </div>
                <h2 className="text-lg font-bold tracking-tight" style={{ color: 'var(--ink-primary)' }}>
                  {question.title}
                </h2>
              </div>

              <MarkdownView content={question.stem} />

              {question.inputSpec && (
                <div className="space-y-1.5">
                  <h3 className="text-xs font-bold uppercase tracking-wider" style={{ color: 'var(--brand-ink)' }}>
                    输入格式
                  </h3>
                  <MarkdownView content={question.inputSpec} />
                </div>
              )}

              {question.outputSpec && (
                <div className="space-y-1.5">
                  <h3 className="text-xs font-bold uppercase tracking-wider" style={{ color: 'var(--brand-ink)' }}>
                    输出格式
                  </h3>
                  <MarkdownView content={question.outputSpec} />
                </div>
              )}

              {question.interfaceSpec && (() => {
                const { prose, code: sigCode } = splitProseAndCode(question.interfaceSpec);
                return (
                  <div className="space-y-2">
                    <h3 className="text-xs font-bold uppercase tracking-wider" style={{ color: 'var(--brand-ink)' }}>
                      函数接口定义
                    </h3>
                    {sigCode && (
                      <pre
                        className="rounded-xl p-3.5 text-xs overflow-x-auto border"
                        style={{ backgroundColor: 'var(--code-bg)', borderColor: 'var(--code-border)' }}
                      >
                        <code dangerouslySetInnerHTML={{ __html: highlightCCode(sigCode) }} />
                      </pre>
                    )}
                    {prose && <MarkdownView content={prose} className="text-sm" />}
                  </div>
                );
              })()}

              {question.judgeTemplate && (
                <div className="space-y-1.5">
                  <h3 className="text-xs font-bold uppercase tracking-wider" style={{ color: 'var(--brand-ink)' }}>
                    裁判测试程序样例
                  </h3>
                  <pre
                    className="rounded-xl p-3.5 text-xs overflow-x-auto border"
                    style={{ backgroundColor: 'var(--code-bg)', borderColor: 'var(--code-border)' }}
                  >
                    <code dangerouslySetInnerHTML={{ __html: highlightCCode(question.judgeTemplate) }} />
                  </pre>
                </div>
              )}

              {question.samples && question.samples.length > 0 && (
                <div className="space-y-3">
                  <h3 className="text-xs font-bold uppercase tracking-wider" style={{ color: 'var(--brand-ink)' }}>
                    输入 / 输出样例
                  </h3>
                  {question.samples.map((sm, idx) => (
                    <div key={idx} className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                      <div
                        className="rounded-xl p-3 border"
                        style={{ backgroundColor: 'var(--code-bg)', borderColor: 'var(--code-border)' }}
                      >
                        <div className="flex items-center justify-between mb-1.5">
                          <span className="text-[11px] font-semibold" style={{ color: 'var(--ink-muted)' }}>
                            样例 {idx + 1} 输入
                          </span>
                          <button
                            onClick={() => copyText(sm.input, `in-${idx}`)}
                            className="text-[11px] inline-flex items-center gap-1 hover:opacity-80 cursor-pointer"
                            style={{ color: 'var(--brand)' }}
                          >
                            {copiedId === `in-${idx}` ? <Check className="w-3 h-3" /> : <Copy className="w-3 h-3" />}
                            复制
                          </button>
                        </div>
                        <pre className="text-xs font-mono whitespace-pre-wrap m-0">{sm.input || '(无输入)'}</pre>
                      </div>
                      <div
                        className="rounded-xl p-3 border"
                        style={{ backgroundColor: 'var(--code-bg)', borderColor: 'var(--code-border)' }}
                      >
                        <div className="flex items-center justify-between mb-1.5">
                          <span className="text-[11px] font-semibold" style={{ color: 'var(--ink-muted)' }}>
                            样例 {idx + 1} 输出
                          </span>
                          <button
                            onClick={() => copyText(sm.output, `out-${idx}`)}
                            className="text-[11px] inline-flex items-center gap-1 hover:opacity-80 cursor-pointer"
                            style={{ color: 'var(--brand)' }}
                          >
                            {copiedId === `out-${idx}` ? <Check className="w-3 h-3" /> : <Copy className="w-3 h-3" />}
                            复制
                          </button>
                        </div>
                        <pre className="text-xs font-mono whitespace-pre-wrap m-0">{sm.output || '(空输出)'}</pre>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </>
          )}

          {leftTab === 'editorial' && (
            <div className="space-y-4">
              {question.keyPoint && (
                <div
                  className="rounded-xl p-3.5 border flex items-center gap-2.5"
                  style={{ backgroundColor: 'var(--brand-soft)', borderColor: 'var(--brand)' }}
                >
                  <Sparkles className="w-4 h-4 shrink-0" style={{ color: 'var(--brand)' }} />
                  <span className="text-xs font-semibold" style={{ color: 'var(--brand-ink)' }}>
                    核心考点：{question.keyPoint}
                  </span>
                </div>
              )}
              {question.algorithm && (
                <div className="space-y-1.5">
                  <h3 className="text-xs font-bold uppercase tracking-wider" style={{ color: 'var(--brand-ink)' }}>
                    逐步算法解析
                  </h3>
                  <MarkdownView content={question.algorithm} />
                </div>
              )}
              {question.explanation && question.explanation !== question.algorithm && (
                <div className="space-y-1.5">
                  <h3 className="text-xs font-bold uppercase tracking-wider" style={{ color: 'var(--brand-ink)' }}>
                    考点与解析
                  </h3>
                  <MarkdownView content={question.explanation} />
                </div>
              )}
              {question.snippet && (
                <div className="space-y-1.5">
                  <div className="flex items-center justify-between">
                    <h3 className="text-xs font-bold uppercase tracking-wider" style={{ color: 'var(--accent)' }}>
                      考场可背小结构（背诵模板）
                    </h3>
                    <button
                      onClick={() => copyText(question.snippet, 'snip')}
                      className="text-xs inline-flex items-center gap-1 cursor-pointer"
                      style={{ color: 'var(--brand)' }}
                    >
                      {copiedId === 'snip' ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
                      复制片段
                    </button>
                  </div>
                  <pre
                    className="rounded-xl p-4 text-xs overflow-x-auto border-l-[3px] border"
                    style={{
                      backgroundColor: 'var(--code-bg)',
                      borderColor: 'var(--code-border)',
                      borderLeftColor: 'var(--brand)',
                    }}
                  >
                    <code dangerouslySetInnerHTML={{ __html: highlightCCode(question.snippet) }} />
                  </pre>
                </div>
              )}
              {question.edgeTest && (
                <div
                  className="rounded-xl p-3.5 border text-xs leading-relaxed"
                  style={{ backgroundColor: 'var(--warn-soft)', borderColor: 'var(--warn)', color: 'var(--ink-primary)' }}
                >
                  <strong style={{ color: 'var(--warn)' }}>边界自测提示：</strong>
                  {question.edgeTest}
                </div>
              )}
            </div>
          )}

          {leftTab === 'ref' && (
            <div className="space-y-4">
              {isCodeBlank && Array.isArray(question.answer) && (
                <div className="space-y-2">
                  <div className="flex items-center justify-between">
                    <h3 className="text-xs font-bold uppercase tracking-wider" style={{ color: 'var(--brand-ink)' }}>
                      标准填空答案（共 {question.answer.length} 空）
                    </h3>
                    <button
                      onClick={() => {
                        const ans = question.answer as string[];
                        setBlanks([...ans]);
                        onSaveBlanks([...ans]);
                      }}
                      className="text-xs font-semibold px-2.5 py-1 rounded-lg cursor-pointer"
                      style={{ backgroundColor: 'var(--brand-soft)', color: 'var(--brand-ink)' }}
                    >
                      一键填入所有标准答案
                    </button>
                  </div>
                  <div className="space-y-1.5">
                    {question.answer.map((a, idx) => (
                      <div
                        key={idx}
                        className="flex items-center gap-3 px-3 py-2 rounded-lg border text-xs font-mono"
                        style={{ backgroundColor: 'var(--code-bg)', borderColor: 'var(--code-border)' }}
                      >
                        <span
                          className="px-1.5 py-0.5 rounded font-bold shrink-0"
                          style={{ backgroundColor: 'var(--brand-soft)', color: 'var(--brand-ink)' }}
                        >
                          空 {idx + 1}
                        </span>
                        <span className="break-all">{a}</span>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {question.referenceCode && (
                <div className="space-y-2">
                  <div className="flex items-center justify-between">
                    <h3 className="text-xs font-bold uppercase tracking-wider" style={{ color: 'var(--brand-ink)' }}>
                      经 GCC/TCC 实测通过的参考 C 代码
                    </h3>
                    <div className="flex items-center gap-2">
                      {!isCodeBlank && (
                        <button
                          onClick={() => {
                            setCode(question.referenceCode);
                            onSaveCode(question.referenceCode);
                          }}
                          className="text-xs font-semibold px-2.5 py-1 rounded-lg cursor-pointer"
                          style={{ backgroundColor: 'var(--brand-soft)', color: 'var(--brand-ink)' }}
                        >
                          载入编辑器
                        </button>
                      )}
                      <button
                        onClick={() => copyText(question.referenceCode, 'ref')}
                        className="text-xs inline-flex items-center gap-1 cursor-pointer"
                        style={{ color: 'var(--brand)' }}
                      >
                        {copiedId === 'ref' ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
                        复制
                      </button>
                    </div>
                  </div>
                  <pre
                    className="rounded-xl p-4 text-xs overflow-x-auto border"
                    style={{ backgroundColor: 'var(--code-bg)', borderColor: 'var(--code-border)' }}
                  >
                    <code dangerouslySetInnerHTML={{ __html: highlightCCode(question.referenceCode) }} />
                  </pre>
                </div>
              )}
            </div>
          )}

          {leftTab === 'note' && (
            <div className="space-y-2.5 h-full flex flex-col">
              <p className="text-xs" style={{ color: 'var(--ink-muted)' }}>
                记录这道题的易错点、边界坑或自己的优化写法（自动保存在本地浏览器）：
              </p>
              <textarea
                value={noteDraft}
                onChange={(e) => {
                  setNoteDraft(e.target.value);
                  onSaveNote(e.target.value);
                }}
                placeholder="例如：注意 scanf 后用 getchar() 吸收换行；链表删除必须保存 next..."
                className="flex-1 min-h-[260px] w-full rounded-xl p-3.5 text-sm border outline-none resize-none"
                style={{
                  backgroundColor: 'var(--bg-canvas)',
                  borderColor: 'var(--border-strong)',
                  color: 'var(--ink-primary)',
                }}
              />
            </div>
          )}
        </div>
      </div>

      {/* DRAGGABLE RESIZER HANDLE (Desktop) */}
      <div
        onMouseDown={() => {
          draggingRef.current = true;
          document.body.style.cursor = 'col-resize';
        }}
        title="拖动调整左右分栏宽度"
        className="hidden lg:flex w-1.5 cursor-col-resize items-center justify-center hover:bg-[var(--brand)] transition-colors shrink-0"
        style={{ backgroundColor: 'var(--border-subtle)' }}
      />

      {/* RIGHT PANE: Code Editor / Code-Blank Inputs + Judge Console */}
      <div className="flex-1 flex flex-col min-w-0 overflow-hidden">
        {/* Editor Toolbar */}
        <div
          className="flex items-center justify-between gap-2 px-3.5 py-2 border-b shrink-0 flex-wrap"
          style={{ borderColor: 'var(--border-subtle)', backgroundColor: 'var(--bg-subtle)' }}
        >
          <div className="flex items-center gap-2">
            <Code2 className="w-4 h-4" style={{ color: 'var(--brand)' }} />
            <span className="text-xs font-semibold font-mono" style={{ color: 'var(--ink-primary)' }}>
              {isCodeBlank ? `程序填空 · ${blanks.length} 空 (ISO C99)` : 'C (GCC gnu99)'}
            </span>
          </div>

          <div className="flex items-center gap-1.5">
            {!isCodeBlank && (
              <>
                <button
                  onClick={() => onFontSizeChange(Math.max(12, fontSize - 1))}
                  className="px-2 py-1 text-xs rounded-md border font-mono cursor-pointer"
                  style={{ borderColor: 'var(--border-strong)', color: 'var(--ink-secondary)' }}
                  title="缩小字号"
                >
                  A-
                </button>
                <button
                  onClick={() => onFontSizeChange(Math.min(20, fontSize + 1))}
                  className="px-2 py-1 text-xs rounded-md border font-mono cursor-pointer"
                  style={{ borderColor: 'var(--border-strong)', color: 'var(--ink-secondary)' }}
                  title="放大字号"
                >
                  A+
                </button>
                <button
                  onClick={() => {
                    setCode(question.starterCode || '');
                    onSaveCode(question.starterCode || '');
                  }}
                  className="inline-flex items-center gap-1 px-2.5 py-1 text-xs rounded-md border cursor-pointer"
                  style={{ borderColor: 'var(--border-strong)', color: 'var(--ink-secondary)' }}
                >
                  <RotateCcw className="w-3 h-3" />
                  重置
                </button>
              </>
            )}
            <button
              onClick={handleRunCustom}
              disabled={busy !== null}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold border transition-all cursor-pointer disabled:opacity-60"
              style={{
                backgroundColor: 'var(--bg-surface)',
                borderColor: 'var(--border-strong)',
                color: 'var(--ink-primary)',
              }}
            >
              {busy === 'run' ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Play className="w-3.5 h-3.5" style={{ color: 'var(--brand)' }} />}
              <span>运行</span>
            </button>
            <button
              onClick={handleSubmitJudge}
              disabled={busy !== null}
              className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg text-xs font-semibold text-white transition-all hover:opacity-95 cursor-pointer disabled:opacity-60"
              style={{ backgroundColor: 'var(--brand)' }}
            >
              {busy === 'judge' ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Send className="w-3.5 h-3.5" />}
              <span>提交判题</span>
            </button>
          </div>
        </div>

        {/* Main Editor or Interactive Code-Blank Area */}
        <div className="flex-1 min-h-[240px] overflow-hidden flex flex-col">
          {isCodeBlank ? (
            <div className="flex-1 overflow-y-auto p-4 space-y-4">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                {blanks.map((val, idx) => {
                  const status = blankCheck ? blankCheck[idx] : null;
                  return (
                    <div
                      key={idx}
                      className="rounded-xl p-2.5 border transition-colors"
                      style={{
                        backgroundColor: 'var(--bg-canvas)',
                        borderColor:
                          status === true ? 'var(--ok)' : status === false ? 'var(--err)' : 'var(--border-strong)',
                      }}
                    >
                      <div className="flex items-center justify-between mb-1">
                        <label className="text-[11px] font-bold font-mono" style={{ color: 'var(--brand-ink)' }}>
                          空 ({idx + 1})
                        </label>
                        {status === true && <CheckCircle2 className="w-3.5 h-3.5" style={{ color: 'var(--ok)' }} />}
                        {status === false && (
                          <span className="text-[11px] font-mono" style={{ color: 'var(--err)' }}>
                            参考：{Array.isArray(question.answer) ? question.answer[idx] : ''}
                          </span>
                        )}
                      </div>
                      <input
                        value={val}
                        onChange={(e) => {
                          const next = [...blanks];
                          next[idx] = e.target.value;
                          setBlanks(next);
                          onSaveBlanks(next);
                        }}
                        onKeyDown={(e) => {
                          if (e.key === 'Enter' && (e.ctrlKey || e.metaKey)) {
                            e.preventDefault();
                            handleSubmitJudge();
                          }
                        }}
                        placeholder={`输入第 ${idx + 1} 空的 C 代码表达式...`}
                        className="w-full bg-transparent outline-none font-mono text-xs py-1"
                        style={{ color: 'var(--ink-primary)' }}
                      />
                    </div>
                  );
                })}
              </div>

              {question.codeTemplate && (
                <div className="space-y-1.5">
                  <div className="text-[11px] font-semibold uppercase tracking-wider" style={{ color: 'var(--ink-muted)' }}>
                    实时填充预览（点击右上角「提交判题」将在云端 GCC 编译实测）
                  </div>
                  <pre
                    className="rounded-xl p-4 text-xs overflow-x-auto border leading-relaxed"
                    style={{ backgroundColor: 'var(--code-bg)', borderColor: 'var(--code-border)' }}
                  >
                    <code dangerouslySetInnerHTML={{ __html: assembledBlankHtml }} />
                  </pre>
                </div>
              )}
            </div>
          ) : (
            <CodeEditor
              value={code}
              onChange={(v) => {
                setCode(v);
                onSaveCode(v);
              }}
              theme={theme}
              fontSize={fontSize}
              onRunShortcut={handleRunCustom}
            />
          )}
        </div>

        {/* Bottom Console Drawer */}
        <div
          className="h-[225px] shrink-0 border-t flex flex-col overflow-hidden"
          style={{ borderColor: 'var(--border-strong)', backgroundColor: 'var(--bg-canvas)' }}
        >
          <div
            className="flex items-center justify-between px-3 py-1.5 border-b shrink-0"
            style={{ borderColor: 'var(--border-subtle)', backgroundColor: 'var(--bg-subtle)' }}
          >
            <div className="flex items-center gap-1">
              {[
                { id: 'judge', label: '测试点判题' },
                { id: 'custom', label: '自定义输入运行' },
                { id: 'log', label: '编译输出' },
              ].map((t) => (
                <button
                  key={t.id}
                  onClick={() => setConsoleTab(t.id as typeof consoleTab)}
                  className="px-2.5 py-1 rounded-md text-xs font-semibold transition-colors cursor-pointer"
                  style={{
                    backgroundColor: consoleTab === t.id ? 'var(--bg-surface)' : 'transparent',
                    color: consoleTab === t.id ? 'var(--brand-ink)' : 'var(--ink-secondary)',
                  }}
                >
                  {t.label}
                </button>
              ))}
            </div>

            {judgeRes && vMeta && (
              <div className="flex items-center gap-2 text-xs">
                <span
                  className="px-2 py-0.5 rounded-md font-bold font-mono"
                  style={{ backgroundColor: vMeta.bg, color: vMeta.color }}
                >
                  {judgeRes.status} · {judgeRes.label}
                </span>
                {typeof judgeRes.score === 'number' && (
                  <span className="font-mono font-semibold" style={{ color: 'var(--ink-primary)' }}>
                    {judgeRes.score}/{judgeRes.totalScore} 分
                  </span>
                )}
              </div>
            )}
          </div>

          <div className="flex-1 overflow-y-auto p-3 text-xs">
            {consoleTab === 'judge' && (
              <>
                {!judgeRes ? (
                  <div className="h-full flex flex-col items-center justify-center gap-1.5" style={{ color: 'var(--ink-muted)' }}>
                    <Terminal className="w-5 h-5 opacity-60" />
                    <span>点击右上角「提交判题」在云端 GCC 编译器上自动评测全部测试点</span>
                  </div>
                ) : (
                  <div className="space-y-3">
                    {judgeRes.compileLog && judgeRes.status === 'CE' && (
                      <pre
                        className="p-3 rounded-lg font-mono text-[11px] whitespace-pre-wrap border"
                        style={{ backgroundColor: 'var(--err-soft)', borderColor: 'var(--err)', color: 'var(--err)' }}
                      >
                        {judgeRes.compileLog}
                      </pre>
                    )}

                    {judgeRes.results && judgeRes.results.length > 0 && (
                      <div className="space-y-2">
                        {judgeRes.results.map((r) => {
                          const rm = VERDICT_META[r.status] || VERDICT_META.WA;
                          return (
                            <div
                              key={r.id}
                              className="rounded-lg p-2.5 border"
                              style={{ backgroundColor: 'var(--bg-surface)', borderColor: 'var(--border-subtle)' }}
                            >
                              <div className="flex items-center justify-between gap-2">
                                <div className="flex items-center gap-2">
                                  {r.status === 'AC' ? (
                                    <CheckCircle2 className="w-3.5 h-3.5" style={{ color: 'var(--ok)' }} />
                                  ) : r.status === 'PE' ? (
                                    <AlertCircle className="w-3.5 h-3.5" style={{ color: 'var(--warn)' }} />
                                  ) : (
                                    <XCircle className="w-3.5 h-3.5" style={{ color: 'var(--err)' }} />
                                  )}
                                  <span className="font-semibold">{r.name}</span>
                                  <span
                                    className="px-1.5 py-0.5 rounded font-mono text-[10px] font-bold"
                                    style={{ backgroundColor: rm.bg, color: rm.color }}
                                  >
                                    {r.status} {r.label}
                                  </span>
                                </div>
                                <span className="font-mono text-[11px]" style={{ color: 'var(--ink-muted)' }}>
                                  {r.score}/{r.maxScore} 分 · {r.timeMs} ms
                                </span>
                              </div>
                              {r.status !== 'AC' && (
                                <div className="mt-2 grid grid-cols-2 gap-2 font-mono text-[11px]">
                                  <div className="p-2 rounded border" style={{ backgroundColor: 'var(--code-bg)', borderColor: 'var(--code-border)' }}>
                                    <div className="text-[10px] mb-1" style={{ color: 'var(--ink-muted)' }}>期望输出</div>
                                    <pre className="m-0 whitespace-pre-wrap">{r.expectedOutput || '(空)'}</pre>
                                  </div>
                                  <div className="p-2 rounded border" style={{ backgroundColor: 'var(--err-soft)', borderColor: 'var(--err)' }}>
                                    <div className="text-[10px] mb-1" style={{ color: 'var(--err)' }}>实际输出</div>
                                    <pre className="m-0 whitespace-pre-wrap">{r.actualOutput || r.detail || '(空)'}</pre>
                                  </div>
                                </div>
                              )}
                            </div>
                          );
                        })}
                      </div>
                    )}

                    {/* Gentle memory rating after judging (hidden in exam mode) */}
                    {!examMode && (
                      <div
                        className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t"
                        style={{ borderColor: 'var(--border-subtle)' }}
                      >
                        <span className="text-[12px]" style={{ color: 'var(--ink-secondary)' }}>
                          下次再遇到这道题，你觉得自己还记得吗？
                        </span>
                        <div className="flex flex-wrap items-center gap-1.5">
                          {([1, 2, 3, 4] as FSRSRating[]).map((rt) => {
                            const labels = { 1: '没记住', 2: '有点吃力', 3: '记得', 4: '很熟悉' };
                            return (
                              <button
                                key={rt}
                                onClick={() => onRateFSRS(rt)}
                                className="px-2.5 py-1 rounded-[7px] border text-[12px] font-medium cursor-pointer"
                                style={{ backgroundColor: 'var(--bg-surface)', borderColor: 'var(--border-strong)', color: 'var(--ink-primary)' }}
                              >
                                {labels[rt]} <span className="opacity-65">· {fsrsPreview[rt]}</span>
                              </button>
                            );
                          })}
                        </div>
                      </div>
                    )}
                  </div>
                )}
              </>
            )}

            {consoleTab === 'custom' && (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 h-full">
                <div className="flex flex-col gap-1">
                  <span className="text-[11px] font-semibold" style={{ color: 'var(--ink-muted)' }}>
                    标准输入 (stdin) · Ctrl+Enter 快捷运行
                  </span>
                  <textarea
                    value={customStdin}
                    onChange={(e) => setCustomStdin(e.target.value)}
                    placeholder="输入测试数据..."
                    className="flex-1 rounded-lg p-2.5 font-mono text-xs border outline-none resize-none"
                    style={{ backgroundColor: 'var(--bg-surface)', borderColor: 'var(--border-strong)', color: 'var(--ink-primary)' }}
                  />
                </div>
                <div className="flex flex-col gap-1">
                  <span className="text-[11px] font-semibold" style={{ color: 'var(--ink-muted)' }}>
                    程序输出 (stdout) {customRes?.provider ? `· ${customRes.provider}` : ''}
                  </span>
                  <pre
                    className="flex-1 rounded-lg p-2.5 font-mono text-xs border overflow-auto m-0 whitespace-pre-wrap"
                    style={{ backgroundColor: 'var(--bg-surface)', borderColor: 'var(--border-subtle)' }}
                  >
                    {customRes
                      ? customRes.status === 'CE'
                        ? `[编译错误]\n${customRes.compileLog}`
                        : `${customRes.stdout || '(无输出)'}${customRes.stderr ? `\n[stderr]\n${customRes.stderr}` : ''}`
                      : '等待运行...'}
                  </pre>
                </div>
              </div>
            )}

            {consoleTab === 'log' && (
              <pre
                className="p-2.5 rounded-lg font-mono text-xs whitespace-pre-wrap border m-0"
                style={{ backgroundColor: 'var(--bg-surface)', borderColor: 'var(--border-subtle)' }}
              >
                {judgeRes?.compileLog || customRes?.compileLog || '暂无编译警告或错误日志（-std=gnu99 -Wall -lm）。'}
              </pre>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
