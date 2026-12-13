/**
 * Created by Administrator on 2017/8/16 0016.
 */
var g_resultSuccess = 0;
var g_resultFailed = 1;
var success_icon = 1;
var failed_icon = 2;
var g_globalConfigData;
var g_menuMap;
var g_menuRoute = [];
var g_currentUrl = "";
var g_maxMenuNum = 3;
var g_pageTitle;
var g_ipv6_support = 1;
var g_ipv6_notSupport = 0;
var g_ipv6Status = g_ipv6_notSupport;
var wpsFirstShowFlag;
var g_wpsResultProcessing = "wps_processing";
var g_ajaxTimeout = 60000;
var g_networkModeNONE = "no service";
var g_networkModeCDMA = "cdma";
var g_networkModeEVDO = "evdo";
var g_networkModeGSM = "gsm";
var g_networkModeWCDMA = "wcdma";
var g_networkModeLTE = "lte";
var g_networkModeTDSCDMA = "td-scdma";
var g_networkModeNR5G = "nr5g";
var g_networkModeNSA = "nsa";
var g_operatorNameHome;
var g_login = 1;
var g_logout = 0;
var pubilc_postdata = [];
var public_response_data;
var g_curLoginStatus = 0;
var g_encrytp = 1;
var g_encrytp_state = 0;
var g_simStatusYes = "ready";
var g_simstatus_absent = "absent";
var g_simStatusPINLocked = "pin lock";
var g_simStatusPINUNLock = "pin unlock";
var g_simStatusPUKLocked = "puk lock";
var g_simStatusPUKBlocked = "puk blocked";
var g_networkStatusTimer;
var g_logoutTime;
var g_logoutTimer;
var g_allTimer = [];
var g_curSimStatus;
var g_curSimImsi;
var g_sigLevel;
var g_sigLevelnoservice = "no service";
var g_roamStatus;
var g_operatorName;
var g_networkType;
var g_curNetworkType;
var g_curNetModeType;
var g_curNetModeType0="0";
var g_curNetModeType2="2G";
var g_curNetModeType3="3G";
var g_curNetModeType4="4G";
var g_curNetModeType5="5G";
var qasyncflag = false;

var g_curWifiStatusOn = "open";
var g_curWifiStatusOff = "close";
var g_dialupConed = "connected";
var g_dialupDisConed = "disconnected";
var g_curDataStatus = g_dialupDisConed;
var g_internetSIM = "mobile_data";
var g_internetETH = "ethernet";

var g_newVerisonIstatus;
var g_newVerisonFound= "found new version";
var g_newVerisonDowning= "downloading";
var g_newVerisonDownsuc= "download successed";
var g_newVerisonDownfailed= "download failed";
var g_newVerisonDownpending= "download pending";
var g_curInternetMode;
var g_getDialStatus = 0;
var dialog_align_left="left";

var homeTimeout;
var devicestatusTimeout;
var rfparamtersTimeout;
var getsntpTimeout;
var initsntpTimeout;
var initstatisticeTimeout;
var checkwpsTimeout;
var vpnTimeout;
var smsTimeout;
var getsmsTimeout;
var secondTimeout;

var checkUpdateStatus_timeout;
var g_configUrationStrMode;
//esim 
var str_leftmenu_powermanage = "电源管理";
var str_leftmenu_ledmanage = "LED管理";
var str_leftmenu_cardmode_esim = "eSIM";
//var str_leftmenu_cardmode_sim_andEsim = "SIM1/SIM2";
function clearPageTimeout(){
    clearTimeout(homeTimeout);
    clearTimeout(devicestatusTimeout);
    clearTimeout(rfparamtersTimeout);
    clearTimeout(getsntpTimeout);
    clearTimeout(initsntpTimeout);
    clearTimeout(initstatisticeTimeout);
    clearTimeout(checkwpsTimeout);
    clearTimeout(vpnTimeout);
    clearTimeout(checkUpdateStatus_timeout);
    clearTimeout(smsTimeout);
    clearTimeout(getsmsTimeout);
}
/*-------wifi个数--------*/
var wifi_num_2g;
var wifi_num_5g;
var wifi_num_total;
/*-------pin lock 动态配置开关--------*/
var pin_lock_switch;
var pin_lock_switch_on = "on";
var pin_lock_switch_off = "off";
var pin_lock_status;
var pin_lock_status_valid = "valid";
var pin_lock_status_invalid = "invalid";
/*-------语音选项动态配置开关--------*/
var voice_switch_on = "on";
var voice_switch_off = "off";
var voice_all_switch = voice_switch_on;
var voice_cs_switch = voice_switch_on;
var voice_volte_switch = voice_switch_on;
var voice_voip_switch = voice_switch_on;

var g_enable = 'enable';
var g_disable = 'disable';
var cardmode_status = g_disable;

var leftmenuTitle;
var pageTitle;
function transformtime(time) {
    var M, H, D;
    var seconds = time % 60;
    var minutes = parseInt((time / 60) % 60);
    var hours = parseInt(((time / 60) / 60) % 24);
    var days = parseInt(((time / 60) / 60) / 24);
    if(minutes == 0 || minutes == 1){
        M = minutes + str_minute;
    }else{
        M = minutes + str_minutes;
    }
    if(hours == 0 || hours == 1){
        H = hours + str_hour;
    }else{
        H = hours + str_hours;
    }
    if(days == 0 || days == 1){
        D = days + str_day;
    }else{
        D = days + str_days;
    }
    if(days == 0 && hours == 0){
        return M;
    }else if(days == 0){
        return H + M;
    }else{
        return D + H + M;
    }
}
/*
 * ajax方法
 * */
