"""
Build compiler-verified & multi-agent-audited study-graph.json and clean public/data/bank.json (v2).
Integrates ALL P0/P1 fixes from:
  - GPT-6.3 C99 Semantic Audit (data/audits/gpt63_c99_audit.md)
  - GPT-6.3 UX Architecture Blueprint (data/audits/gpt63_ux_blueprint.md)
  - Antigravity Data & Sibling-Pair Fact Audit (data/audits/ag_data_sibling_audit.md + sibling_pairs_mined.json)
"""
import json
import re
import shutil
import subprocess
import tempfile
import collections
from pathlib import Path

ROOT = Path(r"D:\AntigravityProjects\zju-c-final-prep")
BANK_PATH = ROOT / "public" / "data" / "bank.json"
BACKUP_PATH = ROOT / "data" / "bank_pre_v2_backup.json"
GRAPH_PATH = ROOT / "public" / "data" / "study-graph.json"
SIBLINGS_PATH = ROOT / "data" / "audits" / "sibling_pairs_mined.json"
TCC = r"D:\AntigravityProjects\pta-array-quiz\compiler\tcc\tcc.exe"
TMP_ROOT = ROOT / ".tmp_study_build"

def compile_and_run_c(code: str, stdin_data: str = "", timeout_s: float = 2.5) -> str:
    TMP_ROOT.mkdir(parents=True, exist_ok=True)
    with tempfile.TemporaryDirectory(dir=TMP_ROOT, ignore_cleanup_errors=True) as td:
        src = Path(td) / "demo.c"
        exe = Path(td) / "demo.exe"
        src.write_text(code, encoding="utf-8")
        c = subprocess.run([TCC, str(src), "-o", str(exe)], capture_output=True, text=True, timeout=6)
        if c.returncode != 0:
            raise RuntimeError(f"TCC compile failed:\n{c.stderr or c.stdout}\n---CODE---\n{code}")
        p = subprocess.Popen([str(exe)], stdin=subprocess.PIPE, stdout=subprocess.PIPE, stderr=subprocess.PIPE, text=True)
        try:
            out, err = p.communicate(input=stdin_data, timeout=timeout_s)
        except subprocess.TimeoutExpired:
            p.kill()
            p.communicate(timeout=1)
            raise RuntimeError(f"TCC execution timed out:\n{code}")
        if p.returncode != 0:
            raise RuntimeError(f"Non-zero exit {p.returncode}: {err}\n{code}")
        return out.replace("\r\n", "\n").strip()

def sanitize_c_code(s: str) -> str:
    if not s:
        return s
    return (
        s.replace("\u201c", '"').replace("\u201d", '"')
        .replace("\u2018", "'").replace("\u2019", "'")
        .replace("\u00a0", " ")
        .replace("；", ";").replace("（", "(").replace("）", ")")
    )

# ---------------------------------------------------------------------------
# 1. Chapters & 21 Audited Concept Contrast Units (Zero C99 Hallucinations)
# ---------------------------------------------------------------------------
CHAPTERS = [
    {
        "id": "ch_pointers",
        "order": 1,
        "title": "指针与动态内存",
        "shortTitle": "指针",
        "topicName": "指针专题",
        "quizBadge": "12/23 小测上机必考 1 题",
        "quizPriority": True,
        "summary": "理解地址与解引用、*p++ 四连运算、数组指针与指针数组，以及指针形参回写与动态内存。",
    },
    {
        "id": "ch_recursion",
        "order": 2,
        "title": "递归函数",
        "shortTitle": "递归",
        "topicName": "函数与递归",
        "quizBadge": "12/23 小测上机必考 1 题",
        "quizPriority": True,
        "summary": "把握基准出口、参数收敛度量、多分支递推与「先递归后打印」的调用栈回溯顺序。",
    },
    {
        "id": "ch_structs",
        "order": 3,
        "title": "结构体与链表",
        "shortTitle": "结构体",
        "topicName": "结构体与链表",
        "quizBadge": "12/23 小测上机必考 1 题",
        "quizPriority": True,
        "summary": "区分 . 与 -> 访问、结构体数组查找排序与输入换行清理，理解内存对齐与单链表改线顺序。",
    },
    {
        "id": "ch_basics",
        "order": 4,
        "title": "类型、表达式与输入输出",
        "shortTitle": "基础表达式",
        "topicName": "语法基础与表达式",
        "quizBadge": "全册理论",
        "quizPriority": False,
        "summary": "标识符与常量合法性、整除取余与优先级、关系连写与逻辑短路、溢出转换与 scanf/printf 格式。",
    },
    {
        "id": "ch_control",
        "order": 5,
        "title": "分支与循环",
        "shortTitle": "分支循环",
        "topicName": "分支与循环",
        "quizBadge": "全册理论",
        "quizPriority": False,
        "summary": "if(k=0) 赋值误用、else 就近配对、switch 穿透与负数取余、循环退出终态与 break/continue。",
    },
    {
        "id": "ch_functions",
        "order": 6,
        "title": "函数与变量生存期",
        "shortTitle": "函数作用域",
        "topicName": "函数与递归",
        "quizBadge": "全册理论",
        "quizPriority": False,
        "summary": "函数声明、单向值传递、数组形参退化、static 静态存储期与块作用域遮蔽规则。",
    },
    {
        "id": "ch_macros",
        "order": 7,
        "title": "宏与预处理",
        "shortTitle": "宏预处理",
        "topicName": "宏与预处理",
        "quizBadge": "全册理论",
        "quizPriority": False,
        "summary": "#define 仅做编译前预处理记号替换，缺括号、多余分号与含副作用参数最易出错。",
    },
    {
        "id": "ch_arrays",
        "order": 8,
        "title": "数组与字符串",
        "shortTitle": "数组字符串",
        "topicName": "数组与字符串",
        "quizBadge": "全册理论与期末上机",
        "quizPriority": False,
        "summary": "一维数组排序与二分查找、二维数组行优先存储与螺旋矩阵、'\\0' 结束符与字符串库函数。",
    },
]

