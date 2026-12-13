export interface CheatSection {
  id: string;
  title: string;
  badge: string;
  summary: string;
  markdown: string;
}

export const CHEATSHEET_SECTIONS: CheatSection[] = [
  {
    id: 'precedence',
    title: '运算符优先级与结合性（从高到低）',
    badge: '必考陷阱',
    summary: '单目、三目、赋值右结合，其余全部左结合；关系高于判等，按位与/异或/或高于逻辑与/或，逗号最低。',
    markdown: `1. **括号与成员（左→右）**：\`()\` \`[]\` \`.\` \`->\` 后置 \`++\` \`--\`
2. **单目运算（右→左）**：前置 \`++\` \`--\` \`!\` \`~\` \`+\` \`-\` \`*\`(解引用) \`&\`(取地址) \`sizeof\` \`(类型)\`
   - 经典陷阱：\`*p++\` 等价于 \`*(p++)\`（先取 \`*p\` 再移动指针）；\`(*p)++\` 才是将所指变量加 1。
3. **算术（左→右）**：先 \`* / %\`，后 \`+ -\`（\`%\` 两侧必须是整型；整数除法截断向零取整）
4. **移位（左→右）**：\`<<\` \`>>\`（优先级低于加减！）
5. **关系（左→右）**：\`< <= > >=\` 高于 \`== !=\`
   - 经典陷阱：\`5 > 3 > 1\` 先算 \`5 > 3\` 得 \`1\`，再算 \`1 > 1\` 得 \`0\`；判断区间必须写 \`a <= x && x <= b\`。
6. **位运算（左→右）**：\`&\` > \`^\` > \`|\`（优先级**低于** \`==\` 和 \`!=\`！写位掩码务必加括号：\`(x & 1) == 0\`）
7. **逻辑运算（左→右）**：\`&&\` > \`||\`（**短路求值**：\`&&\` 左假不求右，\`||\` 左真不求右）
8. **条件三目（右→左）**：\`? :\`
9. **赋值（右→左）**：\`=\` \`+=\` \`-=\` \`*=\` \`/=\` \`%=\`
10. **逗号（左→右）**：\`,\`（值为最右侧表达式的值，优先级全表最低；\`a = 3, 5\` 中 \`a\` 为 3，整个表达式值为 5）`,
  },
  {
    id: 'pointers',
    title: '指针宣言螺旋法则 & 数组/函数指针辨析',
    badge: '重难点',
    summary: '先看变量名右侧，再看左侧，遇括号先出括号。彻底区分指针数组 vs 数组指针。',
    markdown: `\`\`\`c
int *p;            // 指向 int 的指针
int *p[5];         // 指针数组：p 是含 5 个元素的数组，每个元素是 int *
int (*p)[5];       // 数组指针：p 是指针，指向含 5 个 int 的一维数组（步长 5*sizeof(int)）
int *f(int);       // 返回 int* 的函数
int (*fp)(int);    // 函数指针：指向参数为 int、返回 int 的函数
const char *s;     // 指向常量的指针：不能改 *s，但可以改 s 指向别处
char *const s;     // 指针常量：不能改 s，但可以改 *s
\`\`\`

**指针运算黄金铁律：**
- 指针 **不能相加**（\`p1 + p2\` 非法），也不能乘除；
- 指向**同一数组**的两指针可以相减：\`p2 - p1\` 得到的是**相差的元素个数**（不是字节数！）；
- \`a[i]\` $\\equiv$ \`*(a + i)\` $\\equiv$ \`p[i]\` $\\equiv$ \`*(p + i)\`；数组名 \`a\` 是地址常量，**不能**做 \`a++\` 或 \`a = p\`；
- 二维数组 \`int a[3][4]\` 中：\`a[i][j]\` $\\equiv$ \`*(*(a + i) + j)\`，\`a + 1\` 跳过一整行（4 个 int），\`&a[0][0] + 1\` 跳过 1 个 int；
- **严禁返回局部非 static 变量的地址**（函数返回后栈帧销毁，成为悬垂指针）。`,
  },
  {
    id: 'strings',
    title: '字符串、stdio 与常用标准库速查',
    badge: '高频实战',
    summary: '牢记 \'\\0\' 占 1 字节、strcmp 返回正负零而非布尔、scanf 与 getchar 换行残留。',
    markdown: `\`\`\`c
// <string.h>
size_t strlen(const char *s);         // 不含 '\\0' 的有效长度；sizeof("hello") == 6
char  *strcpy(char *dst, const char *src); // 复制含 '\\0'，dst 须有足够可写空间
char  *strcat(char *dst, const char *src); // 追加到 dst 末尾
int    strcmp(const char *a, const char *b); // 相等返回 0，a<b 返回负数，a>b 返回正数
int    strncmp(const char *a, const char *b, size_t n);

// <ctype.h>
isalpha(c) / isdigit(c) / isupper(c) / islower(c) / isspace(c) / tolower(c) / toupper(c)

// <stdlib.h>
int *p = (int *)malloc(n * sizeof(int)); // 申请 n 个 int，用完 free(p); p = NULL;
\`\`\`

**输入输出避坑：**
- \`scanf("%s", s)\` 遇空格/制表符/换行即停；读含空格整行用 \`fgets(s, sizeof(s), stdin)\` 并去掉末尾 \`'\\n'\`；
- \`scanf("%d", &n)\` 后紧跟 \`getchar()\` 或 \`scanf("%c", &ch)\` 时，缓冲区残留 \`'\\n'\`！可在 \`%c\` 前加空格 \`scanf(" %c", &ch)\` 或先调用 \`getchar()\` 吃掉换行；
- 字符数组初始化 \`char s[] = "hi";\` 占 **3** 字节；\`char s[10] = "hi";\` 剩余全补 \`'\\0'\`；\`char *p = "hi";\` 指向**只读常量区**，绝不可写 \`p[0] = 'H'\`！`,
  },
  {
    id: 'struct_list',
    title: '结构体对齐、指针成员与单链表标准模板',
    badge: '压轴高频',
    summary: '点号用于结构体变量，箭头用于结构体指针；链表操作务必先保存 next 再断链。',
    markdown: `**成员访问等价写法：** 若 \`struct Node x, *p = &x;\`，则 \`x.val\` $\\equiv$ \`(*p).val\` $\\equiv$ \`p->val\`（注意 \`.\` 优先级高于 \`*\`，写 \`*p.val\` 会编译报错！）。

**结构体内存对齐速算（sizeof）：**
1. 每个成员偏移量必须是自身对齐值（如 \`char\`:1, \`int\`:4, \`double\`:8）的整数倍；
2. 结构体总大小必须是最大成员对齐值的整数倍。

\`\`\`c
// 单链表经典四连模板（创建 / 遍历 / 删除 / 反转）
struct ListNode {
    int data;
    struct ListNode *next;
};

// 1. 尾插法建表（带 head/tail 指针）
struct ListNode *head = NULL, *tail = NULL;
struct ListNode *node = (struct ListNode *)malloc(sizeof(struct ListNode));
node->data = val; node->next = NULL;
if (!head) head = tail = node;
else { tail->next = node; tail = node; }

// 2. 删除满足条件的所有结点（哑结点 dummy 统一处理头结点）
struct ListNode dummy = {0, head}, *prev = &dummy, *cur = head;
while (cur) {
    if (should_delete(cur->data)) {
        prev->next = cur->next;
        free(cur);
        cur = prev->next;
    } else {
        prev = cur;
        cur = cur->next;
    }
}
return dummy.next;
\`\`\``,
  },
  {
    id: 'recursion_macro',
    title: '递归、作用域、static 与宏定义陷阱',
    badge: '作业11-12核心',
    summary: '宏是纯文本替换不做求值也不自动加括号；static 局部变量只初始化一次且生命周期贯穿全程。',
    markdown: `**1. 宏定义（\`#define\`）两大必考坑：**
- **缺括号坑**：\`#define SQR(x) x*x\`，调用 \`SQR(a+1)\` 展开为 \`a+1*a+1\`（错误！应写 \`#define SQR(x) ((x)*(x))\`）；
- **副作用坑**：\`#define MAX(a,b) ((a)>(b)?(a):(b))\` 中传入 \`MAX(i++, j++)\` 会导致较大者自增两次；
- 宏替换在**预处理阶段**完成，不占运行时间，不检查参数类型，末尾**不要加分号**。

**2. 变量生命周期与作用域：**
- **自动局部变量（auto）**：每次进入函数重新分配，**未初始化时为随机垃圾值**；
- **静态局部变量（static）**：只初始化一次，默认初值为 **0**，函数退出后值保留到下次调用；
- **全局变量**：默认初值为 **0**；若局部变量与全局变量同名，函数内局部变量屏蔽全局变量。

**3. 递归三要素：**
1. 明确终止条件（Base Case，如 \`n == 0\` 或 \`n == 1\`）；
2. 保证参数向终止条件收敛；
3. 小心指数级重复计算（如朴素 Fibonacci）与栈溢出。`,
  },
  {
    id: 'classic_algos',
    title: '期末编程题高频模板：排序 / 二分 / 素数 / 矩阵 / 前缀和',
    badge: '背诵拿满分',
    summary: '直接对应历年浙大 PTA 高频大题，考场 30 秒默写不出错。',
    markdown: `\`\`\`c
// 1. 闭区间二分查找（防溢出 mid）
int bsearch_val(int a[], int n, int target) {
    int l = 0, r = n - 1;
    while (l <= r) {
        int mid = l + (r - l) / 2;
        if (a[mid] == target) return mid;
        if (a[mid] < target) l = mid + 1;
        else r = mid - 1;
    }
    return -1;
}

// 2. 素数判断（注意 n < 2 不是素数，用 i <= n / i 防溢出）
int is_prime(int n) {
    if (n < 2) return 0;
    for (int i = 2; i <= n / i; i++)
        if (n % i == 0) return 0;
    return 1;
}

// 3. 欧几里得 GCD（最小公倍数 = a / gcd(a, b) * b 防溢出）
int gcd(int a, int b) {
    return b == 0 ? a : gcd(b, a % b);
}

// 4. 二维前缀和（作业09 压轴 7-3）
// 预处理: s[i][j] = s[i-1][j] + s[i][j-1] - s[i-1][j-1] + a[i][j];
// 查询 (x1,y1)~(x2,y2): s[x2][y2] - s[x1-1][y2] - s[x2][y1-1] + s[x1-1][y1-1];

// 5. 原地双指针去重 / 消消乐（练习08 栈思想）
int top = 0;
for (int i = 0; s[i] != '\\0'; i++) {
    if (top > 0 && s[top - 1] == s[i]) top--;
    else s[top++] = s[i];
}
s[top] = '\\0';
\`\`\``,
  },
];
