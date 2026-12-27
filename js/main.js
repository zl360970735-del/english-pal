/* ============ main.js — 内容加载 / 导航 / 设置 / 启动 ============ */
"use strict";

/* ---------- 课程数据 ---------- */
var Content = {
  units: [],
  _wordIndex: null,
  /* 不用 async/await（兼容旧内核）；file:// 或无 fetch 时走同步 XHR */load: function load() {
    var self = this;
    var p;
    if (typeof fetch === "undefined" || location.protocol === "file:") {
      p = new Promise(function (resolve, reject) {
        try {
          var xhr = new XMLHttpRequest();
          xhr.open("GET", "data/courses.json", false);
          xhr.overrideMimeType("application/json");
          xhr.send(null);
          if (!xhr.responseText) return reject(new Error("课程数据加载失败"));
          resolve(JSON.parse(xhr.responseText));
        } catch (e) {
          reject(e);
        }
      });
    } else {
      p = fetch("data/courses.json").then(function (res) {
        if (!res.ok) throw new Error("课程数据加载失败");
        return res.json();
      });
    }
    return p.then(function (data) {
      self.units = data.units || [];
      self._wordIndex = null;
    });
  },
  wordById: function wordById(id) {
    if (!this._wordIndex) {
      this._wordIndex = {};
      for (var i = 0; i < this.units.length; i++) {
        var us = this.units[i];
        for (var j = 0; j < us.words.length; j++) this._wordIndex[us.words[j].id] = us.words[j];
      }
    }
    return this._wordIndex[id] || null;
  },
  unitOfWord: function unitOfWord(wordId) {
    for (var i = 0; i < this.units.length; i++) {
      var u = this.units[i];
      if (u.words.some(function (w) {
        return w.id === wordId;
      })) return u;
    }
    return this.units[0];
  },
  /** 全部词条（自适应干扰项用），带缓存 */allWords: function allWords() {
    if (!this._allWords) {
      this._allWords = [];
      for (var i = 0; i < this.units.length; i++) {
        this._allWords = this._allWords.concat(this.units[i].words);
      }
    }
    return this._allWords;
  }
};

/* ---------- 顶栏 ---------- */
var Topbar = {
  render: function render() {
    $("#top-xp").textContent = Store.data.xp;
    $("#top-days").textContent = Store.studyDays();
    $("#top-due").textContent = Store.dueWords().length;
  }
};

/* ---------- 轻提示 ---------- */
var _toastTimer = null;
function toast(msg) {
  var el = $("#toast");
  el.textContent = msg;
  el.classList.add("show");
  clearTimeout(_toastTimer);
  _toastTimer = setTimeout(function () {
    return el.classList.remove("show");
  }, 2200);
}

/* ---------- 徽章解锁弹窗 ---------- */
function showBadgeModal(badges) {
  var modal = $("#badge-modal");
  if (!modal) return;
  $("#bm-list").innerHTML = badges.map(function (b) {
    return '<div class="bm-item"><span class="bm-emoji">' + b.emoji + "</span>" + "<div><b>" + esc(b.name) + "</b><small>" + esc(b.desc) + "</small></div></div>";
  }).join("");
  modal.hidden = false;
  Speech.beep("done");
  if (typeof confettiBurst === "function") confettiBurst(40);
}

/* ---------- 彩带粒子（章节/结算庆祝） ---------- */
function confettiBurst(count) {
  try {
    var layer = document.getElementById("confetti-layer");
    if (!layer) return;
    var colors = ["#2e8b6d", "#f5a623", "#3b82c4", "#e0533d", "#9b59b6", "#ffd166"];
    var n = count || 30;
    for (var i = 0; i < n; i++) {
      var p = document.createElement("div");
      p.className = "confetti-piece";
      p.style.left = Math.random() * 100 + "vw";
      p.style.background = colors[Math.floor(Math.random() * colors.length)];
      p.style.animationDuration = 1.6 + Math.random() * 1.2 + "s";
      p.style.animationDelay = Math.random() * 0.3 + "s";
      layer.appendChild(p);
      (function (el) {
        setTimeout(function () {
          if (el.parentNode) el.parentNode.removeChild(el);
        }, 3400);
      })(p);
    }
  } catch (e) {}
}

/* ---------- 视图切换 ---------- */
function switchView(name) {
  document.querySelectorAll(".view").forEach(function (v) {
    return v.classList.remove("active");
  });
  var el = document.getElementById("view-" + name);
  if (el) el.classList.add("active");
  document.querySelectorAll(".tab").forEach(function (t) {
    return t.classList.toggle("active", t.dataset.view === name);
  });
  if (name === "path") Path.render();
  if (name === "vocab") Vocab.render();
  if (name === "stats") Stats.render();
}

/* ---------- 字号 ---------- */
function applyFontSize(size) {
  document.documentElement.setAttribute("data-fs", size || "md");
}