CONCEPTS = [
    # ==================== CH 1: POINTERS ====================
    {
        "id": "u_ptr_ops",
        "chapterId": "ch_pointers",
        "title": "*p++ 和 (*p)++ 差在哪里？",
        "questionTitle": "*p++ 和 (*p)++ 差在哪里？",
        "tagline": "看清 ++ 作用在指针地址 p 上，还是作用在所指元素 *p 上",
        "quizTag": "12/23 小测上机",
        "visualizerId": "pointer_ops",
        "invariant": "后缀 ++ 优先级高于前缀 * 与前缀 ++；前缀 * 与前缀 ++ 同级且自右向左结合。(*p)++ 先定位左值 a[0] 再对其值自增，指针不动；*p++ 等价于 *(p++)，使用旧地址的值并伴随指针前进一格（移动 sizeof(*p) 字节）。",
        "pitfalls": [
            "误把 *p++ 当成 (*p)++：前者移动指针 p，数组元素本身不变；后者指针原地不动，元素值加 1。",
            "解引用未初始化指针（野指针）、NULL 或尾后指针 a+n 均属未定义行为（未必每次都触发段错误）。",
            "C99 允许形成尾后一格指针 a+n 用于比较（如 p < a+n），但构造更远的 a+n+1 本身即属未定义行为。",
        ],
        "contrastRows": [
            {
                "label": "*p++",
                "code": "int a[] = {10, 20, 30}, *p = a;\nint v = *p++;",
                "tokenDiff": "后缀 ++ 绑定在 p 上",
                "result": "v = 10，p 指向 a[1]，a[0] 仍为 10",
                "why": "等价 *(p++)：产出旧位置 a[0] 的值 10，并伴随 p 移向 a[1] 的副作用。",
                "standardTag": "C99 标准",
            },
            {
                "label": "(*p)++",
                "code": "int a[] = {10, 20, 30}, *p = a;\nint v = (*p)++;",
                "tokenDiff": "括号把 ++ 锁在 *p 上",
                "result": "v = 10，p 留在 a[0]，a[0] 变为 11",
                "why": "先解引用拿到 a[0]，产出旧值 10，再让 a[0] 自增为 11。",
                "standardTag": "C99 标准",
            },
            {
                "label": "*++p",
                "code": "int a[] = {10, 20, 30}, *p = a;\nint v = *++p;",
                "tokenDiff": "前缀同级自右向左结合",
                "result": "v = 20，p 指向 a[1]，数组不变",
                "why": "等价 *(++p)：先将 p 前移至 a[1]，再解引用取出 20。",
                "standardTag": "C99 标准",
            },
            {
                "label": "++*p",
                "code": "int a[] = {10, 20, 30}, *p = a;\nint v = ++*p;",
                "tokenDiff": "先解引用再前置自增",
                "result": "v = 11，p 留在 a[0]，a[0] 变为 11",
                "why": "等价 ++(*p)：先定位 a[0]，立刻自增并产出新值 11。",
                "standardTag": "C99 标准",
            },
        ],
        "verifiedDemo": {
            "title": "四连表达式对返回值、指针位置与数组元素的实测结果",
            "code": """#include <stdio.h>
int main(void) {
    int a1[] = {10, 20, 30}, *p1 = a1;
    int v1 = *p1++;
    printf("*p++   -> v=%d, *p=%d, a[0]=%d\\n", v1, *p1, a1[0]);

    int a2[] = {10, 20, 30}, *p2 = a2;
    int v2 = (*p2)++;
    printf("(*p)++ -> v=%d, *p=%d, a[0]=%d\\n", v2, *p2, a2[0]);

    int a3[] = {10, 20, 30}, *p3 = a3;
    int v3 = *++p3;
    printf("*++p   -> v=%d, *p=%d, a[0]=%d\\n", v3, *p3, a3[0]);

    int a4[] = {10, 20, 30}, *p4 = a4;
    int v4 = ++*p4;
    printf("++*p   -> v=%d, *p=%d, a[0]=%d\\n", v4, *p4, a4[0]);
    return 0;
}""",
            "expectedOutput": "*p++   -> v=10, *p=20, a[0]=10\n(*p)++ -> v=10, *p=11, a[0]=11\n*++p   -> v=20, *p=20, a[0]=10\n++*p   -> v=11, *p=11, a[0]=11",
        },
    },
    {
        "id": "u_ptr_arr_str",
        "chapterId": "ch_pointers",
        "title": "数组指针，还是指针数组？",
        "questionTitle": "数组指针，还是指针数组？",
        "tagline": "[] 优先级高于 *：int (*p)[N] 是行指针，int *p[N] 是装指针的数组",
        "quizTag": "12/23 小测上机",
        "visualizerId": "array2d_memory",
        "invariant": "[] 优先级高于 *。int *p[3] 先成数组，存放 3 个 int*；int (*p)[3] 先成指针，指向含 3 个 int 的整行，p+1 跨越一整行（sizeof(int)==4 时为 12 字节）。字符串字面量具有静态存储期，通过 char *p = \"abc\" 修改其内容属未定义行为，而 char s[] = \"abc\" 是可修改的字符数组副本。",
        "pitfalls": [
            "数组名本身是数组对象（非可修改左值），不能写 a++ 或 a = b；在多数表达式中它才转换为指向首元素的指针，但在 sizeof(a) 和 &a 中不转换。",
            "跨不同子数组做指针相减（如 &m[1][2] - &m[0][1]）在严格 C99 下属于未定义行为；只有指向同一数组对象（或同级行指针 &m[1] - &m[0]）才允许相减。",
            "形参 int a[] 会调整为 int *a，函数内部 sizeof(a) 得到的是指针宽度（64 位 LP64 下为 8，32 位下为 4），而非数组总字节数。",
        ],
        "contrastRows": [
            {
                "label": "指针数组 int *p[3]",
                "code": "int a = 1, b = 2, c = 3;\nint *p[3] = {&a, &b, &c};",
                "tokenDiff": "无括号，[] 先结合",
                "result": "p 是含 3 个 int* 的数组，*p[1] == 2",
                "why": "常用于保存多条字符串首地址，如 char *names[] = {\"C\", \"ZJU\"}。",
                "standardTag": "C99 标准",
            },
            {
                "label": "数组指针 int (*p)[3]",
                "code": "int m[2][3] = {{1,2,3},{4,5,6}};\nint (*p)[3] = m;",
                "tokenDiff": "(*p) 括号先结合",
                "result": "p 指向第 0 行，(*(p+1))[2] == 6",
                "why": "p+1 步进整行 3*sizeof(int) 字节，专用于二维数组行遍历。",
                "standardTag": "C99 标准",
            },
            {
                "label": "char s[] 与 char *p",
                "code": "char s[] = \"abc\"; s[0] = 'X';\nconst char *p = \"abc\"; /* 不可改写 *p */",
                "tokenDiff": "独立可写数组 vs 指向字面量",
                "result": "sizeof(s)=4, strlen(s)=3；sizeof(p) 随平台为 4 或 8",
                "why": "修改字符串字面量是未定义行为；数组 s 拥有独立可修改副本。",
                "standardTag": "平台相关",
            },
        ],
        "verifiedDemo": {
            "title": "行指针步长、合法同行/行间指针差与 char[] 大小实测",
            "code": """#include <stdio.h>
#include <string.h>
int main(void) {
    int m[2][3] = {{1, 2, 3}, {4, 5, 6}};
    int (*row)[3] = m;
    printf("row[1][2]=%d, *(*(row+1)+2)=%d\\n", row[1][2], *(*(row + 1) + 2));
    printf("same_row_diff=%d, row_ptr_diff=%d\\n",
           (int)(&m[0][2] - &m[0][0]), (int)(&m[1] - &m[0]));
    char s[] = "ZJU";
    s[0] = 'z';
    printf("s=%s, sizeof(s)=%d, strlen(s)=%d\\n", s, (int)sizeof(s), (int)strlen(s));
    return 0;
}""",
            "expectedOutput": "row[1][2]=6, *(*(row+1)+2)=6\nsame_row_diff=2, row_ptr_diff=1\ns=zJU, sizeof(s)=4, strlen(s)=3",
        },
    },
    {
        "id": "u_ptr_param_mem",
        "chapterId": "ch_pointers",
        "title": "函数怎样改动外面的变量？",
        "questionTitle": "函数怎样改动外面的变量？",
        "tagline": "传入地址 &x 并通过 *p = ... 写回内存；动态分配必判空并配对 free",
        "quizTag": "12/23 小测上机",
        "visualizerId": None,
        "invariant": "C 函数参数全部按值传递；传入 &x 时形参拿到地址副本，通过解引用 *p = ... 才能改写主调对象，从而一次回传多个结果（如区间 max 与 min）。动态申请内存后必须检查返回值非 NULL，用完配对 free，绝不可返回非 static 局部变量的地址。",
        "pitfalls": [
            "swap(int *a, int *b) 中只交换指针副本 a=b 而不解引用 *a=*b，主调实参完全不变。",
            "多个指针形参可能指向同一变量（别名陷阱，如作业09 6-3 和为100 当 a==b 时先改 *a 会连带改变 *b）。",
            "calloc 将分配区域的所有位清零（整型可靠为 0），malloc 保留未初始化内容；free 后原指针及其全部别名均失效，不可再解引用或二次 free。",
        ],
        "contrastRows": [
            {
                "label": "解引用写回（有效）",
                "code": "void swap(int *a, int *b) {\n  int t = *a; *a = *b; *b = t;\n}",
                "tokenDiff": "读写 *a 与 *b",
                "result": "主调变量 x、y 成功互换",
                "why": "直接修改地址所指的主调对象。",
                "standardTag": "C99 标准",
            },
            {
                "label": "仅换形参指针（无效）",
                "code": "void bad_swap(int *a, int *b) {\n  int *t = a; a = b; b = t;\n}",
                "tokenDiff": "只改局部指针副本 a、b",
                "result": "主调变量 x、y 毫无变化",
                "why": "形参指针本身是按值拷贝的局部变量。",
                "standardTag": "C99 标准",
            },
            {
                "label": "malloc 与 calloc",
                "code": "int *p = malloc(4 * sizeof *p);\nint *q = calloc(4, sizeof *q);",
                "tokenDiff": "总字节数 vs 个数与单元素大小",
                "result": "p 内容未初始化；q 按位清零（int 全 0）",
                "why": "二者失败均返回 NULL，使用前必须判空，用完配对 free。",
                "standardTag": "C99 标准",
            },
        ],
        "verifiedDemo": {
            "title": "指针形参一次回传数组区间最值（含 calloc 判空与 free）",
            "code": """#include <stdio.h>
#include <stdlib.h>
void min_max(const int *a, int n, int *pmin, int *pmax) {
    if (n <= 0 || !a || !pmin || !pmax) return;
    int mn = a[0], mx = a[0];
    for (int i = 1; i < n; i++) {
        if (a[i] < mn) mn = a[i];
        if (a[i] > mx) mx = a[i];
    }
    *pmin = mn;
    *pmax = mx;
}
int main(void) {
    int *arr = calloc(4, sizeof *arr);
    if (!arr) return 1;
    arr[0] = 7; arr[1] = -2; arr[2] = 15; arr[3] = 4;
    int mn = 0, mx = 0;
    min_max(arr, 4, &mn, &mx);
    printf("min=%d, max=%d\\n", mn, mx);
    free(arr);
    return 0;
}""",
            "expectedOutput": "min=-2, max=15",
        },
    },

    # ==================== CH 2: RECURSION ====================
    {
        "id": "u_rec_linear",
        "chapterId": "ch_recursion",
        "title": "递归什么时候停下来？",
        "questionTitle": "递归什么时候停下来？",
        "tagline": "先写基准出口 return，再检查每次调用是否沿递减度量收敛到出口",
        "quizTag": "12/23 小测上机",
        "visualizerId": "recursion_stack",
        "invariant": "正确的递归必须同时具备两条：至少一个不再自调用的基准出口（base case），以及一个单调递减的度量确保有限步抵达出口（如 n-1、n-2 或余数 a%b）。缺出口或方向写反（如 k+1）会导致无限递归并可能耗尽调用栈。",
        "pitfalls": [
            "漏写 n==0 或 n==1 边界出口（如 0! = 1、x^0 = 1、sum(0) = 0），或步长 -2 时奇数/偶数出口只写了一个。",
            "返回类型与整数除法翻车：32 位 int 下 13! 就会溢出，看清接口要求 double 还是 long long。",
            "忘记在递归分支写 return（只写了 fact(n-1); 而未写 return n * fact(n-1);）。",
        ],
        "contrastRows": [
            {
                "label": "阶乘递归",
                "code": "int fact(int n) {\n  if (n <= 1) return 1;\n  return n * fact(n - 1);\n}",
                "tokenDiff": "n >= 0，按 n-1 收敛",
                "result": "fact(5) = 120",
                "why": "回溯顺序 1 → 2 → 6 → 24 → 120。",
                "standardTag": "C99 标准",
            },
            {
                "label": "线性递归幂 O(n)",
                "code": "double calc_pow(double x, int n) {\n  if (n == 0) return 1.0;\n  return x * calc_pow(x, n - 1);\n}",
                "tokenDiff": "n >= 0，乘法基准返回 1.0",
                "result": "calc_pow(2.0, 5) = 32",
                "why": "作业11 6-1 原题；乘法幺元为 1.0，加法幺元为 0。",
                "standardTag": "C99 标准",
            },
            {
                "label": "欧几里得 GCD",
                "code": "int gcd(int a, int b) {\n  return b == 0 ? a : gcd(b, a % b);\n}",
                "tokenDiff": "按余数严格变小直至 0",
                "result": "gcd(48, 18) = 6",
                "why": "练习09 9-14 与练习10 9-15 双考原题。",
                "standardTag": "C99 标准",
            },
        ],
        "verifiedDemo": {
            "title": "线性递归三件套：阶乘、线性幂与辗转相除 GCD",
            "code": """#include <stdio.h>
int fact(int n) { return n <= 1 ? 1 : n * fact(n - 1); }
double calc_pow(double x, int n) { return n == 0 ? 1.0 : x * calc_pow(x, n - 1); }
int gcd(int a, int b) { return b == 0 ? a : gcd(b, a % b); }
int main(void) {
    printf("5!=%d, 2^5=%.0f, gcd(48,18)=%d\\n", fact(5), calc_pow(2.0, 5), gcd(48, 18));
    return 0;
}""",
            "expectedOutput": "5!=120, 2^5=32, gcd(48,18)=6",
        },
    },
    {
        "id": "u_rec_branch",
        "chapterId": "ch_recursion",
        "title": "为什么先递归、后打印会倒过来？",
        "questionTitle": "为什么先递归、后打印会倒过来？",
        "tagline": "语句放在递归调用之前随压栈执行，放在之后随弹栈回溯执行",
        "quizTag": "12/23 小测上机",
        "visualizerId": "recursion_stack",
        "invariant": "调用栈是后进先出（LIFO）：dectobin(n) 先递归处理高位 n/2 再打印低位 n%2，因此最高位最晚压栈却最先打印，自然得到正序二进制。对于多分支分段函数（Fibonacci、PTA P(n,x)、Ackermann、汉诺塔），务必核对原题基准项与形参顺序。",
        "pitfalls": [
            "dectobin(0) 边界：若写 if (n == 0) return; 会对输入 0 没有任何输出；写 if (n >= 2) dectobin(n/2); printf(\"%d\", n%2); 则 n=0 也正确输出 0。",
            "PTA 作业11 6-4 题图公式为 ((2n-1)P(n-1,x) - (n-1)P(n-2,x)) / n（注意原图不含标准勒让德多项式中的 *x！），务必看清题图。",
            "斐波那契有两版基准：作业11 6-3 是 f(0)=0, f(1)=1，作业12 6-1 是 f(0)=f(1)=1；汉诺塔也要核对目标柱是第 2 还是第 3 个形参。",
        ],
        "contrastRows": [
            {
                "label": "先递归后打印（正序二进制）",
                "code": "void dectobin(int n) {\n  if (n >= 2) dectobin(n / 2);\n  printf(\"%d\", n % 2);\n}",
                "tokenDiff": "printf 在递归调用之后",
                "result": "dectobin(13) -> 1101，dectobin(0) -> 0",
                "why": "回溯弹栈时从最高位依次打印。",
                "standardTag": "C99 标准",
            },
            {
                "label": "先打印后递归（低位在前）",
                "code": "void revbin(int n) {\n  printf(\"%d\", n % 2);\n  if (n >= 2) revbin(n / 2);\n}",
                "tokenDiff": "printf 在递归调用之前",
                "result": "revbin(13) -> 1011",
                "why": "压栈前立即打印最低位，顺序完全相反。",
                "standardTag": "C99 标准",
            },
            {
                "label": "PTA 分段递推 P(n, x)（作业11 6-4）",
                "code": "double P(int n, double x) {\n  if (n == 0) return 1.0;\n  if (n == 1) return x;\n  double p1 = P(n - 1, x), p2 = P(n - 2, x);\n  return ((2 * n - 1) * p1 - (n - 1) * p2) / n;\n}",
                "tokenDiff": "拆分两次调用；严格照抄 PTA 题图（无 *x）",
                "result": "P(3, 2.0) = 2.83，P(10, 1.7) = 3.05",
                "why": "拆分独立语句让求值顺序确定，同时避免凭标准勒让德记忆多乘 x。",
                "standardTag": "PTA 应试",
            },
        ],
        "verifiedDemo": {
            "title": "实测 dectobin(13)、dectobin(0)、PTA P(n,x) 与 Ackermann",
            "code": """#include <stdio.h>
void dectobin(int n) {
    if (n >= 2) dectobin(n / 2);
    printf("%d", n % 2);
}
double P(int n, double x) {
    if (n == 0) return 1.0;
    if (n == 1) return x;
    double p1 = P(n - 1, x), p2 = P(n - 2, x);
    return ((2 * n - 1) * p1 - (n - 1) * p2) / n;
}
int Ack(int m, int n) {
    if (m == 0) return n + 1;
    if (n == 0) return Ack(m - 1, 1);
    return Ack(m - 1, Ack(m, n - 1));
}
int main(void) {
    printf("bin(13)="); dectobin(13);
    printf(", bin(0)="); dectobin(0);
    printf(", P(3,2)=%.2f, P(10,1.7)=%.2f, Ack(2,3)=%d\\n", P(3, 2.0), P(10, 1.7), Ack(2, 3));
    return 0;
}""",
            "expectedOutput": "bin(13)=1101, bin(0)=0, P(3,2)=2.83, P(10,1.7)=3.05, Ack(2,3)=9",
        },
    },

    # ==================== CH 3: STRUCTS & LINKED LIST ====================
    {
        "id": "u_struct_access",
        "chapterId": "ch_structs",
        "title": "什么时候用 .，什么时候用 ->？",
        "questionTitle": "什么时候用 .，什么时候用 ->？",
        "tagline": "结构体变量用点 .，结构体指针用箭头 ->；混合读行先清空残留换行",
        "quizTag": "12/23 小测上机",
        "visualizerId": "struct_layout",
        "invariant": "若 s 是结构体变量、p = &s 是结构体指针，则 s.score、(*p).score、p->score 访问同一成员。由于 .、-> 与后缀 ++ 同级且高于前缀 * 和 ++，(*p).score 不可省略括号；p->x++ 改成员值，(++p)->x 先移动结构体指针。",
        "pitfalls": [
            "先 scanf(\"%d\", &n) 再读整行书名/姓名时，不要用已废弃的 gets()，也不要依赖 scanf(\"%d\\n\")（会吞掉下一行前导空格）；稳妥写法是 while ((ch = getchar()) != '\\n' && ch != EOF) {} 后再用 fgets + strcspn 去掉 '\\n'。",
            "结构体 scanf 取地址高频坑：整型成员漏 &（p->age）、字符数组成员多加 &（&stu.name）、把 & 写到箭头后面（p->&age）。",
            "同类型结构体可直接整体赋值 s1 = s2（成员浅拷贝，若含指针成员仅复制地址不深拷贝），但不可直接用 s1 == s2 比较，且定义末尾必须带分号 };。",
        ],
        "contrastRows": [
            {
                "label": "三种等价访问（用 && 校验）",
                "code": "struct Stu s = {\"Li\", 92}, *p = &s;\ns.score == (*p).score && (*p).score == p->score",
                "tokenDiff": ". 给变量，-> 给指针，(*p) 必加括号",
                "result": "三个表达式值均为 92（逻辑连等为真 1）",
                "why": "切勿写成 s.score == (*p).score == p->score（左结合会算出 (1==92)==0）。",
                "standardTag": "C99 标准",
            },
            {
                "label": "p->x++ 与 (++p)->x",
                "code": "Pt a[2] = {{1, 2}, {5, 6}}, *p = a;\nint u = p->x++;   // u=1, a[0].x=2\nint v = (++p)->x; // p移至a[1], v=5",
                "tokenDiff": "后缀 ++ 绑成员 vs 前缀 ++ 绑指针",
                "result": "u = 1，a[0].x = 2，v = 5",
                "why": "-> 与后缀 ++ 同级自左向右，括号才让 ++ 先作用在 p 上。",
                "standardTag": "C99 标准",
            },
            {
                "label": "安全清空换行再读整行",
                "code": "int n, ch;\nscanf(\"%d\", &n);\nwhile ((ch = getchar()) != '\\n' && ch != EOF) {}\nfgets(book.name, sizeof book.name, stdin);\nbook.name[strcspn(book.name, \"\\r\\n\")] = '\\0';",
                "tokenDiff": "清空本行残留再 fgets",
                "result": "不吞下首行空串，不依赖废弃 gets()",
                "why": "作业10 7-1 查找书籍等带空格结构体输入通用稳妥模板。",
                "standardTag": "C99 标准",
            },
        ],
        "verifiedDemo": {
            "title": "实测结构体三种访问、p->x++ / (++p)->x 与整体交换",
            "code": """#include <stdio.h>
typedef struct { int x, y; } Pt;
int main(void) {
    Pt a[2] = {{1, 2}, {5, 6}}, *p = a;
    int eq = (a[0].x == (*p).x && (*p).x == p->x);
    int u = p->x++;
    int v = (++p)->x;
    Pt tmp = a[0]; a[0] = a[1]; a[1] = tmp;
    printf("eq=%d, u=%d, old_a0x_now_a1x=%d, v=%d, a0=(%d,%d)\\n",
           eq, u, a[1].x, v, a[0].x, a[0].y);
    return 0;
}""",
            "expectedOutput": "eq=1, u=1, old_a0x_now_a1x=2, v=5, a0=(5,6)",
        },
    },
    {
        "id": "u_union_enum_align",
        "chapterId": "ch_structs",
        "title": "结构体到底占多少字节？",
        "questionTitle": "结构体到底占多少字节？",
        "tagline": "struct 成员各占独立空间并按 ABI 补齐对齐；union 成员从同一偏移共享内存",
        "quizTag": "全册理论",
        "visualizerId": "struct_layout",
        "invariant": "结构体成员按声明顺序存放且首成员前无填充，编译器会依目标平台 ABI 在成员间及结构体尾部插入未初始化对齐填充（padding）；因此相同成员换个顺序，sizeof 可能从 24 降到 16。共用体 union 所有成员从偏移 0 起共享内存，大小至少容纳最大成员并满足对齐。",
        "pitfalls": [
            "具体 sizeof 数值取决于目标 ABI（如 x86-64 下 int=4/对齐4, double=8/对齐8），不可脱离平台硬背绝对字节数，但同平台下用 sizeof 与 offsetof 始终准确。",
            "union 空间不是成员之和，而是至少容纳最大成员；写入一个成员后读取其他成员涉及对象表示重解释，常规只读取最近写入的成员。",
            "enum 枚举常量是编译期整型常量，默认从 0 起递增，指定某项后其后项顺延 +1，不能在运行时给枚举常量赋值。",
        ],
        "contrastRows": [
            {
                "label": "struct 顺序影响对齐填充",
                "code": "struct A { char c; double d; int i; };\nstruct B { double d; int i; char c; };",
                "tokenDiff": "完全相同成员，不同声明顺序",
                "result": "示例 x86-64 ABI：sizeof(A)=24，sizeof(B)=16",
                "why": "A 在 c 后补 7B、尾补 4B；B 仅在尾补 3B。",
                "standardTag": "平台相关",
            },
            {
                "label": "union 共享同一首地址",
                "code": "union U { char c; int i; double d; };",
                "tokenDiff": "所有成员偏移均为 0",
                "result": "示例 x86-64 ABI：sizeof(U)=8（非 1+4+8）",
                "why": "成员共享内存，大小至少为最大成员并满足最大对齐。",
                "standardTag": "平台相关",
            },
            {
                "label": "enum 递增规则",
                "code": "enum Color { RED, GREEN = 5, BLUE };",
                "tokenDiff": "默认从 0 起，指定后顺延",
                "result": "RED=0, GREEN=5, BLUE=6",
                "why": "可直接用于整型表达式与 switch case。",
                "standardTag": "C99 标准",
            },
        ],
        "verifiedDemo": {
            "title": "实测当前编译器 ABI 下 struct A/B、union U 与 enum 值",
            "code": """#include <stdio.h>
struct S { char c; int i; };
struct A { char c; double d; int i; };
struct B { double d; int i; char c; };
union U { char c; int i; double d; };
enum Color { RED, GREEN = 5, BLUE };
int main(void) {
    printf("S=%d, A=%d, B=%d, U=%d, enum=(%d,%d,%d)\\n",
           (int)sizeof(struct S), (int)sizeof(struct A),
           (int)sizeof(struct B), (int)sizeof(union U), RED, GREEN, BLUE);
    return 0;
}""",
            "expectedOutput": "S=8, A=24, B=16, U=8, enum=(0,5,6)",
        },
    },
    {
        "id": "u_linked_list",
        "chapterId": "ch_structs",
        "title": "插入一个节点，先改哪根指针？",
        "questionTitle": "插入一个节点，先改哪根指针？",
        "tagline": "考纲微课（本学期 PTA 原题集无链表原题）：插入先连后继再改前驱，删除先跨过再 free",
        "quizTag": "微课与交互实验",
        "visualizerId": "linked_list_ops",
        "invariant": "单链表节点不要求连续存放，只能通过 next 指针依次访问。在 p 之后插入 s 时，必须先执行 s->next = p->next 保住后半条链，再执行 p->next = s；顺序写反会立刻丢失原后继并让 s 指向自己形成死循环。删除后继 q 前须确认 p != NULL && p->next != NULL，先摘链再 free(q)。",
        "pitfalls": [
            "本学期 22 套 PTA 题库经核查不含单链表原题；本单元提供交互改线实验与编译示例，供期末理论概念防坑。",
            "释放整条链表时不可在 free(p) 后再读 p->next（释放后使用 UAF），必须先用 Node *nxt = p->next 暂存。",
            "尾插法别忘了把新节点 s->next = NULL，且空链表首次插入需同时更新 head 与 tail。",
        ],
        "contrastRows": [
            {
                "label": "后插节点（正确顺序）",
                "code": "s->next = p->next;\np->next = s;",
                "tokenDiff": "先连后继，再改前驱",
                "result": "p → s → 原后继，链不断、无泄漏",
                "why": "改写 p->next 前原后继地址已安全转交给 s->next。",
                "standardTag": "C99 标准",
            },
            {
                "label": "反序插入（自环事故）",
                "code": "p->next = s;\ns->next = p->next; /* 指向自己! */",
                "tokenDiff": "先覆写 p->next",
                "result": "原后继断链泄漏，且 s->next == s 死循环",
                "why": "在上方交互实验切到「反序插入」可亲眼看到自环发生。",
                "standardTag": "C99 标准",
            },
            {
                "label": "删除后继并释放",
                "code": "if (p && p->next) {\n  Node *q = p->next;\n  p->next = q->next;\n  free(q); q = NULL;\n}",
                "tokenDiff": "判空 → 暂存 q → 跨过 → free",
                "result": "节点摘除且无悬空指针",
                "why": "free 后节点生命周期结束，禁止再通过任何别名读取字段。",
                "standardTag": "C99 标准",
            },
        ],
        "verifiedDemo": {
            "title": "实测单链表插入、删除与安全整表释放（含 malloc 判空）",
            "code": """#include <stdio.h>
#include <stdlib.h>
typedef struct Node { int val; struct Node *next; } Node;
Node *mk(int v) {
    Node *p = malloc(sizeof *p);
    if (!p) exit(1);
    p->val = v; p->next = NULL;
    return p;
}
int main(void) {
    Node *h = mk(10), *n2 = mk(30);
    h->next = n2;
    Node *s = mk(20);
    s->next = h->next; h->next = s;
    Node *q = h->next; h->next = q->next; free(q); q = NULL;
    for (Node *p = h; p != NULL; p = p->next) {
        printf("%d%s", p->val, p->next ? " " : "\\n");
    }
    while (h) { Node *nxt = h->next; free(h); h = nxt; }
    return 0;
}""",
            "expectedOutput": "10 30",
        },
    },

    # ==================== CH 4: BASICS & EXPRESSIONS ====================
    {
        "id": "u_ident_const",
        "chapterId": "ch_basics",
        "title": "哪些写法是合法的常量与标识符？",
        "questionTitle": "哪些写法是合法的常量与标识符？",
        "tagline": "C99 有 37 个关键字；'a' 是 int 类型而非 char；0 开头八进制禁现 8 或 9",
        "quizTag": "全册理论",
        "visualizerId": None,
        "invariant": "C 标识符区分大小写，只能由字母、数字和下划线组成且首字符不能是数字，不可与 C99 的 37 个关键字同名（注意 C99 含 _Bool、_Complex、_Imaginary，并非全是小写；且文件作用域以下划线开头的名称通常保留给实现）。在 C 语言中，字符常量 'a' 的类型是 int，因此 sizeof('a') == sizeof(int)，而 \"a\" 是含 '\\0' 的 2 字节数组。",
        "pitfalls": [
            "029 是非法八进制常量（前导 0 表示八进制，仅允许 0–7），作业01 与作业05 反复考查。",
            "在 C 语言中 sizeof('a') 是 sizeof(int)（通常为 4），sizeof((char)'a') 是 1，sizeof(\"a\") 是 2，strlen(\"a\") 是 1。",
            "转义字符 '\\66' 按八进制解析为 6×8+6 = 54（字符 '6'），不是十进制 66（'B'）。",
        ],
        "contrastRows": [
            {
                "label": "合法与非法标识符",
                "code": "合法: sum_2, Int, count1\n非法: 2a(数字头), a-b(含减号), int(关键字)",
                "tokenDiff": "区分大小写，避开关键字与保留下划线前缀",
                "result": "Int 合法，int 非法；1_ 非法",
                "why": "C99 共 37 个关键字（C90 为 32 个）。",
                "standardTag": "C99 标准",
            },
            {
                "label": "八/十六进制与转义",
                "code": "017   // 八进制 = 15\n0x1f  // 十六进制 = 31\n029   // 非法八进制!\n'\\66' // 八进制 54 = '6'",
                "tokenDiff": "0 开头禁含 8/9",
                "result": "017=15, 0x1f=31, '\\66'=54",
                "why": "八进制数字只允许 0..7。",
                "standardTag": "C99 标准",
            },
            {
                "label": "sizeof('a') 与 sizeof(\"a\")",
                "code": "sizeof('a')       // sizeof(int), 常为 4\nsizeof((char)'a') // 1\nsizeof(\"a\")       // 2 ('a' + '\\0')\nstrlen(\"a\")       // 1",
                "tokenDiff": "C 字符常量类型是 int",
                "result": "4, 1, 2, 1（LP64/ILP32 下 int=4）",
                "why": "这是 C 与 C++ 最经典差异之一（C++ 中 sizeof('a')==1）。",
                "standardTag": "C99 标准",
            },
        ],
        "verifiedDemo": {
            "title": "实测八/十六进制、转义字符与 sizeof('a') vs sizeof(\"a\")",
            "code": """#include <stdio.h>
#include <string.h>
int main(void) {
    printf("017=%d, 0x1f=%d, esc66=%d\\n", 017, 0x1f, '\\66');
    printf("sizeof('a')=%d, sizeof(char)=%d, sizeof(\\\"a\\\")=%d, strlen(\\\"a\\\")=%d\\n",
           (int)sizeof('a'), (int)sizeof((char)'a'), (int)sizeof("a"), (int)strlen("a"));
    return 0;
}""",
            "expectedOutput": "017=15, 0x1f=31, esc66=54\nsizeof('a')=4, sizeof(char)=1, sizeof(\"a\")=2, strlen(\"a\")=1",
        },
    },
    {
        "id": "u_prec_div_assign",
        "chapterId": "ch_basics",
        "title": "整数相除丢掉了什么？优先级怎么排？",
        "questionTitle": "整数相除丢掉了什么？优先级怎么排？",
        "tagline": "双整数相除向零截断；% 仅限整型；逗号运算符优先级全场最低",
        "quizTag": "全册理论",
        "visualizerId": None,
        "invariant": "两个整数相除（如 10/4 或 1/k）按整型向零截断（10/4 得 2，-7/2 得 -3），与左值是不是 double 无关；至少一侧写成浮点（10.0/4）才得浮点商。取余 % 两侧必须是整型（除零与商不可表示如 INT_MIN/-1 属未定义行为）。赋值右侧结合、左侧必须是可修改左值；逗号运算符优先级最低。",
        "pitfalls": [
            "PTA 经典题 a=3; a+=a-=a*a：PTA 按右结合习惯推演选 -12（3-9=-6 再 -6+(-6)=-12），但严格按 C99 §6.5 ¶2，相邻序列点间两次修改同一对象 a 属于未定义行为，实际写代码必须拆成两行！",
            "double x; x % 2 编译报错：% 不能用于浮点类型。",
            "c = a = 3, a + 5 因赋值高于逗号，解析为 (c = (a = 3)), (a + 5)，c 只得到 3 而非 8。",
        ],
        "contrastRows": [
            {
                "label": "10/4 与 10.0/4",
                "code": "double x = 10 / 4;   // 2.0\ndouble y = 10.0 / 4; // 2.5",
                "tokenDiff": "右侧操作数决定除法类型",
                "result": "x = 2.0，y = 2.5",
                "why": "整数除法在赋值给 double 之前就已经截断小数。",
                "standardTag": "C99 标准",
            },
            {
                "label": "a+=a-=a*a（PTA 题库 vs C99）",
                "code": "// PTA 应试推演：a=3 -> a-=9(-6) -> a+=(-6) -> -12\n// 合法等价拆写：\nint a = 3; a -= a * a; a += a;",
                "tokenDiff": "单语句未定义行为 vs 拆行合法",
                "result": "PTA 题库选 -12；C99 标准判 UB 必须拆行",
                "why": "右结合只决定语法分组，不保证同一序列点内的修改顺序。",
                "standardTag": "未定义行为",
            },
            {
                "label": "逗号低于赋值",
                "code": "int p, b, c;\nb = (p = 3, p + 5);\nc = p = 3, p + 5;",
                "tokenDiff": "括号包裹逗号 vs 裸逗号",
                "result": "b = 8，c = 3",
                "why": "逗号运算符优先级低于所有赋值运算符。",
                "standardTag": "C99 标准",
            },
        ],
        "verifiedDemo": {
            "title": "实测整除截断、合法拆行复合赋值与逗号优先级",
            "code": """#include <stdio.h>
int main(void) {
    double x = 10 / 4, y = 10.0 / 4;
    int a = 3; a -= a * a; a += a;
    int p, b, c;
    b = (p = 3, p + 5);
    c = p = 3, p + 5;
    printf("x=%.1f, y=%.1f, neg=%d, a=%d, b=%d, c=%d\\n", x, y, -7 / 2, a, b, c);
    return 0;
}""",
            "expectedOutput": "x=2.0, y=2.5, neg=-3, a=-12, b=8, c=3",
        },
    },
    {
        "id": "u_logic_rel",
        "chapterId": "ch_basics",
        "title": "哪些条件根本没有执行？",
        "questionTitle": "哪些条件根本没有执行？",
        "tagline": "5>3>1 恒为 0；&& 语法优先级高于 ||，但运行时按自左向右短路",
        "quizTag": "全册理论",
        "visualizerId": None,
        "invariant": "C 语言关系运算左结合且结果仅为 0 或 1，故 5>3>1 按 (5>3)>1 算成 1>1 得 0，连不等式必须用 && 拆分。逻辑运算符分清两件事：语法分组上 && 高于 ||（1 || 0 && 0 分组为 1 || (0 && 0)），运行顺序上自左向右短路——a && b 遇 a==0 不求 b，a || b 遇 a!=0 不求 b。",
        "pitfalls": [
            "把语法优先级误当作运行先后：1 || 0 && 0 先分组为 1 || (0 && 0)，运行时先求左侧 1 为真，右侧 (0 && 0) 整块被短路根本不求值！",
            "a=0; b=5; if (a && ++b) 执行后 b 仍为 5（短路跳过了 ++b），但若误写成按位与 a & ++b 则两侧都会求值。",
            "!x 严格等价于 x == 0，不等价于 x != 1（因为 x=2 时 !x 为 0 而 x!=1 为 1）。",
        ],
        "contrastRows": [
            {
                "label": "关系连写 5>3>1",
                "code": "int r1 = (5 > 3 > 1);\nint r2 = (5 > 3 && 3 > 1);",
                "tokenDiff": "左结合变 1>1 vs 用 && 连接",
                "result": "r1 = 0，r2 = 1",
                "why": "注意 8>6>0 会变成 1>0 得 1，必须一步步代值。",
                "standardTag": "C99 标准",
            },
            {
                "label": "逻辑短路 vs 按位与",
                "code": "int a = 0, b = 5, c = 5;\nint t1 = (a && ++b); // ++b 不执行\nint t2 = (a &  ++c); // ++c 会执行",
                "tokenDiff": "&& 短路 vs & 两侧都算",
                "result": "t1=0, b=5；t2=0, c=6",
                "why": "&& 和 || 形成序列点并支持短路，& 和 | 不短路。",
                "standardTag": "C99 标准",
            },
            {
                "label": "分组优先级与短路次序",
                "code": "int x = 0;\nint v = 1 || (0 && ++x);",
                "tokenDiff": "分组为 1 || (0 && ++x)，先算左操作数 1",
                "result": "v = 1，x 仍为 0",
                "why": "左侧 1 已确定 || 为真，右侧整个 && 子表达式跳过。",
                "standardTag": "C99 标准",
            },
        ],
        "verifiedDemo": {
            "title": "实测关系连写、&& 短路与 & 非短路对比",
            "code": """#include <stdio.h>
int main(void) {
    int a = 0, b = 5, c = 5, x = 0;
    int r1 = (5 > 3 > 1), r2 = (8 > 6 > 0);
    int t1 = (a && ++b), t2 = (a & ++c);
    int v = (1 || (0 && ++x));
    printf("r1=%d, r2=%d, b=%d, c=%d, v=%d, x=%d\\n", r1, r2, b, c, v, x);
    return 0;
}""",
            "expectedOutput": "r1=0, r2=1, b=5, c=6, v=1, x=0",
        },
    },
    {
        "id": "u_types_io",
        "chapterId": "ch_basics",
        "title": "printf 到底会输出几个字符？溢出怎么回绕？",
        "questionTitle": "printf 到底会输出几个字符？溢出怎么回绕？",
        "tagline": "unsigned char 先提升为 int 再运算，截断回 8 位才回绕；%5.3f 含小数点超宽不截断",
        "quizTag": "全册理论",
        "visualizerId": None,
        "invariant": "在常见 ASCII 字符集中，大小写字母与数字各自连续排列（'A'=65, 'a'=97, '0'=48）。8 位无符号 char 范围 0..255：表达式 x + 1 会先整数提升为 int(256)，仅在转换或写回 unsigned char（如 u++ 或 (unsigned char)(x+1)）时模 256 回绕为 0。printf(\"%5.3f\") 中 5 是最小总宽度（含小数点，不足左补空格，超宽完整输出），scanf 读 double 必须用 %lf。",
        "pitfalls": [
            "作业12 5-2 必考空：unsigned char x = 255; (unsigned char)(x + 1) 为 0 < 255；注意裸写 x + 1 因整数提升等于 256（> 255）！",
            "作业12 5-2 必考空：'e' - 'a' + 'B' = 4 + 'B' = 'F'（基准是 'B' 不是 'A'）。",
            "scanf(\"%d,%d\", &a, &b) 格式串中所有非空白字符（如逗号、X=）输入时必须原样敲出；读 double 错写 %f 会导致读取异常。",
        ],
        "contrastRows": [
            {
                "label": "整数提升 vs 转换回绕",
                "code": "unsigned char u = 255;\nint wide = u + 1;                   // 256\nunsigned char wrap = (unsigned char)(u + 1); // 0",
                "tokenDiff": "u+1 先提升为 int(256)",
                "result": "wide = 256，wrap = 0",
                "why": "C99 整型提升使 u+1 在 int 中求值，写回/强转 8 位无符号才回绕为 0。",
                "standardTag": "C99 标准",
            },
            {
                "label": "ASCII 字母偏移",
                "code": "char c1 = 'e' - 'a' + 'A'; // 'E'\nchar c2 = 'e' - 'a' + 'B'; // 'F'",
                "tokenDiff": "ASCII 字符集下连续编码",
                "result": "c1 = 'E'，c2 = 'F'",
                "why": "12/15 课堂专讲：'e'-'a'=4，从 'B' 往后推 4 位是 'F'。",
                "standardTag": "PTA 应试",
            },
            {
                "label": "%5.3f 最小宽度与超宽",
                "code": "printf(\"[%5.3f]\\n\", 1.0);\nprintf(\"[%5.3f]\\n\", 123.4);",
                "tokenDiff": "5 含小数点，超宽不截断",
                "result": "[1.000] 与 [123.400]",
                "why": "小数位固定补 0 至 3 位，总宽不足 5 时左补空格，超宽完整输出。",
                "standardTag": "C99 标准",
            },
        ],
        "verifiedDemo": {
            "title": "实测无符号提升与回绕、ASCII 平移与 %5.3f 宽度",
            "code": """#include <stdio.h>
int main(void) {
    unsigned char u = 255;
    int wide = u + 1;
    u = (unsigned char)(u + 1);
    char ch = 'e' - 'a' + 'B';
    printf("wide=%d, wrap=%u, ch=%c, f1=[%5.3f], f2=[%5.3f]\\n",
           wide, (unsigned)u, ch, 1.0, 123.4);
    return 0;
}""",
            "expectedOutput": "wide=256, wrap=0, ch=F, f1=[1.000], f2=[123.400]",
        },
    },

    # ==================== CH 5: CONTROL FLOW ====================
    {
        "id": "u_if_ternary",
        "chapterId": "ch_control",
        "title": "if (k = 0) 为什么不成立？else 配给谁？",
        "questionTitle": "if (k = 0) 为什么不成立？else 配给谁？",
        "tagline": "赋值表达式返回被赋的值；else 永远无视缩进配对上方最近未匹配的 if",
        "quizTag": "全册理论",
        "visualizerId": None,
        "invariant": "C 语言不靠缩进划分代码块：else 始终与同层上方最近、尚未配对的 if 结合。条件中的 if (k = 0) 是赋值而非比较——先将 0 写入 k，整个表达式的值为 0（假），直接落入 else！条件运算符 cond ? e1 : e2 只求值被选中的那个分支。",
        "pitfalls": [
            "if (k = 0) 恒走 else，if (k = 5) 恒走 if——理论闭卷极易一眼看成 ==（12/15 课堂重点强调）。",
            "if (a) if (b) x=1; else x=2; 中 else 属于内层 if(b)，当 a==0 时什么都不做。",
            "if (x++ > 5) 判假时用的旧值 5，但进入 else 时 x 已经变成 6！",
        ],
        "contrastRows": [
            {
                "label": "if (k = 0) 赋值条件",
                "code": "int k = 5;\nif (k = 0) puts(\"T\"); else puts(\"F\");",
                "tokenDiff": "单等号 = 是赋值",
                "result": "输出 F，且 k 被改写为 0",
                "why": "赋值表达式结果为新值 0（假）。",
                "standardTag": "C99 标准",
            },
            {
                "label": "悬空 else 就近配对",
                "code": "int a = 0, b = 1, x = 9;\nif (a) if (b) x = 1;\nelse x = 2;",
                "tokenDiff": "else 绑定内层 if (b)",
                "result": "x 维持 9 不变",
                "why": "外层 if (a) 为假，整个内层 if-else 全部跳过。",
                "standardTag": "C99 标准",
            },
            {
                "label": "三目动态比较（交替行排序）",
                "code": "// 第 0 行升序，第 1 行降序：\nif (i % 2 ? a[i][j] < a[i][k] : a[i][j] > a[i][k])\n    swap(&a[i][j], &a[i][k]);",
                "tokenDiff": "只求值命中的比较分支",
                "result": "一行合并偶行升序与奇行降序",
                "why": "12/15 课堂精讲程序填空技巧。",
                "standardTag": "PTA 应试",
            },
        ],
        "verifiedDemo": {
            "title": "实测赋值条件、悬空 else 与三目表达式",
            "code": """#include <stdio.h>
int main(void) {
    int k = 5, a = 0, b = 1, x = 9;
    if (k = 0) printf("T "); else printf("F ");
    if (a) if (b) x = 1; else x = 2;
    int r = (1 % 2 ? (3 < 5) : (3 > 5));
    printf("k=%d, x=%d, r=%d\\n", k, x, r);
    return 0;
}""",
            "expectedOutput": "F k=0, x=9, r=1",
        },
    },
    {
        "id": "u_switch_fall",
        "chapterId": "ch_control",
        "title": "少写一个 break 会发生什么？",
        "questionTitle": "少写一个 break 会发生什么？",
        "tagline": "case 只是跳转入口，缺 break 会一路穿透；C99 负数取余保留被除数符号",
        "quizTag": "全册理论",
        "visualizerId": None,
        "invariant": "switch 控制表达式须为整型，case 后须为整型常量表达式且转换到提升后的控制类型后互不重复。进入命中分支后，若未遇到 break、return、goto 或外层 continue，会无视后续 case 标签继续顺次穿透。default 可放在任意位置且并非必需。C99 下向零截断，因此 (-1) % 3 == -1。",
        "pitfalls": [
            "作业12 5-2 原题：switch (x % 3) 中 case 0/1/2 全部 return，填 x = -1 时 (-1)%3 == -1 可逃逸全部 case（注意 -3%3 == 0 仍会命中 case 0）。",
            "嵌套 switch 中，内层的 break 只跳出内层 switch，不会终止外层 switch（作业02 2-6 原题）。",
            "default 即使写在中间，若前面无 break 也会被上方 case 穿透执行。",
        ],
        "contrastRows": [
            {
                "label": "缺 break 顺次穿透",
                "code": "int x = 1, s = 0;\nswitch (x) {\n  case 1: s += 1;\n  case 2: s += 2; break;\n  default: s += 10;\n}",
                "tokenDiff": "case 1 缺少 break",
                "result": "s = 3（未进 default）",
                "why": "穿过 case 2 遇到 break 才跳出。",
                "standardTag": "C99 标准",
            },
            {
                "label": "负数取余逃逸 switch",
                "code": "int y = -1;\nswitch (y % 3) {\n  case 0: case 1: case 2: return 0;\n}",
                "tokenDiff": "(-1) % 3 == -1",
                "result": "全部未命中，继续执行后续语句",
                "why": "C99 规定 a == (a/b)*b + a%b 且除法向零截断。",
                "standardTag": "C99 标准",
            },
        ],
        "verifiedDemo": {
            "title": "实测 switch 穿透与 (-1) % 3 的 C99 余数",
            "code": """#include <stdio.h>
int main(void) {
    int x = 1, s = 0;
    switch (x) {
        case 1: s += 1;
        case 2: s += 2; break;
        default: s += 10;
    }
    int y = -1, hit = 0;
    switch (y % 3) {
        case 0: case 1: case 2: hit = 1; break;
    }
    printf("s=%d, (-1)%%3=%d, hit=%d\\n", s, y % 3, hit);
    return 0;
}""",
            "expectedOutput": "s=3, (-1)%3=-1, hit=0",
        },
    },
    {
        "id": "u_loops_exit",
        "chapterId": "ch_control",
        "title": "循环结束时，变量等于几？",
        "questionTitle": "循环结束时，变量等于几？",
        "tagline": "正常退出时循环变量已跨过边界；for(...); 末尾分号变成空循环体",
        "quizTag": "全册理论",
        "visualizerId": None,
        "invariant": "对于固定非负 n 且循环体不修改 i 的 for (i = 0; i < n; i++)，正常退出时 i 等于 n（不是 n-1），因为末轮循环体结束后还会执行一次 i++ 才判假；若是 break 退出则跳过该次 i++。continue 结束本轮直接进入步进/下轮判断，break 仅跳出所在最内层循环。for(...); 末尾多写分号会形成空语句循环体。",
        "pitfalls": [
            "作业01 1-34 原题：for (i=1, j=10; i<j; ++i, j--); 退出时 i=6, j=5（5<6 仍为真会多走一轮，故两者并不相等！）。",
            "格里高利级数四连坑：分清 while (item >= eps) 与 > eps，以及循环内「先累加再算下一项」还是「先算新项再累加」。",
            "do { ... } while (cond); 至少执行一次循环体，且 while 末尾必须带分号。",
        ],
        "contrastRows": [
            {
                "label": "正常退出 vs break 退出",
                "code": "for (i = 0; i < 4; i++) ;\nfor (j = 0; j < 4; j++) if (j == 2) break;",
                "tokenDiff": "末轮是否执行步进",
                "result": "i = 4，j = 2",
                "why": "break 直接跳出循环体，不再执行 j++。",
                "standardTag": "C99 标准",
            },
            {
                "label": "continue vs break（1..5 遇 3）",
                "code": "// continue -> 跳过 3：1+2+4+5 = 12\n// break    -> 终止循环：1+2   = 3",
                "tokenDiff": "跳本次 vs 终结本层",
                "result": "continue 得 12，break 得 3",
                "why": "while 中使用 continue 要小心跳过更新语句导致死循环。",
                "standardTag": "C99 标准",
            },
            {
                "label": "相向空循环终态",
                "code": "int i, j;\nfor (i = 1, j = 10; i < j; ++i, j--);",
                "tokenDiff": "末尾分号为空循环体",
                "result": "退出时 i = 6, j = 5",
                "why": "(5,6) 仍满足 i<j，自增自减后变 (6,5) 才退出。",
                "standardTag": "C99 标准",
            },
        ],
        "verifiedDemo": {
            "title": "实测空循环终态与 continue / break 差异",
            "code": """#include <stdio.h>
int main(void) {
    int i, j, s_cont = 0, s_brk = 0;
    for (i = 1, j = 10; i < j; ++i, j--);
    for (int k = 1; k <= 5; k++) { if (k == 3) continue; s_cont += k; }
    for (int k = 1; k <= 5; k++) { if (k == 3) break; s_brk += k; }
    printf("i=%d, j=%d, s_cont=%d, s_brk=%d\\n", i, j, s_cont, s_brk);
    return 0;
}""",
            "expectedOutput": "i=6, j=5, s_cont=12, s_brk=3",
        },
    },

    # ==================== CH 6: FUNCTIONS & SCOPE ====================
    {
        "id": "u_func_pass",
        "chapterId": "ch_functions",
        "title": "哪些修改能带回调用处？",
        "questionTitle": "哪些修改能带回调用处？",
        "tagline": "普通实参单向传值拷贝；数组形参退化为首地址指针，可改原数组元素",
        "quizTag": "全册理论",
        "visualizerId": None,
        "invariant": "宿主环境下 C 程序总是从 main() 开始执行，与 main 在源文件中的上下位置无关。C99 要求函数调用前有可见声明（标准原型如 int f(int); 可省形参名；旧式 int f(); 表示参数列表未指定，而无参原型应写 int f(void);）。普通实参按值传递不改原变量；数组作形参时调整为指针（仍是地址的值传递），修改 a[i] 会直接改变调用方数组。",
        "pitfalls": [
            "数组形参退化陷阱（作业12 1-7/1-8 双胞胎题）：函数内 sizeof(a) 算的是指针大小（4 或 8），不是原数组总字节 40 或 80。",
            "语法坑：int f(int []a, int n) 非法，方括号必须写在参数名之后 int a[]。",
            "C 标准不允许函数嵌套定义，但允许嵌套调用与递归调用。",
        ],
        "contrastRows": [
            {
                "label": "值传递（不改实参）",
                "code": "void inc(int x) { x += 10; }\nint a = 5; inc(a);",
                "tokenDiff": "拷贝数值 5",
                "result": "a 仍为 5",
                "why": "形参 x 是被调函数的独立自动变量。",
                "standardTag": "C99 标准",
            },
            {
                "label": "数组传递（改写原数组）",
                "code": "void inc0(int a[]) { a[0] += 10; }\nint b[2] = {5, 6}; inc0(b);",
                "tokenDiff": "传入 &b[0]（地址值传递）",
                "result": "b[0] 变为 15",
                "why": "形参 int a[] 等价于 int *a，解引用写回原数组内存。",
                "standardTag": "C99 标准",
            },
            {
                "label": "int f() vs int f(void)",
                "code": "int f();     // 参数个数与类型未指定\nint g(void); // 明确不接受任何参数",
                "tokenDiff": "空括号 vs void",
                "result": "g(1) 必然编译报错，f(1) 声明处不拦截",
                "why": "C99 中写无参函数原型应显式使用 void。",
                "standardTag": "C99 标准",
            },
        ],
        "verifiedDemo": {
            "title": "实测普通值传递 vs 数组实参地址传递",
            "code": """#include <stdio.h>
void inc_val(int x) { x += 10; }
void inc_arr(int a[]) { a[0] += 10; }
int main(void) {
    int x = 5, b[2] = {5, 6};
    inc_val(x);
    inc_arr(b);
    printf("x=%d, b[0]=%d\\n", x, b[0]);
    return 0;
}""",
            "expectedOutput": "x=5, b[0]=15",
        },
    },
    {
        "id": "u_scope_static",
        "chapterId": "ch_functions",
        "title": "static 为什么记得上一次的值？",
        "questionTitle": "static 为什么记得上一次的值？",
        "tagline": "静态存储期对象在程序启动前初始化一次并贯穿全程；内层块同名变量遮蔽外层",
        "quizTag": "全册理论",
        "visualizerId": None,
        "invariant": "普通局部变量具有自动存储期，每次进入块重新创建，未初始化时为不确定值；static 局部变量与全局变量具有静态存储期，在程序启动前仅初始化一次（未显式赋初值时默认初始化为 0），函数返回后对象继续存在并保留上次数值。内层代码块 { int x = ...; } 会暂时遮蔽同名外层变量，离开块后外层名称重新可见。",
        "pitfalls": [
            "12/15 课堂专讲原题（作业12 5-2）：static int b = 0; int c = 0; b += a; c += a; 连续传 1, 2, 3, 4 后 b 累加为 10、c 为 4，返回 b*c = 40。",
            "作业11 2-17 高危题：循环变量 static int i = 0 在首次调用 f(5) 结束时停在 6，二次调用 f(3) 因 6 <= 3 为假直接循环 0 次返回 0！",
            "块内新建的变量在块外不可见（作用域已结束），块外引用直接编译报错。",
        ],
        "contrastRows": [
            {
                "label": "static 局部 vs 普通局部",
                "code": "int fun(int a) {\n  static int b = 0; // 程序启动前初始化一次\n  int c = 0;        // 每次进入重新初始化\n  b += a; c += a;\n  return b * c;\n}",
                "tokenDiff": "静态存储期 vs 自动存储期",
                "result": "连续调用 a=1..4 第 4 次返回 10 × 4 = 40",
                "why": "b 跨调用保留 1→3→6→10，c 每次重新归 0。",
                "standardTag": "C99 标准",
            },
            {
                "label": "内层块遮蔽外层同名变量",
                "code": "int x = 10;\n{ int x = 20; x += 5; } // 只改内层 x\nprintf(\"%d\", x);        // 仍输出 10",
                "tokenDiff": "内层重声明 vs 直接赋值",
                "result": "块外输出 10",
                "why": "离开花括号后内层自动变量销毁，外层 x 重新可见。",
                "standardTag": "C99 标准",
            },
        ],
        "verifiedDemo": {
            "title": "实测 12/15 课堂原题 static 累加返回 40 与块遮蔽",
            "code": """#include <stdio.h>
int fun(int a) {
    static int b = 0;
    int c = 0;
    b += a; c += a;
    return b * c;
}
int main(void) {
    int ans = 0;
    for (int i = 1; i <= 4; i++) ans = fun(i);
    int x = 10;
    { int x = 20; x += 5; }
    printf("fun(4)=%d, outer_x=%d\\n", ans, x);
    return 0;
}""",
            "expectedOutput": "fun(4)=40, outer_x=10",
        },
    },

    # ==================== CH 7: MACROS ====================
    {
        "id": "u_macros_trap",
        "chapterId": "ch_macros",
        "title": "宏展开后，括号还够吗？",
        "questionTitle": "宏展开后，括号还够吗？",
        "tagline": "预处理器只按记号原样展开不预先求值，每个形参与整个宏体都要加括号",
        "quizTag": "全册理论",
        "visualizerId": None,
        "invariant": "#define 在编译前执行预处理记号替换，既不预先计算表达式，也不做类型检查。若定义 #define X Y+2 且 Y 为 3，则 5*X 展开为 5*3+2 = 17 而非 25；带参宏 #define SQ(x) x*x 传入 2+3 展开为 2+3*2+3 = 11，必须把每个形参和整体都套括号写成 #define SQ(x) ((x)*(x))。",
        "pitfalls": [
            "题集1 2-1 原题：#define Y 3 与 #define X Y+2（行尾绝不加分号！），5*X 展开为 5*3+2 = 17。",
            "函数式宏定义时宏名与左括号之间不能有空格（#define F (x) 会被定义成无参宏），但调用时允许空格。",
            "向带参宏传入含副作用实参（如 SQ(i++)）会展开为 ((i++)*(i++))，引发多次求值与未定义行为。",
        ],
        "contrastRows": [
            {
                "label": "无参宏缺外括号",
                "code": "#define Y 3\n#define X Y+2\nint v = 5 * X;",
                "tokenDiff": "展开为 5 * 3 + 2",
                "result": "v = 17（不是 25）",
                "why": "乘法优先级高于加法，应写 #define X (Y+2)。",
                "standardTag": "C99 标准",
            },
            {
                "label": "带参宏缺形参括号",
                "code": "#define SQ(x) x * x\nint v = SQ(2 + 3);",
                "tokenDiff": "展开为 2 + 3 * 2 + 3",
                "result": "v = 11（不是 25）",
                "why": "必须双层括号：#define SQ(x) ((x) * (x))。",
                "standardTag": "C99 标准",
            },
            {
                "label": "带参宏缺整体括号",
                "code": "#define ADD(a,b) (a) + (b)\nint v = 10 * ADD(2, 3);",
                "tokenDiff": "展开为 10 * (2) + (3)",
                "result": "v = 23（不是 50）",
                "why": "形参加括号还不够，宏体最外层也必须包一层括号。",
                "standardTag": "C99 标准",
            },
        ],
        "verifiedDemo": {
            "title": "实测三类 #define 缺括号展开结果",
            "code": """#include <stdio.h>
#define Y 3
#define X Y+2
#define SQ_BAD(x) x*x
#define SQ_OK(x) ((x)*(x))
#define ADD_BAD(a,b) (a)+(b)
int main(void) {
    printf("5*X=%d, SQ_BAD(2+3)=%d, SQ_OK(2+3)=%d, 10*ADD_BAD=%d\\n",
           5 * X, SQ_BAD(2 + 3), SQ_OK(2 + 3), 10 * ADD_BAD(2, 3));
    return 0;
}""",
            "expectedOutput": "5*X=17, SQ_BAD(2+3)=11, SQ_OK(2+3)=25, 10*ADD_BAD=23",
        },
    },

    # ==================== CH 8: ARRAYS & STRINGS ====================
    {
        "id": "u_arr1d_algo",
        "chapterId": "ch_arrays",
        "title": "数组排序与二分查找的边界怎么定？",
        "questionTitle": "数组排序与二分查找的边界怎么定？",
        "tagline": "局部初始化余项清 0；冒泡内层 j < n-1-i；闭区间二分用 l <= r 并在找不到时返回 -1",
        "quizTag": "全册理论与期末上机",
        "visualizerId": None,
        "invariant": "一维数组有效下标 0..n-1，越界访问属未定义行为。带大括号局部初始化（如 int a[5] = {1};）时未列项一律清 0，静态存储期数组也默认清 0，但未初始化的自动局部数组值不确定。闭区间二分查找 [l, r] 循环条件为 l <= r，未命中须返回 -1。",
        "pitfalls": [
            "int a[5] = {1}; 只有 a[0]=1，a[1]..a[4] 全为 0，绝不是全 1！",
            "二分查找别混用闭区间 [l, r]（用 l<=r, r=m-1）和半开区间 [l, r)（用 l<r, r=m），写完检查单元素和未命中返回 -1。",
            "冒泡排序内层必须保证 a[j+1] 不越界（j < n-1-i），选择排序每轮记录最值下标 k 仅交换 1 次。",
        ],
        "contrastRows": [
            {
                "label": "选择排序（每轮换 1 次）",
                "code": "for (i = 0; i < n - 1; i++) {\n  int k = i;\n  for (j = i + 1; j < n; j++) if (a[j] < a[k]) k = j;\n  swap(&a[i], &a[k]);\n}",
                "tokenDiff": "内层 j 从 i+1 起记录下标 k",
                "result": "前 i 位逐轮就位",
                "why": "程序填空高频原型（作业06 5-1、12/15 交替行排序）。",
                "standardTag": "C99 标准",
            },
            {
                "label": "冒泡排序（相邻比较）",
                "code": "for (i = 0; i < n - 1; i++)\n  for (j = 0; j < n - 1 - i; j++)\n    if (a[j] > a[j + 1]) swap(&a[j], &a[j + 1]);",
                "tokenDiff": "内层 j < n - 1 - i",
                "result": "每轮把当前极值沉到尾部",
                "why": "对应作业09 7-1 与练习09 9-17。",
                "standardTag": "C99 标准",
            },
            {
                "label": "闭区间二分查找",
                "code": "int l = 0, r = n - 1;\nwhile (l <= r) {\n  int m = l + (r - l) / 2;\n  if (a[m] == key) return m;\n  if (a[m] < key) l = m + 1; else r = m - 1;\n}\nreturn -1;",
                "tokenDiff": "l <= r、防溢出中点与兜底 return -1",
                "result": "O(log n) 定位下标或返回 -1",
                "why": "对应作业06 5-2、作业07 6-2 与练习09 9-13。",
                "standardTag": "C99 标准",
            },
        ],
        "verifiedDemo": {
            "title": "实测数组局部初始化、冒泡排序与闭区间二分查找",
            "code": """#include <stdio.h>
int bsearch_idx(const int a[], int n, int key) {
    int l = 0, r = n - 1;
    while (l <= r) {
        int m = l + (r - l) / 2;
        if (a[m] == key) return m;
        if (a[m] < key) l = m + 1; else r = m - 1;
    }
    return -1;
}
int main(void) {
    int z[4] = {1};
    int a[5] = {9, 2, 7, 4, 5};
    for (int i = 0; i < 4; i++)
        for (int j = 0; j < 4 - i; j++)
            if (a[j] > a[j + 1]) { int t = a[j]; a[j] = a[j + 1]; a[j + 1] = t; }
    printf("z=(%d,%d), sorted=(%d,%d,%d), idx7=%d, miss=%d\\n",
           z[0], z[1], a[0], a[2], a[4], bsearch_idx(a, 5, 7), bsearch_idx(a, 5, 8));
    return 0;
}""",
            "expectedOutput": "z=(1,0), sorted=(2,5,9), idx7=3, miss=-1",
        },
    },
    {
        "id": "u_arr2d_spiral",
        "chapterId": "ch_arrays",
        "title": "二维数组在内存里怎么排？",
        "questionTitle": "二维数组在内存里怎么排？",
        "tagline": "按行优先连续展开：初始化与形参可省行数、绝不可省列宽；螺旋靠越界与 vis 转向",
        "quizTag": "期末上机重点",
        "visualizerId": "array2d_memory",
        "invariant": "二维数组 a[M][N] 按行优先连续存储，a[i][j] 的线性位置为 i*N + j，因此初始化与固定数组形参中第 1 维行数可省、第 2 维列宽 N 绝不可省（C99 另支持变长数组 VLA 在运行时指定列宽）。顺时针螺旋矩阵用方向数组 dr/dc + vis 标记数组，在最后一步输出后立即结束。",
        "pitfalls": [
            "int a[2][] = {1,2,3,4}; 编译报错；int a[][3] = {1,2,3,4}; 合法（自动推断 2 行，第二行补 0 得 {4,0,0}）。",
            "螺旋矩阵转弯有两个触发条件：外圈靠坐标越界，内圈靠 vis[nr][nc] != 0（12/15 倪老师课堂专讲）。",
            "注意最后一步输出完所有 n*n 个数后直接退出循环，不要再无意义地计算下一步坐标。",
        ],
        "contrastRows": [
            {
                "label": "行优先省维规则",
                "code": "int a[][3] = {1, 2, 3, 4}; // 合法：2行3列\nint b[2][] = {1, 2, 3, 4}; // 非法：缺列宽",
                "tokenDiff": "可省第 1 维，禁省第 2 维",
                "result": "a[1][0]=4, a[1][1]=0, a[1][2]=0",
                "why": "计算偏移 i*N + j 必须已知每行长度 N。",
                "standardTag": "C99 标准",
            },
            {
                "label": "顺时针螺旋矩阵转向",
                "code": "int dr[4] = {0,1,0,-1}, dc[4] = {1,0,-1,0};\nint nr = r + dr[d], nc = c + dc[d];\nif (nr<0 || nr>=n || nc<0 || nc>=n || vis[nr][nc]) {\n  d = (d + 1) % 4;\n  nr = r + dr[d]; nc = c + dc[d];\n}\nr = nr; c = nc;",
                "tokenDiff": "探路碰墙或已访即右转并重算下一步",
                "result": "3×3 输出 1 2 3 6 9 8 7 4 5",
                "why": "对应练习10 9-13 螺旋阵及 12/15 兄弟班期末真题。",
                "standardTag": "PTA 应试",
            },
        ],
        "verifiedDemo": {
            "title": "实测 3x3 顺时针螺旋矩阵输出（末步即停）",
            "code": """#include <stdio.h>
int main(void) {
    int a[3][3] = {{1,2,3},{4,5,6},{7,8,9}}, vis[3][3] = {0};
    int dr[4] = {0, 1, 0, -1}, dc[4] = {1, 0, -1, 0};
    int r = 0, c = 0, d = 0;
    for (int step = 0; step < 9; step++) {
        printf("%d%c", a[r][c], step == 8 ? '\\n' : ' ');
        vis[r][c] = 1;
        if (step == 8) break;
        int nr = r + dr[d], nc = c + dc[d];
        if (nr < 0 || nr >= 3 || nc < 0 || nc >= 3 || vis[nr][nc]) {
            d = (d + 1) % 4;
            nr = r + dr[d]; nc = c + dc[d];
        }
        r = nr; c = nc;
    }
    return 0;
}""",
            "expectedOutput": "1 2 3 6 9 8 7 4 5",
        },
    },
    {
        "id": "u_strings_nul",
        "chapterId": "ch_arrays",
        "title": "strlen 和 sizeof 为什么不同？",
        "questionTitle": "strlen 和 sizeof 为什么不同？",
        "tagline": "strlen 遇首个 '\\0' 立即停止且不计 '\\0'；sizeof 计入数组总字节；空串小心无符号下溢",
        "quizTag": "全册理论与期末上机",
        "visualizerId": None,
        "invariant": "C 字符串是以 '\\0' 结尾的字符数组。strlen 从首地址扫描到第一个 '\\0' 并返回之前的字符数（若缺少 '\\0' 会越界触发未定义行为）；sizeof 返回数组对象总字节数（含内嵌 '\\0' 后的字符与结尾 '\\0'）。比较字符串内容必须用 strcmp（按 unsigned char 逐字节比较，仅保证返回正/零/负）。",
        "pitfalls": [
            "char s[10] = \"ab\\0cd\"; 中 strlen(s) == 2，但 sizeof(s) == 10（若不写长度 char s[] = \"ab\\0cd\" 则 sizeof(s) == 6）。",
            "双指针回文模板切勿对空串直接写 size_t r = strlen(s) - 1（无符号 0 - 1 下溢成极大正数！），应先判断 len == 0 或用 size_t l = 0, r = len; while (l + 1 < r) 或先转换有符号 int r = (int)len - 1。",
            "手工构造或复制字符串后必须手动补写 dst[j] = '\\0';，且严禁用 s1 == s2 比较字符串内容。",
        ],
        "contrastRows": [
            {
                "label": "内嵌 '\\0' 的 strlen 与 sizeof",
                "code": "char s[10] = \"ab\\0cd\";\nstrlen(s) // 2\nsizeof(s) // 10",
                "tokenDiff": "遇首个 '\\0' 停 vs 数组总容量",
                "result": "strlen = 2，sizeof = 10",
                "why": "双引号中若显式夹带 '\\0' 或 '\\000'，strlen 提前截断。",
                "standardTag": "C99 标准",
            },
            {
                "label": "strcmp 返回值符号",
                "code": "strcmp(\"abc\", \"abd\") < 0\nstrcmp(\"abc\", \"abc\") == 0\nstrcmp(\"abd\", \"abc\") > 0",
                "tokenDiff": "仅判断与 0 的大小关系",
                "result": "负 / 0 / 正",
                "why": "C 标准只规定符号，不要硬判 == -1 或 == 1。",
                "standardTag": "C99 标准",
            },
            {
                "label": "防空串下溢的双指针回文",
                "code": "size_t len = strlen(s);\nif (len == 0) return 1;\nsize_t l = 0, r = len - 1;\nwhile (l < r) if (s[l++] != s[r--]) return 0;\nreturn 1;",
                "tokenDiff": "先判 len == 0 防止 0 - 1 下溢",
                "result": "空串与普通回文均安全返回 1",
                "why": "作业08 6-4 指针回文与作业08 5-2 回文填空通用写法。",
                "standardTag": "C99 标准",
            },
        ],
        "verifiedDemo": {
            "title": "实测内嵌 '\\0' 的 strlen/sizeof 与防空串下溢回文判定",
            "code": """#include <stdio.h>
#include <string.h>
int is_pal(const char *s) {
    size_t len = strlen(s);
    if (len == 0) return 1;
    size_t l = 0, r = len - 1;
    while (l < r) if (s[l++] != s[r--]) return 0;
    return 1;
}
int main(void) {
    char s[10] = "ab\\0cd";
    printf("strlen=%d, sizeof=%d, cmp=%d, pal_empty=%d, pal_level=%d\\n",
           (int)strlen(s), (int)sizeof(s), strcmp("abc", "abc"), is_pal(""), is_pal("level"));
    return 0;
}""",
            "expectedOutput": "strlen=2, sizeof=10, cmp=0, pal_empty=1, pal_level=1",
        },
    },
]