function data2Object(data){
    var obj;
    if (data){
        if (typeof data === "object"){
            obj = data;
        } else {
            try{
                obj = JSON.parse(data);
            } catch(e){
                obj = {};
            }
        }
    } else {
        obj = {};
    }
    return obj;
}
function getText(text){
    if (typeof text === "string" && text.length !== 0) {
        document.write(text);
    } else {
        document.write("Error: Can't get string!");
    }
}
function getCurrentUrl() {
    var url = window.location.pathname;
    var filenameArry = url.split("/");
    var filename = filenameArry[filenameArry.length-1];
    g_currentUrl = filename.split(".")[0];
}
function clickMenuMainRedirect(ev){
    var redirect = false;
    var _ev = ev || event;
    var target = _ev.target || _ev.srcElemnt;
    var id = target.id || $(target).parent().attr("id");

    switch(id) {
        case "settings":
            if (g_curLoginStatus === g_logout){
                window.location.replace("../common/login.html");
            }
            redirect = true;
            break;
        case "home":
            redirect = true;
            break;
        default:
            redirect =  false;
            break;
    }
    return redirect;
}
function getSimStatus(){
    closeDialog();
    if (g_curSimStatus == g_simstatus_absent) {
        showTipsDialog(common_info,str_dialup_no_simtips,redirect);
    } else if(g_curSimStatus == g_simStatusPINLocked){
        window.location.replace("../html/settings.html#pinrequired");
    }else if(g_curSimStatus == g_simStatusPUKLocked){
        window.location.replace("../html/settings.html#pukrequired");
    }else if(g_curSimStatus == g_simStatusPUKBlocked){
        showTipsDialog(common_info,str_dialup_no_simtips,redirect);
    }
}
function getUnreadCount() {
    getAjaxJsonData("/action/sms_get_sms_count", function(obj){
        if (typeof obj.retcode === "number" && obj.retcode === g_resultSuccess){
            var data = obj.data;
            var inboxUnreadCount = data.sms_unread_count;
            if(inboxUnreadCount>0){
                $("#sms_Num").text(inboxUnreadCount);
                $("#sms_Num").show();
                var  title=str_message_not_read.replace("%d",inboxUnreadCount);
                $("#sms-status").attr("title", title);
                $("#sms-status").show();
            }
            else {
                $("#sms_Num").hide();
                $("#sms-status").hide();
            }
        }
    }, {
        async: true
    });
}
pubilc_postdata = ["fota_curr_istatus", "wifi_work_status", "wifi_state_0", "wifi_state_1", "wifi_state_2", "wifi_state_3", "mnet_sim_status", "rt_internet_mode", "mnet_sig_level", "mnet_roam_status", "mnet_operator_name", "mnet_sysmode", "dialup_dial_status","sms_unread_count","rt_eth_conn_info"];
function setTimeout3second(){
    if(typeof(g_globalConfigData.config.battery_enabled) != "undefined" && g_globalConfigData.config.battery_enabled == 1) {
        pubilc_postdata = ["fota_curr_istatus", "wifi_work_status", "wifi_state_0", "wifi_state_1", "wifi_state_2", "wifi_state_3", "mnet_sim_status", "rt_internet_mode", "mnet_sig_level", "mnet_roam_status", "mnet_operator_name", "mnet_sysmode", "dialup_dial_status","sms_unread_count","device_battery_charge_status","device_battery_level","device_battery_level_percent","rt_eth_conn_info"];
    }
    ajaxGetJsonData(pubilc_postdata, function(obj,data){
        if(typeof obj.retcode === "number" && obj.retcode === g_resultSuccess){
            public_response_data = data;
        }
    }, {
        async: qasyncflag,
        timeout:2000
    });

    initIconInfo();
    secondTimeout = setTimeout(setTimeout3second,3000);
}
function initImg(id, title, src){
    if(id == "#signal-simg"){
        $(id).attr("title",signal_title).show().children("img").attr("src", src); 
    } else {
        $(id).attr("title",title).show().children("img").attr("src", src);
    }
}

