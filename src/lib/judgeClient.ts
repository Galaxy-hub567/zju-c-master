import type { JudgeResponse, Testpoint } from '../types';

const GETS_SHIM = `#include <stdio.h>
static char *__pta_gets(char *s) {
    if (!fgets(s, 4096, stdin)) return NULL;
    size_t i = 0;
    while (s[i] && s[i] != '\\n' && s[i] != '\\r') i++;
    s[i] = '\\0';
    return s;
}
#define gets(s) __pta_gets(s)
`;

const READSTRING_SHIM = `
void ReadString( char s[] ) {
    if (!fgets(s, 4096, stdin)) { s[0] = '\\0'; return; }
    int i = 0;
    while (s[i] && s[i] != '\\n' && s[i] != '\\r') i++;
    s[i] = '\\0';
}
`;

function toBase64Utf8(str: string): string {
  const bytes = new TextEncoder().encode(str ?? '');
  let bin = '';
  for (let i = 0; i < bytes.length; i++) bin += String.fromCharCode(bytes[i]);
  return btoa(bin);
}

function fromBase64Utf8(b64: string | null | undefined): string {
  if (!b64) return '';
  try {
    const bin = atob(b64.replace(/\s/g, ''));
    const bytes = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
    return new TextDecoder().decode(bytes);
  } catch {
    return '';
  }
}

function normalizeSmartQuotes(s: string): string {
  return String(s ?? '')
    .replace(/[“”]/g, '"')
    .replace(/[‘’]/g, "'")
    .replace(/\u00a0/g, ' ');
}

function buildFinalSource(params: {
  mode?: string;
  code?: string;
  blanks?: string[] | null;
  judgeTemplate?: string;
  codeTemplate?: string;
}): string {
  const { mode = 'coding', code = '', blanks = null, judgeTemplate = '', codeTemplate = '' } = params;
  let inner = '';
  if (mode === 'code_blank' && Array.isArray(blanks) && codeTemplate) {
    let tpl = String(codeTemplate);
    for (let i = 0; i < blanks.length; i++) {
      tpl = tpl.replaceAll(`{{BLANK_${i + 1}}}`, normalizeSmartQuotes(blanks[i] ?? '').trim());
    }
    inner = tpl;
  } else if (mode === 'function' && judgeTemplate) {
    const jt = String(judgeTemplate);
    const placeholder = /\/\*\s*(?:YOUR_CODE_HERE|你的代码将被嵌在这里|请在这里填写答案|您提交的代码将放置在这里)\s*\*\//;
    if (placeholder.test(jt)) {
      inner = jt.replace(placeholder, () => `#line 1 "solution.c"\n${code}\n`);
    } else {
      inner = `${jt}\n#line 1 "solution.c"\n${code}\n`;
    }
    if (/void\s+ReadString\s*\([^)]*\)\s*;/.test(inner) && !/void\s+ReadString\s*\([^)]*\)\s*\{/.test(inner)) {
      inner += '\n' + READSTRING_SHIM;
    }
  } else {
    inner = normalizeSmartQuotes(code);
  }

  const needsGets = /\bgets\s*\(/.test(inner);
  const needsString = /\bstr(len|cmp|ncmp|cpy|ncpy|cat|chr|str)\s*\(/.test(inner) && !/<string\.h>/.test(inner);
  const needsMath = /\b(sqrt|pow|fabs|sin|cos|log10|floor|ceil)\s*\(/.test(inner) && !/<math\.h>/.test(inner);
  const needsStdlib = /\b(malloc|calloc|free|abs|qsort)\s*\(/.test(inner) && !/<stdlib\.h>/.test(inner);

  let prefix = '';
  if (needsGets) prefix += GETS_SHIM;
  if (needsString) prefix += '#include <string.h>\n';
  if (needsMath) prefix += '#include <math.h>\n';
  if (needsStdlib) prefix += '#include <stdlib.h>\n';
  if (mode !== 'function') prefix += '#line 1 "solution.c"\n';
  return prefix + inner + '\n';
}

function comparePtaOutput(actualRaw: string, expectedRaw: string, strictWhitespace = false) {
  const norm = (s: string) => String(s ?? '').replace(/\r\n/g, '\n').replace(/\r/g, '\n');
  if (strictWhitespace) {
    if (norm(actualRaw).replace(/\n$/, '') === norm(expectedRaw).replace(/\n$/, '')) {
      return { status: 'AC', label: '答案正确' };
    }
  } else {
    const trimEnd = (s: string) =>
      norm(s)
        .split('\n')
        .map((line) => line.replace(/[ \t]+$/, ''))
        .join('\n')
        .replace(/\n+$/, '');
    if (trimEnd(actualRaw) === trimEnd(expectedRaw)) {
      return { status: 'AC', label: '答案正确' };
    }
  }
  const loose = (s: string) => norm(s).replace(/\s+/g, '');
  if (
    loose(actualRaw) === loose(expectedRaw) &&
    (loose(actualRaw).length > 0 || norm(actualRaw).trim() === norm(expectedRaw).trim())
  ) {
    return { status: 'PE', label: '格式错误' };
  }
  return { status: 'WA', label: '答案错误' };
}

async function runViaJudge0(source: string, stdin: string): Promise<JudgeResponse> {
  const t0 = Date.now();
  const res = await fetch('https://ce.judge0.com/submissions?base64_encoded=true&wait=true', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      source_code: toBase64Utf8(source),
      language_id: 50,
      stdin: toBase64Utf8(stdin ?? ''),
      compiler_options: '-std=gnu99 -Wall -lm',
    }),
    signal: AbortSignal.timeout(15000),
  });
  if (!res.ok) throw new Error(`Judge0 HTTP ${res.status}`);
  const d = await res.json();
  const elapsed = Date.now() - t0;
  const stId = d.status?.id;
  const compileLog = fromBase64Utf8(d.compile_output).trim();
  const stdout = fromBase64Utf8(d.stdout);
  const stderr = fromBase64Utf8(d.stderr);
  const msg = fromBase64Utf8(d.message);
  const timeMs = d.time ? Math.max(1, Math.round(Number(d.time) * 1000)) : elapsed;
  const memoryKb = Number(d.memory) || 512;

  if (stId === 6) {
    return { provider: 'Judge0 GCC 9.2', status: 'CE', label: '编译错误', compileLog: compileLog || '编译失败', stdout: '', stderr: '', timeMs: 0, memoryKb: 0 };
  }
  if (stId === 5) {
    return { provider: 'Judge0 GCC 9.2', status: 'TLE', label: '运行超时', detail: '超过时间限制', compileLog, stdout, stderr, timeMs, memoryKb };
  }
  if ([7, 8, 9, 10, 11, 12].includes(stId)) {
    const status = /Segmentation fault/i.test(stderr) || stId === 7 ? 'SF' : /Floating point/i.test(stderr) || stId === 9 ? 'FPE' : 'NZEC';
    const label = status === 'SF' ? '段错误' : status === 'FPE' ? '浮点错误' : '运行错误';
    return { provider: 'Judge0 GCC 9.2', status, label, detail: msg || stderr || d.status?.description || '', compileLog, stdout, stderr, timeMs, memoryKb };
  }
  if (stId !== 3 && stId !== 4) {
    return { provider: 'Judge0 GCC 9.2', status: 'RE', label: d.status?.description || '运行异常', detail: msg || stderr, compileLog, stdout, stderr, timeMs, memoryKb };
  }
  return { provider: 'Judge0 GCC 9.2', status: 'OK', label: '运行完成', detail: '', compileLog, stdout, stderr, timeMs, memoryKb };
}

