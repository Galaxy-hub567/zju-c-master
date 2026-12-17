import React, { useState } from 'react';
import { RotateCcw, ChevronRight, ChevronLeft } from 'lucide-react';

type ExprMode = 'cell' | 'm_plus_1' | 'm0_plus_1' | 'amp_m_plus_1' | 'deref_1_2';

const MATRIX = [
  [1, 2, 3],
  [4, 5, 6],
];
const ADDRS = ['0x1000', '0x1004', '0x1008', '0x100C', '0x1010', '0x1014'];

// Clockwise spiral on 3x3: 1 2 3 6 9 8 7 4 5 (stops immediately after step 9!)
const SPIRAL_GRID = [
  [1, 2, 3],
  [4, 5, 6],
  [7, 8, 9],
];
const SPIRAL_TRACE: { r: number; c: number; val: number; dir: string; note: string }[] = [
  { r: 0, c: 0, val: 1, dir: '→ 右', note: '起点 (0,0)，标记 vis[0][0]=1，向右试探' },
  { r: 0, c: 1, val: 2, dir: '→ 右', note: '右移至 (0,1)' },
  { r: 0, c: 2, val: 3, dir: '↓ 下', note: '右侧列越界 (nc=3)，顺时针切换为向下' },
  { r: 1, c: 2, val: 6, dir: '↓ 下', note: '下移至 (1,2)' },
  { r: 2, c: 2, val: 9, dir: '← 左', note: '下方行越界 (nr=3)，顺时针切换为向左' },
  { r: 2, c: 1, val: 8, dir: '← 左', note: '左移至 (2,1)' },
  { r: 2, c: 0, val: 7, dir: '↑ 上', note: '左侧列越界 (nc=-1)，顺时针切换为向上' },
  { r: 1, c: 0, val: 4, dir: '→ 右', note: '上方 (0,0) 已访问 (vis[0][0]==1)，内圈靠已访问标记右转！' },
  { r: 1, c: 1, val: 5, dir: '完成', note: '输出最后一个元素 5，共 9 步立即结束，不再继续移动。' },
];