function checkWPSStatus(){
    ajaxGetJsonData(["wifi_wps_status"], function(obj,data){
        if(typeof obj.retcode === "number" && obj.retcode === g_resultSuccess){
            switch(data.wifi_wps_status){
                case g_wpsResultProcessing:
                        wpsFirstShowFlag = false;
                        showWaitingDialog(common_waiting, str_wlan_advancesettings_wpsconning);
                    break;
                case "wps_success":
                    if(wpsFirstShowFlag == false){
                        wpsFirstShowFlag = true;
                        showResultDialog(common_result, wps_connect_success, success_icon, 3000);
                    }
                    break;
                case "wps_fail":
                case "wps_overlap":
                case "wps_invalid_params":
                    if(wpsFirstShowFlag == false){
                        wpsFirstShowFlag = true;
                        showResultDialog(common_result, wps_connect_failed, failed_icon, 3000);
                    }
                    break;
                case "wps_timeout":
                    if(wpsFirstShowFlag == false){
                        wpsFirstShowFlag = true;
                        showResultDialog(common_result, wps_connect_timeout, failed_icon, 3000);
                    }
                    break;
                default:
                    wpsFirstShowFlag = true;
                    break;
            }
        }
    }, {
        async: true,
        timeout:3000
    });
    checkwpsTimeout = setTimeout(checkWPSStatus, 5000);
}
function initIconInfo(){
    var simStatusInvalid = $("#signal-simg,#roam,#netmode");
    var $internetModeImg = $("#internet-mode").children("img");
    var data = public_response_data;
    g_curSimStatus = data.mnet_sim_status;
    g_curInternetMode = data.rt_internet_mode;
    g_sigLevel = data.mnet_sig_level;
    g_roamStatus = data.mnet_roam_status;
    g_operatorNameHome = data.mnet_operator_name;
    g_networkType = data.mnet_sysmode;
    g_newVerisonIstatus = data.fota_curr_istatus;
    /* ★★ 2026-11-27 前端兜底：R106 上 mgdb 的 `wifi_work_status` **根本没人维护**
       （实测 `mgdb_tool get wifi_work_status` 返回空）。原厂这段 switch 落到 default
       就画"关闭"图标 —— 于是右上角 WiFi 图标**永远是关的**，跟实际开没开无关
       （实测：2.4G 明明 ap_enable，图标仍显示关闭）。这是原厂 bug，不是反代漏了。
       这里退化成看各路的真实状态：任一路 wifi_state_* == ap_enable 就算开。 */
    var _wifiOn = false, _wi;
    if (data.wifi_work_status === g_curWifiStatusOn) {
        _wifiOn = true;
    } else if (data.wifi_work_status === g_curWifiStatusOff) {
        _wifiOn = false;
    } else {
        for (_wi = 0; _wi < 4; _wi++) {
            if (data["wifi_state_" + _wi] === "ap_enable") { _wifiOn = true; break; }
        }
    }
    if (_wifiOn) initImg("#wifi-status", str_wifi_on,  "../images/wifi_on.png");
    else         initImg("#wifi-status", str_wifi_off, "../images/wifi_off.png");
    if (g_networkType == g_networkModeNONE){
        g_curNetworkType = str_home_noservice;
        g_curNetModeType=g_curNetModeType0;
    } else if (g_networkType == g_networkModeCDMA || g_networkType == g_networkModeGSM) {
        g_curNetworkType = common_2G;
        g_curNetModeType=g_curNetModeType2;
    } else if (g_networkType == g_networkModeEVDO ||
        g_networkType == g_networkModeWCDMA ||
        g_networkType == g_networkModeTDSCDMA)
    {
        g_curNetworkType = common_3G;
        g_curNetModeType=g_curNetModeType3;
    } else if (g_networkType == g_networkModeLTE) {
        g_curNetworkType = common_4G;
        g_curNetModeType=g_curNetModeType4;
    } else if(g_networkType == g_networkModeNR5G || g_networkType == g_networkModeNSA){
        g_curNetworkType = common_5G;
        g_curNetModeType=g_curNetModeType5;
    } else {
        g_curNetworkType = common_limited;
        g_curNetModeType=g_curNetModeType0;
    }
    switch(g_curInternetMode){
        case g_internetETH:
            var internet_info_arry = public_response_data.rt_eth_conn_info.split(",");
            var connect_status = internet_info_arry[0];
            switch (connect_status) {
                case g_dialupConed:
                    $internetModeImg.attr({
                        "src": "../images/ethernet_small.png",
                        "title": str_leftmenu_ethernet
                    });
                    break;
                case g_dialupDisConed:
                    $internetModeImg.attr({
                        "src": "../images/ethernet_small_v.png",
                        "title": str_leftmenu_ethernet
                    });
                    break;
                default:
                    $internetModeImg.attr({
                        "src": "../images/ethernet_small_v.png",
                        "title": str_leftmenu_ethernet
                    });
                    break;
            }
            break;
        case g_internetSIM:
            //pubilc_postdata.push("dialup_dial_status");
            g_curDataStatus = public_response_data.dialup_dial_status;
            switch(g_curDataStatus){
                case g_dialupConed:
                    $internetModeImg.attr({"src":"../images/data_up_down.png",
                        "title":str_header_mobile_connection});
                    break;
                case g_dialupDisConed:
                    $internetModeImg.attr({"src":"../images/data_disable.png",
                        "title":str_header_mobile_disconnection});
                    break;
                default:
                    $internetModeImg.attr({"src":"../images/data_disable.png",
                        "title":str_header_mobile_disconnection});
                    break;
            }
            break;
        default:
            $internetModeImg.attr({"src":"../images/ethernet_small_v.png",
                "title":common_unknown});
            break;
    }
    $("#cradleimg").show();
    switch(g_curSimStatus){
        case g_simstatus_absent:
            initImg("#card-status", str_invalid_missing_card, "../images/card_invalid.png");
            simStatusInvalid.hide();
            break;
        case g_simStatusYes:
        case g_simStatusPINUNLock:
            $("#card-status").hide();
            if(g_sigLevel != g_sigLevelnoservice){
                var _signal_s = "../images/signal_small_" + g_sigLevel + ".png";
                initImg("#signal-simg", g_curNetworkType, _signal_s);
                if(g_curNetModeType!=g_curNetModeType0){
                    var _netmpde_s = "../images/netmode" + g_curNetModeType + ".png";
                    $("#netmode").show().children("img").attr("src", _netmpde_s);

                }

            }else if(g_curNetworkType == str_home_noservice){
                initImg("#signal-simg", str_home_noservice, "../images/limited.png");
                $("#netmode").hide();
            } else{
                initImg("#signal-simg", common_limited, "../images/limited.png");
                $("#netmode").hide();
            }
            if(g_roamStatus != "off" && g_networkType != g_networkModeNONE){
                initImg("#roam", common_roaming, "../images/roaming.png");
            }
            else{
                $("#roam").hide();
            }
            break;
        case g_simStatusPINLocked:
            initImg("#card-status", str_pin_required, "../images/card_invalid.png");
            simStatusInvalid.hide();
            break;
        case g_simStatusPUKLocked:
            initImg("#card-status", str_puk_required, "../images/card_invalid.png");
            simStatusInvalid.hide();
            break;
        default:
            $("#card-status").hide();
            initImg("#signal-simg", str_home_noservice, "../images/limited.png");
            $("#netmode").hide();
            break;
    }
    switch(g_newVerisonIstatus){
        case g_newVerisonFound:
            $("#new").attr("title", str_new_vesion).children("img").attr("src", "../images/new.gif");
            $("#new").show().click(function(){
                window.location.replace("../html/settings.html#upgrade");
            });
            break;
        default:
            $("#new").hide();
            break;
    }
    if(typeof(g_menuMap.settings.sms.switch) != "undefined" && g_menuMap.settings.sms.switch == 1){
        var inboxUnreadCount = data.sms_unread_count;
        if(inboxUnreadCount >= 100){
            $("#sms_Num").text("...");
            $("#sms_Num").show();
            var title=str_message_not_read.replace("%d",inboxUnreadCount);
            $("#sms-status").attr("title", title);
            $("#sms-status").show();
        } else if(inboxUnreadCount>0){
            $("#sms_Num").text(inboxUnreadCount);
            $("#sms_Num").show();
            var  title=str_message_not_read.replace("%d",inboxUnreadCount);
            $("#sms-status").attr("title", title);
            $("#sms-status").show();
        }
        else {
            $("#sms_Num").hide();
            $("#sms-status").hide();
        }
    }
    if(typeof(data.device_battery_charge_status) != "undefined"){
        switch(data.device_battery_charge_status){
            case "none":
            case "otg_charging":
                switch(data.device_battery_level){
                    case "0":
                    case "1":
                    case "2":
                    case "3":
                    case "4":
                    case "5":
                        $("#battery-status").children("img").attr("src", "../images/Battery_"+data.device_battery_level+".png");
                        $("#batteryimg").show();
                        if(data.device_battery_level == "0" || data.device_battery_level =="1"){
                            $("#electric").text(data.device_battery_level_percent + "%").css({
                                'color': '#d0021b',
                                'line-height': '32px',
                                'font-size': '16px'
                            });
                        } else {
                            $("#electric").text(data.device_battery_level_percent + "%").css({
                                'color': '#53bef0',
                                'line-height': '32px',
                                'font-size': '16px'
                            });
                        }
                        break;
                    default:
                        $("#battery-status").children("img").attr("src", "../images/Battery_4.png");
                        $("#batteryimg").show();
                        $("#electric").text(data.device_battery_level_percent + "%").css({
                            'color': '#53bef0',
                            'line-height': '32px',
                            'font-size': '16px'
                        });
                        break;
                }
                break;
            default:
                $("#battery-status").children("img").attr("src", "../images/adapter.png");
                $("#batteryimg").show();
                $("#electric").text(data.device_battery_level_percent + "%").css({
                    'color': '#3bd42e',
                    'line-height': '32px',
                    'font-size': '16px'
                });
                break;
        }
    }
}
function initInfo() {
    $("#signal-simg").hide();
    $("#netmode").hide();
    $("#card-status").hide();
    $("#new").hide();
    $("#roam").hide();
    if(!g_globalConfigData){
        getAjaxXMLData("../config/global/config.xml", function(xml){
            g_globalConfigData = g_globalConfigData.config;
            if(typeof(g_globalConfigData.config.battery_enabled) != "undefined" && g_globalConfigData.config.battery_enabled == 1) {
                $("#battery-status").removeClass("hide");
                $("#electric-status").removeClass("hide");
            } else {
                $("#battery-status").addClass("hide");
                $("#electric-status").addClass("hide");
            }
        }, {
            async: false,
            timeout: 1000
        });
    } else if(typeof(g_globalConfigData.config.battery_enabled) != "undefined" && g_globalConfigData.config.battery_enabled == 1){
        $("#battery-status").removeClass("hide");
        $("#electric-status").removeClass("hide");
    } else {
        $("#battery-status").addClass("hide");
        $("#electric-status").addClass("hide");
    }
    setTimeout3second();

}
function initMenuMain() {
    if (!g_menuMap) {
        return;
    }
    $("#sms-status").on("click",function(){
        if(window.location.href.split("#")[1] == "shortmessage"){
            changeSmsType(1);
        }else{
            window.location.replace("../html/settings.html#shortmessage");   
        }
    });
    $("#logout").on("click", logout);
    var $el = $("#changeLanguage");
    $el.click(function(e){
        e.stopPropagation();
        $("#LanguageDiv").show(500);
        form.on('select(langid)', changeLanguage);
        form.render('select','LanguageDiv');
    });
    $(document).on('click',function(e){
        if($(e.target)[0].id == "LanguageDiv"){
            return;
        }
        var select_elements = $(e.target).parents();
        var falg = false;
        for(var i = 0;i < select_elements.length;i++){
            if(select_elements[i].id == "LanguageDiv"){
                falg = true;
                return;
            }
        }
        if(!falg){
            $("#LanguageDiv").hide(500);
        }
    });
}
function logout(){
    showConfirmDialog(common_logout, str_logout_tips, do_logout);
}
function do_logout(){
    getAjaxJsonData("/action/logout", function(obj){
        if (typeof obj.retcode === "number" && obj.retcode === g_resultSuccess){
            closeDialog();
            window.location.replace("../common/login.html");
        }
    }, {
        async: false
    });
}
function redirect(){
    setTimeout(goToHome,3000);
}
function goToHome(){
    closeDialog();
    window.location.replace("../html/settings.html#status");
}

