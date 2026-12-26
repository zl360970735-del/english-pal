/* ============ state.js — 存档 / SRS / 统计数据 ============ */
"use strict";

function _typeof(o) { "@babel/helpers - typeof"; return _typeof = "function" == typeof Symbol && "symbol" == typeof Symbol.iterator ? function (o) { return typeof o; } : function (o) { return o && "function" == typeof Symbol && o.constructor === Symbol && o !== Symbol.prototype ? "symbol" : typeof o; }, _typeof(o); }
function _slicedToArray(r, e) { return _iterableToArrayLimit(r, e) || _unsupportedIterableToArray(r, e) || _nonIterableRest(); }
function _nonIterableRest() { throw new TypeError("Invalid attempt to destructure non-iterable instance.\nIn order to be iterable, non-array objects must have a [Symbol.iterator]() method."); }
function _unsupportedIterableToArray(r, a) { if (r) { if ("string" == typeof r) return _arrayLikeToArray(r, a); var t = {}.toString.call(r).slice(8, -1); return "Object" === t && r.constructor && (t = r.constructor.name), "Map" === t || "Set" === t ? Array.from(r) : "Arguments" === t || /^(?:Ui|I)nt(?:8|16|32)(?:Clamped)?Array$/.test(t) ? _arrayLikeToArray(r, a) : void 0; } }
function _arrayLikeToArray(r, a) { (null == a || a > r.length) && (a = r.length); for (var e = 0, n = Array(a); e < a; e++) n[e] = r[e]; return n; }
function _iterableToArrayLimit(r, l) { var t = null == r ? null : "undefined" != typeof Symbol && r[Symbol.iterator] || r["@@iterator"]; if (Array.isArray(r) && (null == t || t === ("undefined" != typeof Symbol && [][Symbol.iterator]) || t === []["@@iterator"])) return r; if (null != t) { var e, n, i, a, o = [], u = !0, f = !1; try { if (i = (t = t.call(r)).next, 0 === l) { if (Object(t) !== t) return; u = !1; } else for (; !(u = (e = i.call(t)).done) && (o.push(e.value), o.length !== l); u = !0); } catch (r) { f = !0, n = r; } finally { try { if (!u && null != (a = t.return) && (a = a.call(t), Object(a) !== a)) return; } finally { if (f) throw n; } } return o; } }
var Store = {
  KEY: "englishpal_v2_save",
  data: null,
  defaults: function defaults() {
    return {
      xp: 0,
      seconds: 0,
      // 累计学习时长（秒）
      days: {},
      // { "2026-12-26": 秒数 }
      nodes: {},
      // { "u01-n1": { done, at } }
      srs: {},
      // { wordId: { stage, due, wrong } }
      wrongCount: {},
      // { wordId: 累计答错次数 }
      mastered: [],
      // 已掌握的 wordId
      sessions: 0,
      // 完成的关卡次数
      settings: {
        rate: 1.0,
        sound: true,
        free: false
      }
    };
  },
  load: function load() {
    try {
      var raw = localStorage.getItem(this.KEY);
      this.data = raw ? Object.assign(this.defaults(), JSON.parse(raw)) : this.defaults();
    } catch (e) {
      this.data = this.defaults();
    }
    return this.data;
  },
  persist: function persist() {
    try {
      localStorage.setItem(this.KEY, JSON.stringify(this.data));
    } catch (e) {}
  },
  /* ---- 基础累计 ---- */addXP: function addXP(n) {
    this.data.xp += n;
    this.persist();
  },
  addSeconds: function addSeconds(n) {
    this.data.seconds += n;
    var d = todayKey();
    this.data.days[d] = (this.data.days[d] || 0) + n;
    this.persist();
  },
  studyDays: function studyDays() {
    return Object.keys(this.data.days).length;
  },
  /* ---- SRS：错词按 1 / 3 / 7 / 14 天复现 ---- */
  SCHEDULE: [1, 3, 7, 14],
  // 单位：天
  srsWrong: function srsWrong(wordId) {
    var s = this.data.srs[wordId] || {
      stage: 0,
      wrong: 0
    };
    s.stage = 0;
    s.wrong++;
    s.due = Date.now() + 24 * 3600 * 1000; // 1 天后复现
    this.data.srs[wordId] = s;
    this.data.wrongCount[wordId] = (this.data.wrongCount[wordId] || 0) + 1;
    this.persist();
  },
  /** 复习作答：correct=true 推进阶段，false 重置到 1 天后 */srsReview: function srsReview(wordId, correct) {
    var s = this.data.srs[wordId];
    if (!s) {
      if (correct) return;
      this.srsWrong(wordId);
      return;
    }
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
  /** 手动标「已掌握」：移出复习队列 */srsMaster: function srsMaster(wordId) {
    delete this.data.srs[wordId];
    if (!this.data.mastered.includes(wordId)) this.data.mastered.push(wordId);
    this.persist();
  },
  /** 手动重置：放回待复习（立即到期） */srsReset: function srsReset(wordId) {
    this.data.mastered = this.data.mastered.filter(function (x) {
      return x !== wordId;
    });
    var oldWrong = this.data.srs[wordId] && this.data.srs[wordId].wrong || 0;
    this.data.srs[wordId] = {
      stage: 0,
      wrong: oldWrong,
      due: Date.now()
    };
    this.persist();
  },
  dueWords: function dueWords() {
    var now = Date.now();
    return Object.entries(this.data.srs).filter(function (_ref) {
      var _ref2 = _slicedToArray(_ref, 2),
        s = _ref2[1];
      return s.due <= now;
    }).map(function (_ref3) {
      var _ref4 = _slicedToArray(_ref3, 1),
        id = _ref4[0];
      return id;
    });
  },
  upcomingCount: function upcomingCount() {
    var now = Date.now();
    return Object.values(this.data.srs).filter(function (s) {
      return s.due > now;
    }).length;
  },
  /* ---- 导入导出 ---- */exportJSON: function exportJSON() {
    return JSON.stringify(this.data, null, 2);
  },
  importJSON: function importJSON(text) {
    var obj = JSON.parse(text);
    if (_typeof(obj) !== "object" || obj === null) throw new Error("格式不对");
    this.data = Object.assign(this.defaults(), obj);
    this.persist();
  },
  resetAll: function resetAll() {
    localStorage.removeItem(this.KEY);
    this.data = this.defaults();
  }
};
function pad2(n) {
  return (n < 10 ? "0" : "") + n;
}
function todayKey(d) {
  d = d || new Date();
  return d.getFullYear() + "-" + pad2(d.getMonth() + 1) + "-" + pad2(d.getDate());
}
function fmtDuration(sec) {
  var h = Math.floor(sec / 3600),
    m = Math.floor(sec % 3600 / 60);
  if (h > 0) return h + " 小时 " + m + " 分";
  if (m > 0) return m + " 分钟";
  return sec + " 秒";
}