# Verify ALL 21 concept verifiedDemos via real TCC compiler RIGHT NOW!
print("Verifying all 21 concept verifiedDemo C snippets with local TCC...")
for c in CONCEPTS:
    demo = c["verifiedDemo"]
    actual = compile_and_run_c(demo["code"])
    if actual != demo["expectedOutput"]:
        raise AssertionError(
            f"Concept {c['id']} demo output mismatch!\nExpected: {demo['expectedOutput']!r}\nActual:   {actual!r}"
        )
    demo["verifiedStdout"] = actual
    demo["verifiedBy"] = "本地 TinyCC C99 预验证"
print(f"ALL {len(CONCEPTS)}/21 concept micro-labs COMPILED & MATCHED 100%!")

# ---------------------------------------------------------------------------
# 2. Load raw bank from pre-v2 backup so builds are 100% idempotent
# ---------------------------------------------------------------------------
if BACKUP_PATH.exists():
    bank = json.loads(BACKUP_PATH.read_text(encoding="utf-8"))
else:
    bank = json.loads(BANK_PATH.read_text(encoding="utf-8"))
    BACKUP_PATH.write_text(json.dumps(bank, ensure_ascii=False, indent=2), encoding="utf-8")

qs = bank["questions"]
qmap = {q["id"]: q for q in qs}