function changeMenuLeftStatus(ev){
    MenuHeight();
    var submenu, _id;
    var _ev = ev || event;
    var target = _ev.target || _ev.srcElemnt;

    _id = $(target).parent().parent().attr("id") || $(target).parent().attr("id") || $(target).attr("id");
    if (_id === "menu-left-settings"){
        return;
    }
    if ($("#" + _id).children("a").length > 0) {
        startLogoutTimer();
        $(".li-item").removeClass("click");
        $("#" + _id).addClass("click");
        $('.container-left').addClass('content_left_mobile');
        $('#logout').addClass('content_left_mobile');
        $('#changeLanguage').addClass('content_left_mobile');
        $('.container-right').removeClass('content_left_mobile');
        $('.mobile-header').removeClass('content_more');
        $('.mobile-header .more-options-btn').removeClass('cancle-options-btn');
        return true;
    }
    submenu = $(this).children("ul").children("li");
    $.each(submenu, function(){
        if ($(this).attr("id") === _id) {
            if ($(this).children("span").hasClass("click")) {
                $(this).children("span").removeClass("click");
                $(this).children("ul").hide(500);
            } else {
                $(this).children("span").addClass("click");
                $(this).children("ul").show(500);
            }
        } else {
            $(this).children("span").removeClass("click");
            $(this).children("ul").hide(500);
        }
    });
}
function getMenuRoute(menumap){
    var ret = false;
    $.each(menumap, function(key, value){
        if (typeof value === "string") {
            if (value === g_currentUrl) {
                ret = true;
                g_menuRoute.unshift(key);
                return false;
            }
        } else if (typeof value === "object") {
            ret = getMenuRoute(value);
            if (ret) {
                g_menuRoute.unshift(key);
                return false;
            }
        }
    });
    return ret;
}
var logo_text = "5G Device";
function getGlobalData(){
    getCurrentUrl();
    getAjaxXMLData("/config/global/config.xml", function(xml){
        g_globalConfigData = xml;
        g_pageTitle = g_globalConfigData.config.title;
        g_maxMenuNum = g_globalConfigData.config.maxnumber_menu;
        g_ipv6Status = g_globalConfigData.config.ipv6;
        g_menuMap = g_globalConfigData.config.menu;
        logo_text = g_globalConfigData.config.logo_text;
    }, {
        async: false,
        timeout: 1000
    });
    var postdata = ["mnet_pinlock_switch","mnet_nr5g_config_mode", "mnet_pinlock_sim_status", "voice_feature_switch", "voice_calltype_cs_switch", "voice_calltype_volte_switch", "voice_calltype_voip_switch", "device_2g_ap_num", "device_5g_ap_num","device_5g_ex_ap_num","mnet_multi_esim_slot"];
    ajaxGetJsonData(postdata, function(obj,data){
        if (typeof obj.retcode === "number" && obj.retcode === g_resultSuccess){
            pin_lock_switch = data.mnet_pinlock_switch;
            pin_lock_status = data.mnet_pinlock_sim_status;
            voice_all_switch = data.voice_feature_switch;
            voice_cs_switch = data.voice_calltype_cs_switch;
            voice_voip_switch = data.voice_calltype_voip_switch;
            voice_volte_switch = data.voice_calltype_volte_switch;
            g_configUrationStrMode = data.mnet_nr5g_config_mode;
            wifi_num_2g = data.device_2g_ap_num;
            wifi_num_5g = data.device_5g_ap_num;
            wifi_num_total = parseInt(wifi_num_2g) + parseInt(wifi_num_5g);
            data.device_5g_ex_ap_num = typeof(data.device_5g_ex_ap_num) == "undefined" ? 0 : data.device_5g_ex_ap_num;
            wifi_num_5g = parseInt(wifi_num_5g) - parseInt(data.device_5g_ex_ap_num);
            cardmode_status = typeof(data.mnet_multi_esim_slot) == "undefined" ? g_disable : data.mnet_multi_esim_slot;
        }
    });

    getMenuRoute(g_menuMap);
}
function checkLoginStatus(){
    getAjaxJsonData("/goform/get_login_info", function(data){
        if (typeof data.retcode === "number" && data.retcode === g_resultSuccess){
            g_curLoginStatus = data.loginStatus;
            if (g_curLoginStatus != g_login) {
                window.location.replace("../common/login.html");
            }
        } else {
            g_curLoginStatus = g_logout;
        }

    }, {
        async: false,
        timeout: 1000
    });
}
function initSubmenu(index, obj){
    /* P016: pageTitle[index] 可能越界（config.xml 的 settings 节点数与数组长度不一致时
       会出现 -- Object.keys 偶尔多出转换元数据字段）。越界时 pageTitle[index] 为 undefined，
       访问 [j] 会抛 "Cannot read properties of undefined (reading '0')" 并中断整个菜单初始化，
       表现为右侧内容区空白。此处做防御。 */
    var submenu = Object.keys(obj);
    var titles = pageTitle[index] || [];
    for(var j = 0;j<submenu.length;j++){
        if(obj[submenu[j+1]]){
            $("#"+submenu[j+1]).children("a").text(titles[j]);
        }else{
            $("#"+submenu[j+1]).remove();
        }
    }
}
function refreshPage(id){
    var thisID;
    if(id){
        thisID = "#" + id;
    }else{
        thisID = window.location.hash;
    }
    if(!checkSwitch(thisID)){
        window.location.replace("../html/settings.html#status");
        return;
    }
    if(thisID == "#pinrequired" && g_curSimStatus != g_simStatusPINLocked && g_curSimStatus != g_simStatusPUKLocked){
        window.location.replace("../html/settings.html#status");
        return;
    } else if(thisID == "#pinrequired" && g_curSimStatus != g_simStatusPINLocked && g_curSimStatus == g_simStatusPUKLocked){
        window.location.replace("../html/settings.html#pukrequired");
        return;
    } else if(thisID == "#pukrequired" && g_curSimStatus != g_simStatusPUKLocked){
        window.location.replace("../html/settings.html#status");
        return;
    }
    $('.menu-ul li ul').hide();
    $(".li-item").removeClass("click");
    $(".ul-normal").removeClass("click");
    $(thisID).addClass("click");
    $(thisID).parent("ul").removeClass("hide");
    $(thisID).parent("ul").show();
    $(thisID).parent("ul").prev().addClass("click");
    var _id = thisID.substr(1);
    $("#content_noRefresh").load(_id + ".html #content_right", function(result){
        startLogoutTimer();
        clearPageTimeout();
        repeat_refresh_flag = false;
        $("#content_noRefresh").html(result);
    });
    if(_id == "pukrequired" || _id == "pinrequired" || _id == "logqxdm" || _id == "modemlog" || _id == "remotelog" ||_id == "celllock" || (_id == "cwmpsettings" && (typeof(g_globalConfigData.config.cwmp_left_menu) == "undefined" ||  g_globalConfigData.config.cwmp_left_menu != 1))){
        $('.Nohide_page').hide();
        $('.hide_page').show();
        var string = "str_"+ _id + "_head";
        $('.hide_page span').text(eval(string));
        $('.container-left').addClass('hide');
        $('.container-right').addClass('all_width');
        $('#logout').addClass('small_page');
        $('#changeLanguage').addClass('small_page');
        $('.mobile-header').addClass('content_bottom');
        $('#logout').removeClass('content_left_mobile');
        $('#changeLanguage').removeClass('content_left_mobile');
    } else {
        $('.Nohide_page').show();
        $('.hide_page').hide();
        var imgSrc = $(thisID).parent("ul").prev().children("img").attr("src");
        $(".header-left-img img").attr("src",imgSrc);
        var firstTitle = $(thisID).parent("ul").prev().children("span").text();
        $(".title-first").text(firstTitle);
        var secondTitle = $(thisID+" a").text();
        $(".title-second").text(secondTitle);
        $('.container-left').removeClass('hide');
        $('.container-right').removeClass('all_width');
        $('.container-left').addClass('content_left_mobile');
        $('#logout').removeClass('small_page');
        $('#changeLanguage').removeClass('small_page');
        $('.mobile-header').removeClass('content_bottom');
        $('#logout').addClass('content_left_mobile');
        $('#changeLanguage').addClass('content_left_mobile');
        $('.container-right').removeClass('content_left_mobile');
        $('.mobile-header').removeClass('content_more');
        $('.mobile-header .more-options-btn').removeClass('cancle-options-btn');
    }
}
function initMenuLeft(){
    /* ★ 2026-11-27：末尾新增第 9 组"软件"（索引 8），顺序必须与 config.xml
       的 <settings> 子节点顺序一致 —— leftList = Object.keys(g_menuMap.settings) 是按
       配置文件顺序来的，这里错一位就会整体串文案。 */
    /* ★ 2026-11-27：分组顺序必须与 config.xml 的 <settings> 子节点顺序**完全一致**
       （leftList = Object.keys(g_menuMap.settings) 就是配置文件顺序）。
       当前：home sms mobilenetwork internet wireless voice features(安全) software(软件) management(系统)
       —— "软件"插在"安全"和"系统"之间。挪动时这两个数组 + config.xml + leftmenu.html 必须同步。 */
    leftmenuTitle = [str_leftmenu_home, str_leftmenu_sms, str_leftmenu_moblienetwork, str_leftmenu_internet, str_leftmenu_wireless,
        str_leftmenu_voice, str_leftmenu_features, str_leftmenu_software, str_leftmenu_hardware, str_leftmenu_management];
    pageTitle = [
        [str_leftmenu_status],
        [str_leftmenu_shortmessage],
        [str_leftmenu_mc, str_leftmenu_cardmode_sim_andEsim, str_leftmenu_pm, str_leftmenu_ns, str_leftmenu_bandpass, str_leftmenu_rf, str_leftmenu_pinm,str_leftmenu_NR],
        [str_leftmenu_ethernet, str_leftmenu_sta, str_wlan_dhcp, str_leftmenu_dns, str_vpn],
        [str_leftmenu_ws, str_leftmenu_wa, str_leftmenu_wmf, str_wireless_wps],
        [str_leftmenu_ps, str_sipserver],
        [str_leftmenu_mf, str_leftmenu_if, str_leftmenu_pf, str_leftmenu_ds, str_diagnosis,str_wanping],
        [str_leftmenu_pkgmgr, str_leftmenu_reportmgr, str_leftmenu_cmddebug, str_leftmenu_wallpaper],
        [str_leftmenu_chargecontrol, str_leftmenu_powermanage, str_leftmenu_ledmanage],
        [str_sntp, str_leftmenu_di, str_system_log, str_leftmenu_upgrade, str_leftmenu_sa, str_backuprestore, str_leftmenu_rr]
    ];
    if(typeof(g_globalConfigData.config.cwmp_left_menu) != "undefined" && g_globalConfigData.config.cwmp_left_menu == 1){
        pageTitle[9].push(str_leftmenu_tr069);   /* 2026-12-12 加了 hardware 组，management 变索引 9 */
    }
    var $leftmenu;
    if (!g_menuMap) {
        return;
    }
    $leftmenu = $("#menu-left");
    if ($leftmenu.children().is("#settings")) {
        $leftmenu.load("leftmenu.html #menu-left-settings", function(){
            var leftList = Object.keys(g_menuMap.settings);
            var listLen = leftList.length;
            for(var i = 0;i < listLen;i++){
                if (g_menuMap.settings[leftList[i]].switch) {
                    if (leftmenuTitle[i] !== undefined) { $("#label-"+leftList[i]).text(leftmenuTitle[i]); }
                    initSubmenu(i, g_menuMap.settings[leftList[i]]);
                } else {
                    $("#"+leftList[i]).remove();
                }
            }
            if(voice_all_switch == voice_switch_off){
                $("#voice").remove();
            }else if(voice_voip_switch == voice_switch_off){
                $("#sipserver").remove();
            }
            if( typeof(g_configUrationStrMode) == "undefined"|| g_configUrationStrMode.length <= 0){
                $("#NR5GConfiguration").hide();
            }else{
                $("#NR5GConfiguration").show();
            }
            if(typeof(g_menuMap.settings.mobilenetwork.cardmode) != "undefined" && g_menuMap.settings.mobilenetwork.cardmode == 1 && g_globalConfigData.config.sim_esim_support == 1) {
                $("#cardmode a").text(str_leftmenu_cardmode_esim);
            } else if(typeof(g_menuMap.settings.mobilenetwork.cardmode) != "undefined" && g_menuMap.settings.mobilenetwork.cardmode == 1 && g_globalConfigData.config.sim_esim_support == 2) {
                $("#cardmode a").text(str_leftmenu_cardmode_sim_andEsim);
            }
            if(cardmode_status != g_enable){
                $("#cardmode").remove();
            }
            refreshPage();
            $("#menu-left-settings").on("click", changeMenuLeftStatus);
            $(".li-item").on("mouseover", function(){
                $(this).addClass("active");
            }).on("mouseout", function(){
                $(this).removeClass("active");
            });
            MenuHeight();
        });
    }
}
function ShowPsw(ev){
    var _id, classname, _ev = ev || event;
    var target = _ev.target || _ev.srcElemnt;
    classname = $(target).hasClass("showPwd");
    if(!$(target).hasClass("showPwd")){
        return;
    }
    _id = $(target).attr("id");
    var biyanjing = $("#"+_id);
    var demoInput = biyanjing.nextAll()[0];
    if (demoInput.type == "password") {
        demoInput.type = "text";
        biyanjing.addClass("pass-show-icon");
    }else {
        demoInput.type = "password";
        biyanjing.removeClass("pass-show-icon");
    }
}
function initFooter(){
    var footer_arr = [
        '<span>'+common_copyright+'&nbsp;&nbsp;&nbsp;|&nbsp;&nbsp;&nbsp;<a href="/common/Open_Source_Software_Notice.txt">'+common_opensource+'</a></span>',
    ];
    var foot = footer_arr.join("");
    $("#footer").html(foot);
    $(".content").on("change",function(){
        startLogoutTimer();
    });
}
function initModePage(){
}
function startLogoutTimer(){
    var postdata = ["webs_session_timeout"];
    ajaxGetJsonData(postdata, function(obj,data){
        if(typeof obj.retcode === "number" && obj.retcode === g_resultSuccess){
            g_logoutTime = typeof(data.webs_session_timeout) == "undefined" ? 300000 : Number(data.webs_session_timeout*1000);
            if (g_curLoginStatus === g_login) {
                if (g_logoutTimer) {
                    clearTimeout(g_logoutTimer)
                }
                g_logoutTimer = setTimeout(do_logout, g_logoutTime);
            }
        }
    }, {
        
    });
}
function stopLogoutTimer(){
    if (g_logoutTimer) {
        clearTimeout(g_logoutTimer)
    }
}

