import React, { useState } from 'react';
import { RotateCcw, Play, ArrowRight } from 'lucide-react';

export type PointerOpKey = '*p++' | '(*p)++' | '*++p' | '++*p';

interface PointerOpSpec {
  key: PointerOpKey;
  codeTokens: { text: string; highlight?: boolean }[];
  vValue: number;
  finalPIdx: number; // 0 = a[0] (0x1000), 1 = a[1] (0x1004)
  finalCells: [number, number, number];
  pointerMoved: boolean;
  cellChangedIdx: number | null;
  questionPrompt: string;
  afterSummary: string;
  detailNote: string;
  nextSuggestion?: { key: PointerOpKey; label: string };
}

const INITIAL_CELLS: [number, number, number] = [10, 20, 30];
const CELL_ADDRS = ['0x1000', '0x1004', '0x1008', '0x100C'];

export const POINTER_OPS: Record<PointerOpKey, PointerOpSpec> = {
  '*p++': {
    key: '*p++',
    codeTokens: [
      { text: 'int v = ' },
      { text: '*' },
      { text: 'p++', highlight: true },
      { text: ';' },
    ],
    vValue: 10,
    finalPIdx: 1,
    finalCells: [10, 20, 30],
    pointerMoved: true,
    cellChangedIdx: null,
    questionPrompt: '先想一下：执行后 p 会移动吗？a[0] 会变吗？',
    afterSummary: 'v 拿到的是 10。p 移到了下一格 a[1]（0x1004），数组里的 10 没有变。',
    detailNote: '后缀 ++ 优先级高于前缀 *，因此等价于 *(p++)：产出旧地址所指元素 10，同时令指针 p 前进 1 个 int 步长（+4 字节）。',
    nextSuggestion: { key: '(*p)++', label: '加上一对括号试试 (*p)++' },
  },
  '(*p)++': {
    key: '(*p)++',
    codeTokens: [
      { text: 'int v = ' },
      { text: '(*p)', highlight: true },
      { text: '++;' },
    ],
    vValue: 10,
    finalPIdx: 0,
    finalCells: [11, 20, 30],
    pointerMoved: false,
    cellChangedIdx: 0,
    questionPrompt: '加上括号后：箭头还会动吗？v 拿到的是 10 还是 11？',
    afterSummary: '箭头完全没动，p 仍停在 a[0]（0x1000）；v 拿到旧值 10，但 a[0] 变成了 11。',
    detailNote: '括号把 *p 锁成左值 a[0]，后缀 ++ 作用在数组元素本身而非指针 p：先产出旧值 10，再让 a[0] 加 1。',
    nextSuggestion: { key: '*++p', label: '再把 ++ 挪到前面看 *++p' },
  },
  '*++p': {
    key: '*++p',
    codeTokens: [
      { text: 'int v = ' },
      { text: '*' },
      { text: '++p', highlight: true },
      { text: ';' },
    ],
    vValue: 20,
    finalPIdx: 1,
    finalCells: [10, 20, 30],
    pointerMoved: true,
    cellChangedIdx: null,
    questionPrompt: '++ 挪到了 p 前面：这次 v 拿到 10 还是 20？',
    afterSummary: 'p 先移到 a[1]（0x1004），再解引用取出 20 赋给 v；数组元素全部不变。',
    detailNote: '前缀 * 与前缀 ++ 同级，按自右向左结合等价于 *(++p)：先移动指针，再取新位置的值。',
    nextSuggestion: { key: '++*p', label: '最后看 ++*p 与 (*p)++ 的区别' },
  },
  '++*p': {
    key: '++*p',
    codeTokens: [
      { text: 'int v = ' },
      { text: '++', highlight: true },
      { text: '*p;' },
    ],
    vValue: 11,
    finalPIdx: 0,
    finalCells: [11, 20, 30],
    pointerMoved: false,
    cellChangedIdx: 0,
    questionPrompt: '与 (*p)++ 同样不移动指针，这次 v 拿到多少？',
    afterSummary: '箭头仍停在 a[0]，a[0] 先加 1 变成 11，v 拿到的也是新值 11。',
    detailNote: '前缀 ++ 与 * 同级自右向左结合，等价于 ++(*p)：先解引用定位 a[0]，立刻自增并产出新值 11。',
    nextSuggestion: { key: '*p++', label: '回到 *p++ 重新对照' },
  },
};