# ---------------------------------------------------------------------------
# 3. Apply ALL verified lab & snippet bug fixes (138/138 TCC AC!)
# ---------------------------------------------------------------------------
# 3.1 Sanitize curly quotes & fullwidth punctuation in ALL runnableSnippets (incl. q-0488!)
for q in qs:
    if q.get("runnableSnippet"):
        q["runnableSnippet"] = sanitize_c_code(q["runnableSnippet"])

# 3.2 Clear 7 intentionally non-runnable / ellipsis / infinite-recursion runnableSnippets
for bad_snip_id in ("q-0084", "q-0230", "q-0570", "q-0667", "q-0697", "q-0709", "q-0712"):
    if bad_snip_id in qmap:
        qmap[bad_snip_id]["runnableSnippet"] = ""

# 3.3 Fix q-0516 (作业08 6-1) missing ReadString implementation
if "q-0516" in qmap:
    jt = qmap["q-0516"]["judgeTemplate"]
    if "void ReadString( char s[] ); /* 由裁判实现，略去不表 */" in jt:
        shim = (
            "void ReadString( char s[] ) {\n"
            "    int i = 0, ch;\n"
            "    while ((ch = getchar()) != EOF && ch != '\\n' && ch != '\\r') {\n"
            "        if (i < MAXN - 1) s[i++] = (char)ch;\n"
            "    }\n"
            "    s[i] = '\\0';\n"
            "}"
        )
        qmap["q-0516"]["judgeTemplate"] = jt.replace("void ReadString( char s[] ); /* 由裁判实现，略去不表 */", shim)