function doIECompatibility(){
    if (!Array.isArray) {
        Array.isArray = function(arg) {
            return Object.prototype.toString.call(arg) === "[object Array]";
        }
    }
}
doIECompatibility();
initlanguage();
checkLoginStatus();
getGlobalData();
function MenuHeight() {
    $("#menu-left-settings").css("height", $(window).height() - 160);
}

function initFooters(){
    var width = $(window).width();
    if(width < 720){
        $("#footer > span").remove();
    }else {
        initFooter();
    }
}
var layer
var form;
$(document).ready(function(){
    if(href.indexOf("home.html")>-1){
    } else {
        layer = layui.layer;
        form = layui.form;
    }
    $('#logo').text(logo_text);
    document.title = g_pageTitle;
    initMenuMain();
    initInfo();
    initLangList(g_langList);
    initMenuLeft();
    initModePage();
    initFooters();
    startLogoutTimer();
    $(window).on('hashchange', function(){
         layer.closeAll("tips");
         $(".container-right").scrollTop(0);
         refreshPage();
    });
    $(window).resize(function () {
        MenuHeight();
        initFooters();
    });
    $('.mobile-header .more-options-btn').on('click', function () {
        $(this).toggleClass('cancle-options-btn');
        if($(this).hasClass('cancle-options-btn')){
            $('.container-left').removeClass('content_left_mobile');
            $('#logout').removeClass('content_left_mobile');
            $('#changeLanguage').removeClass('content_left_mobile');
            $('.container-right').addClass('content_left_mobile');
            $('.mobile-header').addClass('content_more');
        } else {
            $('.container-left').addClass('content_left_mobile');
            $('#logout').addClass('content_left_mobile');
            $('#changeLanguage').addClass('content_left_mobile');
            $('.container-right').removeClass('content_left_mobile');
            $('.mobile-header').removeClass('content_more');
        }
    });
    initHeader();
    $(window).bind( 'orientationchange', function(e){
        orient();
    });
    setTimeout(initFooterHeight,1);
});
function initFooterHeight (){
    var ua = navigator.userAgent;
    if (ua.indexOf("VivoBrowser") > -1) {
        var callength = window.screen.height - document.documentElement.clientHeight;
        if(callength <= 125){
            $(".mobile-header,#logout,#changeLanguage").css("bottom","60px");
            $("#logout,#changeLanguage").css("bottom","80px");
            $("#content_noRefresh").css("padding-bottom","160px");
        } else {
            $(".mobile-header,#logout,#changeLanguage").css("bottom","0px");
            $("#logout,#changeLanguage").css("bottom","20px");
        }
    } else {
        $(".mobile-header,#logout,#changeLanguage").css("bottom","0px");
        $("#logout,#changeLanguage").css("bottom","20px");
    }
}
function orient() {
    if (window.orientation == 0 || window.orientation == 180) {
        window.location.reload();
        return false;
    } else if (window.orientation == 90 || window.orientation == -90) {
        window.location.reload();
        return false;
    }
}
function initHeader(){
    if(typeof(g_menuMap.settings.sms.switch) != "undefined" && g_menuMap.settings.sms.switch == 0){
        $('#sms-status').remove();
    }
}
/* 在**任意分组**里按 key 查开关值。
   ★ 原厂 checkSwitch 把路径写死成 g_menuMap.settings.<组>.<页>，菜单项一旦
     换组就查不到 -> flag=false -> refreshPage 直接 location.replace 回 #status，
     表现就是"点进去立刻跳回状态页"。
     已经踩过两次：statistics 从 management 搬到 internet、
     upgrade 2026-12-12 又从 software 搬回 management（用户要求放"系统"下）。
     全组遍历，以后搬家不用再动这里。 */