async function runViaGodbolt(source: string, stdin: string): Promise<JudgeResponse> {
  const t0 = Date.now();
  const res = await fetch('https://godbolt.org/api/compiler/cg142/compile', {
    method: 'POST',
    headers: { Accept: 'application/json', 'Content-Type': 'application/json' },
    body: JSON.stringify({
      source,
      options: {
        userArguments: '-std=gnu99 -lm',
        compilerOptions: { executorRequest: true },
        executeParameters: { stdin: String(stdin ?? '') },
        filters: { execute: true },
      },
    }),
    signal: AbortSignal.timeout(15000),
  });
  if (!res.ok) throw new Error(`Godbolt HTTP ${res.status}`);
  const d = await res.json();
  const elapsed = Date.now() - t0;
  const compileStderr = (d.buildResult?.stderr || []).map((x: { text: string }) => x.text).join('\n').trim();
  const compileStdout = (d.buildResult?.stdout || []).map((x: { text: string }) => x.text).join('\n').trim();
  const compileLog = [compileStderr, compileStdout].filter(Boolean).join('\n');
  if (!d.didExecute) {
    return { provider: 'Godbolt GCC 14.2', status: 'CE', label: '编译错误', compileLog: compileLog || '编译失败', stdout: '', stderr: '', timeMs: 0, memoryKb: 0 };
  }
  const stdout = (d.stdout || []).map((x: { text: string }) => x.text).join('\n') + ((d.stdout || []).length ? '\n' : '');
  const stderr = (d.stderr || []).map((x: { text: string }) => x.text).join('\n');
  const timeMs = Number(d.execTime) || elapsed;
  if (d.timedOut) {
    return { provider: 'Godbolt GCC 14.2', status: 'TLE', label: '运行超时', detail: '超过运行时间限制', compileLog, stdout, stderr, timeMs, memoryKb: 1024 };
  }
  if (d.code !== 0 && (stderr.trim() || !stdout.trim())) {
    const status = d.code === 139 ? 'SF' : d.code === 136 ? 'FPE' : 'NZEC';
    const label = status === 'SF' ? '段错误' : status === 'FPE' ? '浮点错误' : '非零返回';
    return { provider: 'Godbolt GCC 14.2', status, label, detail: `退出码 ${d.code}`, compileLog, stdout, stderr, timeMs, memoryKb: 1024 };
  }
  return { provider: 'Godbolt GCC 14.2', status: 'OK', label: '运行完成', detail: '', compileLog, stdout, stderr, timeMs, memoryKb: 1024 };
}