# 3.4 Fix q-0095 (练习02 7-2) referenceCode
if "q-0095" in qmap:
    qmap["q-0095"]["referenceCode"] = (
        "#include <stdio.h>\n"
        "int main(void)\n{\n"
        "    printf(\"* * * *\\n * * *\\n  * *\\n   *\\n\");\n"
        "    return 0;\n"
        "}\n"
    )

# 3.5 Fix q-0097 (练习02 7-4) polluted PTA template stem & TP0
if "q-0097" in qmap:
    qmap["q-0097"]["stem"] = "本题要求读入 2 个整数 A 和 B，依次输出它们的和（A+B）、差（A-B）、积（A*B）与整除商（A/B），每个结果占一行。"
    if qmap["q-0097"].get("testpoints"):
        qmap["q-0097"]["testpoints"][0]["expectedOutput"] = "-281\n317\n-5382\n0"

# 3.6 Fix q-0303 (作业05 6-1) remove non-standard genlib.h/simpio.h & clean sample input comments
if "q-0303" in qmap:
    qmap["q-0303"]["judgeTemplate"] = "#include <stdio.h>\n#include <math.h>\n\n/* YOUR_CODE_HERE */\n"
    if qmap["q-0303"].get("testpoints"):
        qmap["q-0303"]["testpoints"][0]["input"] = "1000\n3\n0.025"

