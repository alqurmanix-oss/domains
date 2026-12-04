(function () {
  "use strict";
  const API_URL = "https://ptpdbzinekyhcandcoqq.supabase.co/functions/v1/aqx-user-domains";
  const API_KEY = "sb_publishable_lLQsQCp6vyNOhv-f63Tttw_9MKu1Jxq";
  const IDENTITY_URL = "https://fkiokwwztbyztleeuwks.supabase.co";
  const IDENTITY_BRIDGE_URL = "https://id.alqurmanix.com/session-bridge.html";
  const IDENTITY_REF = "fkiokwwztbyztleeuwks";
  const KEY = "aqx_user_domains_order_v2";

  function read() {
    try { return JSON.parse(sessionStorage.getItem(KEY) || "{}"); }
    catch { return {}; }
  }
  function write(patch) {
    const next = { ...read(), ...patch, updatedAt: new Date().toISOString() };
    sessionStorage.setItem(KEY, JSON.stringify(next));
    return next;
  }
  function clear() { sessionStorage.removeItem(KEY); }
  function money(value) { return "$" + Number(value || 0).toFixed(2); }
  function el(id) { return document.getElementById(id); }
  function setText(id, value) { const node = el(id); if (node) node.textContent = value == null ? "" : String(value); }
  function showMessage(id, message, kind = "info") {
    const node = el(id);
    if (!node) return;
    node.hidden = !message;
    node.textContent = message || "";
    node.className = "notice" + (kind === "info" ? " info" : kind === "success" ? " ok" : "");
  }
  function allStores() { return [window.sessionStorage, window.localStorage]; }
  function stored(key) {
    for (const store of allStores()) {
      try { const value = store.getItem(key); if (value) return value; } catch {}
    }
    return "";
  }
  function parseObject(value) {
    try { const parsed = JSON.parse(value); return parsed && typeof parsed === "object" ? parsed : null; }
    catch { return null; }
  }
  function urlValue(names) {
    try {
      const search = new URLSearchParams(location.search);
      const hash = new URLSearchParams((location.hash || "").replace(/^#/, ""));
      for (const name of names) {
        const value = search.get(name) || hash.get(name);
        if (value) return value;
      }
    } catch {}
    return "";
  }
  function accessToken() {
    const direct = stored("aqx_access_token") || urlValue(["access_token", "aqx_access_token"]);
    if (direct && direct.split(".").length === 3) return direct;
    for (const store of allStores()) {
      try {
        for (let i = 0; i < store.length; i++) {
          const key = store.key(i) || "";
          if (!key.includes("auth-token") && key !== "aqx_auth_session") continue;
          const raw = store.getItem(key) || "";
          const parsed = parseObject(raw);
          const token = parsed?.access_token || parsed?.currentSession?.access_token || "";
          if (typeof token === "string" && token.split(".").length === 3) return token;
        }
      } catch {}
    }
    return "";
  }
  function aqxSession() {
    return stored("aqx_session_token") || stored("aqx_session") ||
      urlValue(["aqx_session_token", "x-aqx-session"]);
  }
  function serviceSession() {
    const keys = [
      "aqx_user_domains_service_session",
      "aqx_domains_service_session",
      "aqx_service_session",
      "aqx_service_session_token",
      "aqx_user_domains_session",
      "aqx_domains_session",
      "aqx_service_session_user_domains",
      "aqx_user_domains_service_token",
      "aqx_domains_service_token",
      "aqx_service_token"
    ];
    for (const key of keys) {
      const value = stored(key);
      const parsed = parseObject(value);
      const token = parsed?.token || parsed?.service_session || parsed?.serviceSession || parsed?.service_token;
      if (typeof token === "string" && token.length >= 40 && token.length <= 200) return token;
      if (value && value.length >= 40 && value.length <= 200 && !value.trim().startsWith("{")) return value;
    }
    const fromUrl = urlValue(["aqx_service_session", "service_session", "x-aqx-service-session"]);
    return fromUrl.length >= 40 && fromUrl.length <= 200 ? fromUrl : "";
  }
  let centralCredentials = null;
  function acquireCentralSession() {
    if (centralCredentials?.accessToken && centralCredentials?.aqxSession) {
      return Promise.resolve(centralCredentials);
    }
    // Open the identity origin as a top-level window so browser storage
    // partitioning cannot hide the already-authenticated AQX session.
    const popup = window.open(IDENTITY_BRIDGE_URL, "aqxCentralSession", "popup=yes,width=420,height=260");
    if (!popup) {
      const error = new Error("AQX_SESSION_HANDOFF_BLOCKED");
      error.code = "AQX_SESSION_HANDOFF_BLOCKED";
      return Promise.reject(error);
    }
    return new Promise((resolve, reject) => {
      let settled = false;
      const finish = (error, value) => {
        if (settled) return;
        settled = true;
        clearTimeout(timer);
        window.removeEventListener("message", onMessage);
        if (error) reject(error);
        else {
          centralCredentials = value;
          resolve(value);
        }
      };
      const onMessage = event => {
        if (event.origin !== "https://id.alqurmanix.com" || event.source !== popup) return;
        if (event.data?.type !== "AQX_DOMAIN_SESSION_RESPONSE") return;
        const access = event.data.accessToken;
        const session = event.data.aqxSession;
        if (typeof access !== "string" || access.split(".").length !== 3 ||
            typeof session !== "string" || session.length < 30 || session.length > 200) {
          finish(Object.assign(new Error(event.data?.error || "AQX_SESSION_REQUIRED"), {
            code: event.data?.error || "AQX_SESSION_REQUIRED"
          }));
          return;
        }
        finish(null, { accessToken: access, aqxSession: session });
      };
      const timer = setTimeout(() => {
        try { if (!popup.closed) popup.close(); } catch {}
        finish(Object.assign(new Error("AQX_SESSION_HANDOFF_TIMEOUT"), {
          code: "AQX_SESSION_HANDOFF_TIMEOUT"
        }));
      }, 10000);
      window.addEventListener("message", onMessage);
    });
  }
  function authHeaders() {
    const token = centralCredentials?.accessToken || accessToken();
    const session = centralCredentials?.aqxSession || aqxSession();
    const service = serviceSession();
    // The central AQX session is authoritative. A service-session header is
    // forwarded when present, but its absence must not force a fresh login.
    if (!token || !session) {
      const error = new Error("AQX_SESSION_REQUIRED");
      error.code = "AQX_SESSION_REQUIRED";
      throw error;
    }
    const headers = {
      Authorization: "Bearer " + token,
      "x-aqx-session": session
    };
    if (service) headers["x-aqx-service-session"] = service;
    return headers;
  }
  async function request(action, payload = {}, authenticated = false) {
    const headers = { "Content-Type": "application/json", apikey: API_KEY };
    if (authenticated) Object.assign(headers, authHeaders());
    const response = await fetch(API_URL, {
      method: "POST",
      headers,
      body: JSON.stringify({ action, ...payload }),
      cache: "no-store",
      credentials: "omit"
    });
    const data = await response.json().catch(() => ({}));
    if (!response.ok || data.success !== true) {
      const error = new Error(data.error || "REQUEST_FAILED");
      error.code = data.error || "REQUEST_FAILED";
      error.status = response.status;
      throw error;
    }
    return data;
  }
  async function adminRequest(action, payload = {}, tokenOverride = "") {
    const token = tokenOverride || accessToken();
    if (!token) {
      const error = new Error("ADMIN_LOGIN_REQUIRED");
      error.code = "ADMIN_LOGIN_REQUIRED";
      throw error;
    }
    const response = await fetch(API_URL, {
      method: "POST",
      headers: { "Content-Type": "application/json", apikey: API_KEY, Authorization: "Bearer " + token },
      body: JSON.stringify({ action, ...payload }),
      cache: "no-store",
      credentials: "omit"
    });
    const data = await response.json().catch(() => ({}));
    if (!response.ok || data.success !== true) {
      const error = new Error(data.error || "ADMIN_REQUEST_FAILED");
      error.code = data.error || "ADMIN_REQUEST_FAILED";
      error.status = response.status;
      throw error;
    }
    return data;
  }
  function loginUrl(target) {
    const returnTo = target || location.href;
    return "https://id.alqurmanix.com/login.html?return_to=" + encodeURIComponent(returnTo);
  }
  function errorText(code) {
    const messages = {
      INVALID_LABEL: "الاسم غير صالح. استخدم حروفًا إنجليزية صغيرة وأرقامًا وشرطة فقط.",
      RESERVED_LABEL: "هذا الاسم محجوز ولا يمكن طلبه.",
      ALREADY_TAKEN: "هذا النطاق مستخدم أو محجوز بالفعل.",
      DOMAIN_ALREADY_RESERVED: "سبق حجز هذا الاسم. جرّب اسمًا آخر.",
      DOMAIN_NOT_AVAILABLE: "هذا النطاق غير متاح للبيع حاليًا.",
      DOMAIN_INACTIVE: "هذا النطاق غير معروض للبيع حاليًا.",
      DOMAIN_NOT_PUBLISHED: "هذا الاسم غير منشور للبيع بعد.",
      PREMIUM_PRICE_NOT_CONFIGURED: "لم يتم تحديد سعر هذا النطاق المميز بعد.",
      INVALID_TERM: "مدة التسجيل غير متاحة.",
      PRICING_NOT_CONFIGURED: "التسعير غير متاح حاليًا لهذا الاختيار.",
      AQX_SESSION_REQUIRED: "جلسة AQX غير مكتملة. أعد تسجيل الدخول والفحص الأمني.",
      AQX_SERVICE_SESSION_INVALID: "تسليم جلسة الخدمة غير صالح. أعد الدخول من بوابة AQX.",
      AQX_SESSION_INVALID_OR_EXPIRED: "انتهت صلاحية تسجيل الدخول. أعد تسجيل الدخول.",
      AQX_ACCOUNT_NOT_ACTIVE: "حساب AQX غير نشط حاليًا.",
      PAYMENT_WALLET_NOT_CONFIGURED: "لم يتم إعداد محفظة التحصيل بعد. يرجى المحاولة لاحقًا.",
      DOMAIN_ORDER_NOT_PAYABLE: "انتهت مهلة الطلب أو لم يعد قابلًا للدفع.",
      PAYMENT_REFERENCE_MISMATCH: "رقم المعاملة لا يطابق المرجع المرسل من العميل.",
      DOMAIN_ORDER_ALREADY_PAID: "تم تأكيد دفع هذا الطلب بالفعل.",
      ADMIN_NOT_AUTHORIZED: "هذا الحساب غير مصرح له بإدارة نطاقات AQX.",
      PREMIUM_SLOT_LOCKED: "لا يمكن تعديل هذا النطاق بعد حجزه أو بيعه.",
      PREMIUM_SLOT_REQUIRES_LABEL_AND_PRICE: "أدخل اسم النطاق وسعره قبل تفعيله.",
      INVALID_AQX_WALLET_CODE: "رقم محفظة AQX غير صحيح.",
      INVALID_PAYMENT_REFERENCE: "أدخل رقم معاملة صحيحًا."
    };
    return messages[code] || "تعذر إتمام العملية. راجع البيانات وحاول مرة أخرى.";
  }

  window.AQXDomainFlow = {
    API_URL, IDENTITY_URL, IDENTITY_REF,
    read, write, clear, money, el, setText, showMessage,
    accessToken, aqxSession, serviceSession, acquireCentralSession, authHeaders,
    request, adminRequest, loginUrl, errorText
  };
})();