export const Array2DBench: React.FC = () => {
  const [subMode, setSubMode] = useState<'memory' | 'spiral'>('memory');
  const [selRow, setSelRow] = useState(1);
  const [selCol, setSelCol] = useState(2);
  const [exprMode, setExprMode] = useState<ExprMode>('cell');
  const [spiralStep, setSpiralStep] = useState(0); // 0..8

  const linearIdx = selRow * 3 + selCol;

  const isLinearHighlighted = (idx: number) => {
    if (exprMode === 'cell') return idx === linearIdx;
    if (exprMode === 'm_plus_1') return idx >= 3 && idx <= 5;
    if (exprMode === 'm0_plus_1') return idx === 1;
    if (exprMode === 'deref_1_2') return idx === 5;
    return false;
  };

  const exprExplanation: Record<ExprMode, { expr: string; type: string; addr: string; text: string }> = {
    cell: {
      expr: `m[${selRow}][${selCol}]`,
      type: 'int',
      addr: ADDRS[linearIdx],
      text: `行优先展开偏移 = ${selRow} × 3 + ${selCol} = ${linearIdx} 个 int（+${linearIdx * 4} 字节），这就是为何列宽 3 绝对不可省略。`,
    },
    m_plus_1: {
      expr: 'm + 1',
      type: 'int (*)[3]',
      addr: '0x100C',
      text: 'm 退化为指向第 0 行的行指针，m + 1 跨过整整一行（3 × 4 = 12 字节），直接抵达 m[1] 首地址 0x100C。',
    },
    m0_plus_1: {
      expr: 'm[0] + 1',
      type: 'int *',
      addr: '0x1004',
      text: 'm[0] 退化为指向 m[0][0] 的 int* 元素指针，+ 1 只跨过 1 个 int（4 字节），指向 m[0][1]。',
    },
    amp_m_plus_1: {
      expr: '&m + 1',
      type: 'int (*)[2][3]',
      addr: '0x1018',
      text: '&m 指向整个 2×3 二维数组（24 字节），&m + 1 直接跳到整个数组末尾之后的尾后地址 0x1018（不可解引用）。',
    },
    deref_1_2: {
      expr: '*(*(p + 1) + 2)',
      type: 'int（值 = 6）',
      addr: '0x1014',
      text: 'p+1 跳一行到 0x100C → *(p+1) 转为行首 int* → +2 跳 2 个 int 到 0x1014 → 解引用得 6，等价于 m[1][2]。',
    },
  };

  const curExpr = exprExplanation[exprMode];
  const visitedSet = new Set(SPIRAL_TRACE.slice(0, spiralStep + 1).map((s) => `${s.r},${s.c}`));
  const curSpiral = SPIRAL_TRACE[spiralStep];

  return (
    <div
      className="rounded-[14px] border p-5 sm:p-6"
      style={{ backgroundColor: 'var(--surface)', borderColor: 'var(--rule)' }}
    >
      <div className="flex flex-wrap items-center justify-between gap-3 pb-4 border-b" style={{ borderColor: 'var(--rule)' }}>
        <div className="flex items-center gap-1.5">
          <button
            type="button"
            onClick={() => setSubMode('memory')}
            className="text-[13.5px] font-medium px-3 py-1.5 rounded-[8px] border cursor-pointer"
            style={{
              backgroundColor: subMode === 'memory' ? 'var(--selected-bg)' : 'transparent',
              borderColor: subMode === 'memory' ? 'var(--selected-border)' : 'var(--rule)',
              color: subMode === 'memory' ? 'var(--selected-fg)' : 'var(--ink-secondary)',
            }}
          >
            行优先内存与行指针
          </button>
          <button
            type="button"
            onClick={() => setSubMode('spiral')}
            className="text-[13.5px] font-medium px-3 py-1.5 rounded-[8px] border cursor-pointer"
            style={{
              backgroundColor: subMode === 'spiral' ? 'var(--selected-bg)' : 'transparent',
              borderColor: subMode === 'spiral' ? 'var(--selected-border)' : 'var(--rule)',
              color: subMode === 'spiral' ? 'var(--selected-fg)' : 'var(--ink-secondary)',
            }}
          >
            顺时针螺旋矩阵步进（12/15 课堂真题）
          </button>
        </div>

        <span className="text-[12px] font-mono" style={{ color: 'var(--ink-secondary)' }}>
          {subMode === 'memory' ? 'sizeof(m)=24 · sizeof(m[0])=12 · sizeof(p)=8 [LP64]' : '3×3 顺时针输出'}
        </span>
      </div>

      {subMode === 'memory' ? (
        <div className="pt-5 space-y-5">
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
            {/* 2D logical table */}
            <div className="lg:col-span-5 space-y-3">
              <div className="text-[13px] font-medium" style={{ color: 'var(--ink-secondary)' }}>
                逻辑二维视图 <code className="font-mono">int m[2][3]</code>（点击任意格子）
              </div>
              <div className="grid grid-cols-3 gap-2">
                {MATRIX.map((row, r) =>
                  row.map((val, c) => {
                    const idx = r * 3 + c;
                    const active = isLinearHighlighted(idx);
                    return (
                      <button
                        key={`${r}-${c}`}
                        type="button"
                        onClick={() => {
                          setSelRow(r);
                          setSelCol(c);
                          setExprMode('cell');
                        }}
                        className="rounded-[8px] border p-2.5 text-center cursor-pointer trace-glide"
                        style={{
                          backgroundColor: active ? 'var(--selected-bg)' : 'var(--canvas)',
                          borderColor: active ? 'var(--selected-border)' : 'var(--rule)',
                          color: active ? 'var(--selected-fg)' : 'var(--ink)',
                        }}
                      >
                        <div className="font-mono text-[11px]" style={{ color: 'var(--ink-secondary)' }}>
                          m[{r}][{c}]
                        </div>
                        <div className="font-mono text-[20px] font-semibold tabular-nums">{val}</div>
                      </button>
                    );
                  })
                )}
              </div>

              {/* Pointer expression switcher */}
              <div className="flex flex-wrap gap-1.5 pt-1">
                {(
                  [
                    ['m_plus_1', 'm + 1'],
                    ['m0_plus_1', 'm[0] + 1'],
                    ['amp_m_plus_1', '&m + 1'],
                    ['deref_1_2', '*(*(p+1)+2)'],
                  ] as [ExprMode, string][]
                ).map(([k, label]) => (
                  <button
                    key={k}
                    type="button"
                    onClick={() => setExprMode(k)}
                    className="font-mono text-[12.5px] px-2.5 py-1 rounded-[6px] border cursor-pointer"
                    style={{
                      backgroundColor: exprMode === k ? 'var(--selected-bg)' : 'transparent',
                      borderColor: exprMode === k ? 'var(--selected-border)' : 'var(--rule)',
                      color: exprMode === k ? 'var(--selected-fg)' : 'var(--ink-secondary)',
                    }}
                  >
                    {label}
                  </button>
                ))}
              </div>
            </div>

            {/* Contiguous 1D linear memory */}
            <div className="lg:col-span-7 space-y-3">
              <div className="text-[13px] font-medium" style={{ color: 'var(--ink-secondary)' }}>
                物理一维连续内存（行优先排布）
              </div>
              <div className="grid grid-cols-3 sm:grid-cols-6 gap-1.5">
                {[0, 1, 2, 3, 4, 5].map((idx) => {
                  const r = Math.floor(idx / 3);
                  const c = idx % 3;
                  const active = isLinearHighlighted(idx);
                  return (
                    <button
                      key={idx}
                      type="button"
                      onClick={() => {
                        setSelRow(r);
                        setSelCol(c);
                        setExprMode('cell');
                      }}
                      className="rounded-[8px] border p-2 text-center cursor-pointer trace-glide"
                      style={{
                        backgroundColor: active ? 'var(--selected-bg)' : 'var(--canvas)',
                        borderColor: active ? 'var(--selected-border)' : 'var(--rule)',
                      }}
                    >
                      <div className="font-mono text-[10px]" style={{ color: 'var(--ink-muted)' }}>
                        [{r}][{c}]
                      </div>
                      <div
                        className="font-mono text-[18px] font-semibold tabular-nums my-0.5"
                        style={{ color: active ? 'var(--selected-fg)' : 'var(--ink)' }}
                      >
                        {MATRIX[r][c]}
                      </div>
                      <div className="font-mono text-[10px] tabular-nums" style={{ color: 'var(--ink-muted)' }}>
                        {ADDRS[idx]}
                      </div>
                    </button>
                  );
                })}
              </div>

              <div
                className="rounded-[10px] border p-3.5 space-y-1.5"
                style={{ backgroundColor: 'var(--code-surface)', borderColor: 'var(--rule)' }}
              >
                <div className="flex flex-wrap items-center gap-3 font-mono text-[13.5px]">
                  <span className="font-semibold" style={{ color: 'var(--selected-fg)' }}>
                    {curExpr.expr}
                  </span>
                  <span style={{ color: 'var(--ink-secondary)' }}>类型：{curExpr.type}</span>
                  <span className="tabular-nums" style={{ color: 'var(--ink-secondary)' }}>
                    地址：{curExpr.addr}
                  </span>
                </div>
                <p className="text-[13.5px] m-0" style={{ color: 'var(--ink)' }}>
                  {curExpr.text}
                </p>
              </div>

              <p className="text-[12.5px] m-0" style={{ color: 'var(--wrong-fg)' }}>
                C99 红线：即使物理连续，访问 <code className="font-mono">m[0][3]</code> 或跨子数组做 <code className="font-mono">&amp;m[1][2] - &amp;m[0][1]</code> 均属于未定义行为；同行内 <code className="font-mono">&amp;m[0][2] - &amp;m[0][0] == 2</code> 与行指针差 <code className="font-mono">&amp;m[1] - &amp;m[0] == 1</code> 才合法。
              </p>
            </div>
          </div>
        </div>
      ) : (
        <div className="pt-5 grid grid-cols-1 md:grid-cols-12 gap-6 items-center">
          <div className="md:col-span-5">
            <div className="grid grid-cols-3 gap-2 max-w-[240px]">
              {SPIRAL_GRID.map((row, r) =>
                row.map((val, c) => {
                  const isCurrent = curSpiral.r === r && curSpiral.c === c;
                  const isVis = visitedSet.has(`${r},${c}`);
                  return (
                    <div
                      key={`${r}-${c}`}
                      className="rounded-[10px] border h-[68px] flex flex-col items-center justify-center trace-glide"
                      style={{
                        backgroundColor: isCurrent
                          ? 'var(--selected-bg)'
                          : isVis
                          ? 'var(--correct-bg)'
                          : 'var(--canvas)',
                        borderColor: isCurrent
                          ? 'var(--selected-border)'
                          : isVis
                          ? 'var(--correct-border)'
                          : 'var(--rule)',
                      }}
                    >
                      <span
                        className="font-mono text-[20px] font-semibold tabular-nums"
                        style={{
                          color: isCurrent
                            ? 'var(--selected-fg)'
                            : isVis
                            ? 'var(--correct-fg)'
                            : 'var(--ink-secondary)',
                        }}
                      >
                        {val}
                      </span>
                      <span className="font-mono text-[10px]" style={{ color: 'var(--ink-muted)' }}>
                        vis={isVis ? 1 : 0}
                      </span>
                    </div>
                  );
                })
              )}
            </div>
          </div>

          <div className="md:col-span-7 space-y-4">
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={() => setSpiralStep((s) => Math.max(0, s - 1))}
                disabled={spiralStep === 0}
                className="inline-flex items-center gap-1 px-3 py-1.5 rounded-[8px] border text-[13.5px] cursor-pointer disabled:opacity-40"
                style={{ borderColor: 'var(--rule-strong)', color: 'var(--ink)' }}
              >
                <ChevronLeft className="w-4 h-4" />
                <span>上一步</span>
              </button>
              <button
                type="button"
                onClick={() => setSpiralStep((s) => Math.min(SPIRAL_TRACE.length - 1, s + 1))}
                disabled={spiralStep === SPIRAL_TRACE.length - 1}
                className="inline-flex items-center gap-1 px-3.5 py-1.5 rounded-[8px] text-[13.5px] font-medium cursor-pointer disabled:opacity-40"
                style={{ backgroundColor: 'var(--action-bg)', color: 'var(--action-fg)' }}
              >
                <span>走一步</span>
                <ChevronRight className="w-4 h-4" />
              </button>
              <button
                type="button"
                onClick={() => setSpiralStep(0)}
                className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-[8px] border text-[13.5px] cursor-pointer"
                style={{ borderColor: 'var(--rule)', color: 'var(--ink-secondary)' }}
              >
                <RotateCcw className="w-3.5 h-3.5" />
                <span>重置</span>
              </button>
              <span className="font-mono text-[12.5px] tabular-nums ml-auto" style={{ color: 'var(--ink-secondary)' }}>
                第 {spiralStep + 1} / {SPIRAL_TRACE.length} 步 · 方向 {curSpiral.dir}
              </span>
            </div>

            <div className="text-[14.5px]" style={{ color: 'var(--ink)' }}>
              {curSpiral.note}
            </div>

            <div
              className="rounded-[8px] border px-3.5 py-2.5 font-mono text-[14px]"
              style={{ backgroundColor: 'var(--code-bg)', borderColor: 'var(--code-border)' }}
            >
              <span style={{ color: 'var(--ink-secondary)' }}>当前输出：</span>
              <span className="font-semibold" style={{ color: 'var(--selected-fg)' }}>
                {SPIRAL_TRACE.slice(0, spiralStep + 1)
                  .map((x) => x.val)
                  .join(' ')}
              </span>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
