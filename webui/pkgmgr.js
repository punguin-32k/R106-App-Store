/* 软件包管理 —— 固件页面（不属于商店仓库）
 *
 * 数据来自 ctl 的 /do/pkg（转调 r106-pkg status）
 * 安装/更新索引走后台，本页轮询状态直到有变化。
 */
(function () {
  "use strict";

  var API = "/do/pkg";
  var busy = false;
  var pollTimer = null;
  var lastSig = "";

  var el = {
    body: document.getElementById("pkBody"),
    space: document.getElementById("pkSpace"),
    idx: document.getElementById("pkIdx"),
    log: document.getElementById("pkLog"),
    refresh: document.getElementById("pkRefresh"),
    updateIdx: document.getElementById("pkUpdateIdx")
  };
  if (!el.body) { return; }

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

  /* 剩余空间：/mnt/data（包和状态都在这） */
  function loadSpace() {
    $.ajax({
      url: "/do/sysinfo", type: "GET", dataType: "text", timeout: 8000, cache: false,
      success: function (txt) {
        var o = null;
        try { o = JSON.parse(txt); } catch (e) { o = null; }
        if (!o || !o.disk) { return; }
        el.space.innerHTML = "剩余空间 <b>" + bytes(o.disk.free) + "</b> / " + bytes(o.disk.total);
        if (o.disk.free < 8 * 1048576) {
          el.space.innerHTML += ' <span class="pk-warn">（偏少，装大包可能失败）</span>';
        }
      }
    });
  }

  function render(o) {
    var rows = o.packages || [];
    if (!rows.length) {
      el.body.innerHTML = '<tr><td colspan="6" class="pk-empty">' +
        "还没有可安装的包，先点「更新索引」</td></tr>";
      return;
    }
    el.body.innerHTML = rows.map(function (p) {
      var inst = p.installed || "";
      var hasUp = Number(p.update) === 1;
      var tag = inst
        ? '<span class="pk-tag on">已安装 ' + h(inst) + "</span>" +
          (hasUp ? '<span class="pk-tag up">可升级</span>' : "")
        : '<span class="pk-tag off">未安装</span>';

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
          '<div class="sum">' + h(p.category || "") + (p.summary ? " · " + h(p.summary) : "") + "</div></td>" +
        '<td class="num">' + h(p.latest || "-") + "</td>" +
        '<td class="num">' + bytes(p.size) + "</td>" +
        "<td>" + tag + "</td>" +
        '<td><div class="pk-act">' + act.join("") + "</div></td>" +
        "</tr>";
    }).join("");
  }

  function load(quiet) {
    if (busy && quiet) { return; }
    api(API, "GET").then(function (o) {
      if (!o || o.retcode !== 0) {
        el.body.innerHTML = '<tr><td colspan="6" class="pk-empty">' +
          "读取失败：" + h((o && o.msg) || "未知") + "（r106-pkg 装了吗？）</td></tr>";
        return;
      }
      var sig = JSON.stringify((o.packages || []).map(function (p) {
        return [p.id, p.installed, p.update];
      }));
      if (sig !== lastSig) { lastSig = sig; render(o); }
      if (el.idx) {
        el.idx.textContent = "共 " + (o.count || 0) + " 个包";
      }
    });
  }

  function pollUntilChange(prevSig, done) {
    var n = 0;
    if (pollTimer) { clearInterval(pollTimer); }
    pollTimer = setInterval(function () {
      n++;
      api(API, "GET").then(function (o) {
        if (!o || o.retcode !== 0) { return; }
        var sig = JSON.stringify((o.packages || []).map(function (p) {
          return [p.id, p.installed, p.update];
        }));
        if (sig !== prevSig || n > 60) {
          clearInterval(pollTimer);
          pollTimer = null;
          render(o);
          lastSig = sig;
          if (done) { done(); }
        }
      });
    }, 2000);
  }

  function curSig() { return lastSig; }

  el.body.addEventListener("click", function (e) {
    var b = e.target.closest("button[data-a]");
    if (!b || busy) { return; }
    var id = b.getAttribute("data-id");
    var a = b.getAttribute("data-a");
    var prev = curSig();

    if (a === "remove") {
      if (!window.confirm("卸载 " + id + "？\n订阅等用户数据通常会被保留。")) { return; }
      busy = true;
      b.disabled = true;
      logLine("正在卸载 " + id + " …");
      api(API + "/remove", "POST", { id: id }).then(function (o) {
        busy = false;
        logLine((o && o.out) || "完成");
        setTimeout(function () { load(true); }, 800);
      });
      return;
    }

    if (a === "install") {
      busy = true;
      b.disabled = true;
      logLine("正在安装 " + id + "，包体大的话要等一会…");
      api(API + "/install", "POST", { id: id }).then(function (o) {
        busy = false;
        if (!o || o.retcode !== 0) {
          logLine("启动失败：" + ((o && o.msg) || "未知"));
          return;
        }
        pollUntilChange(prev, function () { logLine("安装流程已结束"); });
      });
    }
  });

  if (el.refresh) {
    el.refresh.onclick = function () { load(true); loadSpace(); };
  }
  if (el.updateIdx) {
    el.updateIdx.onclick = function () {
      if (busy) { return; }
      busy = true;
      el.updateIdx.disabled = true;
      logLine("正在刷新索引…");
      api(API + "/update", "POST", {}).then(function () {
        setTimeout(function () {
          busy = false;
          el.updateIdx.disabled = false;
          load(true);
          logLine("索引已刷新");
        }, 4000);
      });
    };
  }

  function init() {
    if (el.body.getAttribute("data-inited") === "1") { return; }
    el.body.setAttribute("data-inited", "1");
    loadSpace();
    load(true);
    setInterval(function () { if (!busy) { load(true); } }, 15000);
  }

  init();
})();