# 3.7 Fix q-0242..q-0245 (练习05 6-3..6-6) polluted PTA default template stems/judges/testpoints
if "q-0242" in qmap:
    qmap["q-0242"]["stem"] = "某单位拟用区间 [a, b] 内整数做员工的工号。由于部分员工忌讳数字 4，于是决定弃用所有含 4 的号码（例如：1894、1466），请实现函数 `int count(int a, int b)`，统计并返回闭区间 [a, b] 内可用的工作证号个数（1 <= a <= b <= 9999999）。"
    qmap["q-0242"]["judgeTemplate"] = "#include <stdio.h>\n\nint count(int a, int b);\n\nint main(void)\n{\n    int a, b;\n    scanf(\"%d%d\", &a, &b);\n    printf(\"count(%d,%d)=%d\\n\", a, b, count(a, b));\n    return 0;\n}\n\n/* YOUR_CODE_HERE */\n"
    qmap["q-0242"]["testpoints"] = [{"id": 0, "name": "样例 1", "input": "30 60", "expectedOutput": "count(30,60)=19", "score": 100}]

if "q-0243" in qmap:
    qmap["q-0243"]["stem"] = "本题要求实现函数 `void printStars(int n)`，用星号 `*` 输出一个直角在右下方的 n 行直角三角形（第 1 行 1 个星号右对齐，第 n 行 n 个星号）。参数 n 范围为 [1, 20]，超出范围时输出 `number=n, out of range`。"
    qmap["q-0243"]["judgeTemplate"] = "#include <stdio.h>\n\nvoid printStars(int n);\n\nint main(void)\n{\n    int n;\n    scanf(\"%d\", &n);\n    printStars(n);\n    return 0;\n}\n\n/* YOUR_CODE_HERE */\n"
    real_tps = [tp for tp in (qmap["q-0243"].get("testpoints") or []) if tp.get("input") != "21 2"]
    for idx, tp in enumerate(real_tps):
        tp["id"] = idx
    if real_tps:
        qmap["q-0243"]["testpoints"] = real_tps

if "q-0244" in qmap:
    qmap["q-0244"]["stem"] = "本题要求实现函数 `int splice(int n)`，将一个不小于 10 的整数 n 的中段数字去除，在一行中打印其最高位与最低位数字（中间无空格、换行结束），并返回去除的中段数字个数（例如 12345 打印 15 并返回 3）。"
    qmap["q-0244"]["judgeTemplate"] = "#include <stdio.h>\n\nint splice(int n);\n\nint main(void)\n{\n    int n;\n    scanf(\"%d\", &n);\n    printf(\"%d\\n\", splice(n));\n    return 0;\n}\n\n/* YOUR_CODE_HERE */\n"
    qmap["q-0244"]["testpoints"] = [{"id": 0, "name": "样例 1", "input": "310027", "expectedOutput": "37\n4", "score": 6}]

if "q-0245" in qmap:
    qmap["q-0245"]["stem"] = "本题要求实现函数 `int grade(int score, int threshold)`，将百分制成绩 score（0 <= score <= 100）转换为等级成绩 [0, 4]（>=90 返 0，80~89 返 1，70~79 返 2，60~69 返 3，<60 返 4）；若 score < threshold，须先在一行中打印 `Warning! <score> is too low!`（换行结束）。"
    qmap["q-0245"]["judgeTemplate"] = "#include <stdio.h>\n\nint grade(int score, int threshold);\n\nint main(void)\n{\n    int n, t, score;\n    scanf(\"%d%d\", &n, &t);\n    for (int i = 0; i < n; i++) {\n        scanf(\"%d\", &score);\n        printf(\"%c\\n\", 'A' + grade(score, t));\n    }\n    return 0;\n}\n\n/* YOUR_CODE_HERE */\n"
    qmap["q-0245"]["testpoints"] = [{"id": 0, "name": "样例 1", "input": "5 40\n100 85 26 56 73", "expectedOutput": "A\nB\nWarning! 26 is too low!\nE\nE\nC", "score": 6}]

# 3.8 Fix q-0439 (作业07 5-5) wrap bare code_blank template in C99-safe fgets+strcspn driver
if "q-0439" in qmap:
    qmap["q-0439"]["codeTemplate"] = (
        "#include <stdio.h>\n"
        "#include <string.h>\n\n"
        "int main(void) {\n"
        "    int i, j;\n"
        "    char str1[81], str2[81];\n"
        "    if (!fgets(str1, sizeof(str1), stdin)) return 0;\n"
        "    str1[strcspn(str1, \"\\r\\n\")] = '\\0';\n\n"
        "    i = j = 0;\n"
        "    while (str1[i] != '\\0') {\n"
        "        if {{BLANK_1}} {\n"
        "            {{BLANK_2}}\n"
        "            j++;\n"
        "        }\n"
        "        i++;\n"
        "    }\n"
        "    {{BLANK_3}}\n"
        "    puts(str2);\n"
        "    return 0;\n"
        "}\n"
    )

# Verify ALL fixed labs with TCC right now!
for fix_id in ("q-0516", "q-0095", "q-0097", "q-0303", "q-0242", "q-0243", "q-0244", "q-0245", "q-0439"):
    q = qmap[fix_id]
    if q["type"] == "coding":
        code = q["referenceCode"]
    elif q["type"] == "function":
        code = q["judgeTemplate"].replace("/* YOUR_CODE_HERE */", q["referenceCode"])
    else:
        code = q["codeTemplate"]
        for idx, ans in enumerate(q["answer"], 1):
            code = code.replace(f"{{{{BLANK_{idx}}}}}", str(ans))
    for tp in q["testpoints"]:
        got = compile_and_run_c(code, tp["input"])
        exp = tp["expectedOutput"].strip().replace("\r\n", "\n")
        assert got == exp, f"Fix check failed for {fix_id} tp={tp['id']}: got={got!r}, exp={exp!r}"
print("ALL 9 fixed labs (incl. 练习05 6-3..6-6, 作业07 5-5, 作业08 6-1) VERIFIED 100% PASS via TCC!")

# ---------------------------------------------------------------------------
# 4. Improved Exact Deduplication (strips ```c fence tags & ~, prevents template collisions!)
# ---------------------------------------------------------------------------
def norm_text(s: str) -> str:
    s = s or ""
    # Strip markdown code-fence language tags (```c, ```{c}, ```) cleanly before normalizing
    s = re.sub(r"`{3,}[ \t]*\{?[a-zA-Z0-9_+#-]*\}?", "", s)
    s = s.lower()
    s = re.sub(r"\s+", "", s)
    s = re.sub(r"[，。、：；！？（）()\[\]{}“”\"'`·…—\-_,.:;!?~～]", "", s)
    return s

def norm_code(s: str) -> str:
    s = sanitize_c_code(s or "")
    s = re.sub(r"//.*", "", s)
    s = re.sub(r"/\*.*?\*/", "", s, flags=re.S)
    s = re.sub(r"\s+", "", s)
    return s

