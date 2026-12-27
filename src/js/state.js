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
      settings: { rate: 1.0, sound: true, free: false },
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
};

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