
var V510AUX = "";

var WB_MAXW = 1920;
var WB_MAXSRC = 12 * 1024 * 1024;

function wbT(k){
    var m = {
        title:  (typeof str_wallpaper_head !== "undefined") ? str_wallpaper_head : "网页背景",
        hint:   "登录页和后台整页铺同一张图；留空则使用原来的蓝色渐变。",
        pick:   "选择图片…",
        del:    "恢复默认",
        ph:     "默认背景",
        badge0: "默认",
        themeh: "渐变主题色",
        leftk:  "左上偏色",
        rightk: "右下偏色",
        thenote:"只影响图片还没加载出来的一瞬间，以及半透明区域底下那层渐变。拖动松手即保存。",
        note:   "建议横图，长边 1920 以内。上传后会自动刷新页面预览效果。",
        opth:   "显示选项",
        glassk: "内容区跟随壁纸（白卡、标题底变半透明/透明）",
        menuk:  "左侧菜单跟随壁纸（半透明，关掉保持默认深色）",
        topk:   "顶栏跟随壁纸（半透明，关掉保持默认实色）",
        optnote:"改动立即生效。关掉哪一项，那一层就回到默认颜色。"
    };
    return (m[k] !== undefined) ? m[k] : k;
}

function wbMsg(t, err){
    var el = document.getElementById("wbMsg");
    if (!el) return;
    el.textContent = t || "";
    el.className = "wb-msg" + (err ? " err" : "");
}

function wbSlide(){
    var l = document.getElementById("wbLeft");
    var r = document.getElementById("wbRight");
    var lv = document.getElementById("wbLeftVal");
    var rv = document.getElementById("wbRightVal");
    if (l && lv) lv.textContent = l.value + "%";
    if (r && rv) rv.textContent = r.value + "%";
}

function wbRefresh(){
    fetch(V510AUX + "/api/sz50ctl/private/9f4c1a7b3e5d/webbg", {cache: "no-store"})
      .then(function(r){ return r.json(); })
      .then(function(res){
          var img = document.getElementById("wbPrev");
          var ph  = document.getElementById("wbPh");
          var bg  = document.getElementById("wbBadge");
          if (res && res.exists){

              img.src = "/images/webbg_custom." + (res.png ? "png" : "jpg") +
                        "?t=" + (res.mtime || Date.now());
              img.style.display = "block";
              if (ph) ph.style.display = "none";
              if (bg) bg.textContent = Math.max(1, Math.round(res.size / 1024)) + " KB";
          } else {
              img.removeAttribute("src");
              img.style.display = "none";
              if (ph) ph.style.display = "flex";
              if (bg) bg.textContent = wbT("badge0");
          }
          var l = document.getElementById("wbLeft");
          var r = document.getElementById("wbRight");
          if (l && res && res.left  !== undefined) l.value = res.left;
          if (r && res && res.right !== undefined) r.value = res.right;
          wbSlide();

          var g = document.getElementById("wbGlass");
          var m = document.getElementById("wbMenu");
          var t = document.getElementById("wbTop");
          if (g) g.checked = (res && res.glass !== undefined) ? !!res.glass : true;
          if (m) m.checked = (res && res.menu  !== undefined) ? !!res.menu  : true;
          if (t) t.checked = (res && res.top   !== undefined) ? !!res.top   : true;
      })
      .catch(function(){ wbMsg("读取失败：8081 无响应", 1); });
}

function wbPick(){
    var f = document.getElementById("wbFile");
    if (f) f.click();
}

function wbSaveTheme(){
    var l = document.getElementById("wbLeft").value;
    var r = document.getElementById("wbRight").value;
    wbMsg("保存中…");
    fetch(V510AUX + "/api/sz50ctl/private/9f4c1a7b3e5d/webtheme", {
        method: "POST",
        headers: {"Content-Type": "application/x-www-form-urlencoded"},
        body: "left=" + encodeURIComponent(l) + "&right=" + encodeURIComponent(r)
            + "&glass=" + (document.getElementById("wbGlass") && document.getElementById("wbGlass").checked ? 1 : 0)
            + "&menu="  + (document.getElementById("wbMenu")  && document.getElementById("wbMenu").checked  ? 1 : 0)
            + "&top="   + (document.getElementById("wbTop")   && document.getElementById("wbTop").checked   ? 1 : 0)
    }).then(function(res){ return res.json(); }).then(function(res){
        if (res && res.retcode === 0){
            wbMsg("主题色已保存");

            var ln = document.querySelector('link[href^="/api/sz50ctl/private/9f4c1a7b3e5d/webbg.css"]');
            if (ln) ln.href = "/api/sz50ctl/private/9f4c1a7b3e5d/webbg.css?t=" + Date.now();
            setTimeout(function(){ wbMsg(""); }, 2000);
        } else {
            wbMsg((res && res.msg) ? ("保存失败：" + res.msg) : "保存失败", 1);
        }
    }).catch(function(){ wbMsg("保存失败：8081 无响应", 1); });
}

