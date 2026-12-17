import React, { useState } from 'react';
import { ChevronLeft, ChevronRight, RotateCcw } from 'lucide-react';

type RecMode = 'fact' | 'dectobin' | 'dectobin0' | 'pta_p';

interface StackFrameView {
  call: string;
  expr: string;
  state: 'waiting' | 'active' | 'resolved';
  ret?: string;
}

interface RecStep {
  phase: '压栈展开' | '命中出口' | '弹栈兑现';
  frames: StackFrameView[];
  output: string;
  note: string;
}

const FACT_STEPS: RecStep[] = [
  {
    phase: '压栈展开',
    frames: [{ call: 'fact(5)', expr: '等待 5 × fact(4)', state: 'active' }],
    output: '',
    note: '进入 fact(5)，需要先把 fact(4) 算完才能做乘法，栈帧暂挂等待。',
  },
  {
    phase: '压栈展开',
    frames: [
      { call: 'fact(5)', expr: '等待 5 × fact(4)', state: 'waiting' },
      { call: 'fact(4)', expr: '等待 4 × fact(3)', state: 'active' },
    ],
    output: '',
    note: '进入 fact(4)，继续向下收缩参数至 fact(3)。',
  },
  {
    phase: '压栈展开',
    frames: [
      { call: 'fact(5)', expr: '等待 5 × fact(4)', state: 'waiting' },
      { call: 'fact(4)', expr: '等待 4 × fact(3)', state: 'waiting' },
      { call: 'fact(3)', expr: '等待 3 × fact(2)', state: 'active' },
    ],
    output: '',
    note: '每一层都有自己独立的自动变量 n，互不覆盖。',
  },
  {
    phase: '压栈展开',
    frames: [
      { call: 'fact(5)', expr: '等待 5 × fact(4)', state: 'waiting' },
      { call: 'fact(4)', expr: '等待 4 × fact(3)', state: 'waiting' },
      { call: 'fact(3)', expr: '等待 3 × fact(2)', state: 'waiting' },
      { call: 'fact(2)', expr: '等待 2 × fact(1)', state: 'active' },
    ],
    output: '',
    note: '距离基准出口只差最后一步。',
  },
  {
    phase: '命中出口',
    frames: [
      { call: 'fact(5)', expr: '等待 5 × fact(4)', state: 'waiting' },
      { call: 'fact(4)', expr: '等待 4 × fact(3)', state: 'waiting' },
      { call: 'fact(3)', expr: '等待 3 × fact(2)', state: 'waiting' },
      { call: 'fact(2)', expr: '等待 2 × fact(1)', state: 'waiting' },
      { call: 'fact(1)', expr: 'n <= 1 → 返回 1', state: 'resolved', ret: '1' },
    ],
    output: '',
    note: '命中基准出口！fact(1) 不再向下调用，立刻返回 1。',
  },
  {
    phase: '弹栈兑现',
    frames: [
      { call: 'fact(5)', expr: '等待 5 × fact(4)', state: 'waiting' },
      { call: 'fact(4)', expr: '等待 4 × fact(3)', state: 'waiting' },
      { call: 'fact(3)', expr: '等待 3 × fact(2)', state: 'waiting' },
      { call: 'fact(2)', expr: '2 × 1 = 2', state: 'resolved', ret: '2' },
    ],
    output: '',
    note: 'fact(2) 拿到等来的返回值 1，兑现 2 × 1 = 2 并返回上一层。',
  },
  {
    phase: '弹栈兑现',
    frames: [
      { call: 'fact(5)', expr: '等待 5 × fact(4)', state: 'waiting' },
      { call: 'fact(4)', expr: '等待 4 × fact(3)', state: 'waiting' },
      { call: 'fact(3)', expr: '3 × 2 = 6', state: 'resolved', ret: '6' },
    ],
    output: '',
    note: 'fact(3) 兑现 3 × 2 = 6。',
  },
  {
    phase: '弹栈兑现',
    frames: [
      { call: 'fact(5)', expr: '等待 5 × fact(4)', state: 'waiting' },
      { call: 'fact(4)', expr: '4 × 6 = 24', state: 'resolved', ret: '24' },
    ],
    output: '',
    note: 'fact(4) 兑现 4 × 6 = 24。',
  },
  {
    phase: '弹栈兑现',
    frames: [{ call: 'fact(5)', expr: '5 × 24 = 120', state: 'resolved', ret: '120' }],
    output: '返回值：120',
    note: '全部兑现完成：返回顺序 1 → 2 → 6 → 24 → 120。',
  },
];

