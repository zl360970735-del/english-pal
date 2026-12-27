/* ============ state.js — 存档 / SRS / 统计数据 ============ */
"use strict";

const Store = {
  KEY: "englishpal_v2_save",
  data: null,

  defaults() {
    return {
      xp: 0,
      seconds: 0,                 // 累计学习时长（秒）
      days: {},                   // { "2026-12-26": 秒数 }
      nodes: {},                  // { "u01-n1": { done, at } }
      srs: {},                    // { wordId: { stage, due, wrong } }
      wrongCount: {},             // { wordId: 累计答错次数 }
      mastered: [],               // 已掌握的 wordId
      sessions: 0,                // 完成的关卡次数
      recent: { c: 0, t: 0 },     // 滚动正确率窗口（自适应难度用）
      badges: {},                 // { badgeId: 解锁时间戳 }
      maxCombo: 0,                // 历史最高连击
      bestPerfect: false,         // 是否达成过全对关卡
      reviewCount: 0,             // 完成的复习课次数
      studiedLateNight: false,    // 是否在深夜学过
      studiedEarlyMorning: false, // 是否在清晨学过
      settings: { rate: 1.0, sound: true, free: false, vibrate: true, fontSize: "md", onboarded: false },
    };
  },

  /* ---- 自适应难度：滚动正确率 ---- */
  markAnswer(correct) {
    if (!this.data.recent) this.data.recent = { c: 0, t: 0 };
    this.data.recent.t++;
    if (correct) this.data.recent.c++;
    // 滚动窗口：超过 30 题折半，保持灵敏度
    if (this.data.recent.t > 30) {
      this.data.recent = { c: Math.floor(this.data.recent.c / 2), t: 15 };
    }
    this.persist();
  },

  /** 返回 0~1；样本不足 5 题返回 null（视为中等难度起步） */
  recentAccuracy() {
    const r = this.data.recent;
    if (!r || r.t < 5) return null;
    return r.c / r.t;
  },

  /** 薄弱词 Top N（按累计答错次数，排除已掌握） */
  weakWords(n) {
    const count = n || 5;
    return Object.entries(this.data.wrongCount)
      .filter(([id]) => !this.data.mastered.includes(id))
      .sort((a, b) => b[1] - a[1])
      .slice(0, count)
      .map(([id]) => id);
  },

  load() {
    try {
      const raw = localStorage.getItem(this.KEY);
      this.data = raw ? Object.assign(this.defaults(), JSON.parse(raw)) : this.defaults();
    } catch (e) {
      this.data = this.defaults();
    }
    return this.data;
  },

  persist() {
    try { localStorage.setItem(this.KEY, JSON.stringify(this.data)); } catch (e) {}
  },

  /* ---- 基础累计 ---- */
  addXP(n) { this.data.xp += n; this.persist(); },
  addSeconds(n) {
    this.data.seconds += n;
    const d = todayKey();
    this.data.days[d] = (this.data.days[d] || 0) + n;
    this.persist();
  },
  studyDays() { return Object.keys(this.data.days).length; },

  /* ---- SRS：错词按 1 / 3 / 7 / 14 天复现 ---- */
  SCHEDULE: [1, 3, 7, 14], // 单位：天

  srsWrong(wordId) {
    const s = this.data.srs[wordId] || { stage: 0, wrong: 0 };
    s.stage = 0;
    s.wrong++;
    s.due = Date.now() + 24 * 3600 * 1000; // 1 天后复现
    this.data.srs[wordId] = s;
    this.data.wrongCount[wordId] = (this.data.wrongCount[wordId] || 0) + 1;
    this.persist();
  },

  /** 复习作答：correct=true 推进阶段，false 重置到 1 天后 */
  srsReview(wordId, correct) {
    const s = this.data.srs[wordId];
    if (!s) { if (correct) return; this.srsWrong(wordId); return; }
    if (correct) {
      s.stage++;
      if (s.stage >= this.SCHEDULE.length) {
        // 完成全部 4 轮 → 自动毕业
        delete this.data.srs[wordId];
        if (!this.data.mastered.includes(wordId)) this.data.mastered.push(wordId);
      } else {
        s.due = Date.now() + this.SCHEDULE[s.stage] * 24 * 3600 * 1000;
      }
    } else {
      s.stage = 0;
      s.wrong++;
      s.due = Date.now() + 24 * 3600 * 1000;
      this.data.wrongCount[wordId] = (this.data.wrongCount[wordId] || 0) + 1;
    }
    this.persist();
  },

  /** 手动标「已掌握」：移出复习队列 */
  srsMaster(wordId) {
    delete this.data.srs[wordId];
    if (!this.data.mastered.includes(wordId)) this.data.mastered.push(wordId);
    this.persist();
  },

  /** 手动重置：放回待复习（立即到期） */
  srsReset(wordId) {
    this.data.mastered = this.data.mastered.filter((x) => x !== wordId);
    const oldWrong = (this.data.srs[wordId] && this.data.srs[wordId].wrong) || 0;
    this.data.srs[wordId] = { stage: 0, wrong: oldWrong, due: Date.now() };
    this.persist();
  },

  dueWords() {
    const now = Date.now();
    return Object.entries(this.data.srs)
      .filter(([, s]) => s.due <= now)
      .map(([id]) => id);
  },

  upcomingCount() {
    const now = Date.now();
    return Object.values(this.data.srs).filter((s) => s.due > now).length;
  },

  /* ---- 导入导出 ---- */
  exportJSON() { return JSON.stringify(this.data, null, 2); },
  importJSON(text) {
    const obj = JSON.parse(text);
    if (typeof obj !== "object" || obj === null) throw new Error("格式不对");
    this.data = Object.assign(this.defaults(), obj);
    this.persist();
  },
  resetAll() {
    localStorage.removeItem(this.KEY);
    this.data = this.defaults();
  },

  /* ---- 徽章系统（收集向，无压力） ---- */
  _badgeSnapshot() {
    const d = this.data;
    // 是否有单元单词全部掌握
    let completedUnit = false;
    try {
      Content.units.forEach((u) => {
        const all = u.words.every((w) => d.mastered.indexOf(w.id) >= 0);
        if (all && u.words.length > 0) completedUnit = true;
      });
    } catch (e) {}
    return {
      sessions: d.sessions,
      masteredCount: d.mastered.length,
      daysCount: Object.keys(d.days).length,
      seconds: d.seconds,
      maxCombo: d.maxCombo,
      bestPerfect: d.bestPerfect,
      reviewCount: d.reviewCount,
      studiedLateNight: d.studiedLateNight,
      studiedEarlyMorning: d.studiedEarlyMorning,
      completedUnit: completedUnit,
    };
  },

  /** 检查并解锁新徽章，返回新解锁的徽章数组 */
  checkBadges() {
    const snap = this._badgeSnapshot();
    const newly = [];
    BADGES.forEach((b) => {
      if (!this.data.badges[b.id]) {
        let ok = false;
        try { ok = b.check(snap); } catch (e) {}
        if (ok) { this.data.badges[b.id] = Date.now(); newly.push(b); }
      }
    });
    if (newly.length) this.persist();
    return newly;
  },
};

