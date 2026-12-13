import React, { useMemo, useState } from 'react';
import { Brain, AlertTriangle, Star, StickyNote, ArrowRight, CheckCircle2, Clock } from 'lucide-react';
import type { Question, QuestionRecord } from '../types';
import { retrievability, formatInterval } from '../lib/fsrs';

interface ReviewViewProps {
  questions: Question[];
  records: Record<string, QuestionRecord>;
  onJumpToQuestion: (q: Question, statusFilter?: string) => void;
  onLaunchQueue: (statusFilter: 'due' | 'wrong' | 'starred') => void;
}

export const ReviewView: React.FC<ReviewViewProps> = ({
  questions,
  records,
  onJumpToQuestion,
  onLaunchQueue,
}) => {
  const [subTab, setSubTab] = useState<'due' | 'wrong' | 'starred'>('due');

  const buckets = useMemo(() => {
    const now = Date.now();
    const due: { q: Question; rec: QuestionRecord; ret: number }[] = [];
    const wrong: { q: Question; rec: QuestionRecord }[] = [];
    const starred: { q: Question; rec: QuestionRecord }[] = [];

    for (const q of questions) {
      const rec = records[q.id];
      if (!rec) continue;
      if (rec.fsrs && rec.fsrs.dueAt <= now) {
        due.push({ q, rec, ret: retrievability(rec.fsrs, now) });
      }
      if (rec.status === 'wrong' || rec.wrongCount > 0) {
        if (rec.status === 'wrong') wrong.push({ q, rec });
      }
      if (rec.starred || (rec.note && rec.note.trim())) {
        starred.push({ q, rec });
      }
    }

    due.sort((a, b) => a.ret - b.ret);
    wrong.sort((a, b) => b.rec.wrongCount - a.rec.wrongCount);
    starred.sort((a, b) => b.rec.updatedAt - a.rec.updatedAt);

    return { due, wrong, starred };
  }, [questions, records]);

  const activeList = subTab === 'due' ? buckets.due : subTab === 'wrong' ? buckets.wrong : buckets.starred;

  return (
    <div className="max-w-5xl mx-auto px-4 sm:px-6 py-6 space-y-5">
      <div
        className="rounded-2xl p-6 border flex flex-col sm:flex-row sm:items-center justify-between gap-4"
        style={{ backgroundColor: 'var(--bg-surface)', borderColor: 'var(--border-subtle)', boxShadow: 'var(--shadow-card)' }}
      >
        <div>
          <h1 className="text-xl font-bold flex items-center gap-2">
            <Brain className="w-5 h-5" style={{ color: 'var(--brand)' }} />
            <span>FSRS 智能复习与错题攻克中心</span>
          </h1>
          <p className="text-xs mt-1" style={{ color: 'var(--ink-secondary)' }}>
            基于难度-稳定性-可提取性（DSR）记忆模型，精准在遗忘临界点召回高危考题，把考前时间全部花在刀刃上。
          </p>
        </div>
        {activeList.length > 0 && (
          <button
            onClick={() => onLaunchQueue(subTab)}
            className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl text-sm font-semibold text-white shrink-0 cursor-pointer"
            style={{ backgroundColor: 'var(--brand)' }}
          >
            <span>开始连续攻克 ({activeList.length} 题)</span>
            <ArrowRight className="w-4 h-4" />
          </button>
        )}
      </div>

      {/* Sub-tabs */}
      <div className="flex flex-wrap items-center gap-2">
        {[
          { id: 'due', label: '今日到期复习 (FSRS)', count: buckets.due.length, icon: Clock },
          { id: 'wrong', label: '错题本', count: buckets.wrong.length, icon: AlertTriangle },
          { id: 'starred', label: '收藏与笔记', count: buckets.starred.length, icon: Star },
        ].map((t) => {
          const Icon = t.icon;
          const active = subTab === t.id;
          return (
            <button
              key={t.id}
              onClick={() => setSubTab(t.id as typeof subTab)}
              className="inline-flex items-center gap-2 px-4 py-2 rounded-xl border text-sm font-semibold transition-all cursor-pointer"
              style={{
                backgroundColor: active ? 'var(--brand-soft)' : 'var(--bg-surface)',
                borderColor: active ? 'var(--brand)' : 'var(--border-subtle)',
                color: active ? 'var(--brand-ink)' : 'var(--ink-secondary)',
              }}
            >
              <Icon className="w-4 h-4" />
              <span>{t.label}</span>
              <span
                className="text-xs font-mono px-1.5 py-0.5 rounded-md"
                style={{ backgroundColor: 'var(--bg-canvas)', color: 'var(--ink-primary)' }}
              >
                {t.count}
              </span>
            </button>
          );
        })}
      </div>

      {/* List */}
      {activeList.length === 0 ? (
        <div
          className="rounded-2xl p-14 border text-center space-y-2"
          style={{ backgroundColor: 'var(--bg-surface)', borderColor: 'var(--border-subtle)' }}
        >
          <CheckCircle2 className="w-10 h-10 mx-auto" style={{ color: 'var(--ok)' }} />
          <p className="text-base font-bold">
            {subTab === 'due'
              ? '今日到期复习已清空！'
              : subTab === 'wrong'
              ? '错题本为空，保持这份势头！'
              : '还没有收藏题目或写下笔记'}
          </p>
          <p className="text-xs" style={{ color: 'var(--ink-muted)' }}>
            在「极速刷题」中作答并打分后，高遗忘风险题目会自动进入 FSRS 复习队列。
          </p>
        </div>
      ) : (
        <div className="space-y-2.5">
          {activeList.map((item) => {
            const { q, rec } = item;
            const ret = 'ret' in item ? Math.round((item as { ret: number }).ret * 100) : null;
            return (
              <button
                key={q.id}
                onClick={() => onJumpToQuestion(q, subTab)}
                className="w-full text-left rounded-xl p-4 border flex flex-col sm:flex-row sm:items-center justify-between gap-3 transition-all hover:border-[var(--brand)] cursor-pointer"
                style={{ backgroundColor: 'var(--bg-surface)', borderColor: 'var(--border-subtle)' }}
              >
                <div className="space-y-1 min-w-0">
                  <div className="flex flex-wrap items-center gap-2">
                    <span
                      className="text-[11px] font-mono font-bold px-2 py-0.5 rounded"
                      style={{ backgroundColor: 'var(--brand-soft)', color: 'var(--brand-ink)' }}
                    >
                      {q.setKey} · {q.label}
                    </span>
                    <span className="text-xs font-medium" style={{ color: 'var(--ink-muted)' }}>
                      {q.kind} · {q.topic}
                    </span>
                    {rec.wrongCount > 0 && (
                      <span
                        className="text-[11px] font-mono font-semibold px-1.5 py-0.5 rounded"
                        style={{ backgroundColor: 'var(--err-soft)', color: 'var(--err)' }}
                      >
                        曾错 {rec.wrongCount} 次
                      </span>
                    )}
                    {rec.starred && <Star className="w-3.5 h-3.5 fill-amber-400 text-amber-400" />}
                  </div>
                  <p className="text-sm font-semibold truncate" style={{ color: 'var(--ink-primary)' }}>
                    {q.title}
                  </p>
                  {rec.note && (
                    <p className="text-xs flex items-center gap-1.5 truncate" style={{ color: 'var(--ink-secondary)' }}>
                      <StickyNote className="w-3.5 h-3.5 shrink-0" style={{ color: 'var(--accent)' }} />
                      <span className="truncate">{rec.note}</span>
                    </p>
                  )}
                </div>

                <div className="flex items-center gap-3 shrink-0 text-xs font-mono">
                  {ret !== null && (
                    <span
                      className="px-2 py-1 rounded-md"
                      style={{ backgroundColor: 'var(--warn-soft)', color: 'var(--warn)' }}
                    >
                      记忆留存 {ret}%
                    </span>
                  )}
                  {rec.fsrs && (
                    <span style={{ color: 'var(--ink-muted)' }}>
                      稳定度 {formatInterval(rec.fsrs.stability).replace('后', '')}
                    </span>
                  )}
                  <ArrowRight className="w-4 h-4" style={{ color: 'var(--brand)' }} />
                </div>
              </button>
            );
          })}
        </div>
      )}
    </div>
  );
};