by_fp = collections.defaultdict(list)
for q in qs:
    opts = "|".join(norm_text(o.get("text", "") if isinstance(o, dict) else str(o)) for o in (q.get("options") or []))
    # For coding/function/code_blank include title + interfaceSpec so distinct labs NEVER collide
    lab_sig = norm_text(q.get("title", "")) if q["type"] in ("coding", "function", "code_blank") else ""
    fp = (q["type"], norm_text(q.get("stem", "")), norm_code(q.get("codeTemplate", "")), opts, lab_sig)
    by_fp[fp].append(q)

dup_groups = []
for fp, grp in by_fp.items():
    if len(grp) > 1:
        grp_sorted = sorted(grp, key=lambda x: (-len(x.get("explanation") or ""), x["setOrder"], x["num"]))
        canon = grp_sorted[0]
        ids = [x["id"] for x in grp_sorted]
        occ = [{"id": x["id"], "setKey": x["setKey"], "label": x["label"]} for x in grp_sorted]
        for x in grp_sorted:
            x["canonicalId"] = canon["id"]
            x["duplicateIds"] = ids
        dup_groups.append({
            "canonicalId": canon["id"],
            "ids": ids,
            "occurrences": occ,
            "type": canon["type"],
            "preview": (canon.get("stem") or canon.get("title") or "").replace("\n", " ")[:72],
        })
    else:
        q = grp[0]
        q["canonicalId"] = q["id"]
        q["duplicateIds"] = [q["id"]]

# Check 0 answer conflicts inside exact duplicates
for g in dup_groups:
    ans_set = {json.dumps(qmap[i].get("answer"), ensure_ascii=False, sort_keys=True) for i in g["ids"]}
    assert len(ans_set) == 1, f"Answer conflict in dup group {g['ids']}: {ans_set}"

# ---------------------------------------------------------------------------
# 5. Accurate Concept Classification (All 7 Systemic Bugs Fixed!)
# ---------------------------------------------------------------------------
def kw(pattern: str) -> str:
    """CJK-safe ASCII word boundary wrapper (fixes Python3 Unicode \\b bug against Chinese text)."""
    return rf"(?<![A-Za-z0-9_])(?:{pattern})(?![A-Za-z0-9_])"

def strip_string_literals(s: str) -> str:
    return re.sub(r'"(?:\\.|[^"\\])*"', '""', s or "")

EXPLICIT_PINS = {
    # Struct labs
    "q-0129": "u_struct_access",
    "q-0643": "u_struct_access", "q-0644": "u_struct_access",
    "q-0645": "u_struct_access", "q-0646": "u_struct_access",
    "q-0647": "u_struct_access", "q-0648": "u_struct_access",
    "q-0649": "u_struct_access",
    # Struct memory / alignment / union contrast (HW10)
    "q-0597": "u_union_enum_align", "q-0604": "u_union_enum_align",
    "q-0625": "u_union_enum_align", "q-0627": "u_union_enum_align", "q-0642": "u_union_enum_align",
    # Recursion labs & rescued theory
    "q-0534": "u_rec_linear", "q-0664": "u_rec_linear",
    "q-0716": "u_rec_linear", "q-0717": "u_rec_linear", "q-0718": "u_rec_linear",
    "q-0767": "u_rec_linear", "q-0769": "u_rec_linear",
    "q-0688": "u_rec_linear", "q-0695": "u_rec_linear", "q-0759": "u_rec_linear",
    "q-0665": "u_rec_branch", "q-0719": "u_rec_branch", "q-0720": "u_rec_branch",
    "q-0721": "u_rec_branch", "q-0722": "u_rec_branch", "q-0723": "u_rec_branch",
    "q-0766": "u_rec_branch", "q-0768": "u_rec_branch",
    "q-0692": "u_rec_branch", "q-0744": "u_rec_branch", "q-0745": "u_rec_branch", "q-0691": "u_rec_branch",
    # Pointer labs & rescued theory
    "q-0436": "u_ptr_arr_str",
    "q-0511": "u_ptr_param_mem",
    "q-0516": "u_ptr_arr_str", "q-0517": "u_ptr_arr_str", "q-0518": "u_ptr_param_mem",
    "q-0519": "u_strings_nul", "q-0520": "u_ptr_arr_str",
    "q-0584": "u_ptr_param_mem", "q-0585": "u_ptr_param_mem", "q-0586": "u_ptr_param_mem",
    "q-0587": "u_arr1d_algo", "q-0588": "u_ptr_ops",
    "q-0663": "u_ptr_arr_str", "q-0666": "u_ptr_arr_str",
    "q-0542": "u_ptr_param_mem", "q-0547": "u_ptr_param_mem", "q-0548": "u_ptr_param_mem", "q-0742": "u_ptr_param_mem",
    "q-0465": "u_ptr_param_mem",
    # Rescued early labs & audited fixes from GPT-6.3 & Antigravity Auditor
    "q-0094": "u_types_io", "q-0095": "u_types_io", "q-0096": "u_types_io",
    "q-0097": "u_types_io", "q-0098": "u_types_io", "q-0099": "u_types_io",
    "q-0301": "u_types_io", "q-0304": "u_types_io",
    "q-0089": "u_if_ternary", "q-0091": "u_if_ternary", "q-0077": "u_if_ternary",
    "q-0133": "u_if_ternary", "q-0134": "u_if_ternary", "q-0135": "u_if_ternary", "q-0136": "u_if_ternary",
    "q-0128": "u_switch_fall", "q-0130": "u_switch_fall", "q-0177": "u_switch_fall",
    "q-0105": "u_switch_fall", "q-0112": "u_switch_fall", "q-0115": "u_switch_fall",
    "q-0117": "u_switch_fall", "q-0118": "u_switch_fall", "q-0119": "u_switch_fall", "q-0121": "u_switch_fall",
    "q-0088": "u_loops_exit", "q-0090": "u_loops_exit", "q-0092": "u_loops_exit", "q-0093": "u_loops_exit",
    "q-0175": "u_loops_exit", "q-0176": "u_loops_exit", "q-0178": "u_loops_exit", "q-0179": "u_loops_exit",
    "q-0180": "u_loops_exit", "q-0181": "u_loops_exit", "q-0182": "u_loops_exit", "q-0183": "u_loops_exit",
    "q-0184": "u_loops_exit", "q-0185": "u_loops_exit", "q-0303": "u_loops_exit", "q-0653": "u_loops_exit",
    "q-0024": "u_loops_exit", "q-0044": "u_loops_exit", "q-0082": "u_loops_exit", "q-0084": "u_loops_exit",
    "q-0158": "u_loops_exit", "q-0165": "u_loops_exit", "q-0168": "u_loops_exit", "q-0169": "u_loops_exit", "q-0171": "u_loops_exit",
    "q-0137": "u_arr1d_algo", "q-0351": "u_arr1d_algo", "q-0442": "u_arr1d_algo",
    "q-0309": "u_arr2d_spiral", "q-0407": "u_arr2d_spiral", "q-0408": "u_arr2d_spiral", "q-0411": "u_arr2d_spiral",
    "q-0413": "u_arr2d_spiral", "q-0589": "u_arr2d_spiral", "q-0662": "u_arr2d_spiral",
    "q-0386": "u_ident_const", "q-0055": "u_ident_const", "q-0019": "u_ident_const", "q-0202": "u_ident_const",
    "q-0415": "u_strings_nul", "q-0416": "u_strings_nul", "q-0422": "u_strings_nul", "q-0423": "u_strings_nul",
    "q-0444": "u_strings_nul", "q-0512": "u_strings_nul", "q-0576": "u_strings_nul", "q-0578": "u_strings_nul",
    "q-0063": "u_logic_rel", "q-0065": "u_logic_rel", "q-0296": "u_logic_rel",
    "q-0255": "u_prec_div_assign", "q-0256": "u_prec_div_assign", "q-0268": "u_prec_div_assign",
    "q-0269": "u_prec_div_assign", "q-0087": "u_prec_div_assign",
    "q-0030": "u_types_io", "q-0031": "u_types_io", "q-0032": "u_types_io", "q-0068": "u_types_io",
    "q-0070": "u_types_io", "q-0071": "u_types_io", "q-0072": "u_types_io", "q-0073": "u_types_io", "q-0278": "u_types_io",
    "q-0207": "u_func_pass", "q-0230": "u_func_pass", "q-0231": "u_func_pass", "q-0242": "u_func_pass",
    "q-0243": "u_func_pass", "q-0244": "u_func_pass", "q-0245": "u_func_pass", "q-0730": "u_func_pass",
    "q-0731": "u_func_pass", "q-0755": "u_func_pass", "q-0756": "u_func_pass", "q-0760": "u_func_pass",
    "q-0762": "u_func_pass", "q-0764": "u_func_pass",
    "q-0215": "u_scope_static", "q-0679": "u_scope_static", "q-0680": "u_scope_static",
    "q-0699": "u_scope_static", "q-0715": "u_scope_static", "q-0757": "u_scope_static", "q-0765": "u_scope_static",
}

def classify_question(q: dict) -> str:
    if q["id"] in EXPLICIT_PINS:
        return EXPLICIT_PINS[q["id"]]

    title = q.get("title") or ""
    stem = q.get("stem") or ""
    opts = " ".join(o.get("text", "") if isinstance(o, dict) else str(o) for o in (q.get("options") or []))
    code_tpl = q.get("codeTemplate") or ""
    # NEVER concatenate explanation prose (prevents B1 distractor leaks!)
    primary = f"{title}\n{stem}\n{opts}\n{code_tpl}"
    primary_nostr = strip_string_literals(primary)
    primary_nomain = re.sub(r"int\s+main\s*\(\s*void\s*\)", "int main()", primary_nostr)

    # 1. Macros (title + stem + opts only, never #define N 10 in lab templates)
    if q["setKey"] == "题集1" or re.search(r"#define|宏定义|宏替换|带参宏|条件编译|#ifdef|#ifndef|#undef", f"{title}\n{stem}\n{opts}"):
        if q["type"] not in ("code_blank", "coding", "function"):
            return "u_macros_trap"

    # 2. Linked list (strict structural pointer syntax only!)
    if re.search(r"链表|头结点|头插|尾插|->\s*next(?![A-Za-z0-9_])|struct\s+\w+\s*\*\s*next", primary_nostr):
        return "u_linked_list"

    # 3. Union / Enum / Struct
    if re.search(kw(r"union|enum") + r"|共用体|联合体|字节对齐|内存对齐|枚举类型|枚举常量", primary_nostr):
        return "u_union_enum_align"
    if re.search(kw(r"struct") + r"|结构体|typedef\s+struct|[A-Za-z_]\w*\s*->\s*[A-Za-z_]", primary_nostr):
        return "u_struct_access"

    # 4. Recursion
    if re.search(r"递归|recurs|汉诺塔|hanoi|斐波那契|fabonacci|fibonacci|勒让德|legendre|ackerm", primary, re.I):
        if re.search(r"汉诺塔|hanoi|斐波那契|fabonacci|fibonacci|勒让德|legendre|ackerm|二进制|转.*字符串|报数", primary, re.I):
            return "u_rec_branch"
        return "u_rec_linear"

    # 5. Scope / static BEFORE pointers
    if re.search(kw(r"static|extern|auto") + r"|静态局部|全局变量|局部变量|作用域|生存期|外部变量", primary_nostr):
        return "u_scope_static"

    # 6. Switch BEFORE functions/loops
    if re.search(kw(r"switch|case|default"), primary_nostr):
        return "u_switch_fall"

    # 7. Pointers
    if re.search(kw(r"malloc|calloc|free|realloc") + r"|动态内存|形参.*指针|返回指针", primary_nostr):
        return "u_ptr_param_mem"
    if re.search(r"数组指针|指针数组|int\s*\(\*p\)|int\s*\*p\[|char\s*\*|指向.*数组|指向.*字符串|行指针", primary_nostr):
        return "u_ptr_arr_str"
    if re.search(r"指针|\*\+\+p|\*p\+\+|\(\*p\)\+\+|\+\+\*p|解引用|野指针|地址传递|int\s*\*", primary_nostr):
        return "u_ptr_ops"

    # 8. 2D Arrays, Strings & 1D Arrays
    if re.search(r"二维数组|矩阵|螺旋|对角线|转置|[a-zA-Z_]\w*\[\d*\]\[\d+\]", primary_nostr):
        return "u_arr2d_spiral"
    if re.search(r"字符串|strlen|strcpy|strcmp|strcat|'\\0'|回文|字符数组|gets|fgets|恺撒", primary):
        return "u_strings_nul"
    if re.search(r"数组|下标|越界|冒泡|选择排序|二分查找|折半|逆置", primary):
        return "u_arr1d_algo"

    # 9. Loops & If/Else
    if re.search(kw(r"continue|break|while|for") + r"|do\s*\{|循环|素数|水仙花|阶乘|求和|金字塔|菱形|三角形", primary_nostr):
        return "u_loops_exit"
    if re.search(kw(r"if|else") + r"|分段函数|条件运算符|\?.*:", primary_nostr):
        return "u_if_ternary"

    # 10. Functions (without matching main(void)!)
    if re.search(r"函数声明|函数定义|形参|实参|函数调用|值传递|返回类型|自定义函数|" + kw(r"return|void"), primary_nomain):
        return "u_func_pass"

    # 11. Basics & Expressions (match printf/scanf BEFORE modulo %)
    if re.search(r"标识符|关键字|保留字|注释|029|八进制|十六进制|转义|字符常量|大小写", primary):
        return "u_ident_const"
    if re.search(r"printf|scanf|getchar|putchar|%\d*\.?\d*[dfcs]|unsigned|溢出|ascii|float|double|sizeof", primary, re.I):
        return "u_types_io"
    if re.search(r"5>3>1|8>6>3|&&|\|\||!x|==\s*0|逻辑|关系表达式|短路", primary):
        return "u_logic_rel"
    if re.search(r"优先级|结合性|10/4|取余|整除|a\+=|逗号|赋值运算|\s%\s", primary_nostr):
        return "u_prec_div_assign"
    return "u_types_io"

# Load curated 35 real PTA sibling groups from Antigravity Auditor!
siblings_raw = json.loads(SIBLINGS_PATH.read_text(encoding="utf-8"))
SIBLING_GROUPS = siblings_raw["groups"]

# Ensure every question in a sibling group lives in that sibling group's target conceptId!
for sg in SIBLING_GROUPS:
    for qid in sg["questionIds"]:
        assert qid in qmap, f"Sibling group {sg['id']} references unknown ID {qid}"
        EXPLICIT_PINS.setdefault(qid, sg["conceptId"])

