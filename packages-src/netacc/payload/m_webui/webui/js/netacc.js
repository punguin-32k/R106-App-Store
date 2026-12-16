
var ACCEL_LANG_ZH = {
    sw:"网络加速", tip:"提示",
    mode:"代理模式", modeGlobal:"全局", modeRule:"规则",
    modeNoteGlobal:"所有流量走代理", modeNoteRule:"国内直连，其余走代理",
    auto:"开机自启", autoNote:"设备启动后自动开启（需已有订阅）",
    modeSwitching:"正在切换模式，代理会重启…", rename:"重命名",
    latBtn:"测延迟", latTesting:"测延迟中…", latTimeout:"超时",
    latAuto:"自动测速", latOff:"自动：关", lat30:"每 30 分钟", lat60:"每 1 小时",
    lat180:"每 3 小时", lat360:"每 6 小时", latLast:"上次测试 %s",
    tipTxt:"开启后，下挂设备通过代理上网，本机自身流量直连（管理页不受影响）。仅代理 TCP（QUIC 已拦截回落）；代理进程约占 20MB 内存，请必要时才启用。",
    on:"运行中", off:"已停止", starting:"启动中…", stopping:"正在关闭…", loading:"读取中…",
    nosub:"暂无订阅，请先添加",
    subs:"订阅配置", nodes:"节点选择", detail:"订阅详情", otherGroup:"其他",
    nodeSub:"节点名与分组来自订阅源，点组标题展开 / 收起。",
    urlph:"订阅地址 http(s)://…", nameph:"备注名（可选）", add:"添加订阅",
    deltips:"确定删除订阅「%s」吗？其节点与用量记录将一并清除。",
    subok:"订阅已更新", subaddok:"订阅已添加",
    subadded:"已添加「%s」，点「应用」切换到该订阅。",
    emptySubs:"还没有订阅。填好下方地址（备注可选），点「添加订阅」。",
    emptyNodes:"还没有订阅，添加后这里会显示节点。",
    pendSubNode:"正在切换到「%s」，应用后显示该订阅的节点。",
    left:"剩余流量", used:"已用流量", expire:"套餐到期",
    upTx:"上传", downTx:"下载", usedPct:"已用 ",
    planOnly:"订阅未在响应头返回用量明细，这里只显示套餐信息；重新添加订阅可刷新。",
    noPlan:"订阅未提供用量与套餐信息。",
    detNote:"用量随每次「添加订阅」同步；进度条 = 已用 / 总量。",
    refresh:"刷 新", apply:"应 用", nochg:"没有需要应用的改动",
    discard:"有未应用的改动，刷新会丢弃它们。继续？",
    fail:"操作失败", needurl:"请填写订阅地址",
    badurl:"地址必须以 http:// 或 https:// 开头",
    waitadd:"正在下载订阅（最长约 45 秒）…", adding:"正在添加…"
};
var ACCEL_LANG_EN = {
    sw:"Acceleration", tip:"Note",
    mode:"Mode", modeGlobal:"Global", modeRule:"Rule",
    modeNoteGlobal:"All traffic through proxy", modeNoteRule:"China direct, others via proxy",
    auto:"Autostart", autoNote:"Start automatically at boot (needs a subscription)",
    modeSwitching:"Switching mode, proxy will restart...", rename:"Rename",
    latBtn:"Test", latTesting:"Testing...", latTimeout:"Timeout",
    latAuto:"Auto test", latOff:"Auto: off", lat30:"Every 30 min", lat60:"Every hour",
    lat180:"Every 3 hours", lat360:"Every 6 hours", latLast:"Last test %s",
    tipTxt:"When enabled, client devices go through the proxy; the router itself stays direct (admin page unaffected). TCP only (QUIC blocked). The proxy uses ~20MB RAM — enable only when needed.",
    on:"Running", off:"Stopped", starting:"Starting...", stopping:"Stopping...", loading:"Loading...",
    nosub:"No subscription yet",
    subs:"Subscriptions", nodes:"Nodes", detail:"Plan", otherGroup:"Others",
    nodeSub:"Node names and groups come from the subscription source; tap a group header to expand.",
    urlph:"Subscription URL http(s)://...", nameph:"Name (optional)", add:"Add",
    deltips:"Delete subscription \"%s\"? Its nodes and usage record will be removed.",
    subok:"Subscription updated", subaddok:"Subscription added",
    subadded:"\"%s\" added. Tap Apply to switch to it.",
    emptySubs:"No subscription yet. Enter a URL below (name optional) and tap Add.",
    emptyNodes:"No subscription yet — nodes appear here after adding one.",
    pendSubNode:"Switching to \"%s\"; its nodes will appear after applying.",
    left:"Remaining", used:"Used", expire:"Expires",
    upTx:"Upload", downTx:"Download", usedPct:"Used ",
    planOnly:"The subscription did not return usage headers; plan info only. Re-add the subscription to refresh.",
    noPlan:"No usage or plan info provided by the subscription.",
    detNote:"Usage syncs when the subscription is fetched; bar = used / total.",
    refresh:"Refresh", apply:"Apply", nochg:"Nothing to apply",
    discard:"Unsaved changes will be lost. Continue?",
    fail:"Operation failed", needurl:"Enter the subscription URL",
    badurl:"URL must start with http:// or https://",
    waitadd:"Fetching subscription (up to ~45s)...", adding:"Adding..."
};
var ACCEL_LANG = (typeof g_currentLang !== "undefined" && g_currentLang === "en_us")
    ? ACCEL_LANG_EN : ACCEL_LANG_ZH;
