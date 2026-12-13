/* 软件包管理 —— 固件页面（不属于商店仓库）
 *
 * 数据源：ctl 的 /do/pkg（转调 r106-pkg status）
 * 功能：分组 tab（全部/已安装/可升级/可安装）、依赖展示、安装/卸载/升级、
 *      更新索引、软件源设置弹窗
 */
(function () {
  "use strict";

  var API = "/do/pkg";
  var busy = false;
  var pollTimer = null;
  var lastSig = "";
  var curTab = "all";
  var rows = [];

  var $ = window.$;
  var el = {
    body: document.getElementById("pkBody"),
    space: document.getElementById("pkSpace"),
    idx: document.getElementById("pkIdx"),
    log: document.getElementById("pkLog"),
    tabs: document.getElementById("pkTabs"),
    refresh: document.getElementById("pkRefresh"),
    updateIdx: document.getElementById("pkUpdateIdx"),
    settings: document.getElementById("pkSettings"),
    mask: document.getElementById("pkMask"),
    cfgRepo: document.getElementById("cfgRepo"),
    cfgBackup: document.getElementById("cfgBackup"),
    cfgArch: document.getElementById("cfgArch"),
    cfgPaths: document.getElementById("cfgPaths"),
    cfgSave: document.getElementById("cfgSave"),
    cfgCancel: document.getElementById("cfgCancel"),
    runMask: document.getElementById("pkRunMask"),
    runTitle: document.getElementById("runTitle"),
    runText: document.getElementById("runText"),
    runSpin: document.getElementById("runSpin"),
    runLog: document.getElementById("runLog"),
    runClose: document.getElementById("runClose")
  };
  if (!el.body) { return; }

  /* ★ 弹窗必须挂到 body 下：
     页面是通过 $("#content_noRefresh").html(片段) 注入的，#content_right 以及
     .content / .content-box 这类容器只要有一个带 overflow:hidden / transform，
     position:fixed 就会被裁剪或改以该祖先为参照系，弹窗就"看不见"了。
     另外每次重进页面会重新插入一份 DOM，需要把上一次残留在 body 上的同名节点清掉，
     否则 getElementById 可能拿到旧节点。 */
  function hoist(node, id) {
    if (!node || !node.parentNode) { return node; }
    var dup = document.querySelectorAll("#" + id);
    for (var i = 0; i < dup.length; i++) {
      if (dup[i] !== node && dup[i].parentNode) {
        dup[i].parentNode.removeChild(dup[i]);
      }
    }
    if (node.parentNode !== document.body) { document.body.appendChild(node); }
    return node;
  }
  hoist(el.mask, "pkMask");
  hoist(el.runMask, "pkRunMask");

  function h(s) {
    return String(s == null ? "" : s).replace(/[&<>"']/g, function (c) {
      return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c];
    });
  }

  function bytes(n) {
    n = Number(n) || 0;
    if (n >= 1048576) return (n / 1048576).toFixed(1) + " MB";
    if (n >= 1024) return (n / 1024).toFixed(0) + " KB";
    return n + " B";
  }

  function logLine(t) {
    if (!el.log) { return; }
    el.log.classList.add("on");
    el.log.textContent = t;
    el.log.scrollTop = el.log.scrollHeight;
  }

  function api(path, method, body) {
    return new Promise(function (resolve) {
      var x = new XMLHttpRequest();
      x.open(method || "GET", path, true);
      x.timeout = 20000;
      x.onreadystatechange = function () {
        if (x.readyState !== 4) { return; }
        var o = null;
        try { o = JSON.parse(x.responseText); } catch (e) { o = null; }
        resolve(o || { retcode: -1, msg: "响应异常" });
      };
      if (body) {
        x.setRequestHeader("Content-Type", "application/json");
        x.send(JSON.stringify(body));
      } else {
        x.send();
      }
    });
  }

  /* ---------- 剩余空间 ---------- */
  function loadSpace() {
    api("/do/sysinfo").then(function (o) {
      if (!o || !o.disk) { return; }
      el.space.innerHTML = "剩余空间 <b>" + bytes(o.disk.free) + "</b> / " + bytes(o.disk.total);
      if (o.disk.free < 8 * 1048576) {
        el.space.innerHTML += ' <span class="pk-warn">（偏少，装大包可能失败）</span>';
      }
    });
  }

  /* ---------- 分组 ---------- */
  function inTab(p, tab) {
    var inst = !!p.installed;
    if (tab === "installed") { return inst; }
    if (tab === "upgrade") { return inst && Number(p.update) === 1; }
    if (tab === "available") { return !inst; }
    return true;
  }

  function updateCounts() {
    var n = { all: rows.length, installed: 0, upgrade: 0, available: 0 };
    rows.forEach(function (p) {
      if (p.installed) { n.installed++; } else { n.available++; }
      if (p.installed && Number(p.update) === 1) { n.upgrade++; }
    });
    el.tabs.querySelectorAll(".pk-tab").forEach(function (t) {
      var id = t.getAttribute("data-tab");
      var s = t.querySelector(".n");
      if (s) { s.textContent = n[id] || 0; }
    });
  }

  function render() {
    var list = rows.filter(function (p) { return inTab(p, curTab); });
    if (!list.length) {
      var tip = {
        all: "还没有可安装的包，先点「更新索引」",
        installed: "还没有安装任何包",
        upgrade: "没有可升级的包",
        available: "没有可安装的包"
      }[curTab] || "没有内容";
      el.body.innerHTML = '<tr><td colspan="6" class="pk-empty">' + tip + "</td></tr>";
      return;
    }

    el.body.innerHTML = list.map(function (p) {
      var inst = p.installed || "";
      var hasUp = Number(p.update) === 1;
      var tag = inst
        ? '<span class="pk-tag on">已安装 ' + h(inst) + "</span>" +
          (hasUp ? '<span class="pk-tag up" style="margin-left:4px">可升级</span>' : "")
        : '<span class="pk-tag off">未安装</span>';

      var deps = (p.requires && p.requires.length)
        ? '<div class="dep">依赖：' + p.requires.map(h).join("、") + "</div>" : "";

      var act = [];
      if (inst) {
        if (hasUp) { act.push('<button class="pk-mini" data-a="install" data-id="' + h(p.id) + '">升级</button>'); }
        act.push('<button class="pk-mini danger" data-a="remove" data-id="' + h(p.id) + '">卸载</button>');
      } else {
        act.push('<button class="pk-mini" data-a="install" data-id="' + h(p.id) + '">安装</button>');
      }

      return "<tr>" +
        '<td class="id">' + h(p.id) + "</td>" +
        '<td><div class="name">' + h(p.name || p.id) + "</div>" +
          '<div class="sum">' + h(p.category || "") +
          (p.summary ? " · " + h(p.summary) : "") + "</div>" + deps + "</td>" +
        '<td class="num">' + h(p.latest || "-") + "</td>" +
        '<td class="num">' + bytes(p.size) + "</td>" +
        "<td>" + tag + "</td>" +
        '<td><div class="pk-act">' + act.join("") + "</div></td>" +
        "</tr>";
    }).join("");
  }

  /* ---------- 拉数据 ---------- */
  function sigOf(list) {
    return JSON.stringify((list || []).map(function (p) {
      return [p.id, p.installed, p.update];
    }));
  }

  function load(quiet) {
    if (busy && quiet) { return; }
    api(API, "GET").then(function (o) {
      if (!o || o.retcode !== 0) {
        el.body.innerHTML = '<tr><td colspan="6" class="pk-empty">' +
          "读取失败：" + h((o && o.msg) || "未知") + "（r106-pkg 装了吗？）</td></tr>";
        return;
      }
      rows = o.packages || [];
      var sig = sigOf(rows);
      if (sig !== lastSig) { lastSig = sig; updateCounts(); render(); }
      if (el.idx) { el.idx.textContent = "共 " + (o.count || rows.length) + " 个包"; }
    });
  }

  function pollUntilChange(prevSig, done) {
    var n = 0;
    if (pollTimer) { clearInterval(pollTimer); }
    pollTimer = setInterval(function () {
      n++;
      api(API, "GET").then(function (o) {
        if (!o || o.retcode !== 0) { return; }
        var list = o.packages || [];
        var sig = sigOf(list);
        if (sig !== prevSig || n > 60) {
          clearInterval(pollTimer); pollTimer = null;
          rows = list; lastSig = sig;
          updateCounts(); render();
          if (done) { done(); }
        }
      });
    }, 2000);
  }

  /* ---------- 交互 ---------- */
  el.tabs.addEventListener("click", function (e) {
    var t = e.target.closest(".pk-tab");
    if (!t) { return; }
    curTab = t.getAttribute("data-tab");
    el.tabs.querySelectorAll(".pk-tab").forEach(function (x) {
      x.classList.toggle("on", x === t);
    });
    render();
  });

  el.body.addEventListener("click", function (e) {
    var b = e.target.closest("button[data-a]");
    if (!b || busy) { return; }
    var id = b.getAttribute("data-id");
    var a = b.getAttribute("data-a");
    var prev = lastSig;

    if (a === "remove") {
      if (!window.confirm("卸载 " + id + "？\n订阅等用户数据通常会被保留。")) { return; }
      busy = true; b.disabled = true;
      logLine("正在卸载 " + id + " …");
      api(API + "/remove", "POST", { id: id }).then(function (o) {
        busy = false;
        logLine((o && o.out) || "完成");
        setTimeout(function () { load(true); loadSpace(); }, 800);
      });
      return;
    }

    if (a === "install") {
      busy = true; b.disabled = true;
      logLine("正在安装 " + id + "（有依赖会先装依赖），包体大的话要等一会…");
      api(API + "/install", "POST", { id: id }).then(function (o) {
        busy = false;
        if (!o || o.retcode !== 0) {
          logLine("启动失败：" + ((o && o.msg) || "未知"));
          return;
        }
        pollUntilChange(prev, function () { logLine("安装流程已结束"); loadSpace(); });
      });
    }
  });

  el.refresh.onclick = function () { load(true); loadSpace(); };

  /* ---------- 弹窗显隐（统一入口，避免 class 与内联样式打架） ---------- */
  function maskShow(m, on) {
    if (!m) { return; }
    if (on) {
      m.style.display = "flex";
      m.classList.add("on");
    } else {
      m.classList.remove("on");
      m.style.display = "";
    }
  }

  /* ---------- 进度弹窗（更新索引） ---------- */
  var runTimer = null;

  function runOpen(title, text) {
    if (!el.runMask) {
      /* 兜底：节点没取到就用最原始的方式提示，绝不静默失败 */
      logLine(title || "执行中");
      return;
    }
    el.runTitle.textContent = title || "执行中";
    el.runText.textContent = text || "请稍候…";
    el.runSpin.className = "pk-spin";
    el.runLog.textContent = "";
    el.runClose.disabled = true;
    maskShow(el.runMask, true);
  }

  function runFinish(ok, title, text) {
    if (runTimer) { clearInterval(runTimer); runTimer = null; }
    el.runSpin.className = "pk-spin " + (ok ? "done" : "err");
    el.runTitle.textContent = title;
    el.runText.textContent = text;
    el.runClose.disabled = false;      /* 完成也不自动关，等用户点关闭 */
    busy = false;
    if (el.updateIdx) { el.updateIdx.disabled = false; }
    load(true);
    loadSpace();
  }

  function runPoll() {
    api(API + "/log").then(function (o) {
      if (!o || o.retcode !== 0) { return; }
      var txt = o.log || "";
      /* 只保留最后 40 行，别把弹窗撑爆 */
      var lines = txt.split("\n");
      if (lines.length > 40) { lines = lines.slice(lines.length - 40); }
      el.runLog.textContent = lines.join("\n");
      el.runLog.scrollTop = el.runLog.scrollHeight;

      var done = /索引已更新/.test(txt);
      var failed = /失败|错误|error/i.test(txt) && !done;
      if (done) {
        var m = txt.match(/索引已更新：(\d+)\s*个包/);
        runFinish(true, "索引更新完成",
          m ? ("共 " + m[1] + " 个包，列表已刷新") : "列表已刷新");
      } else if (failed) {
        runFinish(false, "索引更新失败", "请检查软件源地址或网络，详见下方输出");
      }
    });
  }

  el.updateIdx.onclick = function () {
    if (busy) { return; }
    busy = true; el.updateIdx.disabled = true;
    logLine("");
    el.log && el.log.classList.remove("on");
    runOpen("正在更新索引", "正在从软件源拉取索引，请稍候…");
    api(API + "/update", "POST", {}).then(function (o) {
      if (!o || o.retcode !== 0) {
        runFinish(false, "无法开始更新", (o && o.msg) || "未知错误");
        return;
      }
      if (runTimer) { clearInterval(runTimer); }
      runTimer = setInterval(runPoll, 1000);
      runPoll();
      /* 兜底：90 秒还没结束就报超时（弹窗仍然留着） */
      setTimeout(function () {
        if (runTimer) { runFinish(false, "更新超时", "90 秒内没有完成，可稍后重试"); }
      }, 90000);
    });
  };

  if (el.runClose) {
    el.runClose.onclick = function () { maskShow(el.runMask, false); };
  }
  if (el.runMask) {
    el.runMask.addEventListener("click", function (e) {
      if (e.target === el.runMask && !el.runClose.disabled) {
        maskShow(el.runMask, false);
      }
    });
  }

  /* ---------- 设置弹窗 ---------- */
  function openSettings() {
    api(API + "/config", "GET").then(function (o) {
      if (!o || o.retcode !== 0) { logLine("读取配置失败"); return; }
      el.cfgRepo.value = o.repo_url || "";
      el.cfgBackup.value = o.backup_url || "";
      el.cfgArch.value = o.arch || "";
      el.cfgPaths.textContent = "状态目录 " + (o.root || "-") + "，安装到 " + (o.dest || "/");
      maskShow(el.mask, true);
    });
  }

  function closeSettings() { maskShow(el.mask, false); }

  el.settings.onclick = openSettings;
  el.cfgCancel.onclick = closeSettings;
  el.mask.addEventListener("click", function (e) {
    if (e.target === el.mask) { closeSettings(); }
  });

  el.cfgSave.onclick = function () {
    var repo = (el.cfgRepo.value || "").trim();
    if (!repo || repo.indexOf("http") !== 0) {
      window.alert("软件源必须以 http:// 或 https:// 开头");
      return;
    }
    el.cfgSave.disabled = true;
    api(API + "/config", "POST", {
      repo_url: repo,
      backup_url: (el.cfgBackup.value || "").trim(),
      arch: (el.cfgArch.value || "").trim()
    }).then(function (o) {
      el.cfgSave.disabled = false;
      if (!o || o.retcode !== 0) {
        window.alert((o && o.msg) || "保存失败");
        return;
      }
      closeSettings();
      logLine("软件源已保存，建议点「更新索引」拉一次新索引");
    });
  };

  /* ---------- 启动 ---------- */
  function init() {
    if (el.body.getAttribute("data-inited") === "1") { return; }
    el.body.setAttribute("data-inited", "1");
    loadSpace();
    load(true);
    setInterval(function () { if (!busy) { load(true); } }, 15000);
  }

  init();
})();
