import React, { useState } from 'react';
import { Play, RotateCcw } from 'lucide-react';

type LayoutId = 'struct_s' | 'struct_a' | 'struct_b' | 'union_u';

interface ByteSlot {
  offset: number;
  field: string; // 'c' | 'i' | 'd' | 'pad'
  label: string;
}

interface LayoutSpec {
  id: LayoutId;
  name: string;
  decl: string;
  totalBytes: number;
  slots: ByteSlot[];
  summary: string;
}

function buildSlots(segments: { field: string; label: string; size: number }[]): ByteSlot[] {
  const out: ByteSlot[] = [];
  let off = 0;
  for (const seg of segments) {
    for (let k = 0; k < seg.size; k++) {
      out.push({ offset: off++, field: seg.field, label: seg.label });
    }
  }
  return out;
}

const LAYOUTS: Record<LayoutId, LayoutSpec> = {
  struct_s: {
    id: 'struct_s',
    name: 'struct S（8 字节）',
    decl: 'struct S { char c; int i; };',
    totalBytes: 8,
    slots: buildSlots([
      { field: 'c', label: 'c', size: 1 },
      { field: 'pad', label: 'pad', size: 3 },
      { field: 'i', label: 'i', size: 4 },
    ]),
    summary: 'int 要求偏移为 4 的整数倍，因此 c (offset 0) 后补 3 字节未初始化填充，i 从 offset 4 起占 4 字节，总计 sizeof(struct S) = 8。',
  },
  struct_a: {
    id: 'struct_a',
    name: 'struct A（24 字节）',
    decl: 'struct A { char c; double d; int i; };',
    totalBytes: 24,
    slots: buildSlots([
      { field: 'c', label: 'c', size: 1 },
      { field: 'pad', label: 'pad', size: 7 },
      { field: 'd', label: 'd', size: 8 },
      { field: 'i', label: 'i', size: 4 },
      { field: 'pad', label: 'pad', size: 4 },
    ]),
    summary: 'double 需按 8 字节对齐，c 后浪费 7 字节；末尾总大小须为最大对齐值 8 的倍数，i 后再补 4 字节尾填充，共 24 字节。',
  },
  struct_b: {
    id: 'struct_b',
    name: 'struct B（重排省 8B → 16 字节）',
    decl: 'struct B { double d; int i; char c; };',
    totalBytes: 16,
    slots: buildSlots([
      { field: 'd', label: 'd', size: 8 },
      { field: 'i', label: 'i', size: 4 },
      { field: 'c', label: 'c', size: 1 },
      { field: 'pad', label: 'pad', size: 3 },
    ]),
    summary: '完全相同的三个成员，按对齐值从大到小重排后只需 3 字节尾填充，sizeof 直接从 24 降到 16！',
  },
  union_u: {
    id: 'union_u',
    name: 'union U（共享 8 字节）',
    decl: 'union U { char c; int i; double d; };',
    totalBytes: 8,
    slots: buildSlots([{ field: 'd', label: 'c/i/d 共享', size: 8 }]),
    summary: 'union 所有成员从同一偏移 0 起重叠存放，sizeof 至少容纳最大成员（double = 8 字节），写入一个成员会覆盖同一片底层字节。',
  },
};