const DECTOBIN_STEPS: RecStep[] = [
  {
    phase: '压栈展开',
    frames: [{ call: 'dectobin(13)', expr: '先递归 dectobin(6)，再打印 13%2=1', state: 'active' }],
    output: '',
    note: '13 >= 2，尚未打印任何字符！先把 13%2 = 1 记在当前栈帧里，先去处理高位 6。',
  },
  {
    phase: '压栈展开',
    frames: [
      { call: 'dectobin(13)', expr: '待打印 1', state: 'waiting' },
      { call: 'dectobin(6)', expr: '先递归 dectobin(3)，再打印 6%2=0', state: 'active' },
    ],
    output: '',
    note: '6 >= 2，暂不打印 0，继续递归 dectobin(3)。',
  },
  {
    phase: '压栈展开',
    frames: [
      { call: 'dectobin(13)', expr: '待打印 1', state: 'waiting' },
      { call: 'dectobin(6)', expr: '待打印 0', state: 'waiting' },
      { call: 'dectobin(3)', expr: '先递归 dectobin(1)，再打印 3%2=1', state: 'active' },
    ],
    output: '',
    note: '3 >= 2，暂不打印 1，继续递归 dectobin(1)。',
  },
  {
    phase: '命中出口',
    frames: [
      { call: 'dectobin(13)', expr: '待打印 1', state: 'waiting' },
      { call: 'dectobin(6)', expr: '待打印 0', state: 'waiting' },
      { call: 'dectobin(3)', expr: '待打印 1', state: 'waiting' },
      { call: 'dectobin(1)', expr: '1 < 2 不再递归 → 打印 1%2 = 1', state: 'resolved', ret: '输出 1' },
    ],
    output: '1',
    note: '最高位 1 最晚入栈，却第一个打印！这就是「先递归后打印」完成逆序的秘密。',
  },
  {
    phase: '弹栈兑现',
    frames: [
      { call: 'dectobin(13)', expr: '待打印 1', state: 'waiting' },
      { call: 'dectobin(6)', expr: '待打印 0', state: 'waiting' },
      { call: 'dectobin(3)', expr: '恢复执行 → 打印 3%2 = 1', state: 'resolved', ret: '输出 1' },
    ],
    output: '11',
    note: '回到 dectobin(3)，执行递归调用后面的 printf，追加输出 1。',
  },
  {
    phase: '弹栈兑现',
    frames: [
      { call: 'dectobin(13)', expr: '待打印 1', state: 'waiting' },
      { call: 'dectobin(6)', expr: '恢复执行 → 打印 6%2 = 0', state: 'resolved', ret: '输出 0' },
    ],
    output: '110',
    note: '回到 dectobin(6)，追加输出 0。',
  },
  {
    phase: '弹栈兑现',
    frames: [{ call: 'dectobin(13)', expr: '恢复执行 → 打印 13%2 = 1', state: 'resolved', ret: '输出 1' }],
    output: '1101',
    note: '回到最外层 dectobin(13)，打印最低位 1。最终输出 1101（十进制 13 的正序二进制）。',
  },
];

const DECTOBIN0_STEPS: RecStep[] = [
  {
    phase: '命中出口',
    frames: [{ call: 'dectobin(0)', expr: '0 < 2 不进入递归 → 直接打印 0%2 = 0', state: 'resolved', ret: '输出 0' }],
    output: '0',
    note: '高频边界坑：写成 if (n >= 2) dectobin(n/2); printf("%d", n%2); 时，n=0 也能正确输出 0 而不会空白！',
  },
];

