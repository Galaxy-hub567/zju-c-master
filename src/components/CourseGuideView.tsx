import React from 'react';
import {
  Calendar,
  AlertOctagon,
  Clock,
  BookOpen,
  Laptop,
  CheckCircle2,
  ArrowRight,
  ExternalLink,
  Megaphone,
  ShieldAlert,
  Sparkles,
  FileText,
  GraduationCap,
} from 'lucide-react';
import type { Question } from '../types';

interface CourseGuideViewProps {
  questions: Question[];
  customGroupNotes: string;
  onUpdateCustomNotes: (notes: string) => void;
  onJumpToSet: (setKey: string) => void;
  onJumpToQuestion: (q: Question) => void;
  onStartLabExam: () => void;
  onStartTheoryExam: () => void;
}

const PTA_DEADLINES = [
  { setKey: '作业09', deadline: '2026-12-14 20:06', topic: '指针与数组、字符串及二维前缀和', urgent: true },
  { setKey: '作业10', deadline: '2026-12-21 21:22', topic: '结构体、结构体数组与结构体指针', urgent: false },
  { setKey: '练习10', deadline: '2026-12-30 21:36', topic: '综合程序填空与工程补全（实验考同款题型）', urgent: false },
  { setKey: '作业11', deadline: '2027-01-03 07:59', topic: '递归函数、函数嵌套与宏定义', urgent: false },
  { setKey: '作业12', deadline: '2027-01-03 07:59', topic: '链表基础、指针与函数综合（含 5-2 填空大闯关）', urgent: false },
];

