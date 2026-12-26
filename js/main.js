/* ============ main.js — 内容加载 / 导航 / 设置 / 启动 ============ */
"use strict";

/* ---------- 课程数据 ---------- */
const Content = {
  units: [],
  _wordIndex: null,

  async load() {
    const res = await fetch("data/courses.json");
    if (!res.ok) throw new Error("课程数据加载失败");
    const data = await res.json();
    this.units = data.units || [];
    this._wordIndex = null;
  },

  wordById(id) {
    if (!this._wordIndex) {
      this._wordIndex = {};
      for (const u of this.units) for (const w of u.words) this._wordIndex[w.id] = w;
    }
    return this._wordIndex[id] || null;
  },

  unitOfWord(wordId) {
    for (const u of this.units) if (u.words.some((w) => w.id === wordId)) return u;
    return this.units[0];
  },
};

/* ---------- 顶栏 ---------- */
const Topbar = {
  render() {
    $("#top-xp").textContent = Store.data.xp;
    $("#top-days").textContent = Store.studyDays();
    $("#top-due").textContent = Store.dueWords().length;
  },
};

/* ---------- 轻提示 ---------- */
let _toastTimer = null;
function toast(msg) {
  const el = $("#toast");
  el.textContent = msg;
  el.classList.add("show");
  clearTimeout(_toastTimer);
  _toastTimer = setTimeout(() => el.classList.remove("show"), 2200);
}

/* ---------- 视图切换 ---------- */
function switchView(name) {
  document.querySelectorAll(".view").forEach((v) => v.classList.remove("active"));
  const el = document.getElementById("view-" + name);
  if (el) el.classList.add("active");
  document.querySelectorAll(".tab").forEach((t) => t.classList.toggle("active", t.dataset.view === name));
  if (name === "path") Path.render();
  if (name === "vocab") Vocab.render();
  if (name === "stats") Stats.render();
}

/* ---------- 设置 ---------- */
function bindSettings() {
  const s = Store.data.settings;
  $("#set-rate").value = String(s.rate);
  $("#set-rate").onchange = (e) => { s.rate = Number(e.target.value); Store.persist(); Speech.speak("This is a sample."); };
  $("#set-sound").checked = s.sound;
  $("#set-sound").onchange = (e) => { s.sound = e.target.checked; Store.persist(); };
  $("#free-toggle").onchange = (e) => { s.free = e.target.checked; Store.persist(); Path.render(); toast(e.target.checked ? "自由练习已开启：所有关卡开放" : "已回到顺序闯关模式"); };

  $("#btn-export").onclick = () => {
    const blob = new Blob([Store.exportJSON()], { type: "application/json" });
    const a = document.createElement("a");
    a.href = URL.createObjectURL(blob);
    a.download = "englishpal-backup-" + todayKey() + ".json";
    a.click();
    URL.revokeObjectURL(a.href);
    toast("已导出备份文件");
  };
  $("#btn-import").onclick = () => $("#import-file").click();
  $("#import-file").onchange = (e) => {
    const file = e.target.files[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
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
  $("#btn-reset-all").onclick = () => {
    if (confirm("确定清空所有学习进度吗？此操作不可恢复（建议先导出备份）。")) {
      Store.resetAll();
      toast("已重置");
      switchView("path");
      Topbar.render();
    }
  };
}

/* ---------- 启动 ---------- */
async function init() {
  Store.load();
  bindSettings();

  document.querySelectorAll(".tab").forEach((t) => { t.onclick = () => switchView(t.dataset.view); });
  $("#btn-review-due").onclick = () => {
    const ids = Store.dueWords();
    if (ids.length === 0) { toast("暂无待复习的错词"); return; }
    Session.startReview(ids);
  };
  $("#session-close").onclick = () => {
    if (Session.active && !confirm("退出本次学习？已获得的 XP 会保留。")) return;
    Session.close();
  };

  try {
    await Content.load();
  } catch (e) {
    document.getElementById("app").innerHTML =
      '<div style="padding:40px 20px;text-align:center"><h2>课程数据加载失败</h2><p>请通过启动脚本运行：<br><code>./start.sh</code> 或 <code>python3 -m http.server</code><br>（直接双击打开 html 文件无法加载 JSON 数据）</p></div>';
    return;
  }

  switchView("path");
  Vocab.render();
  Stats.render();
  Topbar.render();

  if ("serviceWorker" in navigator && location.protocol.startsWith("http")) {
    navigator.serviceWorker.register("sw.js").catch(() => {});
  }
}

/* 全局错误兜底：任何 JS 错误都显示在屏幕上，方便定位 */
window.addEventListener("error", (e) => {
  try {
    const el = document.getElementById("toast");
    if (el) { el.textContent = "⚠️ 页面出错了：" + (e.message || "未知错误"); el.classList.add("show"); }
  } catch (err) {}
});

document.addEventListener("DOMContentLoaded", init);