function menuSwitch(key){
    var g, groups = (g_menuMap && g_menuMap.settings) ? g_menuMap.settings : null;
    if (!groups) { return undefined; }
    for (g in groups) {
        if (!Object.prototype.hasOwnProperty.call(groups, g)) { continue; }
        if (groups[g] && typeof(groups[g][key]) != "undefined") {
            return groups[g][key];
        }
    }
    return undefined;
}
var V510_UI_MODE_KEY = "v510_ui_mode";

/* 简易 / 详细 两档显示（localStorage 记忆）。射频详情、设备信息等页共用。 */
function v510UiMode(){
    try {
        var m = localStorage.getItem(V510_UI_MODE_KEY);
        return m === "full" ? "full" : "simple";
    } catch(e) { return "simple"; }
}
function v510SetUiMode(m){
    try { localStorage.setItem(V510_UI_MODE_KEY, m === "full" ? "full" : "simple"); } catch(e) {}
}
function v510BindModeSwitch(onChange){
    var m = v510UiMode();
    var en = (typeof g_currentLang !== "undefined" && g_currentLang === "en_us");
    function paint(){
        $("#v510ms").html(
            '<span class="v510ms-i' + (m !== "full" ? " on" : "") + '" data-m="simple">'
                + (en ? "Simple" : "简易") + '</span>'
          + '<span class="v510ms-i' + (m === "full" ? " on" : "") + '" data-m="full">'
                + (en ? "Advanced" : "详细") + '</span>');
    }
    paint();
    $("#v510ms").off("click.v510ms").on("click.v510ms", ".v510ms-i", function(){
        var t = $(this).attr("data-m");
        if (t === m) { return; }
        m = t;
        v510SetUiMode(m);
        paint();
        if (typeof onChange === "function") { onChange(m); }
    });
    return m;
}


/* ============================================================
 * 商店包的侧边栏入口
 *
 * 包的 manifest.json 里声明：
 *   "ui": { "menu": [ { "id":"netacc", "group":"software",
 *                       "label":"网络加速", "label_en":"Network Accel",
 *                       "page":"netacc.html", "order":40 } ] }
 *
 * r106-pkg ui 会把"已安装包声明的菜单"汇总成 JSON，这里拉过来插进
 * 对应分组（现在只有 software），卸载后自然消失。
 * ============================================================ */
window.g_appMenuIds = window.g_appMenuIds || {};

function pkgInjectMenus(tries) {
    tries = tries || 0;
    var $ul = $("#software").children("ul");
    if (!$ul.length) {
        if (tries < 20) { setTimeout(function () { pkgInjectMenus(tries + 1); }, 300); }
        return;
    }
    $.ajax({
        url: "/do/pkg/ui", type: "GET", dataType: "text", timeout: 8000, cache: false,
        success: function (txt) {
            var o = null;
            try { o = JSON.parse(String(txt).replace(/[\u0000-\u001f]+/g, " ")); } catch (e) { o = null; }
            if (!o || !o.menus || !o.menus.length) { return; }

            var list = o.menus.filter(function (m) { return m && m.page; });
            list.sort(function (a, b) { return (Number(a.order) || 50) - (Number(b.order) || 50); });

            list.forEach(function (m) {
                var page = String(m.page).replace(/\.html$/i, "");
                var id = page;                       /* hash 即文件名，两者必须一致 */
                if (!$ul.length || $("#" + id).length) { return; }

                window.g_appMenuIds[id] = 1;

                var en = (typeof g_currentLang !== "undefined" && g_currentLang === "en_us");
                var label = (en && m.label_en) ? m.label_en : (m.label || id);

                var $li = $('<li class="li-item"></li>').attr("id", id);
                var $a = $('<a></a>').attr("href", "../html/settings.html#" + id);
                $a.text(label);
                $li.append($a);
                $ul.append($li);
            });
        }
    });
}