const PTA_P_STEPS: RecStep[] = [
  {
    phase: '压栈展开',
    frames: [{ call: 'P(3, 2.0)', expr: '先算 p1 = P(2, 2.0)，再算 p2 = P(1, 2.0)', state: 'active' }],
    output: '',
    note: 'PTA 作业11 6-4 原图递推式：((2n-1)*p1 - (n-1)*p2)/n（注意原图不含多余的 *x！用独立语句拆分两次调用以保证确定顺序）。',
  },
  {
    phase: '压栈展开',
    frames: [
      { call: 'P(3, 2.0)', expr: '等待 p1 = P(2, 2.0)', state: 'waiting' },
      { call: 'P(2, 2.0)', expr: '拆成 p1 = P(1, 2.0) 与 p2 = P(0, 2.0)', state: 'active' },
    ],
    output: '',
    note: '展开 P(2, 2.0)，其两个子调用均直接命中基准出口。',
  },
  {
    phase: '命中出口',
    frames: [
      { call: 'P(3, 2.0)', expr: '等待 p1 = P(2, 2.0)', state: 'waiting' },
      { call: 'P(2, 2.0)', expr: '等待 p1=2.0, p2=1.0', state: 'waiting' },
      { call: 'P(1)=2.0 / P(0)=1.0', expr: '命中双出口 n=1 与 n=0', state: 'resolved', ret: '2.0, 1.0' },
    ],
    output: '',
    note: '两个基准出口同时返回：P(1, 2.0) = x = 2.0，P(0, 2.0) = 1.0。',
  },
  {
    phase: '弹栈兑现',
    frames: [
      { call: 'P(3, 2.0)', expr: '等待 p2 = P(1, 2.0)', state: 'waiting' },
      { call: 'P(2, 2.0)', expr: '(3×2.0 - 1×1.0) / 2 = 2.50', state: 'resolved', ret: '2.50' },
    ],
    output: '',
    note: 'P(2, 2.0) 兑现为 2.50，传回 P(3, 2.0) 的 p1；随后 p2 = P(1, 2.0) = 2.0。',
  },
  {
    phase: '弹栈兑现',
    frames: [
      { call: 'P(3, 2.0)', expr: '(5×2.50 - 2×2.0) / 3 = 8.5 / 3 ≈ 2.83', state: 'resolved', ret: '2.83' },
    ],
    output: '返回值：2.83',
    note: '实测一致：P(3, 2.0) = 2.83，P(10, 1.7) = 3.05（与 PTA 作业11 6-4 样例完全吻合）。',
  },
];

const MODES: { id: RecMode; label: string; steps: RecStep[]; code: string }[] = [
  {
    id: 'dectobin',
    label: 'dectobin(13) 逆序打印',
    steps: DECTOBIN_STEPS,
    code: `void dectobin(int n) {\n    if (n >= 2) dectobin(n / 2);\n    printf("%d", n % 2);\n}`,
  },
  {
    id: 'dectobin0',
    label: 'dectobin(0) 边界特判',
    steps: DECTOBIN0_STEPS,
    code: `void dectobin(int n) {\n    if (n >= 2) dectobin(n / 2);\n    printf("%d", n % 2);\n}`,
  },
  {
    id: 'fact',
    label: 'fact(5) 阶乘回代',
    steps: FACT_STEPS,
    code: `int fact(int n) {\n    if (n <= 1) return 1;\n    return n * fact(n - 1);\n}`,
  },
  {
    id: 'pta_p',
    label: 'PTA P(3, 2.0) 双分支',
    steps: PTA_P_STEPS,
    code: `double P(int n, double x) {\n    if (n == 0) return 1.0;\n    if (n == 1) return x;\n    double p1 = P(n - 1, x);\n    double p2 = P(n - 2, x);\n    return ((2*n-1)*p1 - (n-1)*p2) / n;\n}`,
  },
];