function wbSaveOpts(){
    var g = document.getElementById("wbGlass");
    var m = document.getElementById("wbMenu");
    var t = document.getElementById("wbTop");
    var l = document.getElementById("wbLeft");
    var r = document.getElementById("wbRight");
    wbMsg("保存中…");
    fetch(V510AUX + "/api/sz50ctl/private/9f4c1a7b3e5d/webtheme", {
        method: "POST",
        headers: {"Content-Type": "application/x-www-form-urlencoded"},
        body: "left=" + encodeURIComponent(l ? l.value : 62) +
              "&right=" + encodeURIComponent(r ? r.value : 88) +
              "&glass=" + (g && g.checked ? 1 : 0) +
              "&menu="  + (m && m.checked ? 1 : 0) +
              "&top="   + (t && t.checked ? 1 : 0)
    }).then(function(res){ return res.json(); }).then(function(res){
        if (res && res.retcode === 0){
            wbMsg("显示选项已保存");
            var ln = document.querySelector('link[href^="/api/sz50ctl/private/9f4c1a7b3e5d/webbg.css"]');
            if (ln) ln.href = "/api/sz50ctl/private/9f4c1a7b3e5d/webbg.css?t=" + Date.now();
            setTimeout(function(){ wbMsg(""); }, 2000);
        } else {
            wbMsg((res && res.msg) ? ("保存失败：" + res.msg) : "保存失败", 1);
        }
    }).catch(function(){ wbMsg("保存失败：8081 无响应", 1); });
}

function wbUpload(input){
    var f = input.files && input.files[0];
    if (!f) return;
    if (f.size > WB_MAXSRC){
        window.alert("图片太大：上限 12MB（当前 " + Math.round(f.size / 1024) + "KB）");
        input.value = "";
        return;
    }
    wbMsg("正在处理图片…");
    var url = URL.createObjectURL(f);
    var im = new Image();
    im.onload = function (){
        var w = im.naturalWidth, h = im.naturalHeight;
        if (!w || !h){ URL.revokeObjectURL(url); input.value = ""; wbMsg("这张图尺寸异常", 1); return; }
        var sc = Math.min(1, WB_MAXW / w);
        var cw = Math.round(w * sc), ch = Math.round(h * sc);
        var cv = document.createElement("canvas");
        cv.width = cw; cv.height = ch;
        cv.getContext("2d").drawImage(im, 0, 0, cw, ch);
        URL.revokeObjectURL(url);

        var keepPng = (f.type === "image/png") && f.size < 1200 * 1024;
        var mime = keepPng ? "image/png" : "image/jpeg";
        cv.toBlob(function (blob){
            if (!blob){ wbMsg("转码失败，换一张试试", 1); input.value = ""; return; }
            wbMsg("上传中 " + Math.max(1, Math.round(blob.size / 1024)) + " KB…");
            fetch(V510AUX + "/api/sz50ctl/private/9f4c1a7b3e5d/webbg", {
                method: "POST",
                headers: {"Content-Type": "application/x-www-form-urlencoded"},
                body: blob
            }).then(function(r){ return r.json(); }).then(function(res){
                input.value = "";
                if (res && res.retcode === 0){
                    wbMsg("已保存，正在刷新…");
                    setTimeout(function(){ location.reload(); }, 600);
                } else {
                    wbMsg("上传失败：" + (res && res.msg ? res.msg : "未知错误"), 1);
                }
            }).catch(function(){
                input.value = "";
                wbMsg("上传请求失败，检查网络连接", 1);
            });
        }, mime, 0.86);
    };
    im.onerror = function (){
        URL.revokeObjectURL(url);
        input.value = "";
        window.alert("这张图解不开（可能已损坏，或浏览器不支持该格式）");
    };
    im.src = url;
}

function wbDelete(){
    if (!window.confirm("恢复默认背景？\n这张图会被删掉，登录页和后台回到原来的蓝色渐变。")) return;
    fetch(V510AUX + "/api/sz50ctl/private/9f4c1a7b3e5d/webbg?delete=1", {method: "POST"})
      .then(function(r){ return r.json(); })
      .then(function(res){
          if (res && res.retcode === 0){
              wbMsg("已恢复默认，正在刷新…");
              setTimeout(function(){ location.reload(); }, 500);
          } else {
              wbMsg("删除失败", 1);
          }
      })
      .catch(function(){ wbMsg("操作失败：8081 无响应", 1); });
}

function initWbPage(){
    var _w = document.getElementById("wbWrap");
    if (!_w) return;
    if (_w.getAttribute("data-inited") === "1") return;
    _w.setAttribute("data-inited", "1");
    $("#wbTitle").text(wbT("title"));
    $("#wbHint").text(wbT("hint"));
    $("#wbPick").attr("value", wbT("pick"));
    $("#wbDel").attr("value", wbT("del"));
    $("#wbPh").text(wbT("ph"));
    $("#wbThemeH").text(wbT("themeh"));
    $("#wbOptH").text(wbT("opth"));
    $("#wbGlassK").text(wbT("glassk"));
    $("#wbMenuK").text(wbT("menuk"));
    $("#wbTopK").text(wbT("topk"));
    $("#wbOptNote").text(wbT("optnote"));
    $("#wbLeftK").text(wbT("leftk"));
    $("#wbRightK").text(wbT("rightk"));
    $("#wbThemeNote").text(wbT("thenote"));
    $("#wbNote").text(wbT("note"));
    wbRefresh();
}

/* 自举：settings.html 注入片段时 <script src> 是异步 eval，
   内联的 initWbPage() 可能先跑（那时本文件还没定义完）。参考 js/cardmode.js。 */
(function () {
    var el = document.getElementById("wbWrap");
    if (!el && window.location.hash !== "#wallpaper") { return; }
    if (el && el.getAttribute("data-inited") === "1") { return; }
    if (typeof initWbPage === "function") { initWbPage(); }
})();