function acL() { return ACCEL_LANG; }

var g_acStatus = null;
var g_acInfo = null;
var g_acPendSub = 0;
var g_acPendNode = 0;
var g_acBusy = 0;
var g_acHint = "";
var g_acMode = "global";
var g_acAuto = 0;
var g_acSwDirty = 0;
var g_acAutoDirty = 0;
var g_acFull = 1;
var g_acLat = {};
var g_acLatTesting = 0;
var g_acLatTimer = 0;
var g_acLatInterval = 0;
var g_acLatCooldown = 0;
var g_acLatLast = 0;

function acFmt(b) {
    b = Number(b) || 0;
    if (b < 0) { b = 0; }
    if (b < 1) { return "0 B"; }
    if (b < 1024) { return Math.round(b) + " B"; }
    if (b < 1048576) { return (b / 1024).toFixed(2) + " KB"; }
    if (b < 1073741824) { return (b / 1048576).toFixed(2) + " MB"; }
    if (b < 1099511627776) { return (b / 1073741824).toFixed(2) + " GB"; }
    return (b / 1099511627776).toFixed(2) + " TB";
}
function acExpDate(ts) {
    ts = Number(ts) || 0;
    if (ts <= 0) { return ""; }
    var d = new Date(ts * 1000);
    if (isNaN(d.getTime())) { return ""; }
    var m = d.getMonth() + 1, day = d.getDate();
    return d.getFullYear() + "-" + (m < 10 ? "0" + m : m) + "-" + (day < 10 ? "0" + day : day);
}
function acEsc(s) { return $("<i>").text(String(s == null ? "" : s)).html(); }

