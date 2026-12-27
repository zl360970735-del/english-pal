/* ============ path.js — 学习路径地图 + 自由练习 ============ */
"use strict";

const NODE_KINDS = [
  { kind: "words", title: "新词闯关", desc: "认识本单元的生词" },
  { kind: "sentences", title: "句型闯关", desc: "把句子说出来、拼出来" },
  { kind: "mixed", title: "综合复习", desc: "词 + 句 + 跟读混合" },
];

/** 由单元生成关卡节点（数据驱动：有对话/短文数据时追加对应关卡） */
function nodesForUnit(unit) {
  const nodes = NODE_KINDS.map((nk, i) => ({
    id: unit.id + "-n" + (i + 1),
    unitId: unit.id,
    kind: nk.kind,
    title: nk.title,
    desc: nk.desc,
  }));
  if (unit.dialogues && unit.dialogues.length >= 2) {
    nodes.push({ id: unit.id + "-n4", unitId: unit.id, kind: "dialogue", title: "对话实战", desc: "选出最自然的回应" });
  }
  if (unit.readings && unit.readings.length >= 1) {
    nodes.push({ id: unit.id + "-n5", unitId: unit.id, kind: "reading", title: "阅读理解", desc: "读短文，答问题" });
  }
  return nodes;
}

/** 全部节点（按解锁顺序） */
function allNodes() {
  const list = [];
  Content.units.forEach((u) => { list.push(...nodesForUnit(u)); });
  return list;
}

/** 某关卡的解锁状态：done / current / locked */
function nodeStatus(node) {
  const done = (id) => !!(Store.data.nodes[id] && Store.data.nodes[id].done);
  if (done(node.id)) return "done";
  const nodes = allNodes();
  const i = nodes.findIndex((n) => n.id === node.id);
  if (i === 0) return "current";
  // 前面所有节点完成 → 当前
  for (let j = 0; j < i; j++) if (!done(nodes[j].id)) return "locked";
  return "current";
}

/** 完成某关后的下一关（跨单元），没有则 null */
function nextNodeAfter(unitId, nodeId) {
  const nodes = allNodes();
  const i = nodes.findIndex((n) => n.id === nodeId);
  if (i < 0 || i + 1 >= nodes.length) return null;
  const next = nodes[i + 1];
  const unit = Content.units.find((u) => u.id === next.unitId);
  return { unit, node: next };
}

const Path = {
  render() {
    const wrap = $("#path-units");
    wrap.innerHTML = "";
    const free = Store.data.settings.free;

    Content.units.forEach((unit) => {
      const sec = document.createElement("section");
      sec.className = "unit-card";
      const stageName = unit.stage === 0 ? "阶段 0 · 起步" : unit.stage === 1 ? "阶段 1 · 入门" : "阶段 2 · 实用";
      let nodesHtml = "";
      nodesForUnit(unit).forEach((node) => {
        const nDone = Store.data.nodes[node.id] && Store.data.nodes[node.id].done;
        const st = free ? (nDone ? "done" : "current") : nodeStatus(node);
        const icon = st === "done" ? "✓" : st === "current" ? "▶" : "🔒";
        nodesHtml +=
          '<button class="node-row ' + st + '" data-unit="' + unit.id + '" data-node="' + node.id + '">' +
            '<span class="node-dot">' + icon + "</span>" +
            '<span class="node-info"><b>' + node.title + "</b><small>" + node.desc + "</small></span>" +
            '<span class="node-go">' + (st === "locked" ? "" : st === "done" ? "再练" : "开始") + "</span>" +
          "</button>";
      });
      sec.innerHTML =
        '<div class="unit-head"><span class="unit-emoji">' + unit.emoji + "</span>" +
        '<div><div class="unit-title">' + esc(unit.title) + '</div><div class="unit-desc">' + esc(unit.desc) + "</div>" +
        '<div class="unit-stage">' + stageName + " · " + unit.words.length + " 词 / " + unit.sentences.length + " 句</div></div></div>" +
        '<div class="unit-nodes">' + nodesHtml + "</div>";
      wrap.appendChild(sec);
    });

    wrap.querySelectorAll(".node-row").forEach((btn) => {
      btn.onclick = () => {
        const unit = Content.units.find((u) => u.id === btn.dataset.unit);
        const node = nodesForUnit(unit).find((n) => n.id === btn.dataset.node);
        const st = Store.data.settings.free ? "current" : nodeStatus(node);
        if (st === "locked") {
          toast("先完成前面的关卡就解锁啦；也可以在下方打开「自由练习」");
          return;
        }
        Session.startNode(unit, node);
      };
    });

    // 复习软提示（不强制）
    const dueIds = Store.dueWords();
    const due = dueIds.length;
    const banner = $("#review-banner");
    if (due >= 8) {
      banner.hidden = false;
      $("#review-banner-text").textContent = "有 " + due + " 个词到了复习时间，有空看看？";
      $("#review-banner-btn").onclick = () => Vocab.open();
    } else {
      banner.hidden = true;
    }

    // 智能复习课：有到期词即可一键组课（混合题型）
    const smartCard = $("#smart-review-card");
    if (due > 0) {
      smartCard.hidden = false;
      $("#smart-review-desc").textContent = due + " 个到期词 · 拼写+听力+选择混合";
      $("#btn-smart-review").onclick = () => Session.startReview(dueIds);
    } else {
      smartCard.hidden = true;
    }

    // 薄弱词专项：累计答错 ≥2 次的词
    const weakIds = Store.weakWords(6);
    const weakCard = $("#weak-card");
    const weakReal = weakIds.filter((id) => (Store.data.wrongCount[id] || 0) >= 2);
    if (weakReal.length >= 2) {
      weakCard.hidden = false;
      $("#weak-desc").textContent = "这些词你错过 " + weakReal.length + " 次以上";
      $("#weak-words").innerHTML = weakReal.map((id) => {
        const w = Content.wordById(id);
        return w ? '<span class="weak-chip">' + esc(w.en) + "</span>" : "";
      }).join("");
      $("#btn-weak-review").onclick = () => Session.startReview(weakReal);
    } else {
      weakCard.hidden = true;
    }

    $("#free-toggle").checked = Store.data.settings.free;
    Topbar.render();
  },
};