function checkSwitch(hash){
    hash = hash.slice(1);
    /* 商店装的包可以在侧边栏加菜单，这些 id 是运行期才知道的，统一放行 */
    if (window.g_appMenuIds && window.g_appMenuIds[hash]) { return true; }
    var flag = false;
    switch(hash){
        case "status":
            if(typeof(g_menuMap.settings.home.status) != "undefined" && g_menuMap.settings.home.status == 1) {
                flag = true;
            }
            break;
        case "shortmessage":
            if(typeof(g_menuMap.settings.sms.shortmessage) != "undefined" && g_menuMap.settings.sms.shortmessage == 1) {
                flag = true;
            }
            break;
        case "mobileconnection":
            if(typeof(g_menuMap.settings.mobilenetwork.mobileconnection) != "undefined" && g_menuMap.settings.mobilenetwork.mobileconnection == 1) {
                flag = true;
            }
            break;
        case "cardmode":
            if(typeof(g_menuMap.settings.mobilenetwork.cardmode) != "undefined" && g_menuMap.settings.mobilenetwork.cardmode == 1 && cardmode_status == g_enable) {
                flag = true;
            }
            break;
        case "profilemanagement":
            if(typeof(g_menuMap.settings.mobilenetwork.profilemanagement) != "undefined" && g_menuMap.settings.mobilenetwork.profilemanagement == 1) {
                flag = true;
            }
            break;
        case "bandpass":
            if(menuSwitch("bandpass") == 1) {
                flag = true;
            }
            break;
        case "networksetting":
            if(typeof(g_menuMap.settings.mobilenetwork.networksetting) != "undefined" && g_menuMap.settings.mobilenetwork.networksetting == 1) {
                flag = true;
            }
            break;
        case "rfparamters":
            if(typeof(g_menuMap.settings.mobilenetwork.rfparamters) != "undefined" && g_menuMap.settings.mobilenetwork.rfparamters == 1) {
                flag = true;
            }
            break;
        case "pinmanagement":
            if(typeof(g_menuMap.settings.mobilenetwork.pinmanagement) != "undefined" && g_menuMap.settings.mobilenetwork.pinmanagement == 1) {
                flag = true;
            }
            break;
        case "NR5GConfiguration":
            if(g_configUrationStrMode.length <= 0){
                flag = false;
            }else if(typeof(g_menuMap.settings.mobilenetwork.NR5GConfiguration) != "undefined" && g_menuMap.settings.mobilenetwork.NR5GConfiguration == 1) {
                flag = true;
            }
            break;
        case "ethernet":
            if(typeof(g_menuMap.settings.internet.ethernet) != "undefined" && g_menuMap.settings.internet.ethernet == 1) {
                flag = true;
            }
            break;
        case "dnssetting":
            if(typeof(g_menuMap.settings.internet.dnssetting) != "undefined" && g_menuMap.settings.internet.dnssetting == 1) {
                flag = true;
            }
            break;
        case "dhcp":
            if(typeof(g_menuMap.settings.internet.dhcp) != "undefined" && g_menuMap.settings.internet.dhcp == 1) {
                flag = true;
            }
            break;
        case "vpn":
            if(typeof(g_menuMap.settings.internet.vpn) != "undefined" && g_menuMap.settings.internet.vpn == 1) {
                flag = true;
            }
            break;
        case "wlansettings":
            if(typeof(g_menuMap.settings.wireless.wlansettings) != "undefined" && g_menuMap.settings.wireless.wlansettings == 1) {
                flag = true;
            }
            break;
        case "wifiadvanced":
            if(typeof(g_menuMap.settings.wireless.wifiadvanced) != "undefined" && g_menuMap.settings.wireless.wifiadvanced == 1) {
                flag = true;
            }
            break;
        case "wps":
            if(typeof(g_menuMap.settings.wireless.wps) != "undefined" && g_menuMap.settings.wireless.wps == 1) {
                flag = true;
            }
            break;
        case "wlanmacfilter":
            if(typeof(g_menuMap.settings.wireless.wlanmacfilter) != "undefined" && g_menuMap.settings.wireless.wlanmacfilter == 1) {
                flag = true;
            }
            break;
        case "phonesettings":
            if(typeof(g_menuMap.settings.voice.phonesettings) != "undefined" && g_menuMap.settings.voice.phonesettings == 1) {
                flag = true;
            }
            break;
         case "sipserver":
            if(voice_voip_switch == voice_switch_off) {
                flag = false;
            } else if(typeof(g_menuMap.settings.voice.sipserver) != "undefined" && g_menuMap.settings.voice.sipserver == 1) {
                flag = true;
            }
            break;
        case "macfilter":
            if(typeof(g_menuMap.settings.features.macfilter) != "undefined" && g_menuMap.settings.features.macfilter == 1) {
                flag = true;
            }
            break;
        case "ipfilter":
            if(typeof(g_menuMap.settings.features.ipfilter) != "undefined" && g_menuMap.settings.features.ipfilter == 1) {
                flag = true;
            }
            break;
        case "portforwarding":
            if(typeof(g_menuMap.settings.features.portforwarding) != "undefined" && g_menuMap.settings.features.portforwarding == 1) {
                flag = true;
            }
            break;
         case "dmzsettings":
            if(typeof(g_menuMap.settings.features.dmzsettings) != "undefined" && g_menuMap.settings.features.dmzsettings == 1) {
                flag = true;
            }
            break;
        case "diagnosis":
            if(typeof(g_menuMap.settings.features.diagnosis) != "undefined" && g_menuMap.settings.features.diagnosis == 1) {
                flag = true;
            }
            break;
         case "wanping":
            if(typeof(g_menuMap.settings.features.wanping) != "undefined" && g_menuMap.settings.features.wanping == 1) {
                flag = true;
            }
            break;
         case "sntp":
            if(typeof(g_menuMap.settings.management.sntp) != "undefined" && g_menuMap.settings.management.sntp == 1) {
                flag = true;
            }
            break;
        case "deviceinfo":
            if(typeof(g_menuMap.settings.management.deviceinfo) != "undefined" && g_menuMap.settings.management.deviceinfo == 1) {
                flag = true;
            }
            break;
        case "statistics":
            if(menuSwitch("statistics") == 1) {
                flag = true;
            }
            break;
        case "systemlog":
            if(typeof(g_menuMap.settings.management.systemlog) != "undefined" && g_menuMap.settings.management.systemlog == 1) {
                flag = true;
            }
            break;
        case "systemadmin":
            if(typeof(g_menuMap.settings.management.systemadmin) != "undefined" && g_menuMap.settings.management.systemadmin == 1) {
                flag = true;
            }
            break;
        case "backuprestore":
            if(typeof(g_menuMap.settings.management.backuprestore) != "undefined" && g_menuMap.settings.management.backuprestore == 1) {
                flag = true;
            }
            break;
        case "upgrade":
            if(menuSwitch("upgrade") == 1) {
                flag = true;
            }
            break;
        case "rebootreset":
            if(typeof(g_menuMap.settings.management.rebootreset) != "undefined" && g_menuMap.settings.management.rebootreset == 1) {
                flag = true;
            }
            break;
        /* ★ 2026-11-27：新增 /html/reportmgr.html（侧边栏「软件 → 上报管理」） */
        case "cmddebug":
            if(menuSwitch("cmddebug") == 1) {
                flag = true;
            }
            break;
        case "reportmgr":
            if(menuSwitch("reportmgr") == 1) {
                flag = true;
            }
            break;
        case "cwmpsettings":
        case "pukrequired":        case "pinrequired":
        case "logqxdm":
        case "modemlog":
        case "remotelog":
        case "celllock":
            flag = true;
            break;
        case "pkgmgr":
            if (menuSwitch("pkgmgr") == 1) { flag = true; }
            break;
        case "wallpaper":
            if (menuSwitch("wallpaper") == 1) { flag = true; }
            break;
        case "chargecontrol":
            if (menuSwitch("chargecontrol") == 1) {
                flag = true;
            }
            break;
        case "powermanage":
            if (menuSwitch("powermanage") == 1) {
                flag = true;
            }
            break;
        case "ledmanage":
            if (menuSwitch("ledmanage") == 1) {
                flag = true;
            }
            break;
        default:
            flag = false;
            break;
    }
    return flag;
}
function checkPrefixLenNum(val) {
    var flag = true;
    var sizeParts = val.split("");
    if (val == '') {
        flag = false;
    } else if (val < 0 || val > 128) {
        flag = false;
    } else {
        $(sizeParts).each(function (i) {
            if (!(sizeParts[i] <= '9' && sizeParts[i] >= '0')) {
                flag = false;
            }
        });
    }
    return flag;
}
function isValidIpv6Address(address) {
    var loweraddress = '';
    var addrParts = '';
    var startadd = [];
    var endadd = [];
    loweraddress = address.toLowerCase();
    addrParts = loweraddress.split('::');
    if (addrParts.length == 2) {
        if (addrParts[0] != '') {
            startadd = verifyIpv6str(addrParts[0]);
            if (startadd.length == 0) {
                return false;
            }
        }
        if (addrParts[1] != '') {
            endadd = verifyIpv6str(addrParts[1]);
            if (endadd.length == 0) {
                return false;
            }
        }
        var alllen = startadd.length + endadd.length;
        if (alllen > 7) {
            return false;
        }
    } else if (addrParts.length == 1) {
        startadd = verifyIpv6str(addrParts[0]);
        if (startadd.length != 8) {
            return false;
        }
    } else {
        return false;
    }
    return true;
}
function verifyIpv6str(str) {
    var Num;
    var i,
    j;
    var finalAddrArray = new Array();
    var falseAddrArray = new Array();
    var addrArray = str.split(':');
    Num = addrArray.length;
    if (Num > 8 || Num < 1) {
        return falseAddrArray;
    }
    for (i = 0; i < Num; i++) {
        if ((addrArray[i].length > 4)
             || (addrArray[i].length < 1)) {
            return falseAddrArray;
        }
        for (j = 0; j < addrArray[i].length; j++) {
            if ((addrArray[i].charAt(j) < '0')
                 || (addrArray[i].charAt(j) > 'f')
                 || ((addrArray[i].charAt(j) > '9') &&
                    (addrArray[i].charAt(j) < 'a'))) {
                return falseAddrArray;
            }
        }
        finalAddrArray[i] = '';
        for (j = 0; j < (4 - addrArray[i].length); j++) {
            finalAddrArray[i] += '0';
        }
        finalAddrArray[i] += addrArray[i];
    }
    return finalAddrArray;
}
function checkInvalidDestinationIpv6Addr(addr) {
    var ipv6address = addr.toLowerCase();
    if (('::' == addr) || isSameipv6Prefix('::1', addr, 128) || ('ffff:ffff:ffff:ffff:ffff:ffff:ffff:ffff' == ipv6address) ||
        ('ff01' == ipv6address.substring(0, 4)) || ('ff02' == ipv6address.substring(0, 4)) ||
        ('ff05' == ipv6address.substring(0, 4)) || ('ff08' == ipv6address.substring(0, 4)) ||
        ('ff0e' == ipv6address.substring(0, 4))) {
        return false;
    }
    return true;
}
function isSameipv6Prefix(ipv61, ipv62, Prefix1) {
    if (ipv61 == '' || ipv62 == '') {
        return false;
    }
    if (Prefix1 <= 0 || Prefix1 > 128) {
        return false;
    }
    var bret = true;
    var address_ipv6_1 = formatIpv6address(ipv61);
    var address_ipv6_2 = formatIpv6address(ipv62);
    var i = 0;
    var ipv6_array_1 = address_ipv6_1.split(":");
    var ipv6_array_2 = address_ipv6_2.split(":");
    var ipv6_value_1 = 0;
    var ipv6_value_2 = 0;
    for (i = 0; i < Prefix1 / 16; i++) {
        ipv6_value_1 = parseInt(ipv6_array_1[i], 16);
        ipv6_value_2 = parseInt(ipv6_array_2[i], 16);
        if (ipv6_value_1 != ipv6_value_2) {
            bret = false;
            break;
        }
    }
    if ((bret == true) && (Prefix1 % 16 != 0)) {
        var temp = '';
        for (i = 0; i < 16; i++) {
            if (i < Prefix1 % 16) {
                temp = temp + '1';
            } else {
                temp = temp + '0';
            }
        }
        var a = parseInt(ipv6_array_1[Math.floor(Prefix1 / 16)], 16);
        var b = parseInt(ipv6_array_2[Math.floor(Prefix1 / 16)], 16);
        var compareobj = parseInt(temp, 2);
        if (a & compareobj != b & compareobj) {
            bret = false;
        }
    }
    return bret;
}
function formatIpv6address(simpeIpv6) {
    simpeIpv6 = simpeIpv6.toUpperCase();
    const ipv6Empty = "0000:0000:0000:0000:0000:0000:0000:0000";
    const ipv6EmptyHead = "0000";
    if (simpeIpv6 == "::") {
        return ipv6Empty;
    }
    var arr = ipv6Empty.split(":");
    if (simpeIpv6.startsWith("::")) {
        var tmpArr = simpeIpv6.substring(2).split(":");
        for (var i = 0; i < tmpArr.length; i++) {
            arr[i + 8 - tmpArr.length] = (ipv6EmptyHead + tmpArr[i]).slice(-4);
        }
    } else if (simpeIpv6.endsWith("::")) {
        var tmpArr = simpeIpv6.substring(0, simpeIpv6.length - 2).split(":");
        for (var i = 0; i < tmpArr.length; i++) {
            arr[i] = (ipv6EmptyHead + tmpArr[i]).slice(-4);
        }
    } else if (simpeIpv6.indexOf("::") >= 0) {
        var tmpArr = simpeIpv6.split("::");
        var tmpArr0 = tmpArr[0].split(":");
        for (var i = 0; i < tmpArr0.length; i++) {
            arr[i] = (ipv6EmptyHead + tmpArr0[i]).slice(-4);
        }
        var tmpArr1 = tmpArr[1].split(":");
        for (var i = 0; i < tmpArr1.length; i++) {
            arr[i + 8 - tmpArr1.length] = (ipv6EmptyHead + tmpArr1[i]).slice(-4);
        }
    } else {
        var tmpArr = simpeIpv6.split(":");
        for (var i = 0; i < tmpArr.length; i++) {
            arr[i + 8 - tmpArr.length] = (ipv6EmptyHead + tmpArr[i]).slice(-4);
        }
    }
    return arr.join(":");
}

/* 商店菜单注入：菜单渲染是异步的（leftmenu.html 是 load 进来的），用重试兜底 */
$(document).ready(function () { setTimeout(function () { pkgInjectMenus(0); }, 500); });