export const StructLayoutBench: React.FC = () => {
  const [layoutId, setLayoutId] = useState<LayoutId>('struct_s');
  const [arrowStep, setArrowStep] = useState<0 | 1 | 2>(0);

  const spec = LAYOUTS[layoutId];

  const slotColor = (field: string) => {
    if (field === 'pad') return { bg: 'var(--surface-subtle)', border: 'var(--rule-strong)', fg: 'var(--ink-muted)' };
    if (field === 'c') return { bg: 'var(--quiz-bg)', border: 'var(--quiz-border)', fg: 'var(--quiz-fg)' };
    if (field === 'i') return { bg: 'var(--selected-bg)', border: 'var(--selected-border)', fg: 'var(--selected-fg)' };
    return { bg: 'var(--correct-bg)', border: 'var(--correct-border)', fg: 'var(--correct-fg)' };
  };

  return (
    <div
      className="rounded-[14px] border p-5 sm:p-6 space-y-6"
      style={{ backgroundColor: 'var(--surface)', borderColor: 'var(--rule)' }}
    >
      {/* Part 1: Alignment & Union byte map */}
      <div>
        <div className="flex flex-wrap items-center justify-between gap-2 pb-4 border-b" style={{ borderColor: 'var(--rule)' }}>
          <div className="flex flex-wrap items-center gap-1.5">
            {(Object.keys(LAYOUTS) as LayoutId[]).map((id) => (
              <button
                key={id}
                type="button"
                onClick={() => setLayoutId(id)}
                className="text-[13px] font-medium px-2.5 py-1.5 rounded-[8px] border cursor-pointer"
                style={{
                  backgroundColor: layoutId === id ? 'var(--selected-bg)' : 'transparent',
                  borderColor: layoutId === id ? 'var(--selected-border)' : 'var(--rule)',
                  color: layoutId === id ? 'var(--selected-fg)' : 'var(--ink-secondary)',
                }}
              >
                {LAYOUTS[id].name}
              </button>
            ))}
          </div>
          <span className="text-[12px] font-mono" style={{ color: 'var(--ink-secondary)' }}>
            示例 ABI：x86-64（char=1, int=4, double=8）
          </span>
        </div>

        <div className="pt-4 space-y-3">
          <div className="flex flex-wrap items-baseline justify-between gap-2">
            <code className="font-mono text-[14.5px] font-medium" style={{ color: 'var(--ink)' }}>
              {spec.decl}
            </code>
            <span className="font-mono text-[13.5px] font-semibold tabular-nums" style={{ color: 'var(--selected-fg)' }}>
              sizeof = {spec.totalBytes} 字节
            </span>
          </div>

          {layoutId === 'union_u' ? (
            <div className="space-y-2.5">
              {[
                { name: 'char c', detail: 'offset 0 · 1 字节', span: 1, field: 'c' },
                { name: 'int i', detail: 'offset 0..3 · 4 字节', span: 4, field: 'i' },
                { name: 'double d', detail: 'offset 0..7 · 8 字节', span: 8, field: 'd' },
              ].map((row) => {
                const st = slotColor(row.field);
                return (
                  <div key={row.name} className="space-y-1">
                    <div className="flex items-center justify-between font-mono text-[12px]">
                      <span className="font-semibold" style={{ color: st.fg }}>{row.name}</span>
                      <span style={{ color: 'var(--ink-secondary)' }}>{row.detail}</span>
                    </div>
                    <div className="grid grid-cols-8 gap-1">
                      {Array.from({ length: 8 }).map((_, idx) => {
                        const occupied = idx < row.span;
                        return (
                          <div
                            key={idx}
                            className={`h-7 rounded-[5px] border flex items-center justify-center font-mono text-[11px] tabular-nums ${occupied ? '' : 'border-dashed opacity-45'}`}
                            style={{
                              backgroundColor: occupied ? st.bg : 'var(--canvas)',
                              borderColor: occupied ? st.border : 'var(--rule)',
                              color: occupied ? st.fg : 'var(--ink-muted)',
                            }}
                          >
                            +{idx}
                          </div>
                        );
                      })}
                    </div>
                  </div>
                );
              })}
            </div>
          ) : (
            <div className="grid grid-cols-8 gap-1.5">
              {spec.slots.map((sl) => {
                const st = slotColor(sl.field);
                return (
                  <div
                    key={sl.offset}
                    className={`rounded-[6px] border px-1 py-2 text-center font-mono ${sl.field === 'pad' ? 'border-dashed' : ''}`}
                    style={{
                      backgroundColor: st.bg,
                      borderColor: st.border,
                      color: st.fg,
                    }}
                    title={sl.field === 'pad' ? `offset ${sl.offset}: 未初始化填充字节 (padding)` : `offset ${sl.offset}: 成员 ${sl.field}`}
                  >
                    <div className="text-[10px] opacity-75 tabular-nums">+{sl.offset}</div>
                    <div className="text-[12px] font-semibold">{sl.label}</div>
                  </div>
                );
              })}
            </div>
          )}

          <p className="text-[13.5px] m-0" style={{ color: 'var(--ink-secondary)' }}>
            {spec.summary}
          </p>
        </div>
      </div>

      {/* Part 2: p->x++ vs (++p)->x */}
      <div className="pt-5 border-t space-y-3" style={{ borderColor: 'var(--rule)' }}>
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="text-[14px] font-medium" style={{ color: 'var(--ink)' }}>
            结构体指针自增对照：<code className="font-mono">p-&gt;x++</code> 与 <code className="font-mono">(++p)-&gt;x</code>
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => setArrowStep((s) => (s < 2 ? ((s + 1) as 0 | 1 | 2) : 0))}
              className="inline-flex items-center gap-1.5 px-3 py-1 rounded-[8px] text-[13px] font-medium cursor-pointer"
              style={{ backgroundColor: 'var(--action-bg)', color: 'var(--action-fg)' }}
            >
              <Play className="w-3.5 h-3.5" />
              <span>{arrowStep === 0 ? '执行 u = p->x++' : arrowStep === 1 ? '再执行 v = (++p)->x' : '重新演示'}</span>
            </button>
            {arrowStep > 0 && (
              <button
                type="button"
                onClick={() => setArrowStep(0)}
                className="inline-flex items-center gap-1 px-2.5 py-1 rounded-[8px] border text-[13px] cursor-pointer"
                style={{ borderColor: 'var(--rule)', color: 'var(--ink-secondary)' }}
              >
                <RotateCcw className="w-3.5 h-3.5" />
                <span>重置</span>
              </button>
            )}
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 font-mono text-[13px]">
          <div
            className="rounded-[10px] border p-3.5 trace-glide"
            style={{
              backgroundColor: arrowStep <= 1 ? 'var(--selected-bg)' : 'var(--canvas)',
              borderColor: arrowStep <= 1 ? 'var(--selected-border)' : 'var(--rule)',
            }}
          >
            <div className="flex justify-between text-[12px]" style={{ color: 'var(--ink-secondary)' }}>
              <span>a[0] {arrowStep <= 1 ? '← p 指向这里' : ''}</span>
              <span>offset 0</span>
            </div>
            <div className="mt-1.5 text-[15px]" style={{ color: 'var(--ink)' }}>
              x = <strong style={{ color: arrowStep >= 1 ? 'var(--quiz-fg)' : 'var(--ink)' }}>{arrowStep >= 1 ? 2 : 1}</strong>, y = 2
            </div>
          </div>

          <div
            className="rounded-[10px] border p-3.5 trace-glide"
            style={{
              backgroundColor: arrowStep === 2 ? 'var(--selected-bg)' : 'var(--canvas)',
              borderColor: arrowStep === 2 ? 'var(--selected-border)' : 'var(--rule)',
            }}
          >
            <div className="flex justify-between text-[12px]" style={{ color: 'var(--ink-secondary)' }}>
              <span>a[1] {arrowStep === 2 ? '← p 移到这里' : ''}</span>
              <span>offset 8</span>
            </div>
            <div className="mt-1.5 text-[15px]" style={{ color: 'var(--ink)' }}>
              x = <strong>5</strong>, y = 6
            </div>
          </div>
        </div>

        <div className="text-[13.5px]" style={{ color: 'var(--ink-secondary)' }}>
          {arrowStep === 0 && '初始：Pt a[2] = {{1, 2}, {5, 6}}, *p = a; 点击上方按钮逐步对照。'}
          {arrowStep === 1 && '执行 u = p->x++ 后：-> 与后缀 ++ 同级自左向右，等价于 (p->x)++。u = 1，a[0].x 变为 2，p 仍在 a[0]。'}
          {arrowStep === 2 && '继续执行 v = (++p)->x 后：括号迫使 p 先前移到 a[1]，再取 a[1].x = 5 赋给 v。终态：u=1, a[0].x=2, v=5。'}
        </div>
      </div>
    </div>
  );
};
