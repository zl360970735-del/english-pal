/* ============ stats.js — 学习统计（纯回顾，不设目标） ============ */
"use strict";

function _slicedToArray(r, e) { return _iterableToArrayLimit(r, e) || _unsupportedIterableToArray(r, e) || _nonIterableRest(); }
function _nonIterableRest() { throw new TypeError("Invalid attempt to destructure non-iterable instance.\nIn order to be iterable, non-array objects must have a [Symbol.iterator]() method."); }
function _iterableToArrayLimit(r, l) { var t = null == r ? null : "undefined" != typeof Symbol && r[Symbol.iterator] || r["@@iterator"]; if (Array.isArray(r) && (null == t || t === ("undefined" != typeof Symbol && [][Symbol.iterator]) || t === []["@@iterator"])) return r; if (null != t) { var e, n, i, a, o = [], u = !0, f = !1; try { if (i = (t = t.call(r)).next, 0 === l) { if (Object(t) !== t) return; u = !1; } else for (; !(u = (e = i.call(t)).done) && (o.push(e.value), o.length !== l); u = !0); } catch (r) { f = !0, n = r; } finally { try { if (!u && null != (a = t.return) && (a = a.call(t), Object(a) !== a)) return; } finally { if (f) throw n; } } return o; } }
function _callSpread(a, e, l) { return a.apply(e, l); }
function _toConsumableArray(r) { var a = _iterableToArray(r); return a === r ? _arrayLikeToArray(r) : a || _unsupportedIterableToArray(r) || _nonIterableSpread(); }
function _nonIterableSpread() { throw new TypeError("Invalid attempt to spread non-iterable instance.\nIn order to be iterable, non-array objects must have a [Symbol.iterator]() method."); }
function _unsupportedIterableToArray(r, a) { if (r) { if ("string" == typeof r) return _arrayLikeToArray(r, a); var t = {}.toString.call(r).slice(8, -1); return "Object" === t && r.constructor && (t = r.constructor.name), "Map" === t || "Set" === t ? Array.from(r) : "Arguments" === t || /^(?:Ui|I)nt(?:8|16|32)(?:Clamped)?Array$/.test(t) ? _arrayLikeToArray(r, a) : void 0; } }
function _iterableToArray(r) { var e = "undefined" != typeof Symbol && r[Symbol.iterator] || r["@@iterator"]; if (Array.isArray(r) && (null == e || e === ("undefined" != typeof Symbol && [][Symbol.iterator]) || e === []["@@iterator"])) return r; if (null != e) { for (var t, o = [], a = e.call(r); !(t = a.next()).done;) o.push(t.value); return o; } }
function _arrayLikeToArray(r, a) { (null == a || a > r.length) && (a = r.length); for (var e = 0, n = Array(a); e < a; e++) n[e] = r[e]; return n; }
var Stats = {
  render: function render() {
    var d = Store.data;
    $("#st-time").textContent = fmtDuration(d.seconds);
    $("#st-xp").textContent = d.xp;
    $("#st-mastered").textContent = d.mastered.length;
    $("#st-days").textContent = Store.studyDays();
    $("#st-sessions").textContent = d.sessions;
    $("#st-learning").textContent = Object.keys(d.srs).length;

    // 等级称号卡
    var lv = levelInfo(d.xp);
    $("#lv-emoji").textContent = lv.emoji;
    $("#lv-title").textContent = lv.title;
    $("#lv-sub").textContent = "Lv." + lv.index + " · " + d.xp + " XP" + (lv.next ? " · 距「" + lv.next.title + "」还差 " + (lv.next.xp - d.xp) + " XP" : " · 已达最高称号");
    $("#lv-progress").style.width = lv.pct + "%";

    // 徽章墙
    this._renderBadges();

    // 近 7 天热力图（分钟）
    var wrap = $("#st-heatmap");
    wrap.innerHTML = "";
    var days = [];
    for (var i = 6; i >= 0; i--) {
      var dt = new Date();
      dt.setDate(dt.getDate() - i);
      days.push({
        key: todayKey(dt),
        label: ["日", "一", "二", "三", "四", "五", "六"][dt.getDay()]
      });
    }
    var maxSec = _callSpread(Math.max, Math, [60].concat(_toConsumableArray(days.map(function (x) {
      return d.days[x.key] || 0;
    }))));
    days.forEach(function (day) {
      var sec = d.days[day.key] || 0;
      var h = Math.round(sec / maxSec * 100);
      var col = document.createElement("div");
      col.className = "hm-col";
      col.innerHTML = '<div class="hm-bar-track"><div class="hm-bar" style="height:' + Math.max(sec > 0 ? 8 : 2, h) + '%"></div></div>' + '<div class="hm-label">' + day.label + "</div>" + '<div class="hm-min">' + (sec > 0 ? Math.round(sec / 60) + "′" : "") + "</div>";
      wrap.appendChild(col);
    });

    // 错词 Top10
    var top = $("#st-topwrong");
    var entries = Object.entries(d.wrongCount).sort(function (a, b) {
      return b[1] - a[1];
    }).slice(0, 10);
    top.innerHTML = entries.length ? entries.map(function (_ref) {
      var _ref2 = _slicedToArray(_ref, 2),
        id = _ref2[0],
        n = _ref2[1];
      var w = Content.wordById(id);
      return w ? '<li><span>' + esc(w.en) + " · " + esc(w.zh) + '</span><b>错 ' + n + " 次</b></li>" : "";
    }).join("") : '<li class="vocab-empty">还没有错词记录，继续保持！</li>';
  },
  _renderBadges: function _renderBadges() {
    var grid = $("#badge-grid");
    if (!grid) return;
    var d = Store.data;
    var unlocked = Object.keys(d.badges).length;
    $("#badge-count").textContent = unlocked + "/" + BADGES.length;
    grid.innerHTML = BADGES.map(function (b) {
      var has = !!d.badges[b.id];
      return '<div class="badge-item ' + (has ? "unlocked" : "locked") + '" title="' + esc(b.desc) + '">' + '<span class="badge-emoji">' + (has ? b.emoji : "🔒") + "</span>" + '<span class="badge-name">' + esc(b.name) + "</span>" + "</div>";
    }).join("");
  }
};