/* 徽章定义：check(snap) 返回是否达成 */
const BADGES = [
  { id: "first",     name: "迈出第一步", emoji: "👣", desc: "完成第一个关卡",       check: (s) => s.sessions >= 1 },
  { id: "perfect",   name: "完美主义",   emoji: "💯", desc: "某一关全部一次答对",   check: (s) => s.bestPerfect },
  { id: "combo10",   name: "连击高手",   emoji: "⚡", desc: "达成 10 连击",         check: (s) => s.maxCombo >= 10 },
  { id: "days7",     name: "细水长流",   emoji: "📅", desc: "累计学习 7 天",        check: (s) => s.daysCount >= 7 },
  { id: "master50",  name: "词汇收集者", emoji: "📚", desc: "掌握 50 个单词",       check: (s) => s.masteredCount >= 50 },
  { id: "night",     name: "夜猫子",     emoji: "🌙", desc: "在深夜学习",           check: (s) => s.studiedLateNight },
  { id: "early",     name: "早起鸟",     emoji: "🌅", desc: "在清晨学习",           check: (s) => s.studiedEarlyMorning },
  { id: "sessions100", name: "百关斩将", emoji: "🏯", desc: "完成 100 个关卡",      check: (s) => s.sessions >= 100 },
  { id: "review50",  name: "复习达人",   emoji: "🔁", desc: "完成 50 次复习",       check: (s) => s.reviewCount >= 50 },
  { id: "hour1",     name: "专注一小时", emoji: "⏰", desc: "累计学习 1 小时",      check: (s) => s.seconds >= 3600 },
  { id: "unitclear", name: "单元通关",   emoji: "🎖️", desc: "学完一个单元的全部单词", check: (s) => s.completedUnit },
];

/* 等级称号（XP 驱动，仅展示不设目标） */
const LEVELS = [
  { xp: 0,    title: "英语新手",   emoji: "🌱" },
  { xp: 100,  title: "初级学习者", emoji: "📗" },
  { xp: 300,  title: "进阶学习者", emoji: "📘" },
  { xp: 600,  title: "口语新秀",   emoji: "🗣️" },
  { xp: 1000, title: "词汇达人",   emoji: "📚" },
  { xp: 1500, title: "英语好手",   emoji: "⭐" },
  { xp: 2500, title: "英语精英",   emoji: "💎" },
  { xp: 4000, title: "英语大师",   emoji: "👑" },
];

function levelInfo(xp) {
  let cur = LEVELS[0], idx = 0;
  for (let i = 0; i < LEVELS.length; i++) {
    if (xp >= LEVELS[i].xp) { cur = LEVELS[i]; idx = i; }
  }
  const next = LEVELS[idx + 1] || null;
  const pct = next ? Math.round(((xp - cur.xp) / (next.xp - cur.xp)) * 100) : 100;
  return { index: idx + 1, title: cur.title, emoji: cur.emoji, next, pct };
}

function pad2(n) { return (n < 10 ? "0" : "") + n; }
function todayKey(d) {
  d = d || new Date();
  return d.getFullYear() + "-" + pad2(d.getMonth() + 1) + "-" + pad2(d.getDate());
}

function fmtDuration(sec) {
  const h = Math.floor(sec / 3600), m = Math.floor((sec % 3600) / 60);
  if (h > 0) return h + " 小时 " + m + " 分";
  if (m > 0) return m + " 分钟";
  return sec + " 秒";
}