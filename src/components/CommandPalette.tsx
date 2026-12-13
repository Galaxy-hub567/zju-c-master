import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Search, CornerDownLeft, BookOpen, Code2, Sparkles, X, CheckCircle2, XCircle, Star } from 'lucide-react';
import type { Question, ProblemSetMeta, QuestionRecord } from '../types';

interface CommandPaletteProps {
  open: boolean;
  onClose: () => void;
  questions: Question[];
  sets: ProblemSetMeta[];
  records: Record<string, QuestionRecord>;
  onSelectQuestion: (q: Question) => void;
  onSelectSet: (setKey: string) => void;
}

export const CommandPalette: React.FC<CommandPaletteProps> = ({
  open,
  onClose,
  questions,
  sets,
  records,
  onSelectQuestion,
  onSelectSet,
}) => {
  const [query, setQuery] = useState('');
  const [activeIdx, setActiveIdx] = useState(0);
  const inputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    if (open) {
      setQuery('');
      setActiveIdx(0);
      setTimeout(() => inputRef.current?.focus(), 20);
    }
  }, [open]);

  const results = useMemo(() => {
    const q = query.trim().toLowerCase();
    const matchedSets = sets
      .filter((s) => !q || s.key.toLowerCase().includes(q) || s.subtitle.toLowerCase().includes(q))
      .slice(0, q ? 4 : 5)
      .map((s) => ({ kind: 'set' as const, set: s }));

    const matchedQs = questions
      .filter((item) => {
        if (!q) return item.type === 'coding' || item.type === 'function';
        return (
          item.title.toLowerCase().includes(q) ||
          item.setKey.toLowerCase().includes(q) ||
          item.label.toLowerCase().includes(q) ||
          item.topic.toLowerCase().includes(q) ||
          item.keyPoint.toLowerCase().includes(q) ||
          item.stem.toLowerCase().includes(q)
        );
      })
      .slice(0, 14)
      .map((item) => ({ kind: 'question' as const, question: item }));

    return [...matchedSets, ...matchedQs];
  }, [query, questions, sets]);

  useEffect(() => {
    setActiveIdx(0);
  }, [query]);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        onClose();
      } else if (e.key === 'ArrowDown') {
        e.preventDefault();
        setActiveIdx((i) => Math.min(results.length - 1, i + 1));
      } else if (e.key === 'ArrowUp') {
        e.preventDefault();
        setActiveIdx((i) => Math.max(0, i - 1));
      } else if (e.key === 'Enter' && results[activeIdx]) {
        e.preventDefault();
        const picked = results[activeIdx];
        if (picked.kind === 'set') onSelectSet(picked.set.key);
        else onSelectQuestion(picked.question);
        onClose();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, results, activeIdx, onClose, onSelectQuestion, onSelectSet]);

  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-start justify-center pt-[10vh] px-4"
      style={{ backgroundColor: 'rgba(10, 14, 20, 0.55)', backdropFilter: 'blur(4px)' }}
      onClick={onClose}
    >
      <div
        className="w-full max-w-2xl rounded-2xl overflow-hidden border"
        style={{
          backgroundColor: 'var(--bg-surface)',
          borderColor: 'var(--border-strong)',
          boxShadow: 'var(--shadow-elevated)',
        }}
        onClick={(e) => e.stopPropagation()}
      >
        <div
          className="flex items-center gap-3 px-4 py-3.5 border-b"
          style={{ borderColor: 'var(--border-subtle)' }}
        >
          <Search className="w-5 h-5 shrink-0" style={{ color: 'var(--brand)' }} />
          <input
            ref={inputRef}
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="搜索全部 769 道真题、题集、考点或 C 代码关键词（如：指针、递归、作业08、malloc、链表）…"
            className="w-full bg-transparent outline-none text-[15px]"
            style={{ color: 'var(--ink-primary)' }}
          />
          {query && (
            <button
              onClick={() => setQuery('')}
              className="p-1 rounded-md hover:opacity-80"
              style={{ color: 'var(--ink-muted)' }}
            >
              <X className="w-4 h-4" />
            </button>
          )}
          <span className="kbd-badge">ESC</span>
        </div>

        <div className="max-h-[58vh] overflow-y-auto py-2">
          {results.length === 0 ? (
            <div className="py-12 text-center text-sm" style={{ color: 'var(--ink-muted)' }}>
              没有找到匹配「{query}」的题目或题集
            </div>
          ) : (
            results.map((item, idx) => {
              const active = idx === activeIdx;
              if (item.kind === 'set') {
                return (
                  <button
                    key={`set-${item.set.id}`}
                    onMouseEnter={() => setActiveIdx(idx)}
                    onClick={() => {
                      onSelectSet(item.set.key);
                      onClose();
                    }}
                    className="w-full text-left px-4 py-2.5 flex items-center justify-between gap-3 transition-colors"
                    style={{
                      backgroundColor: active ? 'var(--brand-soft)' : 'transparent',
                    }}
                  >
                    <div className="flex items-center gap-3 min-w-0">
                      <BookOpen className="w-4 h-4 shrink-0" style={{ color: 'var(--brand)' }} />
                      <span className="font-semibold text-sm" style={{ color: 'var(--ink-primary)' }}>
                        {item.set.key}
                      </span>
                      <span className="text-xs truncate" style={{ color: 'var(--ink-secondary)' }}>
                        {item.set.subtitle}
                      </span>
                      {item.set.isNew && (
                        <span
                          className="text-[10px] font-semibold px-1.5 py-0.5 rounded"
                          style={{ backgroundColor: 'var(--accent-soft)', color: 'var(--accent)' }}
                        >
                          新补全
                        </span>
                      )}
                    </div>
                    <span className="text-xs shrink-0 font-mono" style={{ color: 'var(--ink-muted)' }}>
                      {item.set.count} 题
                    </span>
                  </button>
                );
              }
              const q = item.question;
              const rec = records[q.id];
              return (
                <button
                  key={q.id}
                  onMouseEnter={() => setActiveIdx(idx)}
                  onClick={() => {
                    onSelectQuestion(q);
                    onClose();
                  }}
                  className="w-full text-left px-4 py-2.5 flex items-center justify-between gap-3 transition-colors"
                  style={{
                    backgroundColor: active ? 'var(--brand-soft)' : 'transparent',
                  }}
                >
                  <div className="flex items-center gap-2.5 min-w-0">
                    {q.type === 'coding' || q.type === 'function' || q.type === 'code_blank' ? (
                      <Code2 className="w-4 h-4 shrink-0" style={{ color: 'var(--accent)' }} />
                    ) : (
                      <Sparkles className="w-4 h-4 shrink-0" style={{ color: 'var(--ink-muted)' }} />
                    )}
                    <span
                      className="text-[11px] font-mono px-1.5 py-0.5 rounded shrink-0"
                      style={{ backgroundColor: 'var(--bg-subtle)', color: 'var(--ink-secondary)' }}
                    >
                      {q.setKey} · {q.label}
                    </span>
                    <span className="text-sm truncate" style={{ color: 'var(--ink-primary)' }}>
                      {q.title}
                    </span>
                  </div>
                  <div className="flex items-center gap-2 shrink-0">
                    <span className="text-[11px]" style={{ color: 'var(--ink-muted)' }}>
                      {q.kind}
                    </span>
                    {rec?.starred && <Star className="w-3.5 h-3.5 fill-amber-400 text-amber-400" />}
                    {rec?.status === 'correct' && <CheckCircle2 className="w-3.5 h-3.5" style={{ color: 'var(--ok)' }} />}
                    {rec?.status === 'wrong' && <XCircle className="w-3.5 h-3.5" style={{ color: 'var(--err)' }} />}
                  </div>
                </button>
              );
            })
          )}
        </div>

        <div
          className="px-4 py-2 border-t flex items-center justify-between text-[11px]"
          style={{ borderColor: 'var(--border-subtle)', backgroundColor: 'var(--bg-subtle)', color: 'var(--ink-muted)' }}
        >
          <div className="flex items-center gap-3">
            <span className="inline-flex items-center gap-1"><span className="kbd-badge">↑↓</span> 导航</span>
            <span className="inline-flex items-center gap-1"><CornerDownLeft className="w-3 h-3" /> 打开</span>
          </div>
          <span>全册 22 套 · 769 题毫秒检索</span>
        </div>
      </div>
    </div>
  );
};