const OP_ORDER: PointerOpKey[] = ['*p++', '(*p)++', '*++p', '++*p'];

interface PointerBenchProps {
  compact?: boolean;
  onExploreMore?: () => void;
}

export const PointerBench: React.FC<PointerBenchProps> = ({ compact = false, onExploreMore }) => {
  const [opKey, setOpKey] = useState<PointerOpKey>('*p++');
  const [executed, setExecuted] = useState(false);
  const [showPastEnd, setShowPastEnd] = useState(false);

  const spec = POINTER_OPS[opKey];
  const cells = executed ? spec.finalCells : INITIAL_CELLS;
  const pIdx = executed ? spec.finalPIdx : 0;
  const pAddrValue = CELL_ADDRS[pIdx];

  const selectOp = (k: PointerOpKey) => {
    setOpKey(k);
    setExecuted(false);
  };

  return (
    <div
      className="rounded-[14px] border p-5 sm:p-6"
      style={{
        backgroundColor: 'var(--surface)',
        borderColor: 'var(--rule)',
      }}
    >
      {/* Expression selector row */}
      <div className="flex flex-wrap items-center justify-between gap-3 pb-4 border-b" style={{ borderColor: 'var(--rule)' }}>
        <div className="flex flex-wrap items-center gap-1.5" role="tablist" aria-label="选择指针表达式">
          {OP_ORDER.map((k) => {
            const active = opKey === k;
            return (
              <button
                key={k}
                type="button"
                role="tab"
                aria-selected={active}
                onClick={() => selectOp(k)}
                className="font-mono text-[14px] font-medium px-3 py-1.5 rounded-[8px] border cursor-pointer transition-colors"
                style={{
                  backgroundColor: active ? 'var(--selected-bg)' : 'transparent',
                  borderColor: active ? 'var(--selected-border)' : 'var(--rule)',
                  color: active ? 'var(--selected-fg)' : 'var(--ink-secondary)',
                }}
              >
                {k}
              </button>
            );
          })}
        </div>

        <span className="text-[12px]" style={{ color: 'var(--ink-secondary)' }}>
          模拟 ABI：int = 4B，指针 = 8B
        </span>
      </div>

      {/* Main split: Left C code | Right Memory cells & gliding pointer */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 pt-5 items-center">
        {/* Left: Minimal C snippet */}
        <div className="lg:col-span-5 space-y-4">
          <div
            className="rounded-[10px] border p-4 font-mono text-[15px] leading-[1.8]"
            style={{
              backgroundColor: 'var(--code-bg)',
              borderColor: 'var(--code-border)',
              color: 'var(--ink)',
            }}
          >
            <div style={{ color: 'var(--ink-secondary)' }}>int a[] = &#123;10, 20, 30&#125;;</div>
            <div style={{ color: 'var(--ink-secondary)' }}>int *p = a;</div>
            <div
              className="mt-1.5 -mx-2 px-2 py-1 rounded-[6px] text-[18px] sm:text-[20px] font-medium trace-glide"
              style={{
                backgroundColor: executed ? 'var(--selected-bg)' : 'var(--surface)',
                color: 'var(--ink)',
              }}
            >
              {spec.codeTokens.map((tk, i) => (
                <span
                  key={i}
                  className={tk.highlight ? 'px-1 rounded-[4px]' : ''}
                  style={
                    tk.highlight
                      ? {
                          backgroundColor: 'var(--diff-bg)',
                          color: 'var(--selected-fg)',
                        }
                      : undefined
                  }
                >
                  {tk.text}
                </span>
              ))}
            </div>
          </div>

          {/* Action buttons */}
          <div className="flex flex-wrap items-center gap-2.5">
            <button
              type="button"
              onClick={() => setExecuted(true)}
              disabled={executed}
              className="inline-flex items-center gap-2 px-4 py-2 rounded-[8px] text-[14px] font-medium cursor-pointer transition-colors disabled:opacity-50 disabled:cursor-default"
              style={{
                backgroundColor: 'var(--action-bg)',
                color: 'var(--action-fg)',
              }}
            >
              <Play className="w-3.5 h-3.5" />
              <span>{executed ? '已执行' : '执行这一行'}</span>
            </button>

            <button
              type="button"
              onClick={() => setExecuted(false)}
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-[8px] text-[14px] border cursor-pointer transition-colors"
              style={{
                backgroundColor: 'transparent',
                borderColor: 'var(--rule-strong)',
                color: 'var(--ink-secondary)',
              }}
            >
              <RotateCcw className="w-3.5 h-3.5" />
              <span>重置</span>
            </button>

            {!compact && (
              <button
                type="button"
                onClick={() => setShowPastEnd((v) => !v)}
                className="text-[13px] px-2.5 py-1.5 rounded-[8px] border cursor-pointer transition-colors"
                style={{
                  backgroundColor: showPastEnd ? 'var(--quiz-bg)' : 'transparent',
                  borderColor: showPastEnd ? 'var(--quiz-border)' : 'var(--rule)',
                  color: showPastEnd ? 'var(--quiz-fg)' : 'var(--ink-secondary)',
                }}
              >
                {showPastEnd ? '隐藏尾后边界' : '看尾后指针 a+3'}
              </button>
            )}
          </div>
        </div>

        {/* Right: Linear memory strip + gliding SVG pointer arrow */}
        <div className="lg:col-span-7">
          <div className="flex items-center justify-between mb-2">
            <span className="text-[13px] font-medium" style={{ color: 'var(--ink-secondary)' }}>
              数组内存（连续 4 字节步长）
            </span>
            <span className="font-mono text-[13px] tabular-nums" style={{ color: 'var(--ink-secondary)' }}>
              v ={' '}
              <strong
                className="px-2 py-0.5 rounded-[5px]"
                style={{
                  backgroundColor: executed ? 'var(--selected-bg)' : 'var(--surface-subtle)',
                  color: executed ? 'var(--selected-fg)' : 'var(--ink-secondary)',
                }}
              >
                {executed ? spec.vValue : '尚未赋值'}
              </strong>
            </span>
          </div>

          {/* Cells row */}
          <div className={`grid gap-2 ${showPastEnd ? 'grid-cols-4' : 'grid-cols-3'}`}>
            {cells.map((val, idx) => {
              const isPointed = pIdx === idx;
              const isMutated = executed && spec.cellChangedIdx === idx;
              return (
                <div
                  key={idx}
                  className="rounded-[10px] border p-3 text-center trace-glide"
                  style={{
                    backgroundColor: isMutated
                      ? 'var(--quiz-bg)'
                      : isPointed
                      ? 'var(--selected-bg)'
                      : 'var(--canvas)',
                    borderColor: isMutated
                      ? 'var(--quiz-border)'
                      : isPointed
                      ? 'var(--selected-border)'
                      : 'var(--rule)',
                  }}
                >
                  <div className="font-mono text-[12px]" style={{ color: 'var(--ink-secondary)' }}>
                    a[{idx}]
                  </div>
                  <div
                    className="font-mono text-[26px] font-semibold tabular-nums my-1 trace-glide"
                    style={{
                      color: isMutated ? 'var(--quiz-fg)' : isPointed ? 'var(--selected-fg)' : 'var(--ink)',
                    }}
                  >
                    {val}
                  </div>
                  <div className="font-mono text-[11px] tabular-nums" style={{ color: 'var(--ink-muted)' }}>
                    {CELL_ADDRS[idx]}
                  </div>
                </div>
              );
            })}

            {showPastEnd && (
              <div
                className="rounded-[10px] border border-dashed p-3 text-center"
                style={{
                  backgroundColor: 'var(--surface-subtle)',
                  borderColor: 'var(--control-outline)',
                }}
              >
                <div className="font-mono text-[12px]" style={{ color: 'var(--ink-secondary)' }}>
                  a + 3
                </div>
                <div className="text-[13px] font-medium my-2.5" style={{ color: 'var(--wrong-fg)' }}>
                  尾后·禁解引用
                </div>
                <div className="font-mono text-[11px] tabular-nums" style={{ color: 'var(--ink-muted)' }}>
                  {CELL_ADDRS[3]}
                </div>
              </div>
            )}
          </div>

          {/* Gliding Pointer Track */}
          <div className="relative mt-2 h-[54px]">
            <div
              className="absolute top-0 flex flex-col items-center trace-glide"
              style={{
                width: showPastEnd ? '25%' : '33.333%',
                left: showPastEnd ? `${pIdx * 25}%` : `${pIdx * 33.333}%`,
              }}
            >
              <svg width="24" height="22" viewBox="0 0 24 22" fill="none" aria-hidden="true">
                <path
                  d="M12 20V4M12 4L6 10M12 4L18 10"
                  stroke="var(--selected-fg)"
                  strokeWidth="2.2"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                />
              </svg>
              <div
                className="font-mono text-[12px] px-2.5 py-0.5 rounded-[6px] border whitespace-nowrap tabular-nums"
                style={{
                  backgroundColor: 'var(--surface)',
                  borderColor: 'var(--selected-border)',
                  color: 'var(--selected-fg)',
                }}
              >
                p = {pAddrValue}
              </div>
            </div>
          </div>

          {/* Studio-only p / &p / *p triad */}
          {!compact && (
            <div
              className="mt-2 pt-3 border-t grid grid-cols-3 gap-2 text-[12px] font-mono tabular-nums"
              style={{ borderColor: 'var(--rule)', color: 'var(--ink-secondary)' }}
            >
              <div>
                <span style={{ color: 'var(--ink)' }}>&amp;p</span> = 0x2000（p自身地址）
              </div>
              <div>
                <span style={{ color: 'var(--selected-fg)' }}>p</span> = {pAddrValue}（存的地址）
              </div>
              <div>
                <span style={{ color: 'var(--ink)' }}>*p</span> = {cells[pIdx]}（指向的值）
              </div>
            </div>
          )}
        </div>
      </div>

      {/* Bottom explanation strip — calm, direct, in-place */}
      <div
        className="mt-4 pt-4 border-t flex flex-col sm:flex-row sm:items-center justify-between gap-3"
        style={{ borderColor: 'var(--rule)' }}
      >
        <div className="text-[14.5px] leading-[1.65]" style={{ color: executed ? 'var(--ink)' : 'var(--ink-secondary)' }}>
          {executed ? (
            <>
              <span className="font-medium">{spec.afterSummary}</span>
              {!compact && (
                <span className="block text-[13.5px] mt-1" style={{ color: 'var(--ink-secondary)' }}>
                  {spec.detailNote}
                </span>
              )}
            </>
          ) : (
            <span>{spec.questionPrompt}</span>
          )}
        </div>

        <div className="flex items-center gap-3 shrink-0">
          {executed && spec.nextSuggestion && (
            <button
              type="button"
              onClick={() => selectOp(spec.nextSuggestion!.key)}
              className="inline-flex items-center gap-1.5 text-[13.5px] font-medium cursor-pointer hover:underline"
              style={{ color: 'var(--selected-fg)' }}
            >
              <span>{spec.nextSuggestion.label}</span>
              <ArrowRight className="w-3.5 h-3.5" />
            </button>
          )}
          {compact && onExploreMore && (
            <button
              type="button"
              onClick={onExploreMore}
              className="text-[13.5px] cursor-pointer hover:underline"
              style={{ color: 'var(--ink-secondary)' }}
            >
              进入完整对照 →
            </button>
          )}
        </div>
      </div>

      {!compact && showPastEnd && (
        <div
          className="mt-3 rounded-[8px] border px-3.5 py-2.5 text-[13px]"
          style={{
            backgroundColor: 'var(--surface-subtle)',
            borderColor: 'var(--rule)',
            color: 'var(--ink-secondary)',
          }}
        >
          C99 允许形成指向数组末尾之后一格的指针 <code className="font-mono">a + 3</code>（常用于循环终止条件 <code className="font-mono">p &lt; a + 3</code>），但绝不可解引用 <code className="font-mono">*(a+3)</code>；构造更远的 <code className="font-mono">a + 4</code> 本身即属未定义行为。
        </div>
      )}
    </div>
  );
};