export const CourseGuideView: React.FC<CourseGuideViewProps> = ({
  questions,
  customGroupNotes,
  onUpdateCustomNotes,
  onJumpToSet,
  onJumpToQuestion,
  onStartLabExam,
  onStartTheoryExam,
}) => {
  const hw12Challenge = questions.find((q) => q.setKey === '作业12' && q.label === '5-2');
  const now = Date.now();

  return (
    <div className="max-w-6xl mx-auto px-4 sm:px-6 py-6 space-y-6">
      {/* Official Exam Header Card */}
      <section
        className="rounded-2xl p-6 sm:p-7 border relative overflow-hidden"
        style={{
          backgroundColor: 'var(--bg-surface)',
          borderColor: 'var(--border-subtle)',
          boxShadow: 'var(--shadow-card)',
        }}
      >
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-5">
          <div className="space-y-2.5">
            <div className="flex flex-wrap items-center gap-2">
              <span
                className="inline-flex items-center gap-1.5 text-xs font-bold px-2.5 py-1 rounded-full"
                style={{ backgroundColor: 'var(--brand-soft)', color: 'var(--brand-ink)' }}
              >
                <GraduationCap className="w-3.5 h-3.5" />
                (2026-2027-1)-CS1002G-0024169-2 · 3.0 学分
              </span>
              <span
                className="text-xs font-semibold px-2.5 py-1 rounded-full"
                style={{ backgroundColor: 'var(--bg-subtle)', color: 'var(--ink-secondary)' }}
              >
                授课教师：倪王泽 · 助教：郑启楠
              </span>
            </div>
            <h1 className="text-2xl font-bold tracking-tight">
              26秋冬周二第 1,2 节 · C程序设计基础 考情与资料总览
            </h1>
            <p className="text-xs sm:text-sm" style={{ color: 'var(--ink-secondary)' }}>
              整合浙大本科教务网正式排考信息、倪王泽老师 2026 秋冬全学期 13 场课堂实录与课件要点，以及 PTA 全套作业截止节点。
            </p>
            <div className="flex flex-wrap items-center gap-2.5 pt-1">
              <button
                onClick={onStartTheoryExam}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl text-xs sm:text-sm font-semibold text-white cursor-pointer hover:opacity-95"
                style={{ backgroundColor: 'var(--brand)' }}
              >
                <Clock className="w-4 h-4" />
                演练 40 分钟理论闭卷考
              </button>
              <button
                onClick={onStartLabExam}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl text-xs sm:text-sm font-semibold text-white cursor-pointer hover:opacity-95"
                style={{ backgroundColor: 'var(--accent)' }}
              >
                <Laptop className="w-4 h-4" />
                演练 80 分钟实验上机考（2 程填 + 1 编程）
              </button>
            </div>
          </div>

          {/* Official Date Badge */}
          <div
            className="rounded-xl p-4 border shrink-0 min-w-[245px] space-y-1.5"
            style={{ backgroundColor: 'var(--bg-canvas)', borderColor: 'var(--brand)' }}
          >
            <div className="flex items-center gap-1.5 text-xs font-bold" style={{ color: 'var(--brand-ink)' }}>
              <Calendar className="w-4 h-4" />
              <span>教务网正式期末考试时间</span>
            </div>
            <div className="text-xl font-extrabold font-mono" style={{ color: 'var(--ink-primary)' }}>
              2027-01-15（周五）
            </div>
            <div className="text-sm font-mono font-bold" style={{ color: 'var(--accent)' }}>
              13:00 – 15:00（连续 120 分钟）
            </div>
            <div className="text-[11px]" style={{ color: 'var(--ink-muted)' }}>
              紫金港计算中心机房 · 理论 40 min + 实验 80 min
            </div>
          </div>
        </div>
      </section>

      {/* Critical Red-Line Rules (4 Cards) */}
      <section className="grid grid-cols-1 md:grid-cols-2 gap-4">
        <div
          className="rounded-2xl p-5 border space-y-2.5"
          style={{ backgroundColor: 'var(--err-soft)', borderColor: 'var(--err)' }}
        >
          <div className="flex items-center gap-2 font-bold text-sm" style={{ color: 'var(--err)' }}>
            <AlertOctagon className="w-4 h-4 shrink-0" />
            <span>红线一：理论考设有学校统一「最低斩杀线」</span>
          </div>
          <p className="text-xs leading-relaxed" style={{ color: 'var(--ink-primary)' }}>
            虽然总评成绩由 <strong>平时分 50% + 期末考试 50%</strong> 构成，但学校明确规定：
            <strong>若期末理论考分数低于最低及格/斩杀线，即使平时分与实验编程拿满、加权总分达到 60 甚至 90 分，课程仍直接不通过！</strong>
            且老师在首节课明确表示“不捞分、捞不动”，切勿轻视理论语法与概念记忆。
          </p>
        </div>

        <div
          className="rounded-2xl p-5 border space-y-2.5"
          style={{ backgroundColor: 'var(--bg-surface)', borderColor: 'var(--border-subtle)', boxShadow: 'var(--shadow-card)' }}
        >
          <div className="flex items-center gap-2 font-bold text-sm" style={{ color: 'var(--brand-ink)' }}>
            <Laptop className="w-4 h-4 shrink-0" />
            <span>考试形式：同日连续上机闭卷 120 分钟</span>
          </div>
          <ul className="text-xs space-y-1.5 list-disc pl-4" style={{ color: 'var(--ink-secondary)' }}>
            <li>
              <strong style={{ color: 'var(--ink-primary)' }}>理论考（40 分钟 · 电脑闭卷）</strong>：
              判断、单选、多选、程序阅读填空；必须记熟语法细节与优先级，注重解题速度。
            </li>
            <li>
              <strong style={{ color: 'var(--ink-primary)' }}>实验考（80 分钟 · 机房上机）</strong>：
              共 <strong>3 道大题 = 2 道程序填空题（类似完形填空，即 PTA 练习 09/10 同款）+ 1 道编程题</strong>。
            </li>
            <li>
              <strong style={{ color: 'var(--ink-primary)' }}>实战提醒（12-01 课堂原话）</strong>：
              程序填空完成后可在机房本地编译器（<strong>Dev-C++ 6.5 / MinGW GCC 10.2.0</strong>）运行测试样例自检再提交。
            </li>
          </ul>
        </div>

        <div
          className="rounded-2xl p-5 border space-y-2.5"
          style={{ backgroundColor: 'var(--bg-surface)', borderColor: 'var(--border-subtle)', boxShadow: 'var(--shadow-card)' }}
        >
          <div className="flex items-center gap-2 font-bold text-sm" style={{ color: 'var(--accent)' }}>
            <Sparkles className="w-4 h-4 shrink-0" />
            <span>必考范围 vs 不考范围（注意区分大 C 班！）</span>
          </div>
          <ul className="text-xs space-y-1.5 list-disc pl-4" style={{ color: 'var(--ink-secondary)' }}>
            <li>
              <strong style={{ color: 'var(--ink-primary)' }}>全册全部授课内容均纳入期末考</strong>：
              4 学分大 C 班因 12 月提前考实验考所以只考到数组，而<strong>本班（3 学分）统一期末考，覆盖全学期全部章节</strong>：
              顺序/分支/循环 → 函数与作用域 → 数组与字符串 → <strong>指针进阶与动态内存 → 结构体与链表基础 → 递归与宏定义/预处理</strong>。
            </li>
            <li>
              <strong style={{ color: 'var(--ink-primary)' }}>明确不考（12-08 课堂确认）</strong>：
              大型多文件工程的跨文件拆分（多文件模块通讯）本学期作业和考试均不涉及。
            </li>
          </ul>
        </div>

        <div
          className="rounded-2xl p-5 border space-y-2.5"
          style={{ backgroundColor: 'var(--bg-surface)', borderColor: 'var(--border-subtle)', boxShadow: 'var(--shadow-card)' }}
        >
          <div className="flex items-center gap-2 font-bold text-sm" style={{ color: 'var(--ink-primary)' }}>
            <ShieldAlert className="w-4 h-4 shrink-0" style={{ color: 'var(--warn)' }} />
            <span>考场纪律、考前安排与压轴精讲题</span>
          </div>
          <ul className="text-xs space-y-1.5 list-disc pl-4" style={{ color: 'var(--ink-secondary)' }}>
            <li>
              <strong style={{ color: 'var(--ink-primary)' }}>严格闭卷禁 AI</strong>：严禁携带资料、查网或使用 AI 工具，违反考场纪律属红线事故。
            </li>
            <li>
              <strong style={{ color: 'var(--ink-primary)' }}>考前授课节点</strong>：
              12 月 15 日（周二早八）为<strong>全册知识点系统总复习</strong>；最后一节课（12 月 22/29 日）为<strong>自由答疑课</strong>（不备新 PPT，带问题现场解惑）。
            </li>
            {hw12Challenge && (
              <li className="pt-0.5">
                <strong style={{ color: 'var(--ink-primary)' }}>课堂压轴综合题</strong>：12-08 课堂整节精讲了{' '}
                <button
                  onClick={() => onJumpToQuestion(hw12Challenge)}
                  className="underline font-bold cursor-pointer"
                  style={{ color: 'var(--brand)' }}
                >
                  作业12 · 5-2 填空大闯关（点击直接去练）
                </button>
                ，把全册理论坑点串考了一遍，务必刷到 10 分钟内全对！
              </li>
            )}
          </ul>
        </div>
      </section>

      {/* PTA Upcoming Deadlines */}
      <section
        className="rounded-2xl p-5 sm:p-6 border space-y-3.5"
        style={{ backgroundColor: 'var(--bg-surface)', borderColor: 'var(--border-subtle)', boxShadow: 'var(--shadow-card)' }}
      >
        <div className="flex items-center justify-between flex-wrap gap-2">
          <h2 className="text-base font-bold flex items-center gap-2">
            <Clock className="w-4 h-4" style={{ color: 'var(--brand)' }} />
            <span>PTA 近期未截止作业 & 练习时间表（实测同步）</span>
          </h2>
          <a
            href="https://pintia.cn/problem-sets/active?sortBy=END_AT_ASC"
            target="_blank"
            rel="noreferrer"
            className="text-xs font-semibold inline-flex items-center gap-1 hover:underline"
            style={{ color: 'var(--brand)' }}
          >
            打开 PTA 拼题A <ExternalLink className="w-3.5 h-3.5" />
          </a>
        </div>

        <div className="divide-y" style={{ borderColor: 'var(--border-subtle)' }}>
          {PTA_DEADLINES.map((item) => {
            const ddlMs = new Date(item.deadline.replace(' ', 'T') + '+08:00').getTime();
            const daysLeft = Math.ceil((ddlMs - now) / (24 * 60 * 60 * 1000));
            const passed = daysLeft < 0;
            return (
              <div key={item.setKey} className="py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                <div className="flex flex-wrap items-center gap-2.5">
                  <span
                    className="text-xs font-mono font-bold px-2.5 py-1 rounded-lg"
                    style={{
                      backgroundColor: item.urgent && !passed ? 'var(--err-soft)' : 'var(--brand-soft)',
                      color: item.urgent && !passed ? 'var(--err)' : 'var(--brand-ink)',
                    }}
                  >
                    {item.setKey}
                  </span>
                  <span className="text-sm font-medium">{item.topic}</span>
                </div>
                <div className="flex items-center gap-3 shrink-0">
                  <span className="text-xs font-mono" style={{ color: passed ? 'var(--ink-muted)' : item.urgent ? 'var(--err)' : 'var(--ink-secondary)' }}>
                    截止 {item.deadline}
                    {!passed && `（约 ${daysLeft} 天）`}
                  </span>
                  <button
                    onClick={() => onJumpToSet(item.setKey)}
                    className="inline-flex items-center gap-1 text-xs font-semibold px-2.5 py-1 rounded-lg border cursor-pointer hover:border-[var(--brand)]"
                    style={{ borderColor: 'var(--border-strong)', color: 'var(--brand-ink)' }}
                  >
                    刷这套题 <ArrowRight className="w-3 h-3" />
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      </section>

      {/* Official Course Materials & Reference Books */}
      <section className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        <div
          className="rounded-2xl p-5 border space-y-3"
          style={{ backgroundColor: 'var(--bg-surface)', borderColor: 'var(--border-subtle)', boxShadow: 'var(--shadow-card)' }}
        >
          <h2 className="text-sm font-bold flex items-center gap-2">
            <BookOpen className="w-4 h-4" style={{ color: 'var(--brand)' }} />
            <span>官方指定教材、MOOC 与配套资料</span>
          </h2>
          <ul className="text-xs space-y-2.5" style={{ color: 'var(--ink-secondary)' }}>
            <li className="flex items-start gap-2">
              <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5" style={{ color: 'var(--ok)' }} />
              <span>
                <strong style={{ color: 'var(--ink-primary)' }}>主教材</strong>：《C语言程序设计（第4版）》，何钦铭、颜晖，高等教育出版社，2020
              </span>
            </li>
            <li className="flex items-start gap-2">
              <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5" style={{ color: 'var(--ok)' }} />
              <span>
                <strong style={{ color: 'var(--ink-primary)' }}>实验教材</strong>：《C语言程序设计实验指导（第4版）》，颜晖、张泳等，高等教育出版社，2020
              </span>
            </li>
            <li className="flex items-start gap-2">
              <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5" style={{ color: 'var(--ok)' }} />
              <span>
                <strong style={{ color: 'var(--ink-primary)' }}>配套慕课</strong>：中国大学 MOOC（
                <a href="https://www.icourse163.org" target="_blank" rel="noreferrer" className="underline" style={{ color: 'var(--brand)' }}>
                  icourse163.org
                </a>
                ）浙江大学翁恺《程序设计入门—C语言》
              </span>
            </li>
            <li className="flex items-start gap-2">
              <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5" style={{ color: 'var(--ok)' }} />
              <span>
                <strong style={{ color: 'var(--ink-primary)' }}>课程全套 PPT & 资料</strong>：倪王泽老师 12-08 已整理全套章节 PPT 发布于浙大钉课程群（26秋冬周二第1,2节/C程序设计基础）；本地完整 22 套校对 PDF 复习包已全部同步至桌面复习包目录。
              </span>
            </li>
            <li className="flex items-start gap-2">
              <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5" style={{ color: 'var(--ok)' }} />
              <span>
                <strong style={{ color: 'var(--ink-primary)' }}>机房编译环境</strong>：紫金港计算中心机房（周三 7-8 节）使用 <strong>Dev-C++ 6.5 / MinGW GCC 10.2.0</strong>，本站内置的云端 GCC C99 判题环境与考场完全兼容。
              </span>
            </li>
          </ul>
        </div>

        {/* Editable Local DingTalk Group Announcements Pad */}
        <div
          className="rounded-2xl p-5 border flex flex-col space-y-3"
          style={{ backgroundColor: 'var(--bg-surface)', borderColor: 'var(--border-subtle)', boxShadow: 'var(--shadow-card)' }}
        >
          <div className="flex items-center justify-between gap-2">
            <h2 className="text-sm font-bold flex items-center gap-2">
              <Megaphone className="w-4 h-4" style={{ color: 'var(--accent)' }} />
              <span>浙大钉课程群公告 / 考场座位备忘栏</span>
            </h2>
            <span className="text-[11px] inline-flex items-center gap-1" style={{ color: 'var(--ink-muted)' }}>
              <FileText className="w-3 h-3" /> 自动本地保存
            </span>
          </div>
          <p className="text-xs" style={{ color: 'var(--ink-muted)' }}>
            可将浙大钉课程群里助教最新发布的考场机房号、座位号、补考/签到通知或额外划重点直接粘贴于此，随时对照复习：
          </p>
          <textarea
            value={customGroupNotes}
            onChange={(e) => onUpdateCustomNotes(e.target.value)}
            rows={7}
            placeholder={`示例：\n- 期末考场：紫金港东4-xxx 机房，座位号 xx\n- 携带证件：学生证 / 校园卡 + 身份证 + 黑色签字笔\n- 助教群提醒：考前务必把练习09、练习10程序填空和作业12的5-2全部二刷一遍...`}
            className="flex-1 w-full rounded-xl p-3.5 text-xs leading-relaxed border outline-none resize-y"
            style={{
              backgroundColor: 'var(--bg-canvas)',
              borderColor: 'var(--border-strong)',
              color: 'var(--ink-primary)',
            }}
          />
        </div>
      </section>
    </div>
  );
};
