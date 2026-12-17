import React, { useState } from 'react';
import { ChevronLeft, ChevronRight, RotateCcw } from 'lucide-react';

type ScenarioId = 'insert_ok' | 'insert_bug' | 'delete_ok';

interface ListNodeState {
  id: string;
  addr: string;
  val: number;
  nextAddr: string;
  status: 'normal' | 'new' | 'target' | 'leaked' | 'freed' | 'loop';
}

interface ListStep {
  line: string;
  nodes: ListNodeState[];
  listView: string;
  note: string;
  isDanger?: boolean;
}

const SCENARIOS: Record<ScenarioId, { title: string; steps: ListStep[] }> = {
  insert_ok: {
    title: '正确后插（先连后断）',
    steps: [
      {
        line: '// 初始：h(0x1000) -> 0x3800，待插节点 s(0x2400)',
        nodes: [
          { id: 'h', addr: '0x1000', val: 10, nextAddr: '0x3800', status: 'normal' },
          { id: 's', addr: '0x2400', val: 20, nextAddr: 'NULL', status: 'new' },
          { id: 'n2', addr: '0x3800', val: 30, nextAddr: 'NULL', status: 'normal' },
        ],
        listView: 'head → 10 → 30 → NULL',
        note: '链表节点在内存中地址不连续（0x1000, 0x2400, 0x3800），只能靠 next 域保存后继地址。',
      },
      {
        line: 's->next = h->next;  // 0x2400 的 next 接上 0x3800',
        nodes: [
          { id: 'h', addr: '0x1000', val: 10, nextAddr: '0x3800', status: 'normal' },
          { id: 's', addr: '0x2400', val: 20, nextAddr: '0x3800', status: 'target' },
          { id: 'n2', addr: '0x3800', val: 30, nextAddr: 'NULL', status: 'normal' },
        ],
        listView: 'h(10) 与 s(20) 此刻都指向 30，后半链安全无丢失',
        note: '第一步先让 s 记住原后继 0x3800。此时即便下一步改写 h->next，节点 30 也绝不会丢。',
      },
      {
        line: 'h->next = s;        // 0x1000 的 next 改指 0x2400',
        nodes: [
          { id: 'h', addr: '0x1000', val: 10, nextAddr: '0x2400', status: 'target' },
          { id: 's', addr: '0x2400', val: 20, nextAddr: '0x3800', status: 'target' },
          { id: 'n2', addr: '0x3800', val: 30, nextAddr: 'NULL', status: 'normal' },
        ],
        listView: 'head → 10 → 20 → 30 → NULL',
        note: '改线完成！三条指针均有效且无内存泄漏。',
      },
    ],
  },
  insert_bug: {
    title: '反序插入（自环 + 断链事故）',
    steps: [
      {
        line: '// 初始状态相同：h(0x1000)->0x3800，s(0x2400)',
        nodes: [
          { id: 'h', addr: '0x1000', val: 10, nextAddr: '0x3800', status: 'normal' },
          { id: 's', addr: '0x2400', val: 20, nextAddr: 'NULL', status: 'new' },
          { id: 'n2', addr: '0x3800', val: 30, nextAddr: 'NULL', status: 'normal' },
        ],
        listView: 'head → 10 → 30 → NULL',
        note: '看看把两句赋值写反会发生什么灾难。',
      },
      {
        line: 'h->next = s;        // 错把 h->next 覆盖了！',
        nodes: [
          { id: 'h', addr: '0x1000', val: 10, nextAddr: '0x2400', status: 'target' },
          { id: 's', addr: '0x2400', val: 20, nextAddr: 'NULL', status: 'new' },
          { id: 'n2', addr: '0x3800', val: 30, nextAddr: 'NULL', status: 'leaked' },
        ],
        listView: '0x3800 (30) 已失去所有指针引用 → 断链泄漏！',
        note: '刚一改写 h->next，原后继 0x3800 就再也找不回来了！',
        isDanger: true,
      },
      {
        line: 's->next = h->next;  // 此时 h->next 就是 s 自己！',
        nodes: [
          { id: 'h', addr: '0x1000', val: 10, nextAddr: '0x2400', status: 'normal' },
          { id: 's', addr: '0x2400', val: 20, nextAddr: '0x2400 (自环!)', status: 'loop' },
          { id: 'n2', addr: '0x3800', val: 30, nextAddr: 'NULL', status: 'leaked' },
        ],
        listView: 'head → 10 → 20 → 20 → 20 → ∞（死循环）',
        note: 's->next 指向了 0x2400 自己，后续 while(p != NULL) p = p->next 立即陷入无限死循环！',
        isDanger: true,
      },
    ],
  },
  delete_ok: {
    title: '安全删除后继节点',
    steps: [
      {
        line: '// 初始：10(0x1000) -> 20(0x2400) -> 30(0x3800)',
        nodes: [
          { id: 'h', addr: '0x1000', val: 10, nextAddr: '0x2400', status: 'normal' },
          { id: 'q', addr: '0x2400', val: 20, nextAddr: '0x3800', status: 'normal' },
          { id: 'n2', addr: '0x3800', val: 30, nextAddr: 'NULL', status: 'normal' },
        ],
        listView: 'head → 10 → 20 → 30 → NULL',
        note: '前提：必须先确认 h != NULL && h->next != NULL 才可删除后继。',
      },
      {
        line: 'Node *q = h->next; h->next = q->next;',
        nodes: [
          { id: 'h', addr: '0x1000', val: 10, nextAddr: '0x3800', status: 'target' },
          { id: 'q', addr: '0x2400', val: 20, nextAddr: '0x3800', status: 'new' },
          { id: 'n2', addr: '0x3800', val: 30, nextAddr: 'NULL', status: 'normal' },
        ],
        listView: 'head → 10 → 30 → NULL（q 暂留 0x2400 待释放）',
        note: '用临时指针 q 握住 0x2400，让 h->next 越过 q 直接连向 0x3800。',
      },
      {
        line: 'free(q); q = NULL;',
        nodes: [
          { id: 'h', addr: '0x1000', val: 10, nextAddr: '0x3800', status: 'normal' },
          { id: 'q', addr: '0x2400', val: 20, nextAddr: '已释放', status: 'freed' },
          { id: 'n2', addr: '0x3800', val: 30, nextAddr: 'NULL', status: 'normal' },
        ],
        listView: 'head → 10 → 30 → NULL',
        note: 'free(q) 后 0x2400 生命周期立即结束，严禁再通过 q 或任何别名读取其字段；置 q = NULL 防止悬空指针。',
      },
    ],
  },
};