/* ---------- 设置 ---------- */
function bindSettings() {
  var s = Store.data.settings;
  $("#set-rate").value = String(s.rate);
  $("#set-rate").onchange = function (e) {
    s.rate = Number(e.target.value);
    Store.persist();
    Speech.speak("This is a sample.");
  };
  $("#set-sound").checked = s.sound;
  $("#set-sound").onchange = function (e) {
    s.sound = e.target.checked;
    Store.persist();
  };
  $("#set-vibrate").checked = s.vibrate !== false;
  $("#set-vibrate").onchange = function (e) {
    s.vibrate = e.target.checked;
    Store.persist();
  };
  $("#set-fontsize").value = s.fontSize || "md";
  $("#set-fontsize").onchange = function (e) {
    s.fontSize = e.target.value;
    Store.persist();
    applyFontSize(s.fontSize);
  };
  $("#btn-show-onboarding").onclick = function () {
    return showOnboarding();
  };
  applyFontSize(s.fontSize);
  $("#free-toggle").onchange = function (e) {
    s.free = e.target.checked;
    Store.persist();
    Path.render();
    toast(e.target.checked ? "自由练习已开启：所有关卡开放" : "已回到顺序闯关模式");
  };
  $("#btn-export").onclick = function () {
    var blob = new Blob([Store.exportJSON()], {
      type: "application/json"
    });
    var a = document.createElement("a");
    a.href = URL.createObjectURL(blob);
    a.download = "englishpal-backup-" + todayKey() + ".json";
    a.click();
    URL.revokeObjectURL(a.href);
    toast("已导出备份文件");
  };
  $("#btn-import").onclick = function () {
    return $("#import-file").click();
  };
  $("#import-file").onchange = function (e) {
    var file = e.target.files[0];
    if (!file) return;
    var reader = new FileReader();
    reader.onload = function () {
      try {
        Store.importJSON(reader.result);
        toast("导入成功");
        switchView("path");
        Topbar.render();
      } catch (err) {
        toast("导入失败：文件不是有效的备份");
      }
    };
    reader.readAsText(file);
    e.target.value = "";
  };
  $("#btn-reset-all").onclick = function () {
    if (confirm("确定清空所有学习进度吗？此操作不可恢复（建议先导出备份）。")) {
      Store.resetAll();
      toast("已重置");
      switchView("path");
      Topbar.render();
    }
  };
}

/* ---------- 新手引导 ---------- */
var _obIndex = 0;
function showOnboarding() {
  _obIndex = 0;
  var modal = $("#onboarding");
  if (!modal) return;
  modal.hidden = false;
  _obRender();
  // 绑定翻页按钮（每次打开重新绑定，避免重复）
  $("#ob-next").onclick = function () {
    var slides = modal.querySelectorAll(".ob-slide");
    if (_obIndex < slides.length - 1) {
      _obIndex++;
      _obRender();
    } else _obFinish();
  };
  $("#ob-skip").onclick = _obFinish;
}
function _obRender() {
  var modal = $("#onboarding");
  var slides = modal.querySelectorAll(".ob-slide");
  slides.forEach(function (s, i) {
    s.hidden = i !== _obIndex;
  });
  // 圆点
  var dots = $("#ob-dots");
  dots.innerHTML = "";
  slides.forEach(function (s, i) {
    var d = document.createElement("span");
    d.className = "ob-dot" + (i === _obIndex ? " active" : "");
    dots.appendChild(d);
  });
  $("#ob-next").textContent = _obIndex === slides.length - 1 ? "开始学习 🚀" : "下一步";
}
function _obFinish() {
  var modal = $("#onboarding");
  if (modal) modal.hidden = true;
  Store.data.settings.onboarded = true;
  Store.persist();
}

/* ---------- 启动（不使用 async/await） ---------- */
function init() {
  Store.load();
  bindSettings();
  Vocab.bindSearch();
  document.querySelectorAll(".tab").forEach(function (t) {
    t.onclick = function () {
      return switchView(t.dataset.view);
    };
  });
  $("#btn-review-due").onclick = function () {
    var ids = Store.dueWords();
    if (ids.length === 0) {
      toast("暂无待复习的错词");
      return;
    }
    Session.startReview(ids);
  };
  $("#session-close").onclick = function () {
    if (Session.active && !confirm("退出本次学习？已获得的 XP 会保留。")) return;
    Session.close();
  };
  $("#bm-close").onclick = function () {
    $("#badge-modal").hidden = true;
  };
  Content.load().then(function () {
    switchView("path");
    Vocab.render();
    Stats.render();
    Topbar.render();

    // 首次启动 → 新手引导
    if (!Store.data.settings.onboarded) {
      setTimeout(showOnboarding, 400);
    }
    if ("serviceWorker" in navigator && location.protocol.startsWith("http")) {
      navigator.serviceWorker.register("sw.js").catch(function () {});
    }
  }).catch(function () {
    document.getElementById("app").innerHTML = '<div style="padding:40px 20px;text-align:center"><h2>课程数据加载失败</h2><p>请通过启动脚本运行：<br><code>./start.sh</code> 或 <code>python3 -m http.server</code><br>（直接双击打开 html 文件无法加载 JSON 数据）</p></div>';
  });
}

/* 全局错误兜底：任何 JS 错误都显示在屏幕上（含文件与行号），且不自动消失 */
function showPersistentError(msg) {
  try {
    var el = document.getElementById("toast");
    if (!el) return;
    clearTimeout(_toastTimer);
    el.textContent = msg;
    el.classList.add("show");
  } catch (err) {}
}
window.addEventListener("error", function (e) {
  var msg = "⚠️ 页面出错了：" + (e.message || "未知错误");
  if (e.filename) msg += " @ " + String(e.filename).split("/").pop() + ":" + e.lineno;
  showPersistentError(msg);
});
window.addEventListener("unhandledrejection", function (e) {
  var r = e.reason;
  showPersistentError("⚠️ 异步错误：" + (r && r.message ? r.message : String(r)));
});
document.addEventListener("DOMContentLoaded", init);