concept_to_chapter = {c["id"]: c["chapterId"] for c in CONCEPTS}
chapter_to_topic = {ch["id"]: ch["topicName"] for ch in CHAPTERS}
concept_buckets = collections.defaultdict(list)

# Ordered Quiz Lab Tracks (synchronized archetypes & questionIds per GPT-6.3!)
QUIZ_LAB_TRACKS = [
    {
        "id": "track_struct",
        "title": "结构体上机专项",
        "shortTitle": "结构体",
        "accent": "forest",
        "examHint": "12/23 小测上机必考 1 题（极易考结构体数组极值或排序，严防换行符吃空行）",
        "topTraps": [
            "scanf 与整行输入混用导致吞空行（应先清空当前行换行符再 fgets）",
            "打擂台求极值初值写错，或遗漏并列处理规则",
            "排序只交换关键字字段导致其余字段错位（同类型 struct 应直接整体交换）",
        ],
        "archetypes": [
            {
                "name": "结构体值返回与指针数组遍历",
                "pattern": "函数返回 struct（复数积/和），指针 p++ 扫描结构体数组统计等级",
                "questionIds": ["q-0643", "q-0644", "q-0129"],
            },
            {
                "name": "结构体数组扫描、均值与极值",
                "pattern": "多字段结构体读入（带空格书名先清换行）、二次遍历与打擂台",
                "questionIds": ["q-0647", "q-0648", "q-0649", "q-0645"],
            },
            {
                "name": "结构体数组按关键字排序",
                "pattern": "按生日/成绩排序，同类型 struct 直接整体赋值交换",
                "questionIds": ["q-0646"],
            },
        ],
        "questionIds": ["q-0643", "q-0644", "q-0129", "q-0647", "q-0648", "q-0649", "q-0645", "q-0646"],
    },
    {
        "id": "track_recursion",
        "title": "递归函数上机专项",
        "shortTitle": "递归函数",
        "accent": "amber",
        "examHint": "12/23 小测上机必考 1 题（以函数题为主，务必核查基准出口与返回类型）",
        "topTraps": [
            "遗漏 n=0 或 n=1 基准出口，或参数未朝出口单调收敛",
            "递归分支漏写 return、误用整数除法或返回类型溢出",
            "递归前后打印顺序写反，或未核对原题分段公式（如 PTA P(n,x) 不含 *x）",
        ],
        "archetypes": [
            {
                "name": "基础线性递推与 GCD",
                "pattern": "基准条件 + 递减度量（求和、阶乘、线性幂、欧几里得余数、积分/弹药）",
                "questionIds": ["q-0716", "q-0717", "q-0718", "q-0534", "q-0664", "q-0767", "q-0769"],
            },
            {
                "name": "调用栈回溯输出",
                "pattern": "先递归拆高位、弹栈时再打印低位（十进制转二进制、整数转字符串）",
                "questionIds": ["q-0722", "q-0665"],
            },
            {
                "name": "多分支递推与双出口",
                "pattern": "Fibonacci 双版本、PTA P(n,x)、Ackermann(m,n)、汉诺塔、士兵报数",
                "questionIds": ["q-0720", "q-0766", "q-0721", "q-0719", "q-0723", "q-0768"],
            },
        ],
        "questionIds": [
            "q-0716", "q-0717", "q-0718", "q-0534", "q-0664", "q-0767", "q-0769",
            "q-0722", "q-0665",
            "q-0720", "q-0766", "q-0721", "q-0719", "q-0723", "q-0768",
        ],
    },
    {
        "id": "track_pointer",
        "title": "指针上机专项",
        "shortTitle": "指针",
        "accent": "cobalt",
        "examHint": "12/23 小测上机必考 1 题（多为函数题或指针操作编程题，核查 *p 写回与 '\\0'）",
        "topTraps": [
            "只修改形参指针副本而没有通过 *p 写回主调变量（或忽略 a==b 同址别名）",
            "混淆 *p++ 与 (*p)++，或在闭区间遍历中漏写 p <= to / 越界解引用",
            "字符指针复制后忘记补写 '\\0' 结束符，或破坏了需要返回的首地址",
        ],
        "archetypes": [
            {
                "name": "指针形参回写与区间统计",
                "pattern": "通过 int *pa, int *pb 写回交换结果或一次回传区间极值",
                "questionIds": ["q-0511", "q-0518", "q-0585", "q-0586", "q-0584"],
            },
            {
                "name": "指针原地逆置、排序与行指针",
                "pattern": "用 *(p+i) 与双指针 left/right 完成翻转、冒泡与二维行最大值",
                "questionIds": ["q-0588", "q-0587", "q-0436"],
            },
            {
                "name": "字符指针切片、连接、回文与加密",
                "pattern": "移动 char *p 定位起止位，注意越界空串与 '\\0' 封尾",
                "questionIds": ["q-0516", "q-0517", "q-0519", "q-0520", "q-0663", "q-0666"],
            },
        ],
        "questionIds": [
            "q-0511", "q-0518", "q-0585", "q-0586", "q-0584",
            "q-0588", "q-0587", "q-0436",
            "q-0516", "q-0517", "q-0519", "q-0520", "q-0663", "q-0666",
        ],
    },
]

ptr_set = set(QUIZ_LAB_TRACKS[2]["questionIds"])
rec_set = set(QUIZ_LAB_TRACKS[1]["questionIds"])
str_set = set(QUIZ_LAB_TRACKS[0]["questionIds"])

for q in qs:
    cid = classify_question(q)
    q["conceptId"] = cid
    ch_id = concept_to_chapter[cid]
    if cid == "u_macros_trap":
        q["topic"] = "宏与预处理"
    elif q["id"] != "q-0765":
        q["topic"] = chapter_to_topic[ch_id]

    if q["id"] in ptr_set:
        q["quizRole"] = "quiz_lab_pointer"
    elif q["id"] in rec_set:
        q["quizRole"] = "quiz_lab_recursion"
    elif q["id"] in str_set:
        q["quizRole"] = "quiz_lab_struct"
    elif q["type"] in ("tf", "single", "multi", "blank"):
        q["quizRole"] = "quiz_theory"
    else:
        q["quizRole"] = "final_lab"

    concept_buckets[cid].append(q)

# Sync duplicate siblings to canonical question's conceptId
for g in dup_groups:
    canon_cid = qmap[g["canonicalId"]]["conceptId"]
    for qid in g["ids"]:
        if qmap[qid]["conceptId"] != canon_cid:
            old_cid = qmap[qid]["conceptId"]
            concept_buckets[old_cid] = [x for x in concept_buckets[old_cid] if x["id"] != qid]
            qmap[qid]["conceptId"] = canon_cid
            concept_buckets[canon_cid].append(qmap[qid])

# Validate all sibling group IDs are canonical!
for sg in SIBLING_GROUPS:
    sg["questionIds"] = [qmap[qid]["canonicalId"] for qid in sg["questionIds"]]
    # Deduplicate in order if any canonicalized together
    seen = set()
    clean_ids = []
    for qid in sg["questionIds"]:
        if qid not in seen:
            seen.add(qid)
            clean_ids.append(qid)
    sg["questionIds"] = clean_ids
    assert len(clean_ids) >= 2, f"Sibling group {sg['id']} collapsed below 2 items!"

# Populate each concept
sg_by_concept = collections.defaultdict(list)
for sg in SIBLING_GROUPS:
    sg_by_concept[sg["conceptId"]].append(sg["id"])

for c in CONCEPTS:
    items = concept_buckets[c["id"]]
    canon_items = [x for x in items if x["canonicalId"] == x["id"]]
    type_rank = {"tf": 0, "single": 1, "multi": 2, "blank": 3, "code_blank": 4, "function": 5, "coding": 6}
    canon_items.sort(key=lambda x: (type_rank.get(x["type"], 9), x["setOrder"], x["num"]))
    c["rawQuestionCount"] = len(items)
    c["uniqueQuestionCount"] = len(canon_items)
    c["foldedDuplicateCount"] = len(items) - len(canon_items)
    c["canonicalQuestionIds"] = [x["id"] for x in canon_items]
    c["labQuestionIds"] = [x["id"] for x in canon_items if x["type"] in ("code_blank", "function", "coding")]
    c["siblingGroupIds"] = sg_by_concept[c["id"]]

# ---------------------------------------------------------------------------
# 6. Honest, Provenance-Layered Exam Dossier (Verified from 12-14 & 12-15)
# ---------------------------------------------------------------------------
EXAM_DOSSIER = {
    "course": "浙江大学 2026 秋冬 · C 程序设计基础（CS1002G · 3 学分）",
    "teacher": "倪王泽",
    "ta": "郑启楠",
    "nextQuiz": {
        "title": "本学期最后一次阶段测试（小测 4）",
        "date": "2026-12-23",
        "timeText": "2026 年 12 月 23 日（周三实验课第 7–8 节 · 紫金港机房）",
        "source": "范围来自助教郑启楠 12 月 14 日 23:24 钉钉群公告；模拟时长与题量参考 PTA 阶段测试 3 历史结构",
        "theoryScope": "考察课程全部内容（本站模拟参考阶段测试 3 理论结构：40 分钟 · 20 判断 + 10 单选 + 3 程序填空）",
        "labScope": "明确考察 3 题：结构体 1 题、递归函数 1 题、指针 1 题（本站模拟参考阶段测试 3 编程结构：30 分钟 · 2 函数 + 1 编程）",
    },
    "finalExam": {
        "title": "期末闭卷机考",
        "date": "2027-01-15",
        "timeText": "2027 年 1 月 15 日（周五）13:00–15:00（紫金港机房 · Dev-C++ 6.5 / MinGW GCC 10.2）",
        "grading": "平时成绩 50%（12 次作业 + 10 次练习 + 4 次小测）+ 期末机考 50%",
        "structure": "40 分钟理论闭卷（理论成绩有学校统一最低要求，请以课程通知为准）+ 80 分钟实验上机（2 道程序填空题 + 1 道编程题）",
        "scope": "覆盖本学期全部授课内容（含数组、指针、结构体、递归、宏等）；不考多文件大工程拆分。",
    },
    "upcomingSchedule": [
        {"date": "2026 年 12 月 22 日（周二 1–2 节）", "event": "全学期知识点总回顾课（倪王泽）", "sourceType": "课堂记录"},
        {"date": "2026 年 12 月 23 日（周三 7–8 节）", "event": "最后一次小测：全册理论 + 结构体 / 递归 / 指针各 1 题", "sourceType": "课程公告"},
        {"date": "2026 年 12 月 29 日（周二 1–2 节）", "event": "考前线下答疑课", "sourceType": "课堂记录"},
        {"date": "2027 年 1 月 3 日 07:59", "event": "全部 12 次作业、10 次练习最终截止（有遗漏请在截止前联系助教）", "sourceType": "课程公告"},
        {"date": "2027 年 1 月 15 日 13:00–15:00", "event": "《C 程序设计基础》期末闭卷机考", "sourceType": "教务安排"},
    ],
    "lecture1215Highlights": [
        {
            "title": "兄弟班近期真题复盘（12/15 课堂记录）",
            "detail": "倪老师带看了兄弟班近期三道上机题：第 1 题为简单保底题（3 个整数排序，建议拿到卷子先通览并稳拿保底分）；第 2 题为级数求和（老师举例说明若直接调 pow 与阶乘在大规模测试点上可能超时，可用递推关系避免重复计算）；第 3 题为顺时针螺旋矩阵输出（二维数组 + 已访问标记数组 + 方向切换）。",
        },
        {
            "title": "程序填空题破题思路与课堂演练",
            "detail": "若一眼看不出空里填什么，先按题目功能用自己的思路写一遍，再对比命题人的精简写法反推空格。课堂重点演练了「3000 以内亲密数（!(a%i) 与 a<b 去重）」、「交替行排序（第 0 行升序、三目条件嵌入 if）」与「作业 12 · 5-2 填空大闯关」。",
        },
        {
            "title": "考场高频失误清单",
            "detail": "C 语言乘法必须写 *（不能写成 2x）；理论题严防把赋值 if (k = 0) 看成 ==；填空题严格遵循输出格式勿多打空格；printf(\"%5.3f\") 超宽按原样输出、不足左补空格；&& 优先级高于 ||。",
        },
    ],
}

topic_counts = collections.Counter(q["topic"] for q in qs)
bank["meta"]["topicCounts"] = dict(topic_counts)
bank["meta"]["uniqueQuestions"] = sum(1 for q in qs if q["canonicalId"] == q["id"])
bank["meta"]["duplicateGroups"] = len(dup_groups)
bank["meta"]["conceptCount"] = len(CONCEPTS)

study_graph = {
    "meta": {
        "totalRawQuestions": len(qs),
        "totalUniqueQuestions": bank["meta"]["uniqueQuestions"],
        "foldedDuplicates": len(qs) - bank["meta"]["uniqueQuestions"],
        "duplicateGroupCount": len(dup_groups),
        "chapterCount": len(CHAPTERS),
        "conceptCount": len(CONCEPTS),
        "siblingGroupCount": len(SIBLING_GROUPS),
        "compilerVerified": True,
        "semanticAuditedBy": "GPT-6.3 (gpt-6.3-astra) + TinyCC C99 + Independent PTA Auditor",
    },
    "chapters": CHAPTERS,
    "concepts": CONCEPTS,
    "siblingGroups": SIBLING_GROUPS,
    "quizLabTracks": QUIZ_LAB_TRACKS,
    "duplicateGroups": dup_groups,
    "examDossier": EXAM_DOSSIER,
}

# Verify 100% canonical coverage, 0 orphans!
covered_ids = {qid for c in CONCEPTS for qid in c["canonicalQuestionIds"]}
all_canon_ids = {q["id"] for q in qs if q["canonicalId"] == q["id"]}
assert covered_ids == all_canon_ids, f"Mismatch! missing={len(all_canon_ids - covered_ids)}, extra={len(covered_ids - all_canon_ids)}"

BANK_PATH.write_text(json.dumps(bank, ensure_ascii=False, indent=2), encoding="utf-8")
GRAPH_PATH.write_text(json.dumps(study_graph, ensure_ascii=False, indent=2), encoding="utf-8")
shutil.rmtree(TMP_ROOT, ignore_errors=True)

print(f"\nSUCCESS v2! Wrote audited bank.json & study-graph.json:")
print(f"  Raw={len(qs)} -> Unique={bank['meta']['uniqueQuestions']} (folded {len(qs) - bank['meta']['uniqueQuestions']} exact duplicates in {len(dup_groups)} groups)")
print(f"  Chapters={len(CHAPTERS)}, Concepts={len(CONCEPTS)}, Curated Real PTA Sibling Groups={len(SIBLING_GROUPS)}")
for c in CONCEPTS:
    print(f"  {c['id']:18s} | uniq={c['uniqueQuestionCount']:3d} | labs={len(c['labQuestionIds']):2d} | sibs={len(c['siblingGroupIds'])} | {c['title']}")
