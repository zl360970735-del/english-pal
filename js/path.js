/* ============ path.js — 学习路径地图 + 自由练习 ============ */
"use strict";

function _callSpread(a, e, l) { return a.apply(e, l); }
function _toConsumableArray(r) { var a = _iterableToArray(r); return a === r ? _arrayLikeToArray(r) : a || _unsupportedIterableToArray(r) || _nonIterableSpread(); }
function _nonIterableSpread() { throw new TypeError("Invalid attempt to spread non-iterable instance.\nIn order to be iterable, non-array objects must have a [Symbol.iterator]() method."); }
function _unsupportedIterableToArray(r, a) { if (r) { if ("string" == typeof r) return _arrayLikeToArray(r, a); var t = {}.toString.call(r).slice(8, -1); return "Object" === t && r.constructor && (t = r.constructor.name), "Map" === t || "Set" === t ? Array.from(r) : "Arguments" === t || /^(?:Ui|I)nt(?:8|16|32)(?:Clamped)?Array$/.test(t) ? _arrayLikeToArray(r, a) : void 0; } }
function _iterableToArray(r) { var e = "undefined" != typeof Symbol && r[Symbol.iterator] || r["@@iterator"]; if (Array.isArray(r) && (null == e || e === ("undefined" != typeof Symbol && [][Symbol.iterator]) || e === []["@@iterator"])) return r; if (null != e) { for (var t, o = [], a = e.call(r); !(t = a.next()).done;) o.push(t.value); return o; } }
function _arrayLikeToArray(r, a) { (null == a || a > r.length) && (a = r.length); for (var e = 0, n = Array(a); e < a; e++) n[e] = r[e]; return n; }
var NODE_KINDS = [{
  kind: "words",
  title: "新词闯关",
  desc: "认识本单元的生词"
}, {
  kind: "sentences",
  title: "句型闯关",
  desc: "把句子说出来、拼出来"
}, {
  kind: "mixed",
  title: "综合复习",
  desc: "词 + 句 + 跟读混合"
}];

/** 由单元生成关卡节点（数据驱动：有对话/短文数据时追加对应关卡） */
function nodesForUnit(unit) {
  var nodes = NODE_KINDS.map(function (nk, i) {
    return {
      id: unit.id + "-n" + (i + 1),
      unitId: unit.id,
      kind: nk.kind,
      title: nk.title,
      desc: nk.desc
    };
  });
  if (unit.dialogues && unit.dialogues.length >= 2) {
    nodes.push({
      id: unit.id + "-n4",
      unitId: unit.id,
      kind: "dialogue",
      title: "对话实战",
      desc: "选出最自然的回应"
    });
  }
  if (unit.readings && unit.readings.length >= 1) {
    nodes.push({
      id: unit.id + "-n5",
      unitId: unit.id,
      kind: "reading",
      title: "阅读理解",
      desc: "读短文，答问题"
    });
  }
  return nodes;
}

/** 全部节点（按解锁顺序） */
function allNodes() {
  var list = [];
  Content.units.forEach(function (u) {
    _callSpread(list.push, list, _toConsumableArray(nodesForUnit(u)));
  });
  return list;
}

/** 某关卡的解锁状态：done / current / locked */
function nodeStatus(node) {
  var done = function done(id) {
    return !!(Store.data.nodes[id] && Store.data.nodes[id].done);
  };
  if (done(node.id)) return "done";
  var nodes = allNodes();
  var i = nodes.findIndex(function (n) {
    return n.id === node.id;
  });
  if (i === 0) return "current";
  // 前面所有节点完成 → 当前
  for (var j = 0; j < i; j++) if (!done(nodes[j].id)) return "locked";
  return "current";
}

