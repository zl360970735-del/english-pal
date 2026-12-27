/* ============ vocab.js — 单词本 / 错词本（SRS 排程） ============ */
"use strict";

const Vocab = {
  render() {
    const dueIds = Store.dueWords();
    const dueList = $("#vocab-due-list");
    dueList.innerHTML = "";
    $("#vocab-due-count").textContent = dueIds.length;
    $("#vocab-upcoming-count").textContent = Store.upcomingCount();
    $("#vocab-mastered-count").textContent = Store.data.mastered.length;

    const now = Date.now();
    dueIds.forEach((id) => {
      const w = Content.wordById(id);
      if (w) dueList.appendChild(this._row(w, "due"));
    });
    if (dueIds.length === 0) {
      dueList.innerHTML = '<li class="vocab-empty">暂无待复习的错词。答错的词会自动出现在这里，按 1 / 3 / 7 / 14 天复现。</li>';
    }

    // 未到期（按到期时间排序，最多显示 20 个）
    const upList = $("#vocab-upcoming-list");
    upList.innerHTML = "";
    const upcoming = Object.entries(Store.data.srs)
      .filter(([, s]) => s.due > now)
      .sort((a, b) => a[1].due - b[1].due)
      .slice(0, 20);
    for (let i = 0; i < upcoming.length; i++) {
      const w = Content.wordById(upcoming[i][0]);
      if (w) upList.appendChild(this._row(w, "upcoming"));
    }
    if (upcoming.length === 0) upList.innerHTML = '<li class="vocab-empty">没有排程中的词。</li>';

    // 已掌握
    const mList = $("#vocab-mastered-list");
    mList.innerHTML = "";
    Store.data.mastered.forEach((id) => {
      const w = Content.wordById(id);
      if (w) mList.appendChild(this._row(w, "mastered"));
    });
    if (Store.data.mastered.length === 0) mList.innerHTML = '<li class="vocab-empty">还没有毕业的词，加油～</li>';

    this._renderWall();

    $("#btn-review-due").disabled = dueIds.length === 0;
    $("#btn-review-due").textContent = dueIds.length ? "开始复习（" + dueIds.length + " 词）" : "暂无待复习";
  },

  /* 成就墙：已掌握单词做成收集网格 */
  _renderWall() {
    const grid = $("#wall-grid");
    if (!grid) return;
    const mastered = Store.data.mastered;
    $("#wall-count").textContent = "已掌握 " + mastered.length + " 词";
    const total = Content.allWords().length;
    if (mastered.length === 0) {
      grid.innerHTML = '<p class="muted wall-hint">掌握一个词后，它会亮在这里。集齐所有词是你的专属成就。</p>';
      $("#wall-hint").textContent = "";
      return;
    }
    // 最多展示 120 个 chip，避免过长
    const shown = mastered.slice(-120);
    grid.innerHTML = shown.map((id) => {
      const w = Content.wordById(id);
      return w ? '<span class="wall-chip" title="' + escAttr(w.zh) + '">' + esc(w.en) + "</span>" : "";
    }).join("");
    const pct = Math.round((mastered.length / total) * 100);
    $("#wall-hint").textContent = "已点亮 " + mastered.length + " / " + total + "（" + pct + "%）· 继续加油！";
  },

  _row(w, kind) {
    const li = document.createElement("li");
    li.className = "vocab-row";
    let right = "";
    if (kind === "mastered") {
      right = '<button class="btn-mini" data-act="reset" data-id="' + w.id + '">重置</button>';
    } else {
      right = '<button class="btn-mini" data-act="master" data-id="' + w.id + '">已掌握</button>' +
              '<button class="btn-mini" data-act="reset" data-id="' + w.id + '">重置</button>';
    }
    const s = Store.data.srs[w.id];
    const stageInfo = s ? "· 第 " + (s.stage + 1) + "/4 轮" : "";
    li.innerHTML =
      '<div class="vocab-main"><b>' + esc(w.en) + "</b> <span class='phonetic'>" + esc(w.phonetic) + "</span>" +
      '<div class="vocab-zh">' + esc(w.zh) + " " + stageInfo + "</div></div>" +
      '<div class="vocab-actions"><button class="btn-mini" data-act="speak" data-id="' + w.id + '">🔊</button>' + right + "</div>";
    li.querySelectorAll("button").forEach((b) => {
      b.onclick = () => {
        const id = b.dataset.id;
        if (b.dataset.act === "speak") Speech.speak(Content.wordById(id).en);
        else if (b.dataset.act === "master") { Store.srsMaster(id); toast("已标记掌握"); this.render(); }
        else if (b.dataset.act === "reset") { Store.srsReset(id); toast("已放回待复习"); this.render(); }
      };
    });
    return li;
  },

  open() { switchView("vocab"); },

  /* 全库搜索（带防抖，输入停止 250ms 后才过滤） */
  _searchTimer: null,
  bindSearch() {
    const input = $("#vocab-search");
    if (!input) return;
    input.oninput = () => {
      clearTimeout(this._searchTimer);
      const self = this;
      this._searchTimer = setTimeout(() => self._doSearch(input.value), 250);
    };
  },
  _doSearch(q) {
    const list = $("#vocab-search-list");
    const query = (q || "").trim().toLowerCase();
    if (!query) { list.hidden = true; list.innerHTML = ""; return; }
    const matches = Content.allWords().filter((w) =>
      w.en.toLowerCase().indexOf(query) >= 0 || w.zh.indexOf(query) >= 0
    ).slice(0, 30);
    list.hidden = false;
    if (matches.length === 0) {
      list.innerHTML = '<li class="vocab-empty">没有匹配的单词</li>';
      return;
    }
    list.innerHTML = matches.map((w) => {
      const st = Store.data.mastered.indexOf(w.id) >= 0 ? "已掌握"
        : (Store.dueWords().indexOf(w.id) >= 0 ? "待复习" : "学习中");
      return '<li class="vocab-row" data-speak="' + escAttr(w.en) + '">' +
        '<div class="vocab-main"><b>' + esc(w.en) + "</b> <span class='phonetic'>" + esc(w.phonetic) + "</span>" +
        '<div class="vocab-zh">' + esc(w.zh) + "</div></div>" +
        '<span class="word-status ' + (st === "已掌握" ? "status-learned" : st === "待复习" ? "status-due" : "status-new") + '">' + st + "</span></li>";
    }).join("");
    list.querySelectorAll("[data-speak]").forEach((li) => {
      li.onclick = () => Speech.speak(li.dataset.speak);
    });
  },
};