export const LinkedListBench: React.FC = () => {
  const [scenario, setScenario] = useState<ScenarioId>('insert_ok');
  const [stepIdx, setStepIdx] = useState(0);

  const sc = SCENARIOS[scenario];
  const cur = sc.steps[stepIdx];

  const switchScenario = (id: ScenarioId) => {
    setScenario(id);
    setStepIdx(0);
  };

  return (
    <div
      className="rounded-[14px] border p-5 sm:p-6 space-y-5"
      style={{ backgroundColor: 'var(--surface)', borderColor: 'var(--rule)' }}
    >
      <div className="flex flex-wrap items-center justify-between gap-2 pb-4 border-b" style={{ borderColor: 'var(--rule)' }}>
        <div className="flex flex-wrap items-center gap-1.5">
          {(Object.keys(SCENARIOS) as ScenarioId[]).map((id) => (
            <button
              key={id}
              type="button"
              onClick={() => switchScenario(id)}
              className="text-[13px] font-medium px-2.5 py-1.5 rounded-[8px] border cursor-pointer"
              style={{
                backgroundColor: scenario === id ? (id === 'insert_bug' ? 'var(--wrong-bg)' : 'var(--selected-bg)') : 'transparent',
                borderColor: scenario === id ? (id === 'insert_bug' ? 'var(--wrong-border)' : 'var(--selected-border)') : 'var(--rule)',
                color: scenario === id ? (id === 'insert_bug' ? 'var(--wrong-fg)' : 'var(--selected-fg)') : 'var(--ink-secondary)',
              }}
            >
              {SCENARIOS[id].title}
            </button>
          ))}
        </div>
        <span className="font-mono text-[12px] tabular-nums" style={{ color: 'var(--ink-secondary)' }}>
          步骤 {stepIdx + 1} / {sc.steps.length}
        </span>
      </div>

      {/* Executed C line */}
      <div
        className="rounded-[8px] border px-4 py-2.5 font-mono text-[14px]"
        style={{
          backgroundColor: cur.isDanger ? 'var(--wrong-bg)' : 'var(--code-bg)',
          borderColor: cur.isDanger ? 'var(--wrong-border)' : 'var(--code-border)',
          color: cur.isDanger ? 'var(--wrong-fg)' : 'var(--ink)',
        }}
      >
        {cur.line}
      </div>

      {/* Node memory boxes */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
        {cur.nodes.map((nd) => {
          const isBad = nd.status === 'leaked' || nd.status === 'loop';
          const isFreed = nd.status === 'freed';
          const isTarget = nd.status === 'target';
          const isNew = nd.status === 'new';
          return (
            <div
              key={nd.id}
              className={`rounded-[10px] border p-3.5 trace-glide ${isFreed || nd.status === 'leaked' ? 'border-dashed opacity-65' : ''}`}
              style={{
                backgroundColor: isBad
                  ? 'var(--wrong-bg)'
                  : isTarget
                  ? 'var(--selected-bg)'
                  : isNew
                  ? 'var(--quiz-bg)'
                  : 'var(--canvas)',
                borderColor: isBad
                  ? 'var(--wrong-border)'
                  : isTarget
                  ? 'var(--selected-border)'
                  : isNew
                  ? 'var(--quiz-border)'
                  : 'var(--rule)',
              }}
            >
              <div className="flex items-center justify-between font-mono text-[11.5px]" style={{ color: 'var(--ink-secondary)' }}>
                <span>节点 {nd.id}</span>
                <span className="tabular-nums">{nd.addr}</span>
              </div>
              <div className="mt-2 grid grid-cols-2 border rounded-[6px] overflow-hidden font-mono text-[13px]" style={{ borderColor: 'var(--rule-strong)' }}>
                <div className="px-2 py-1.5 text-center border-r" style={{ borderColor: 'var(--rule-strong)', backgroundColor: 'var(--surface)' }}>
                  <div className="text-[10px]" style={{ color: 'var(--ink-muted)' }}>val</div>
                  <div className="font-semibold text-[16px]" style={{ color: 'var(--ink)' }}>{nd.val}</div>
                </div>
                <div className="px-2 py-1.5 text-center" style={{ backgroundColor: 'var(--surface)' }}>
                  <div className="text-[10px]" style={{ color: 'var(--ink-muted)' }}>next</div>
                  <div
                    className="font-semibold text-[12px] pt-1 break-all"
                    style={{ color: isBad ? 'var(--wrong-fg)' : isTarget ? 'var(--selected-fg)' : 'var(--ink)' }}
                  >
                    {nd.nextAddr}
                  </div>
                </div>
              </div>
              {nd.status === 'leaked' && (
                <div className="mt-2 text-[12px] font-medium" style={{ color: 'var(--wrong-fg)' }}>
                  不可达 · 内存泄漏
                </div>
              )}
              {nd.status === 'loop' && (
                <div className="mt-2 text-[12px] font-medium" style={{ color: 'var(--wrong-fg)' }}>
                  自环死循环（next 指向自身）
                </div>
              )}
              {isFreed && (
                <div className="mt-2 text-[12px]" style={{ color: 'var(--ink-muted)' }}>
                  生命周期已结束 · 禁解引用
                </div>
              )}
            </div>
          );
        })}
      </div>

      {/* Controls + Logical chain summary */}
      <div className="flex flex-wrap items-center justify-between gap-3 pt-2 border-t" style={{ borderColor: 'var(--rule)' }}>
        <div className="flex items-center gap-2">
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
            onClick={() => setStepIdx((i) => Math.min(sc.steps.length - 1, i + 1))}
            disabled={stepIdx >= sc.steps.length - 1}
            className="inline-flex items-center gap-1 px-3.5 py-1.5 rounded-[8px] text-[13.5px] font-medium cursor-pointer disabled:opacity-40"
            style={{ backgroundColor: 'var(--action-bg)', color: 'var(--action-fg)' }}
          >
            <span>执行下一步</span>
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
        <div className="font-mono text-[13px] font-medium" style={{ color: cur.isDanger ? 'var(--wrong-fg)' : 'var(--selected-fg)' }}>
          {cur.listView}
        </div>
      </div>

      <p className="text-[14px] m-0" style={{ color: 'var(--ink)' }}>
        {cur.note}
      </p>
    </div>
  );
};