function acFmtPair(a, b) {
    b = Number(b) || 0; a = Number(a) || 0;
    if (b >= 1099511627776) { return (a / 1099511627776).toFixed(2) + " TB / " + (b / 1099511627776).toFixed(2) + " TB"; }
    if (b >= 1073741824)    { return (a / 1073741824).toFixed(2) + " GB / " + (b / 1073741824).toFixed(2) + " GB"; }
    if (b >= 1048576)       { return (a / 1048576).toFixed(2) + " MB / " + (b / 1048576).toFixed(2) + " MB"; }
    return acFmt(a) + " / " + acFmt(b);
}
function acHost(url) {
    var m = String(url || "").match(/^https?:\/\/([^\/?#]+)/i);
    return m ? m[1] : "";
}
function acPost(url, obj, timeoutMs) {
    var df = $.Deferred();
    $.ajax({ url:url, type:"POST", contentType:"application/json", dataType:"json",
        data: JSON.stringify(obj), timeout: timeoutMs || 60000,
        success:function(o){
            if (o && typeof o.retcode !== "undefined" && o.retcode !== 0) {
                df.reject((o && o.msg) ? o.msg : acL().fail);
            } else { df.resolve(o || {}); }
        },
        error:function(){ df.reject(acL().fail); }
    });
    return df.promise();
}

function acEmojiPrefix(s) {
    try {
        var m = s.match(/^(?:\p{Regional_Indicator}{2}|\p{Extended_Pictographic}(?:\uFE0F|\u200D\p{Extended_Pictographic}\uFE0F?)*)+/u);
        return m ? m[0] : "";
    } catch (e) { return ""; }
}

var AC_REGION_WORDS = [
    "香港","澳门","台湾","日本","新加坡","印度尼西亚","印尼","美国","韩国","朝鲜",
    "英国","德国","法国","加拿大","荷兰","俄罗斯","澳大利亚","新西兰","印度",
    "土耳其","马来西亚","泰国","越南","菲律宾","阿根廷","巴西","智利","墨西哥",
    "阿联酋","迪拜","瑞士","瑞典","意大利","西班牙","波兰","爱尔兰","奥地利",
    "芬兰","挪威","丹麦","乌克兰","以色列","南非","埃及","柬埔寨","尼泊尔",
    "巴基斯坦","蒙古","哈萨克","沙特","卡塔尔","科威特","希腊","捷克","匈牙利",
    "罗马尼亚","保加利亚","葡萄牙","比利时","卢森堡","冰岛","哥伦比亚","秘鲁"
];
var AC_CATEGORY_WORDS = ["专线","中转","直连","IPLC","IEPL","BGP","游戏","流媒体","解锁","家宽"];

function acGroupOf(name) {
    var n = String(name || "");
    var emoji = acEmojiPrefix(n);
    var rest = n.slice(emoji.length);
    var i, label = "";
    for (i = 0; i < AC_REGION_WORDS.length; i++) {
        if (rest.indexOf(AC_REGION_WORDS[i]) >= 0) { label = AC_REGION_WORDS[i]; break; }
    }
    if (!label) {
        var up = rest.toUpperCase();
        for (i = 0; i < AC_CATEGORY_WORDS.length; i++) {
            if (up.indexOf(AC_CATEGORY_WORDS[i].toUpperCase()) >= 0) { label = AC_CATEGORY_WORDS[i]; break; }
        }
    }
    if (!label) {
        var tok = ((rest.replace(/^[\s·.\-|]+/, "").match(/^[^\s|]+/) || [""])[0])
                  .replace(/[\d·.\-_]+$/, "").trim();
        label = tok || acL().nodes;
    }
    return (emoji ? emoji + "·" : "") + label;
}

function acIsFake(name) {
    return /^(剩余流量|距离下次重置|套餐到期|到期时间|流量重置|重置剩余)/.test(String(name || ""));
}

function acSelectedSub() {
    var info = g_acInfo;
    if (!info || !info.subs) { return null; }
    var want = g_acPendSub || info.cur_sub;
    for (var i = 0; i < info.subs.length; i++) {
        if (Number(info.subs[i].id) === Number(want)) { return info.subs[i]; }
    }
    return null;
}

function acRenderLayout(running, starting) {
    var wantOn = !!$("#acSw").prop("checked");
    var full = !!(running || starting || wantOn);
    g_acFull = full ? 1 : 0;
    $("#acRowMode").toggle(!!full);
    $("#acRowTip").toggleClass("ac-hidden", !full);
    $("#acRowNodes").toggleClass("ac-hidden", !full);
    if (!full) { $("#acDetRow").addClass("ac-hidden"); }
    else { acRenderDetail(); }
    $("#acRefresh").toggle(!!full);
}

function acRenderStatus() {
    var o = g_acStatus, L = acL();
    if (!o) { $("#acStat").text(L.fail); return; }
    var running = (o.running === 1 || o.running === true);
    var starting = (o.starting === 1 || o.starting === true);
    var sel = acSelectedSub();
    var canOn = !!(sel && Number(sel.nodes) > 0);
    $("#acSw").prop("disabled", (!canOn && !running));

    g_acMode = (o.mode === "rule") ? "rule" : "global";
    g_acAuto = (o.autostart === 1 || o.autostart === true) ? 1 : 0;
    $("#acModeGlobal").toggleClass("on", g_acMode === "global");
    $("#acModeRule").toggleClass("on", g_acMode === "rule");
    $("#acModeNote").text(g_acMode === "rule" ? L.modeNoteRule : L.modeNoteGlobal);
    if (!g_acAutoDirty) { $("#acAutoSw").prop("checked", !!g_acAuto); }

    if (starting) {
        if (!g_acSwDirty) { $("#acSw").prop("checked", true); }
        $("#acStat").text(L.starting).removeClass("on");
        acRenderLayout(true, true);
        return;
    }
    if (g_acBusy) { return; }
    if (!g_acSwDirty) { $("#acSw").prop("checked", running); }
    if (running) {
        $("#acStat").text(L.on + "  ·  pid " + (o.pid || "-") + "  ·  " + (o.rules || 0) + " rules").addClass("on");
    } else {
        $("#acStat").text(canOn ? L.off : L.nosub).removeClass("on");
    }
    acRenderLayout(running, starting);
}

function acSubUsage(s) {
    var used = (Number(s.up) || 0) + (Number(s.down) || 0);
    var total = Number(s.total) || 0;
    if (total > 0) { return acFmtPair(used, total); }
    if (used > 0) { return acL().used + " " + acFmt(used); }
    return "";
}

function acSubExp(s) {
    var e = Number(s.exp) || 0, d = "", info = g_acInfo;
    if (e > 0) { d = acExpDate(e); }
    else if (info && Number(s.id) === Number(info.cur_sub) && info.plan && info.plan.expire) { d = info.plan.expire; }
    if (!d) { return ""; }
    var day = "", dt = new Date(String(d).replace(/-/g, "/"));
    if (!isNaN(dt.getTime())) {
        var n = Math.ceil((dt.getTime() - (new Date()).getTime()) / 86400000);
        day = (n >= 0) ? ("剩 " + n + " 天") : ("已过期 " + (-n) + " 天");
    }
    return (" · " + d + " 到期" + (day ? (" · " + day) : ""));
}

function acRenderSubs() {
    var info = g_acInfo, L = acL();
    var h = "", n = 0;
    if (info && info.subs && info.subs.length) {
        for (var i = 0; i < info.subs.length; i++) {
            var s = info.subs[i]; n++;
            var isCur = Number(s.id) === Number(info.cur_sub);
            var isPend = g_acPendSub && Number(s.id) === Number(g_acPendSub);
            var cls = isCur ? "on" : (isPend ? "pend" : "");
            var nm = s.name || ("SUB " + s.id);
            h += '<li data-id="' + s.id + '" class="' + cls + '">' +
                 '<span class="ac-dot"></span>' +
                 '<div class="ac-sub-main">' +
                   '<div class="ac-sub-l1">' +
                     '<span class="ac-sub-name" title="' + acEsc(nm) + '">' + acEsc(nm) + '</span>' +
                     '<span class="ac-sub-edit" data-id="' + s.id + '" title="' + acEsc(L.rename) + '">' +
                       '<svg viewBox="0 0 16 16" width="13" height="13" aria-hidden="true">' +
                       '<path d="M11.4 1.6l3 3L5.2 13.8 1.6 14.4l.6-3.6 9.2-9.2z" fill="none" stroke="currentColor" stroke-width="1.3" stroke-linejoin="round"/>' +
                       '<path d="M9.9 3.1l3 3" fill="none" stroke="currentColor" stroke-width="1.3"/>' +
                       '</svg></span>' +
                     '<span class="ac-sub-del" data-id="' + s.id + '" title="Delete">✕</span>' +
                   '</div>' +
                   '<div class="ac-sub-l2">' +
                     '<span class="ac-sub-host">' + acEsc(acHost(s.url)) + '</span>' +
                     '<span class="ac-sub-use">' + acEsc(acSubUsage(s)) +
                       '<span class="ac-sub-exp">' + acEsc(acSubExp(s)) + '</span></span>' +
                   '</div>' +
                 '</div></li>';
        }
    }
    $("#acSubList").html(h);
    if (!n) {
        $("#acSubEmpty").text(L.emptySubs).show();
    } else {
        $("#acSubEmpty").hide();
    }
    if (g_acHint) { $("#acSubHint").text(g_acHint).show(); }
    else { $("#acSubHint").hide().text(""); }
}

function acRenderNodes() {
    var info = g_acInfo, L = acL();
    var box = $("#acGroups");
    var sub = acSelectedSub();

    if (info && info.subs && info.subs.length && g_acPendSub &&
        Number(g_acPendSub) !== Number(info.cur_sub)) {
        $("#acNodeNote").text(L.pendSubNode.replace("%s", (sub && sub.name) || ("SUB " + g_acPendSub))).show();
        box.hide(); $("#acNodeEmpty").hide();
        return;
    }
    $("#acNodeNote").hide();

    var nodes = (info && info.nodes) ? info.nodes : [];
    var kept = [];
    for (var i = 0; i < nodes.length; i++) {
        if (!acIsFake(nodes[i].name)) { kept.push(nodes[i]); }
    }
    if (!kept.length) {
        box.hide().empty();
        $("#acNodeEmpty").text(L.emptyNodes).show();
        return;
    }
    $("#acNodeEmpty").hide();
    box.show();

    var order = [], map = {};
    for (i = 0; i < kept.length; i++) {
        var g = acGroupOf(kept[i].name);
        if (!map[g]) { map[g] = []; order.push(g); }
        map[g].push(kept[i]);
    }

    var otherName = L.otherGroup;
    var singles = 0, i2, k2;
    for (i2 = 0; i2 < order.length; i2++) { if (map[order[i2]].length === 1) { singles++; } }
    if (singles >= 2) {
        var merged = [], keepOrder = [];
        for (i2 = 0; i2 < order.length; i2++) {
            var gn = order[i2], arr2 = map[gn];
            if (arr2.length === 1 && gn !== otherName) {
                for (k2 = 0; k2 < arr2.length; k2++) { merged.push(arr2[k2]); }
                delete map[gn];
            } else {
                keepOrder.push(gn);
            }
        }
        if (map[otherName]) {
            map[otherName] = map[otherName].concat(merged);
        } else if (merged.length) {
            keepOrder.push(otherName);
            map[otherName] = merged;
        }
        order = keepOrder;
    }

    var cur = Number(info.cur) || 0;
    var sel = g_acPendNode || cur;

    var openAll = !(info && info.subs && info.subs.length > 1);

    var h = "", openDone = 0;
    for (var gi = 0; gi < order.length; gi++) {
        var gname = order[gi], arr = map[gname];
        var hasSel = 0, selName = "";
        var chips = "";
        for (var j = 0; j < arr.length; j++) {
            var nd = arr[j];
            var isSel = (Number(nd.i) === sel);
            if (isSel) { hasSel = 1; selName = nd.name; }
            var cls = "";
            if (Number(nd.i) === cur) { cls += " cur"; }
            if (g_acPendNode && Number(nd.i) === Number(g_acPendNode)) { cls += " pend"; }
            chips += '<div class="ac-node' + cls + '" data-i="' + nd.i + '" title="' + acEsc(nd.name) + '">' +
                     '<span>' + acEsc(nd.name) + '</span>' +
                     '<i class="ac-ms" data-i="' + nd.i + '"></i></div>';
        }
        var open = "";
        if (openAll) { open = " open"; }
        else if (hasSel && !openDone) { open = " open"; openDone = 1; }
        h += '<div class="ac-group' + open + '">' +
             '<div class="ac-ghead">' +
               '<span class="gname">' + acEsc(gname) + '</span>' +
               '<span class="gcnt">' + arr.length + '</span>' +
               (selName ? '<span class="gsel">→ ' + acEsc(selName) + '</span>' : '') +
               '<span class="garrow">›</span>' +
             '</div>' +
             '<div class="ac-grid">' + chips + '</div></div>';
    }
    box.html(h);
    if (!openDone) { box.find(".ac-group").first().addClass("open"); }
    acLatPaint();
}

function acLatPaint() {
    var L = acL();
    $("#acGroups .ac-node").each(function () {
        var el = $(this), i = Number(el.data("i"));
        var tag = el.find(".ac-ms");
        if (!tag.length) { return; }
        if (!(i in g_acLat)) { tag.text("").removeClass("ok mid bad"); return; }
        var ms = Number(g_acLat[i]);
        if (ms < 0) { tag.text(L.latTimeout).removeClass("ok mid").addClass("bad"); return; }
        tag.text(ms + "ms").removeClass("ok mid bad");
        if (ms <= 100) { tag.addClass("ok"); }
        else if (ms <= 200) { tag.addClass("mid"); }
        else { tag.addClass("bad"); }
    });
}
function acLatBtnState() {
    var L = acL();
    var cooling = (g_acLatCooldown && (new Date()).getTime() < g_acLatCooldown);
    $("#acLatBtn").prop("disabled", !!g_acLatTesting || !!cooling)
                 .val(g_acLatTesting ? L.latTesting : L.latBtn);
}
function acLatSchedule() {
    if (g_acLatTimer) { return; }
    g_acLatTimer = setTimeout(function () { g_acLatTimer = 0; acGetLat(); }, 2000);
}
function acLatTime(ts) {
    ts = Number(ts) || 0;
    if (ts <= 0) { return ""; }
    var d = new Date(ts * 1000);
    var hh = d.getHours(), mm = d.getMinutes();
    return (hh < 10 ? "0" + hh : hh) + ":" + (mm < 10 ? "0" + mm : mm);
}
var AC_LAT_STEPS = [0, 30, 60, 180, 360];
function acLatAutoLabel(iv) {
    var L = acL();
    if (iv === 30) { return L.lat30; }
    if (iv === 60) { return L.lat60; }
    if (iv === 180) { return L.lat180; }
    if (iv === 360) { return L.lat360; }
    return L.latOff;
}
function acLatAutoState() {
    var L = acL(), iv = Number(g_acLatInterval) || 0;
    $("#acLatAuto").val(acLatAutoLabel(iv));
    $("#acLatNote").text(iv > 0 ? L.latLast.replace("%s", acLatTime(g_acLatLast)) : "");
}
function acLatAutoNext() {
    var iv = Number(g_acLatInterval) || 0, i = AC_LAT_STEPS.indexOf(iv);
    if (i < 0) { i = 0; }
    acSetLatAuto(AC_LAT_STEPS[(i + 1) % AC_LAT_STEPS.length]);
}
function acGetLat() {
    $.ajax({ url: "/action/api/ext/netacc/acclat", type: "GET", dataType: "json", cache: false, timeout: 15000,
        success: function (o) {
            var was = g_acLatTesting;
            g_acLatTesting = (o && (o.testing === 1 || o.testing === true)) ? 1 : 0;
            g_acLatInterval = (o && Number(o.interval)) || 0;
            g_acLatLast = (o && Number(o.last)) || 0;
            if (was && !g_acLatTesting) {

                g_acLatCooldown = (new Date()).getTime() + 4000;
                setTimeout(acLatBtnState, 4100);
            }
            g_acLat = {};
            if (o && o.map) {
                for (var k in o.map) { if (o.map.hasOwnProperty(k)) { g_acLat[k] = o.map[k]; } }
            }
            acLatPaint(); acLatBtnState(); acLatAutoState();
            if (g_acLatTesting) { acLatSchedule(); }
        },
        error: function () { acLatBtnState(); }
    });
}
function acLatStart() {
    if (g_acLatTesting) { return; }
    var L = acL();

    g_acLatTesting = 1;
    acLatBtnState();
    acPost("/action/api/ext/netacc/accel", { action: "latency" }, 15000).then(
        function () { acLatBtnState(); acLatSchedule(); },
        function (m) {
            g_acLatTesting = 0; acLatBtnState();
            showResultDialog(common_result, m || L.fail, failed_icon);
        }
    );
}

function acSetLatAuto(v) {
    var iv = Number(v) || 0;
    acPost("/action/api/ext/netacc/accel", { action: "setlat", interval: iv }, 15000).then(
        function () { g_acLatInterval = iv; acLatAutoState(); },
        function (m) { acLatAutoState(); showResultDialog(common_result, m || acL().fail, failed_icon); }
    );
}

function acRenderDetail() {
    var info = g_acInfo, L = acL();
    var s = acSelectedSub();
    if (!g_acFull) { $("#acDetRow").addClass("ac-hidden"); return; }
    if (!s) {
        $("#acDetRow").addClass("ac-hidden");
        return;
    }
    $("#acDetRow").removeClass("ac-hidden");

    var up = Number(s.up) || 0, down = Number(s.down) || 0;
    var total = Number(s.total) || 0, exp = Number(s.exp) || 0;
    var used = up + down;
    var isCur = Number(s.id) === Number(info.cur_sub);
    var plan = (info && info.plan) ? info.plan : {};

    var d = acExpDate(exp);
    if (!d && isCur && plan.expire) { d = plan.expire; }
    var dayTxt = "";
    if (d) {
        var dt = new Date(String(d).replace(/-/g, "/"));
        if (!isNaN(dt.getTime())) {
            var days = Math.ceil((dt.getTime() - (new Date()).getTime()) / 86400000);
            dayTxt = (days >= 0) ? ("剩 " + days + " 天") : ("已过期 " + (-days) + " 天");
        }
    }
    if (total > 0) {
        var leftB = total - used; if (leftB < 0) { leftB = 0; }
        $("#acLeftV").text(acFmtPair(leftB, total));
        $("#acUsedV").html(acEsc(acFmt(used)) +
            ((up || down) ? "（" + L.upTx + " " + acFmt(up) + " · " + L.downTx + " " + acFmt(down) + "）" : ""));
        var pct = used / total * 100;
        if (pct > 100) { pct = 100; }
        var cls = "";
        if (used >= total) { cls = "over"; } else if (pct >= 80) { cls = "warn"; }
        $("#acBar").attr("class", cls).css("width", pct.toFixed(1) + "%");
        $("#acBarPct").text(L.usedPct + pct.toFixed(1) + "%");
        $("#acBarLine").show();
        $("#acDetNote").text(L.detNote);
    } else if (isCur && plan && plan.traffic) {

        $("#acLeftV").text(plan.traffic);
        $("#acUsedV").text("—");
        $("#acBar").attr("class", "").css("width", "0%");
        $("#acBarPct").text("");
        $("#acBarLine").hide();
        $("#acDetNote").text(L.planOnly);
    } else {
        $("#acLeftV").text("—");
        $("#acUsedV").text("—");
        $("#acBar").attr("class", "").css("width", "0%");
        $("#acBarPct").text("");
        $("#acBarLine").hide();
        $("#acDetNote").text(L.noPlan);
    }

    $("#acExpV").text(d ? (d + (dayTxt ? "（" + dayTxt + "）" : "")) : "—");
}

function acRefreshAll() {
    g_acPendSub = 0; g_acPendNode = 0; g_acHint = "";
    $("#acStat").text(acL().loading);
    $.ajax({ url:"/action/api/ext/netacc/accelinfo", type:"GET", dataType:"json", cache:false, timeout:30000,
        success:function(o){
            g_acInfo = (o && o.retcode === 0) ? o : null;
            acRenderSubs(); acRenderNodes(); acRenderDetail();
            acGetStatus();
        },
        error:function(){ g_acInfo = null; acRenderSubs(); acRenderNodes(); acRenderDetail(); acGetStatus(); }
    });
}
function acGetStatus() {
    $.ajax({ url:"/action/api/ext/netacc/accel", type:"GET", dataType:"json", cache:false, timeout:20000,
        success:function(o){ g_acStatus = o; acRenderStatus(); },
        error:function(){ g_acStatus = null; $("#acStat").text(acL().fail); }
    });
}

function acSetMode(m) {
    if (m === g_acMode || g_acBusy) { return; }
    var L = acL();
    g_acBusy = 1;
    $("#acModeGlobal,#acModeRule").data("busy", 1);
    showWaitingDialog(common_waiting, L.modeSwitching);
    acPost("/action/api/ext/netacc/accel", { action:"setmode", mode:m }, 120000).then(
        function(){
            closeDialog(); g_acBusy = 0;
            $("#acModeGlobal,#acModeRule").data("busy", 0);
            acGetStatus();
            showResultDialog(common_result, common_success, success_icon);
        },
        function(msg){
            closeDialog(); g_acBusy = 0;
            $("#acModeGlobal,#acModeRule").data("busy", 0);
            acGetStatus();
            showResultDialog(common_result, msg || L.fail, failed_icon);
        }
    );
}

function acSetAuto(on) {
    var L = acL();
    var want = on ? 1 : 0;
    acPost("/action/api/ext/netacc/accel", { action:"setauto", autostart:want }, 20000).then(
        function(){ g_acAuto = want; },
        function(msg){
            $("#acAutoSw").prop("checked", !!g_acAuto);
            showResultDialog(common_result, msg || L.fail, failed_icon);
        }
    );
}

function acEditSubName(id) {
    var li = $("#acSubList li[data-id='" + id + "']");
    if (!li.length || li.find(".ac-name-edit").length) { return; }
    var span = li.find(".ac-sub-name");
    if (!span.length) { return; }
    var old = span.text();
    var inp = $('<input class="ac-name-edit" type="text" maxlength="32"/>').val(old);
    span.replaceWith(inp);
    inp.focus().select();
    var done = false;
    function finish(save) {
        if (done) { return; }
        done = true;
        var v = $.trim(inp.val());
        if (!save || !v || v === old) { acRenderSubs(); return; }
        acPost("/action/api/ext/netacc/accelsub", { action: "rename", id: id, name: v }, 15000).then(
            function () {
                var info = g_acInfo;
                if (info && info.subs) {
                    for (var i = 0; i < info.subs.length; i++) {
                        if (Number(info.subs[i].id) === Number(id)) { info.subs[i].name = v; }
                    }
                }
                acRenderSubs();
            },
            function (m) { acRenderSubs(); showResultDialog(common_result, m || acL().fail, failed_icon); }
        );
    }
    inp.on("keydown", function (e) {
        if (e.keyCode === 13) { finish(true); }
        else if (e.keyCode === 27) { finish(false); }
    });
    inp.on("blur", function () { finish(true); });
}

function acPickSub(id) {
    var info = g_acInfo;
    if (!info) { return; }
    g_acHint = "";
    if (Number(id) === Number(info.cur_sub)) { g_acPendSub = 0; }
    else { g_acPendSub = Number(id); }
    acRenderSubs(); acRenderNodes(); acRenderDetail(); acRenderStatus();
}
function acPickNode(i) {
    var info = g_acInfo;
    if (!info || !info.nodes) { return; }
    if (g_acPendSub && Number(g_acPendSub) !== Number(info.cur_sub)) { return; }
    var cur = g_acPendNode || Number(info.cur);
    if (Number(i) === cur) { return; }
    g_acPendNode = Number(i);

    var curI = Number(info.cur);
    $("#acGroups .ac-node").each(function () {
        var el = $(this), idx = Number(el.data("i"));
        el.toggleClass("pend", idx === g_acPendNode && idx !== curI);
        el.toggleClass("cur", idx === curI);
    });
    $("#acGroups .ac-ghead .gsel").each(function () {
        var grp = $(this).closest(".ac-group");
        var pend = grp.find(".ac-node.pend").first();
        var curEl = grp.find(".ac-node.cur").first();
        var t = pend.length ? pend.attr("title") : (curEl.length ? curEl.attr("title") : "");
        $(this).text(t ? "→ " + t : "");
    });
}

function acAddSub() {
    var L = acL();
    var url = $.trim($("#acSubUrl").val());
    var name = $.trim($("#acSubName").val());
    if (!url) {
        $("#acSubHint").css("color", "#ef4444").text(L.needurl).show();
        return;
    }
    if (url.indexOf("http://") !== 0 && url.indexOf("https://") !== 0) {
        $("#acSubHint").css("color", "#ef4444").text(L.badurl).show();
        return;
    }
    g_acBusy = 1;
    $("#acSubAdd").prop("disabled", true);
    showWaitingDialog(common_waiting, L.waitadd);
    acPost("/action/api/ext/netacc/accelsub", { action:"add", url:url, name:name }, 120000).then(
        function(o){
            closeDialog();
            g_acBusy = 0;
            $("#acSubAdd").prop("disabled", false);
            $("#acSubUrl").val(""); $("#acSubName").val("");
            var newId = o && o.id ? Number(o.id) : 0;

            if (newId && g_acInfo && Number(newId) !== Number(g_acInfo.cur_sub)) {
                var hint = L.subadded.replace("%s", (name || ("SUB " + newId)));
                acRefreshAllKeep(newId, hint);
                showResultDialog(common_result, L.subaddok, success_icon);
            } else {
                acRefreshAll();
                showResultDialog(common_result, L.subaddok, success_icon);
            }
        },
        function(m){
            closeDialog();
            g_acBusy = 0;
            $("#acSubAdd").prop("disabled", false);
            $("#acSubHint").css("color", "#ef4444").text(m || L.fail).show();
            showResultDialog(common_result, m || L.fail, failed_icon);
        }
    );
}

function acRefreshAllKeep(pendSub, hint) {
    $.ajax({ url:"/action/api/ext/netacc/accelinfo", type:"GET", dataType:"json", cache:false, timeout:30000,
        success:function(o){
            g_acInfo = (o && o.retcode === 0) ? o : null;
            g_acPendSub = pendSub; g_acPendNode = 0; g_acHint = hint || "";
            acRenderSubs(); acRenderNodes(); acRenderDetail();
            acGetStatus();
        },
        error:function(){ acRefreshAll(); }
    });
}

function acDelSub(id) {
    var L = acL();
    var s = null;
    if (g_acInfo && g_acInfo.subs) {
        for (var i = 0; i < g_acInfo.subs.length; i++) {
            if (Number(g_acInfo.subs[i].id) === Number(id)) { s = g_acInfo.subs[i]; break; }
        }
    }
    var nm = s ? (s.name || ("SUB " + s.id)) : String(id);
    showConfirmDialog(common_confirm, L.deltips.replace("%s", nm), function () {
        closeDialog();
        g_acBusy = 1;
        showWaitingDialog(common_waiting, common_waiting);
        acPost("/action/api/ext/netacc/accelsub", { action:"del", id:Number(id) }, 30000).then(
            function(){ closeDialog(); g_acBusy = 0; acRefreshAll();
                        showResultDialog(common_result, common_success, success_icon); },
            function(m){ closeDialog(); g_acBusy = 0; acRefreshAll();
                        showResultDialog(common_result, m || L.fail, failed_icon); }
        );
    });
}

function acOnRefresh() {
    var running = !!(g_acStatus && (g_acStatus.running === 1 || g_acStatus.running === true));
    var autoWant = $("#acAutoSw").prop("checked") ? 1 : 0;
    var changed = g_acPendSub || g_acPendNode || ($("#acSw").prop("checked") !== running) || (autoWant !== g_acAuto);
    if (!changed) { acRefreshAll(); return; }
    showConfirmDialog(common_confirm, acL().discard, function () {
        closeDialog();
        g_acSwDirty = 0; g_acAutoDirty = 0;
        acRefreshAll();
    });
}

function acApply() {
    var L = acL();
    var info = g_acInfo;
    var pendSub = (g_acPendSub && info && Number(g_acPendSub) !== Number(info.cur_sub)) ? Number(g_acPendSub) : 0;
    var pendNode = (!pendSub && g_acPendNode && info && Number(g_acPendNode) !== Number(info.cur)) ? Number(g_acPendNode) : 0;
    var wantOn = $("#acSw").prop("checked");
    var running = g_acStatus && (g_acStatus.running === 1 || g_acStatus.running === true);
    var power = (wantOn !== !!running);
    var autoWant = $("#acAutoSw").prop("checked") ? 1 : 0;
    var autoChg = (autoWant !== g_acAuto);
    if (!pendSub && !pendNode && !power && !autoChg) {
        showResultDialog(common_result, L.nochg, success_icon);
        return;
    }
    g_acBusy = 1;
    showWaitingDialog(common_waiting, common_waiting);
    var chain = $.Deferred().resolve();
    if (autoChg) {
        chain = chain.then(function(){ return acPost("/action/api/ext/netacc/accel", {action:"setauto", autostart:autoWant}, 20000); });
    }
    if (pendSub) {
        chain = chain.then(function(){ return acPost("/action/api/ext/netacc/accelsub", {action:"switch", id:pendSub}, 60000); });
    }
    if (pendNode) {
        chain = chain.then(function(){ return acPost("/action/api/ext/netacc/accelinfo", {i:pendNode}, 90000); });
    }
    if (power) {
        chain = chain.then(function(){ return acPost("/action/api/ext/netacc/accel", {action: wantOn ? "start" : "stop"}, 60000); });
    }
    chain.then(
        function(){
            closeDialog(); g_acBusy = 0;
            g_acPendSub = 0; g_acPendNode = 0; g_acHint = "";
            g_acSwDirty = 0; g_acAutoDirty = 0; g_acAuto = autoWant;
            acRefreshAll();
            showResultDialog(common_result, common_success, success_icon);
        },
        function(m){
            closeDialog(); g_acBusy = 0;
            acRefreshAll();
            showResultDialog(common_result, m || L.fail, failed_icon);
        }
    );
}

function accelInitPage() {
  try {
    var el = document.getElementById("acSw");
    if (!el) { return; }
    if (el.getAttribute("data-inited") === "1") { return; }
    el.setAttribute("data-inited", "1");

    var L = acL();
    $("#acSwStr").text(L.sw);
    $("#acModeStr").text(L.mode);
    $("#acAutoStr").text(L.auto);
    $("#acModeGlobal").text(L.modeGlobal);
    $("#acModeRule").text(L.modeRule);
    $("#acModeNote").text(L.modeNoteGlobal);
    $("#acAutoNote").text(L.autoNote);
    $("#acTip").text(L.tipTxt);
    $("#acSubsStr").text(L.subs);
    $("#acNodeStr").text(L.nodes);
    $("#acDetStr").text(L.detail);
    $("#acLeftStr").text(L.left);
    $("#acUsedStr").text(L.used);
    $("#acExpStr").text(L.expire);
    $("#acSubUrl").attr("placeholder", L.urlph);
    $("#acSubName").attr("placeholder", L.nameph);
    $("#acSubAdd").attr("value", L.add);
    $("#acRefresh").attr("value", L.refresh);
    $("#apply").attr("value", L.apply);
    $("#acStat").text(L.loading);
    $("#acNodeEmpty").text(L.emptyNodes);
    $("#acLatBtn").val(L.latBtn);
    $("#acLatAuto").val(L.latOff);

    acRefreshAll();
    acGetLat();

    setInterval(function () { acGetLat(); }, 60000);

    $("#acSubList").on("click", "li", function (e) {
        if ($(e.target).hasClass("ac-sub-del")) { return; }
        acPickSub($(this).data("id"));
    });
    $("#acSubList").on("click", ".ac-sub-edit", function (e) {
        e.stopPropagation();
        acEditSubName($(this).data("id"));
    });
    $("#acSubList").on("click", ".ac-sub-del", function (e) {
        e.stopPropagation();
        acDelSub($(this).data("id"));
    });
    $("#acSubAdd").on("click", acAddSub);
    $("#acSubUrl, #acSubName").on("keydown", function (e) {
        if (e.keyCode === 13) { acAddSub(); }
    });
    $("#acGroups").on("click", ".ac-ghead", function () {
        $(this).parent().toggleClass("open");
    });
    $("#acGroups").on("click", ".ac-node", function () {
        acPickNode($(this).data("i"));
    });
    $("#acLatBtn").on("click", acLatStart);
    $("#acLatAuto").on("click", acLatAutoNext);
    $("#acRefresh").on("click", acOnRefresh);
    $("#apply").on("click", acApply);
    $("#acModeGlobal").on("click", function () { acSetMode("global"); });
    $("#acModeRule").on("click", function () { acSetMode("rule"); });

    $("#acSw").on("change", function () {
        g_acSwDirty = 1;
        acRenderLayout($(this).prop("checked"), false);
    });
    $("#acAutoSw").on("change", function () { g_acAutoDirty = 1; });
  } catch (e) {
    if (window.console) { console.error("accelInitPage:", e); }
  }
}
