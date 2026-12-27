/* ============ vocab.js — 单词本 / 错词本（SRS 排程） ============ */
"use strict";

function _slicedToArray(r, e) { return _iterableToArrayLimit(r, e) || _unsupportedIterableToArray(r, e) || _nonIterableRest(); }
function _nonIterableRest() { throw new TypeError("Invalid attempt to destructure non-iterable instance.\nIn order to be iterable, non-array objects must have a [Symbol.iterator]() method."); }
function _unsupportedIterableToArray(r, a) { if (r) { if ("string" == typeof r) return _arrayLikeToArray(r, a); var t = {}.toString.call(r).slice(8, -1); return "Object" === t && r.constructor && (t = r.constructor.name), "Map" === t || "Set" === t ? Array.from(r) : "Arguments" === t || /^(?:Ui|I)nt(?:8|16|32)(?:Clamped)?Array$/.test(t) ? _arrayLikeToArray(r, a) : void 0; } }
function _arrayLikeToArray(r, a) { (null == a || a > r.length) && (a = r.length); for (var e = 0, n = Array(a); e < a; e++) n[e] = r[e]; return n; }
function _iterableToArrayLimit(r, l) { var t = null == r ? null : "undefined" != typeof Symbol && r[Symbol.iterator] || r["@@iterator"]; if (Array.isArray(r) && (null == t || t === ("undefined" != typeof Symbol && [][Symbol.iterator]) || t === []["@@iterator"])) return r; if (null != t) { var e, n, i, a, o = [], u = !0, f = !1; try { if (i = (t = t.call(r)).next, 0 === l) { if (Object(t) !== t) return; u = !1; } else for (; !(u = (e = i.call(t)).done) && (o.push(e.value), o.length !== l); u = !0); } catch (r) { f = !0, n = r; } finally { try { if (!u && null != (a = t.return) && (a = a.call(t), Object(a) !== a)) return; } finally { if (f) throw n; } } return o; } }
var Vocab = {
  render: function render() {
    var _this = this;
    var dueIds = Store.dueWords();
    var dueList = $("#vocab-due-list");
    dueList.innerHTML = "";
    $("#vocab-due-count").textContent = dueIds.length;
    $("#vocab-upcoming-count").textContent = Store.upcomingCount();
    $("#vocab-mastered-count").textContent = Store.data.mastered.length;
    var now = Date.now();
    dueIds.forEach(function (id) {
      var w = Content.wordById(id);
      if (w) dueList.appendChild(_this._row(w, "due"));
    });
    if (dueIds.length === 0) {
      dueList.innerHTML = '<li class="vocab-empty">暂无待复习的错词。答错的词会自动出现在这里，按 1 / 3 / 7 / 14 天复现。</li>';
    }

    // 未到期（按到期时间排序，最多显示 20 个）
    var upList = $("#vocab-upcoming-list");
    upList.innerHTML = "";
    var upcoming = Object.entries(Store.data.srs).filter(function (_ref) {
      var _ref2 = _slicedToArray(_ref, 2),
        s = _ref2[1];
      return s.due > now;
    }).sort(function (a, b) {
      return a[1].due - b[1].due;
    }).slice(0, 20);
    for (var i = 0; i < upcoming.length; i++) {
      var w = Content.wordById(upcoming[i][0]);
      if (w) upList.appendChild(this._row(w, "upcoming"));
    }
    if (upcoming.length === 0) upList.innerHTML = '<li class="vocab-empty">没有排程中的词。</li>';

    // 已掌握
    var mList = $("#vocab-mastered-list");
    mList.innerHTML = "";
    Store.data.mastered.forEach(function (id) {
      var w = Content.wordById(id);
      if (w) mList.appendChild(_this._row(w, "mastered"));
    });
    if (Store.data.mastered.length === 0) mList.innerHTML = '<li class="vocab-empty">还没有毕业的词，加油～</li>';
    this._renderWall();
    $("#btn-review-due").disabled = dueIds.length === 0;
    $("#btn-review-due").textContent = dueIds.length ? "开始复习（" + dueIds.length + " 词）" : "暂无待复习";
  },
  /* 成就墙：已掌握单词做成收集网格 */_renderWall: function _renderWall() {
    var grid = $("#wall-grid");
    if (!grid) return;
    var mastered = Store.data.mastered;
    $("#wall-count").textContent = "已掌握 " + mastered.length + " 词";
    var total = Content.allWords().length;
    if (mastered.length === 0) {
      grid.innerHTML = '<p class="muted wall-hint">掌握一个词后，它会亮在这里。集齐所有词是你的专属成就。</p>';
      $("#wall-hint").textContent = "";
      return;
    }
    // 最多展示 120 个 chip，避免过长
    var shown = mastered.slice(-120);
    grid.innerHTML = shown.map(function (id) {
      var w = Content.wordById(id);
      return w ? '<span class="wall-chip" title="' + escAttr(w.zh) + '">' + esc(w.en) + "</span>" : "";
    }).join("");
    var pct = Math.round(mastered.length / total * 100);
    $("#wall-hint").textContent = "已点亮 " + mastered.length + " / " + total + "（" + pct + "%）· 继续加油！";
  },
  _row: function _row(w, kind) {
    var _this2 = this;
    var li = document.createElement("li");
    li.className = "vocab-row";
    var right = "";
    if (kind === "mastered") {
      right = '<button class="btn-mini" data-act="reset" data-id="' + w.id + '">重置</button>';
    } else {
      right = '<button class="btn-mini" data-act="master" data-id="' + w.id + '">已掌握</button>' + '<button class="btn-mini" data-act="reset" data-id="' + w.id + '">重置</button>';
    }
    var s = Store.data.srs[w.id];
    var stageInfo = s ? "· 第 " + (s.stage + 1) + "/4 轮" : "";
    li.innerHTML = '<div class="vocab-main"><b>' + esc(w.en) + "</b> <span class='phonetic'>" + esc(w.phonetic) + "</span>" + '<div class="vocab-zh">' + esc(w.zh) + " " + stageInfo + "</div></div>" + '<div class="vocab-actions"><button class="btn-mini" data-act="speak" data-id="' + w.id + '">🔊</button>' + right + "</div>";
    li.querySelectorAll("button").forEach(function (b) {
      b.onclick = function () {
        var id = b.dataset.id;
        if (b.dataset.act === "speak") Speech.speak(Content.wordById(id).en);else if (b.dataset.act === "master") {
          Store.srsMaster(id);
          toast("已标记掌握");
          _this2.render();
        } else if (b.dataset.act === "reset") {
          Store.srsReset(id);
          toast("已放回待复习");
          _this2.render();
        }
      };
    });
    return li;
  },
  open: function open() {
    switchView("vocab");
  },
  /* 全库搜索（带防抖，输入停止 250ms 后才过滤） */
  _searchTimer: null,
  bindSearch: function bindSearch() {
    var _this3 = this;
    var input = $("#vocab-search");
    if (!input) return;
    input.oninput = function () {
      clearTimeout(_this3._searchTimer);
      var self = _this3;
      _this3._searchTimer = setTimeout(function () {
        return self._doSearch(input.value);
      }, 250);
    };
  },
  _doSearch: function _doSearch(q) {
    var list = $("#vocab-search-list");
    var query = (q || "").trim().toLowerCase();
    if (!query) {
      list.hidden = true;
      list.innerHTML = "";
      return;
    }
    var matches = Content.allWords().filter(function (w) {
      return w.en.toLowerCase().indexOf(query) >= 0 || w.zh.indexOf(query) >= 0;
    }).slice(0, 30);
    list.hidden = false;
    if (matches.length === 0) {
      list.innerHTML = '<li class="vocab-empty">没有匹配的单词</li>';
      return;
    }
    list.innerHTML = matches.map(function (w) {
      var st = Store.data.mastered.indexOf(w.id) >= 0 ? "已掌握" : Store.dueWords().indexOf(w.id) >= 0 ? "待复习" : "学习中";
      return '<li class="vocab-row" data-speak="' + escAttr(w.en) + '">' + '<div class="vocab-main"><b>' + esc(w.en) + "</b> <span class='phonetic'>" + esc(w.phonetic) + "</span>" + '<div class="vocab-zh">' + esc(w.zh) + "</div></div>" + '<span class="word-status ' + (st === "已掌握" ? "status-learned" : st === "待复习" ? "status-due" : "status-new") + '">' + st + "</span></li>";
    }).join("");
    list.querySelectorAll("[data-speak]").forEach(function (li) {
      li.onclick = function () {
        return Speech.speak(li.dataset.speak);
      };
    });
  }
};