async function runViaWandbox(source: string, stdin: string): Promise<JudgeResponse> {
  const t0 = Date.now();
  const res = await fetch('https://wandbox.org/api/compile.json', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      code: source,
      compiler: 'gcc-head-c',
      stdin: String(stdin ?? ''),
      options: 'c99',
    }),
    signal: AbortSignal.timeout(15000),
  });
  if (!res.ok) throw new Error(`Wandbox HTTP ${res.status}`);
  const d = await res.json();
  const elapsed = Date.now() - t0;
  const compileLog = String(d.compiler_error || d.compiler_message || '').trim();
  const stdout = String(d.program_output || '');
  const stderr = String(d.program_error || '');
  if (d.status !== '0' && compileLog && !stdout && !d.signal) {
    return { provider: 'Wandbox GCC', status: 'CE', label: '编译错误', compileLog, stdout: '', stderr: '', timeMs: 0, memoryKb: 0 };
  }
  if (d.signal || (d.status !== '0' && (stderr.trim() || !stdout.trim()))) {
    const status = /SIGSEGV|11/.test(String(d.signal)) ? 'SF' : /SIGFPE|8/.test(String(d.signal)) ? 'FPE' : 'NZEC';
    const label = status === 'SF' ? '段错误' : status === 'FPE' ? '浮点错误' : '非零返回';
    return { provider: 'Wandbox GCC', status, label, detail: d.signal || `退出码 ${d.status}`, compileLog, stdout, stderr, timeMs: elapsed, memoryKb: 512 };
  }
  return { provider: 'Wandbox GCC', status: 'OK', label: '运行完成', detail: '', compileLog, stdout, stderr, timeMs: elapsed, memoryKb: 512 };
}

async function compileAndRunDirect(source: string, stdin: string): Promise<JudgeResponse> {
  const errors: string[] = [];
  for (const [name, fn] of [
    ['Judge0', runViaJudge0],
    ['Godbolt', runViaGodbolt],
    ['Wandbox', runViaWandbox],
  ] as const) {
    try {
      return await fn(source, stdin);
    } catch (e) {
      errors.push(`${name}: ${e instanceof Error ? e.message : String(e)}`);
    }
  }
  return {
    provider: 'Offline',
    status: 'ERR',
    label: '云端编译服务暂不可用',
    detail: errors.join(' | '),
    compileLog: errors.join('\n'),
    stdout: '',
    stderr: '',
    timeMs: 0,
    memoryKb: 0,
  };
}

function shouldTryLocalApi(): boolean {
  if (typeof window === 'undefined') return false;
  const host = window.location.hostname;
  const port = window.location.port;
  return ((host === 'localhost' || host === '127.0.0.1') && (port === '8888' || port === '3000')) || host.endsWith('.netlify.app');
}

export async function apiCompileRun(payload: {
  mode: string;
  code: string;
  blanks?: string[] | null;
  judgeTemplate?: string;
  codeTemplate?: string;
  stdin?: string;
}): Promise<JudgeResponse> {
  if (shouldTryLocalApi()) {
    try {
      const res = await fetch('/api/compile-run', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });
      if (res.ok) return await res.json();
    } catch {
      // fall through to direct cloud compilers
    }
  }
  const src = buildFinalSource(payload);
  return compileAndRunDirect(src, payload.stdin ?? '');
}