/** 完成某关后的下一关（跨单元），没有则 null */
function nextNodeAfter(unitId, nodeId) {
  var nodes = allNodes();
  var i = nodes.findIndex(function (n) {
    return n.id === nodeId;
  });
  if (i < 0 || i + 1 >= nodes.length) return null;
  var next = nodes[i + 1];
  var unit = Content.units.find(function (u) {
    return u.id === next.unitId;
  });
  return {
    unit: unit,
    node: next
  };
}
var Path = {
  render: function render() {
    var wrap = $("#path-units");
    wrap.innerHTML = "";
    var free = Store.data.settings.free;
    Content.units.forEach(function (unit) {
      var sec = document.createElement("section");
      sec.className = "unit-card";
      var stageName = unit.stage === 0 ? "阶段 0 · 起步" : unit.stage === 1 ? "阶段 1 · 入门" : "阶段 2 · 实用";
      var nodesHtml = "";
      nodesForUnit(unit).forEach(function (node) {
        var nDone = Store.data.nodes[node.id] && Store.data.nodes[node.id].done;
        var st = free ? nDone ? "done" : "current" : nodeStatus(node);
        var icon = st === "done" ? "✓" : st === "current" ? "▶" : "🔒";
        nodesHtml += '<button class="node-row ' + st + '" data-unit="' + unit.id + '" data-node="' + node.id + '">' + '<span class="node-dot">' + icon + "</span>" + '<span class="node-info"><b>' + node.title + "</b><small>" + node.desc + "</small></span>" + '<span class="node-go">' + (st === "locked" ? "" : st === "done" ? "再练" : "开始") + "</span>" + "</button>";
      });
      sec.innerHTML = '<div class="unit-head"><span class="unit-emoji">' + unit.emoji + "</span>" + '<div><div class="unit-title">' + esc(unit.title) + '</div><div class="unit-desc">' + esc(unit.desc) + "</div>" + '<div class="unit-stage">' + stageName + " · " + unit.words.length + " 词 / " + unit.sentences.length + " 句</div></div></div>" + '<div class="unit-nodes">' + nodesHtml + "</div>";
      wrap.appendChild(sec);
    });
    wrap.querySelectorAll(".node-row").forEach(function (btn) {
      btn.onclick = function () {
        var unit = Content.units.find(function (u) {
          return u.id === btn.dataset.unit;
        });
        var node = nodesForUnit(unit).find(function (n) {
          return n.id === btn.dataset.node;
        });
        var st = Store.data.settings.free ? "current" : nodeStatus(node);
        if (st === "locked") {
          toast("先完成前面的关卡就解锁啦；也可以在下方打开「自由练习」");
          return;
        }
        Session.startNode(unit, node);
      };
    });

    // 复习软提示（不强制）
    var dueIds = Store.dueWords();
    var due = dueIds.length;
    var banner = $("#review-banner");
    if (due >= 8) {
      banner.hidden = false;
      $("#review-banner-text").textContent = "有 " + due + " 个词到了复习时间，有空看看？";
      $("#review-banner-btn").onclick = function () {
        return Vocab.open();
      };
    } else {
      banner.hidden = true;
    }

    // 智能复习课：有到期词即可一键组课（混合题型）
    var smartCard = $("#smart-review-card");
    if (due > 0) {
      smartCard.hidden = false;
      $("#smart-review-desc").textContent = due + " 个到期词 · 拼写+听力+选择混合";
      $("#btn-smart-review").onclick = function () {
        return Session.startReview(dueIds);
      };
    } else {
      smartCard.hidden = true;
    }

    // 薄弱词专项：累计答错 ≥2 次的词
    var weakIds = Store.weakWords(6);
    var weakCard = $("#weak-card");
    var weakReal = weakIds.filter(function (id) {
      return (Store.data.wrongCount[id] || 0) >= 2;
    });
    if (weakReal.length >= 2) {
      weakCard.hidden = false;
      $("#weak-desc").textContent = "这些词你错过 " + weakReal.length + " 次以上";
      $("#weak-words").innerHTML = weakReal.map(function (id) {
        var w = Content.wordById(id);
        return w ? '<span class="weak-chip">' + esc(w.en) + "</span>" : "";
      }).join("");
      $("#btn-weak-review").onclick = function () {
        return Session.startReview(weakReal);
      };
    } else {
      weakCard.hidden = true;
    }
    $("#free-toggle").checked = Store.data.settings.free;
    Topbar.render();
  }
};