export const RecursionBench: React.FC = () => {
  const [modeId, setModeId] = useState<RecMode>('dectobin');
  const [stepIdx, setStepIdx] = useState(0);

  const mode = MODES.find((m) => m.id === modeId)!;
  const cur = mode.steps[Math.min(stepIdx, mode.steps.length - 1)];

  const switchMode = (id: RecMode) => {
    setModeId(id);
    setStepIdx(0);
  };

  return (
    <div
      className="rounded-[14px] border p-5 sm:p-6"
      style={{ backgroundColor: 'var(--surface)', borderColor: 'var(--rule)' }}
    >
      <div className="flex flex-wrap items-center justify-between gap-2 pb-4 border-b" style={{ borderColor: 'var(--rule)' }}>
        <div className="flex flex-wrap items-center gap-1.5">
          {MODES.map((m) => (
            <button
              key={m.id}
              type="button"
              onClick={() => switchMode(m.id)}
              className="text-[13px] font-medium px-2.5 py-1.5 rounded-[8px] border cursor-pointer"
              style={{
                backgroundColor: modeId === m.id ? 'var(--selected-bg)' : 'transparent',
                borderColor: modeId === m.id ? 'var(--selected-border)' : 'var(--rule)',
                color: modeId === m.id ? 'var(--selected-fg)' : 'var(--ink-secondary)',
              }}
            >
              {m.label}
            </button>
          ))}
        </div>
        <span className="text-[12px] font-mono tabular-nums" style={{ color: 'var(--ink-secondary)' }}>
          {cur.phase} · {stepIdx + 1}/{mode.steps.length}
        </span>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 pt-5 items-start">
        <div className="lg:col-span-5 space-y-3">
          <pre
            className="rounded-[10px] border p-4 font-mono text-[13.5px] leading-[1.7] m-0 overflow-x-auto"
            style={{ backgroundColor: 'var(--code-bg)', borderColor: 'var(--code-border)', color: 'var(--ink)' }}
          >
            <code>{mode.code}</code>
          </pre>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => setStepIdx((i) => Math.max(0, i - 1))}
              disabled={stepIdx === 0}
              className="inline-flex items-center gap-1 px-3 py-1.5 rounded-[8px] border text-[13.5px] cursor-pointer disabled:opacity-40"
              style={{ borderColor: 'var(--rule-strong)', color: 'var(--ink)' }}
            >
              <ChevronLeft className="w-4 h-4" />
              <span>上一步</span>
            </button>
            <button
              type="button"
              onClick={() => setStepIdx((i) => Math.min(mode.steps.length - 1, i + 1))}
              disabled={stepIdx >= mode.steps.length - 1}
              className="inline-flex items-center gap-1 px-3.5 py-1.5 rounded-[8px] text-[13.5px] font-medium cursor-pointer disabled:opacity-40"
              style={{ backgroundColor: 'var(--action-bg)', color: 'var(--action-fg)' }}
            >
              <span>{cur.phase === '压栈展开' ? '进入下一层' : '返回上一层'}</span>
              <ChevronRight className="w-4 h-4" />
            </button>
            <button
              type="button"
              onClick={() => setStepIdx(0)}
              className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-[8px] border text-[13.5px] cursor-pointer"
              style={{ borderColor: 'var(--rule)', color: 'var(--ink-secondary)' }}
            >
              <RotateCcw className="w-3.5 h-3.5" />
              <span>重置</span>
            </button>
          </div>
        </div>

        {/* Logical call stack */}
        <div className="lg:col-span-7 space-y-3">
          <div className="flex items-center justify-between text-[13px]" style={{ color: 'var(--ink-secondary)' }}>
            <span>逻辑调用栈（上方最早进入，下方为当前栈顶）</span>
            {cur.output && (
              <span
                className="font-mono px-2.5 py-0.5 rounded-[6px] font-medium"
                style={{ backgroundColor: 'var(--correct-bg)', color: 'var(--correct-fg)' }}
              >
                {cur.output}
              </span>
            )}
          </div>

          <div className="space-y-2">
            {cur.frames.map((fr, idx) => {
              const isResolved = fr.state === 'resolved';
              const isActive = fr.state === 'active';
              return (
                <div
                  key={`${fr.call}-${idx}`}
                  className="rounded-[9px] border px-3.5 py-2.5 flex items-center justify-between gap-3 trace-glide"
                  style={{
                    marginLeft: `${idx * 10}px`,
                    backgroundColor: isResolved
                      ? 'var(--correct-bg)'
                      : isActive
                      ? 'var(--selected-bg)'
                      : 'var(--canvas)',
                    borderColor: isResolved
                      ? 'var(--correct-border)'
                      : isActive
                      ? 'var(--selected-border)'
                      : 'var(--rule)',
                  }}
                >
                  <div className="flex flex-wrap items-baseline gap-2.5">
                    <span
                      className="font-mono text-[14px] font-semibold"
                      style={{
                        color: isResolved
                          ? 'var(--correct-fg)'
                          : isActive
                          ? 'var(--selected-fg)'
                          : 'var(--ink)',
                      }}
                    >
                      {fr.call}
                    </span>
                    <span className="font-mono text-[13px]" style={{ color: 'var(--ink-secondary)' }}>
                      {fr.expr}
                    </span>
                  </div>
                  {fr.ret && (
                    <span
                      className="font-mono text-[12px] font-semibold shrink-0"
                      style={{ color: 'var(--correct-fg)' }}
                    >
                      → {fr.ret}
                    </span>
                  )}
                </div>
              );
            })}
          </div>

          <p className="text-[14px] pt-2 m-0 border-t" style={{ borderColor: 'var(--rule)', color: 'var(--ink)' }}>
            {cur.note}
          </p>
        </div>
      </div>
    </div>
  );
};
