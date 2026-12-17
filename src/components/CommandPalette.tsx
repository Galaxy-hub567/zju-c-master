import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Search, BookOpen, Code2, X, Layers } from 'lucide-react';
import type { ConceptUnit, ProblemSetMeta, Question, QuestionRecord, StudyGraph } from '../types';
import { getEffectiveRecord } from '../lib/storage';

interface CommandPaletteProps {
  open: boolean;
  onClose: () => void;
  graph: StudyGraph | null;
  questions: Question[];
  sets: ProblemSetMeta[];
  records: Record<string, QuestionRecord>;
  onSelectConcept: (conceptId: string) => void;
  onSelectQuestion: (q: Question) => void;
  onSelectSet: (setKey: string) => void;
}

type SearchResult =
  | { kind: 'concept'; concept: ConceptUnit }
  | { kind: 'set'; set: ProblemSetMeta }
  | { kind: 'question'; question: Question };

export const CommandPalette: React.FC<CommandPaletteProps> = ({
  open,
  onClose,
  graph,
  questions,
  sets,
  records,
  onSelectConcept,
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
      window.setTimeout(() => inputRef.current?.focus(), 20);
    }
  }, [open]);

  const results: SearchResult[] = useMemo(() => {
    const q = query.trim().toLowerCase();

    const matchedConcepts: SearchResult[] = (graph?.concepts || [])
      .filter((c) => {
        if (!q) return Boolean(c.visualizerId);
        return (
          (c.questionTitle || c.title).toLowerCase().includes(q) ||
          c.tagline.toLowerCase().includes(q) ||
          c.invariant.toLowerCase().includes(q)
        );
      })
      .slice(0, q ? 5 : 4)
      .map((concept) => ({ kind: 'concept', concept }));

    const matchedSets: SearchResult[] = sets
      .filter((s) => q && (s.key.toLowerCase().includes(q) || s.subtitle.toLowerCase().includes(q)))
      .slice(0, 3)
      .map((set) => ({ kind: 'set', set }));

    const canonical = questions.filter((item) => (item.canonicalId || item.id) === item.id);
    const matchedQs: SearchResult[] = canonical
      .filter((item) => {
        if (!q) return item.quizRole?.startsWith('quiz_lab_');
        return (
          item.title.toLowerCase().includes(q) ||
          item.setKey.toLowerCase().includes(q) ||
          item.label.toLowerCase().includes(q) ||
          item.topic.toLowerCase().includes(q) ||
          item.stem.toLowerCase().includes(q)
        );
      })
      .slice(0, 12)
      .map((question) => ({ kind: 'question', question }));

    return [...matchedConcepts, ...matchedSets, ...matchedQs];
  }, [query, graph, questions, sets]);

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
        if (picked.kind === 'concept') onSelectConcept(picked.concept.id);
        else if (picked.kind === 'set') onSelectSet(picked.set.key);
        else onSelectQuestion(picked.question);
        onClose();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, results, activeIdx, onClose, onSelectConcept, onSelectQuestion, onSelectSet]);

  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-start justify-center pt-[10vh] px-4"
      style={{ backgroundColor: 'rgba(15, 22, 32, 0.45)' }}
      onClick={onClose}
    >
      <div
        className="w-full max-w-2xl rounded-[14px] overflow-hidden"
        style={{
          backgroundColor: 'var(--surface)',
          boxShadow: 'var(--shadow-popover)',
        }}
        onClick={(e) => e.stopPropagation()}
        role="dialog"
        aria-label="搜索概念与题目"
      >
        <div
          className="flex items-center gap-3 px-4 py-3.5 border-b"
          style={{ borderColor: 'var(--rule)' }}
        >
          <Search className="w-4 h-4 shrink-0" style={{ color: 'var(--ink-secondary)' }} />
          <input
            ref={inputRef}
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="搜索概念、原题或 C 语法关键词（如：*p++、malloc、汉诺塔、作业10）…"
            className="w-full bg-transparent outline-none text-[15px]"
            style={{ color: 'var(--ink)' }}
          />
          {query && (
            <button
              type="button"
              onClick={() => setQuery('')}
              className="p-1 rounded-[6px] cursor-pointer"
              style={{ color: 'var(--ink-muted)' }}
              aria-label="清空搜索"
            >
              <X className="w-4 h-4" />
            </button>
          )}
          <span className="kbd-key">Esc</span>
        </div>

        <div className="max-h-[58vh] overflow-y-auto py-2">
          {results.length === 0 ? (
            <div className="py-12 text-center text-[14.5px]" style={{ color: 'var(--ink-secondary)' }}>
              没找到这个写法。试试「指针」、「递归」或 <code className="font-mono">malloc</code>。
            </div>
          ) : (
            results.map((item, idx) => {
              const active = idx === activeIdx;
              if (item.kind === 'concept') {
                return (
                  <button
                    key={`concept-${item.concept.id}`}
                    type="button"
                    onMouseEnter={() => setActiveIdx(idx)}
                    onClick={() => {
                      onSelectConcept(item.concept.id);
                      onClose();
                    }}
                    className="w-full text-left px-4 py-2.5 flex items-center justify-between gap-3 cursor-pointer"
                    style={{ backgroundColor: active ? 'var(--selected-bg)' : 'transparent' }}
                  >
                    <div className="flex items-center gap-3 min-w-0">
                      <Layers className="w-4 h-4 shrink-0" style={{ color: 'var(--selected-fg)' }} />
                      <div className="min-w-0">
                        <div className="text-[14.5px] font-medium truncate" style={{ color: 'var(--ink)' }}>
                          {item.concept.questionTitle || item.concept.title}
                        </div>
                        <div className="text-[12.5px] truncate" style={{ color: 'var(--ink-secondary)' }}>
                          {item.concept.tagline}
                        </div>
                      </div>
                    </div>
                    <span className="text-[12px] shrink-0" style={{ color: 'var(--selected-fg)' }}>
                      概念实验
                    </span>
                  </button>
                );
              }

              if (item.kind === 'set') {
                return (
                  <button
                    key={`set-${item.set.id}`}
                    type="button"
                    onMouseEnter={() => setActiveIdx(idx)}
                    onClick={() => {
                      onSelectSet(item.set.key);
                      onClose();
                    }}
                    className="w-full text-left px-4 py-2.5 flex items-center justify-between gap-3 cursor-pointer"
                    style={{ backgroundColor: active ? 'var(--selected-bg)' : 'transparent' }}
                  >
                    <div className="flex items-center gap-3 min-w-0">
                      <BookOpen className="w-4 h-4 shrink-0" style={{ color: 'var(--ink-secondary)' }} />
                      <span className="text-[14px] font-medium" style={{ color: 'var(--ink)' }}>
                        {item.set.key}
                      </span>
                      <span className="text-[12.5px] truncate" style={{ color: 'var(--ink-secondary)' }}>
                        {item.set.subtitle}
                      </span>
                    </div>
                    <span className="text-[12px] shrink-0 tabular-nums" style={{ color: 'var(--ink-muted)' }}>
                      {item.set.count} 题
                    </span>
                  </button>
                );
              }

              const q = item.question;
              const rec = getEffectiveRecord(records, q);
              return (
                <button
                  key={q.id}
                  type="button"
                  onMouseEnter={() => setActiveIdx(idx)}
                  onClick={() => {
                    onSelectQuestion(q);
                    onClose();
                  }}
                  className="w-full text-left px-4 py-2.5 flex items-center justify-between gap-3 cursor-pointer"
                  style={{ backgroundColor: active ? 'var(--selected-bg)' : 'transparent' }}
                >
                  <div className="flex items-center gap-3 min-w-0">
                    <Code2 className="w-4 h-4 shrink-0" style={{ color: 'var(--ink-secondary)' }} />
                    <div className="min-w-0">
                      <div className="text-[14px] truncate" style={{ color: 'var(--ink)' }}>
                        <span className="font-mono text-[13px] mr-1.5" style={{ color: 'var(--selected-fg)' }}>
                          {q.setKey} {q.label}
                        </span>
                        {q.title || q.stem.replace(/\s+/g, ' ').slice(0, 48)}
                      </div>
                    </div>
                  </div>
                  <span
                    className="text-[12px] shrink-0"
                    style={{
                      color:
                        rec?.status === 'correct'
                          ? 'var(--correct-fg)'
                          : rec?.status === 'wrong'
                          ? 'var(--wrong-fg)'
                          : 'var(--ink-muted)',
                    }}
                  >
                    {q.kind}
                  </span>
                </button>
              );
            })
          )}
        </div>
      </div>
    </div>
  );
};
