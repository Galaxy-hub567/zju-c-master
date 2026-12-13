import React, { useMemo, useState } from 'react';
import { BookMarked, Code2, Copy, Check, Search, ArrowRight } from 'lucide-react';
import type { Question } from '../types';
import { CHEATSHEET_SECTIONS } from '../lib/cheatsheet';
import { MarkdownView } from './MarkdownView';
import { highlightCCode } from '../lib/markdown';

interface CheatsheetViewProps {
  questions: Question[];
  onJumpToQuestion: (q: Question) => void;
}

function splitSnippetHeader(raw: string): { summary: string; code: string } {
  const lines = raw.replace(/\r\n/g, '\n').trim().split('\n');
  const summaryLines: string[] = [];
  let idx = 0;
  while (idx < lines.length) {
    const t = lines[idx].trim();
    if (!t) { idx++; continue; }
    const isC = /^(#|int |void |char |double |float |long |short |unsigned |struct |for\s*\(|while\s*\(|if\s*\(|else|switch|return |printf|scanf|static |const |typedef |\{|\}|\/\/|\/\*)/.test(t)
      || /[;{}]$/.test(t);
    if (!isC && /[\u4e00-\u9fff]/.test(t)) {
      summaryLines.push(t);
      idx++;
    } else {
      break;
    }
  }
  return {
    summary: summaryLines.join(' '),
    code: lines.slice(idx).join('\n').trim(),
  };
}

export const CheatsheetView: React.FC<CheatsheetViewProps> = ({ questions, onJumpToQuestion }) => {
  const [tab, setTab] = useState<'guide' | 'snippets'>('guide');
  const [query, setQuery] = useState('');
  const [copiedId, setCopiedId] = useState<string | null>(null);

  const snippetQuestions = useMemo(() => {
    const q = query.trim().toLowerCase();
    return questions.filter((item) => {
      if (!item.snippet || item.snippet.trim().length < 8) return false;
      if (!q) return true;
      return (
        item.title.toLowerCase().includes(q) ||
        item.setKey.toLowerCase().includes(q) ||
        item.topic.toLowerCase().includes(q) ||
        item.snippet.toLowerCase().includes(q) ||
        item.keyPoint.toLowerCase().includes(q)
      );
    });
  }, [questions, query]);

  const copyCode = (txt: string, id: string) => {
    navigator.clipboard?.writeText(txt);
    setCopiedId(id);
    setTimeout(() => setCopiedId(null), 1400);
  };

  return (
    <div className="max-w-5xl mx-auto px-4 sm:px-6 py-6 space-y-5">
      <div
        className="rounded-2xl p-6 border flex flex-col sm:flex-row sm:items-center justify-between gap-4"
        style={{ backgroundColor: 'var(--bg-surface)', borderColor: 'var(--border-subtle)', boxShadow: 'var(--shadow-card)' }}
      >
        <div>
          <h1 className="text-xl font-bold flex items-center gap-2">
            <BookMarked className="w-5 h-5" style={{ color: 'var(--brand)' }} />
            <span>考前 30 分钟速记手册 & 全册「可背小结构」库</span>
          </h1>
          <p className="text-xs mt-1" style={{ color: 'var(--ink-secondary)' }}>
            浓缩浙大 C 语言全部高频语法陷阱、指针螺旋法则、单链表模板与 {questions.filter((q) => q.snippet).length} 个实测核心代码片段。
          </p>
        </div>

        <div className="flex items-center gap-1.5 shrink-0">
          <button
            onClick={() => setTab('guide')}
            className="px-3.5 py-2 rounded-xl text-xs font-semibold border cursor-pointer"
            style={{
              backgroundColor: tab === 'guide' ? 'var(--brand)' : 'var(--bg-canvas)',
              borderColor: tab === 'guide' ? 'var(--brand)' : 'var(--border-strong)',
              color: tab === 'guide' ? '#fff' : 'var(--ink-primary)',
            }}
          >
            六大考前速记表
          </button>
          <button
            onClick={() => setTab('snippets')}
            className="px-3.5 py-2 rounded-xl text-xs font-semibold border cursor-pointer"
            style={{
              backgroundColor: tab === 'snippets' ? 'var(--brand)' : 'var(--bg-canvas)',
              borderColor: tab === 'snippets' ? 'var(--brand)' : 'var(--border-strong)',
              color: tab === 'snippets' ? '#fff' : 'var(--ink-primary)',
            }}
          >
            可背小结构库 ({questions.filter((q) => q.snippet).length})
          </button>
        </div>
      </div>

      {tab === 'guide' ? (
        <div className="space-y-4">
          {CHEATSHEET_SECTIONS.map((sec) => (
            <section
              key={sec.id}
              className="rounded-2xl p-6 border space-y-3"
              style={{ backgroundColor: 'var(--bg-surface)', borderColor: 'var(--border-subtle)', boxShadow: 'var(--shadow-card)' }}
            >
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h2 className="text-base font-bold" style={{ color: 'var(--ink-primary)' }}>
                  {sec.title}
                </h2>
                <span
                  className="text-[11px] font-bold px-2.5 py-0.5 rounded-full"
                  style={{ backgroundColor: 'var(--accent-soft)', color: 'var(--accent)' }}
                >
                  {sec.badge}
                </span>
              </div>
              <p className="text-xs" style={{ color: 'var(--ink-secondary)' }}>
                {sec.summary}
              </p>
              <div className="pt-1">
                <MarkdownView content={sec.markdown} className="text-sm" />
              </div>
            </section>
          ))}
        </div>
      ) : (
        <div className="space-y-4">
          <div
            className="flex items-center gap-2.5 px-4 py-2.5 rounded-xl border"
            style={{ backgroundColor: 'var(--bg-surface)', borderColor: 'var(--border-strong)' }}
          >
            <Search className="w-4 h-4 shrink-0" style={{ color: 'var(--ink-muted)' }} />
            <input
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="按关键词检索可背小结构（如：二分、冒泡、回文、递归、链表、前缀和、指针）..."
              className="w-full bg-transparent outline-none text-sm"
              style={{ color: 'var(--ink-primary)' }}
            />
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
            {snippetQuestions.map((q) => {
              const { summary, code: pureCode } = splitSnippetHeader(q.snippet);
              return (
              <div
                key={q.id}
                className="rounded-2xl p-4 border flex flex-col justify-between gap-3"
                style={{ backgroundColor: 'var(--bg-surface)', borderColor: 'var(--border-subtle)', boxShadow: 'var(--shadow-card)' }}
              >
                <div className="space-y-2">
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-2 min-w-0">
                      <Code2 className="w-4 h-4 shrink-0" style={{ color: 'var(--brand)' }} />
                      <span className="text-xs font-mono font-bold px-2 py-0.5 rounded shrink-0"
                        style={{ backgroundColor: 'var(--brand-soft)', color: 'var(--brand-ink)' }}>
                        {q.setKey} {q.label}
                      </span>
                      <span className="text-sm font-bold truncate">{q.title}</span>
                    </div>
                    <button
                      onClick={() => copyCode(pureCode || q.snippet, q.id)}
                      className="text-xs inline-flex items-center gap-1 shrink-0 cursor-pointer"
                      style={{ color: 'var(--brand)' }}
                    >
                      {copiedId === q.id ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
                      复制
                    </button>
                  </div>
                  {summary && (
                    <p className="text-xs leading-relaxed" style={{ color: 'var(--ink-secondary)' }}>
                      {summary}
                    </p>
                  )}
                  {pureCode && (
                    <pre
                      className="rounded-xl p-3.5 text-xs overflow-x-auto border m-0"
                      style={{ backgroundColor: 'var(--code-bg)', borderColor: 'var(--code-border)' }}
                    >
                      <code dangerouslySetInnerHTML={{ __html: highlightCCode(pureCode) }} />
                    </pre>
                  )}
                </div>

                <div className="flex items-center justify-between text-xs pt-1">
                  <span style={{ color: 'var(--ink-muted)' }}>{q.topic}</span>
                  <button
                    onClick={() => onJumpToQuestion(q)}
                    className="inline-flex items-center gap-1 font-semibold cursor-pointer"
                    style={{ color: 'var(--brand)' }}
                  >
                    去 IDE 实战默写 <ArrowRight className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>
              );
            })}
          </div>
        </div>
      )}
    </div>
  );
};
