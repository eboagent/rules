/**
 * 美颜相机 / 美图系 App 广告「无填充化」响应脚本
 * 适用：Surge (iOS / Mac) http-response 脚本
 *
 * 思路：不删改 App 业务接口，只把广告 SDK 的「有填充」响应改写为
 *       SDK 语义里的「无广告 / 无填充」，让 App 立即走无广告分支，
 *       避免域名 REJECT 造成的开屏空白等待。
 *
 * 参数：LOG_ONLY = true 时只打印不改包，用于抓包阶段确认字段。
 */
(function () {
  "use strict";

  var LOG_ONLY = false;

  var url = $request.url || "";
  var method = ($request.method || "GET").toUpperCase();
  var host = (url.match(/^https?:\/\/([^\/]+)/) || [, ""])[1];
  var body;

  function done() {
    $done({});
  }

  function log(msg) {
    console.log("[meiyan-ad] " + msg);
    if (LOG_ONLY) $notification.post("美颜相机去广告", method, msg);
  }

  try {
    body = JSON.parse($response.body);
  } catch (e) {
    // 非 JSON（例如上层 REJECT-TINYGIF 返回的占位 GIF），原样放过
    log("非 JSON 响应，跳过：" + host);
    return done();
  }

  if (!body || typeof body !== "object") {
    return done();
  }

  /* ---------- 穿山甲 / 巨量引擎 ---------- */
  if (
    (url.indexOf("api-access.pangolin-sdk-toutiao.com/api/ad/union/sdk") > -1 ||
      url.indexOf("is.snssdk.com/api/ad/union/sdk") > -1) &&
    method === "POST"
  ) {
    if (LOG_ONLY) {
      log("穿山甲 keys=" + Object.keys(body).join(","));
      return done();
    }
    // 20001 = 无广告填充；reason 112 表示服务端主动不返回广告
    body = {
      request_id: "00000000-0000-0000-0000-000000000000",
      status_code: 20001,
      reason: 112,
      desc: "no ad"
    };
    log("穿山甲 → 无填充");
    return $done({ body: JSON.stringify(body) });
  }

  /* ---------- 腾讯优量汇 ---------- */
  if (url.indexOf("mi.gdt.qq.com") > -1) {
    if (LOG_ONLY) {
      log("优量汇 ret=" + body.ret);
      return done();
    }
    if (body.ret === 0) {
      body.ret = 102006; // 102006 = 无广告返回
      log("优量汇 → 无填充");
      return $done({ body: JSON.stringify(body) });
    }
    return done();
  }

  /* ---------- 快手联盟 ---------- */
  if (url.indexOf("open.e.kuaishou.com") > -1) {
    if (LOG_ONLY) {
      log("快手 result=" + body.result);
      return done();
    }
    if (body.result === 1) {
      body.result = 40003; // 40003 = 无广告
      log("快手 → 无填充");
      return $done({ body: JSON.stringify(body) });
    }
    return done();
  }

  /* ---------- 美图自家 ADX（字段需抓包确认，默认只探测不改包） ---------- */
  if (/meitu\.com$/.test(host)) {
    // 常见容器字段名，命中即清空；不确定的字段只记录，不猜着改
    var AD_KEYS = ["ad_list", "adList", "ads", "ad_info", "adInfo", "ad_data", "adData"];
    var changed = false;
    var probe = function (obj) {
      if (!obj || typeof obj !== "object") return;
      Object.keys(obj).forEach(function (k) {
        var v = obj[k];
        if (AD_KEYS.indexOf(k) > -1 && Array.isArray(v) && v.length > 0) {
          obj[k] = [];
          changed = true;
        } else if (/ad|splash|promot/i.test(k) && !LOG_ONLY) {
          log("疑似广告字段：" + k + " = " + JSON.stringify(v).slice(0, 80));
        } else if (v && typeof v === "object") {
          probe(v);
        }
      });
    };
    probe(body);

    if (LOG_ONLY || !changed) {
      log("美图接口探测：" + url.split("?")[0] + " keys=" + Object.keys(body).join(","));
      return done();
    }
    log("美图自家广告字段已清空");
    return $done({ body: JSON.stringify(body) });
  }

  return done();
})();