export async function apiVerifySnippet(codeRaw: string, stdin = ''): Promise<JudgeResponse> {
  if (shouldTryLocalApi()) {
    try {
      const res = await fetch('/api/verify-snippet', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ code: codeRaw, stdin }),
      });
      if (res.ok) return await res.json();
    } catch {
      // fall through
    }
  }
  let code = normalizeSmartQuotes(codeRaw);
  if (!/#include\s*<stdio\.h>/.test(code)) code = `#include <stdio.h>\n${code}`;
  if (!/\bmain\s*\(/.test(code)) {
    code = `#include <stdio.h>\n#include <string.h>\n#include <math.h>\n#include <stdlib.h>\nint main(void) {\n${code}\nreturn 0;\n}\n`;
  } else {
    code = code.replace(/(^|\n)\s*(?:void\s+)?main\s*\(/g, '$1int main(');
  }
  const src = buildFinalSource({ mode: 'coding', code });
  return compileAndRunDirect(src, stdin);
}

export async function apiJudge(payload: {
  mode: string;
  code: string;
  blanks?: string[] | null;
  judgeTemplate?: string;
  codeTemplate?: string;
  strictWhitespace?: boolean;
  testpoints: Testpoint[];
  totalScore: number;
}): Promise<JudgeResponse> {
  if (shouldTryLocalApi()) {
    try {
      const res = await fetch('/api/judge', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });
      if (res.ok) return await res.json();
    } catch {
      // fall through to direct cloud judging
    }
  }

  const src = buildFinalSource(payload);
  const pts = payload.testpoints.slice(0, 6);
  const execAll = await Promise.all(pts.map((tp) => compileAndRunDirect(src, tp.input ?? '')));

  if (execAll[0]?.status === 'CE' || execAll[0]?.status === 'ERR') {
    return {
      id: `sub_${Date.now()}`,
      provider: execAll[0].provider,
      status: execAll[0].status,
      label: execAll[0].label,
      score: 0,
      totalScore: payload.totalScore,
      maxTimeMs: 0,
      maxMemoryKb: 0,
      compileLog: execAll[0].compileLog,
      results: pts.map((tp, i) => ({
        id: tp.id ?? i,
        name: tp.name || `测试点 ${i + 1}`,
        status: execAll[0].status,
        label: execAll[0].label,
        score: 0,
        maxScore: tp.score ?? Math.round(payload.totalScore / pts.length),
        timeMs: 0,
        memoryKb: 0,
      })),
    };
  }

  let earned = 0;
  let maxPossible = 0;
  let maxTimeMs = 0;
  let maxMemoryKb = 0;

  const results = pts.map((tp, idx) => {
    const ex = execAll[idx];
    const ptMax = tp.score ?? Math.max(1, Math.round(payload.totalScore / pts.length));
    maxPossible += ptMax;
    if ((ex.timeMs || 0) > maxTimeMs) maxTimeMs = ex.timeMs || 0;
    if ((ex.memoryKb || 0) > maxMemoryKb) maxMemoryKb = ex.memoryKb || 0;

    if (ex.status !== 'OK') {
      return {
        id: tp.id ?? idx,
        name: tp.name || `测试点 ${idx + 1}`,
        status: ex.status,
        label: ex.label,
        detail: ex.detail || ex.stderr,
        input: tp.input ?? '',
        actualOutput: ex.stdout,
        expectedOutput: tp.expectedOutput ?? '',
        score: 0,
        maxScore: ptMax,
        timeMs: ex.timeMs || 0,
        memoryKb: ex.memoryKb || 0,
      };
    }

    const cmp = comparePtaOutput(ex.stdout || '', tp.expectedOutput ?? '', !!payload.strictWhitespace);
    const ptScore = cmp.status === 'AC' ? ptMax : 0;
    earned += ptScore;
    return {
      id: tp.id ?? idx,
      name: tp.name || `测试点 ${idx + 1}`,
      status: cmp.status,
      label: cmp.label,
      detail: cmp.status === 'PE' ? '非空白字符一致，但空格或换行格式与标准输出有差异' : '',
      input: tp.input ?? '',
      actualOutput: ex.stdout || '',
      expectedOutput: tp.expectedOutput ?? '',
      score: ptScore,
      maxScore: ptMax,
      timeMs: ex.timeMs || 0,
      memoryKb: ex.memoryKb || 0,
    };
  });

  const allAC = results.every((r) => r.status === 'AC');
  const scaledScore = allAC ? payload.totalScore : maxPossible > 0 ? Math.round((earned / maxPossible) * payload.totalScore) : 0;
  let overallStatus = 'WA';
  let overallLabel = '答案错误';
  if (allAC) {
    overallStatus = 'AC';
    overallLabel = '答案正确';
  } else if (earned > 0) {
    overallStatus = 'PA';
    overallLabel = '部分正确';
  } else {
    const priority = ['PE', 'TLE', 'SF', 'FPE', 'NZEC', 'WA'];
    const found = priority.find((st) => results.some((r) => r.status === st));
    const sample = results.find((r) => r.status === found) || results[0];
    overallStatus = sample.status;
    overallLabel = sample.label;
  }

  return {
    id: `sub_${Date.now()}`,
    provider: execAll[0]?.provider || 'Cloud GCC',
    status: overallStatus,
    label: overallLabel,
    score: scaledScore,
    totalScore: payload.totalScore,
    maxTimeMs,
    maxMemoryKb,
    compileLog: execAll[0]?.compileLog || '',
    results,
  };
}
