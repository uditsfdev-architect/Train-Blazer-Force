/* Train Blazer Force — Candidate login portal (Salesforce REST) */
(function () {
  "use strict";

  /** Same org + site as registration APIs; site home: …/trainblazerforce */
  const SALESFORCE_SITE_ORIGIN =
    "https://d2v000001uzk4eao-dev-ed.my.salesforce-sites.com";

  const LOGIN_PORTAL_CONFIG = {
    portalRestUrl: `${SALESFORCE_SITE_ORIGIN}/services/apexrest/portal`,
    sessionKey: "tbf_candidate_session",
    supportEmail: "support@trainblazerforce.com",
  };

  const PORTAL_REQ = {
    verifyLogin: "verifyLogin",
    forgetPassword: "forgetpassword",
  };

  const $ = (sel, root = document) => root.querySelector(sel);

  function initLucide() {
    if (window.lucide && typeof window.lucide.createIcons === "function") {
      window.lucide.createIcons();
    }
  }

  async function parseSalesforceJson(response) {
    let result = {};
    try {
      result = await response.json();
    } catch (_) {
      return result;
    }
    if (typeof result === "string") {
      try {
        result = JSON.parse(result);
      } catch (_) {}
    }
    return result;
  }

  function portalErrorMessage(result, fallback) {
    return (
      result?.message ||
      result?.errorMessage ||
      result?.error ||
      fallback
    );
  }

  /** Matches PortalAuthAPI.APIResponse { success, message, action, candidate? } */
  function isPortalSuccess(result) {
    return result?.success === true;
  }

  /**
   * PortalAuthAPI @RestResource(urlMapping='/portal/*')
   * POST …/services/apexrest/portal?reqtype=verifyLogin|forgetpassword
   */
  async function callPortalApi(reqtype, payload) {
    const url =
      LOGIN_PORTAL_CONFIG.portalRestUrl +
      "?reqtype=" +
      encodeURIComponent(reqtype);
    const body = JSON.stringify(payload);

    console.log("[portal] POST URL:", url);
    console.log("[portal] POST body:", body);

    let response;
    try {
      response = await fetch(url, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body,
        keepalive: true,
      });
    } catch (networkErr) {
      console.error("[portal] fetch failed before Salesforce responded:", networkErr);
      throw networkErr;
    }

    const result = await parseSalesforceJson(response);
    console.log("[portal] response status:", response.status, response.statusText);
    console.log("[portal] response body:", result);
    const ok = response.ok && isPortalSuccess(result);

    if (!ok) {
      const err = new Error(portalErrorMessage(result, "Request failed."));
      err.status = response.status;
      err.body = result;
      throw err;
    }

    return result;
  }

  function showToast(message, type = "info") {
    const region = $("#loginToastRegion");
    if (!region) return;

    const toast = document.createElement("div");
    toast.className = `login-toast login-toast--${type}`;
    toast.setAttribute("role", "status");
    toast.textContent = message;
    region.appendChild(toast);

    requestAnimationFrame(() => toast.classList.add("is-visible"));

    window.setTimeout(() => {
      toast.classList.remove("is-visible");
      window.setTimeout(() => toast.remove(), 320);
    }, 4200);
  }

  function setFieldError(input, errorEl, message) {
    if (!input || !errorEl) return;
    if (message) {
      input.classList.add("is-invalid");
      input.setAttribute("aria-invalid", "true");
      errorEl.textContent = message;
    } else {
      input.classList.remove("is-invalid");
      input.removeAttribute("aria-invalid");
      errorEl.textContent = "";
    }
  }

  /** Login + forgot both match Candidate_Registration__c.Email__c in Apex */
  function validateRegisteredEmail(value) {
    const v = value.trim();
    return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(v);
  }

  function switchPanel(panelId) {
    const card = $("#loginPortalCard");
    const panels = card?.querySelectorAll(".login-panel");
    if (!panels) return;

    panels.forEach((panel) => {
      const isTarget = panel.id === panelId;
      panel.classList.toggle("is-active", isTarget);
      panel.hidden = !isTarget;
    });

    initLucide();
  }

  function setLoading(btn, loading) {
    if (!btn) return;
    btn.classList.toggle("is-loading", loading);
    btn.disabled = loading;
  }

  function saveSession(payload, remember) {
    const data = JSON.stringify({
      ...payload,
      at: Date.now(),
    });
    if (remember) {
      try {
        localStorage.setItem(LOGIN_PORTAL_CONFIG.sessionKey, data);
      } catch (_) {
        sessionStorage.setItem(LOGIN_PORTAL_CONFIG.sessionKey, data);
      }
    } else {
      sessionStorage.setItem(LOGIN_PORTAL_CONFIG.sessionKey, data);
      try {
        localStorage.removeItem(LOGIN_PORTAL_CONFIG.sessionKey);
      } catch (_) {}
    }
  }

  function loadSession() {
    let raw = null;
    try {
      raw =
        localStorage.getItem(LOGIN_PORTAL_CONFIG.sessionKey) ||
        sessionStorage.getItem(LOGIN_PORTAL_CONFIG.sessionKey);
    } catch (_) {}
    if (!raw) return null;
    try {
      return JSON.parse(raw);
    } catch (_) {
      return null;
    }
  }

  function clearSession() {
    try {
      localStorage.removeItem(LOGIN_PORTAL_CONFIG.sessionKey);
      sessionStorage.removeItem(LOGIN_PORTAL_CONFIG.sessionKey);
    } catch (_) {}
  }

  /** Reads display fields from APIResponse.candidate (camelCase JSON from Apex). */
  function candidateProfileFromApiResult(result, loginEmail) {
    const raw =
      result?.candidate && typeof result.candidate === "object"
        ? result.candidate
        : {};
    const candidate = { ...raw };
    const firstName = String(candidate.firstName ?? "").trim();
    const lastName = String(candidate.lastName ?? "").trim();
    const email =
      String(candidate.email ?? loginEmail ?? "").trim();
    const fullName =
      String(candidate.fullName ?? candidate.name ?? "").trim() ||
      [firstName, lastName].filter(Boolean).join(" ") ||
      email ||
      "Candidate";

    return {
      candidate,
      firstName,
      lastName,
      email,
      fullName,
    };
  }

  function normalizeStoredSession(session) {
    if (!session) return null;
    if (session.candidate && typeof session.candidate === "object") {
      const fromCandidate = candidateProfileFromApiResult(
        { candidate: session.candidate },
        session.username
      );
      return {
        ...session,
        ...fromCandidate,
      };
    }
    const email = (session.email || session.username || "").trim();
    return {
      ...session,
      email,
      fullName:
        session.fullName ||
        [session.firstName, session.lastName].filter(Boolean).join(" ") ||
        email ||
        "Candidate",
    };
  }

  function populateCandidateDashboard(session) {
    session = normalizeStoredSession(session);
    const welcome = $("#dashboardWelcomeName");
    const fullNameEl = $("#dashboardFullName");
    const emailEl = $("#dashboardEmail");
    const subtitle = $("#dashboardSubtitle");

    const greet = session.firstName || session.fullName || "Candidate";
    if (welcome) welcome.textContent = greet;
    if (fullNameEl) fullNameEl.textContent = session.fullName || "—";
    if (emailEl) emailEl.textContent = session.email || session.username || "—";
    if (subtitle && session.message) {
      subtitle.textContent = session.message;
    }

    const showcaseTitle = $("#loginShowcaseTitle");
    if (showcaseTitle && session.fullName) {
      showcaseTitle.innerHTML =
        "Hello, " +
        escapeHtml(greet) +
        '<br><span class="text-gradient">Your training hub</span>';
    }
  }

  function escapeHtml(value) {
    return String(value)
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;");
  }

  function showCandidatePortal(session) {
    populateCandidateDashboard(session);
    switchPanel("candidateDashboardPanel");
    document
      .querySelector(".login-portal-layout")
      ?.classList.add("login-portal-layout--auth");
    $("#loginInfoBanner")?.setAttribute("hidden", "hidden");
    initLucide();
  }

  function showSignInView() {
    document
      .querySelector(".login-portal-layout")
      ?.classList.remove("login-portal-layout--auth");
    $("#loginInfoBanner")?.removeAttribute("hidden");
    switchPanel("loginPanel");
    $("#candidateLoginForm")?.reset();
  }

  function initSessionGate() {
    const session = normalizeStoredSession(loadSession());
    if (session?.username || session?.email) {
      showCandidatePortal(session);
    }
  }

  function initSignOut() {
    $("#candidateSignOutBtn")?.addEventListener("click", () => {
      clearSession();
      showSignInView();
      showToast("You have been signed out.", "info");
    });
  }

  async function apiLogin(username, password) {
    return callPortalApi(PORTAL_REQ.verifyLogin, {
      username,
      password,
    });
  }

  async function apiForgotPassword(username) {
    return callPortalApi(PORTAL_REQ.forgetPassword, {
      username: username.trim(),
    });
  }

  function isAuthFailure(err) {
    const status = err?.status;
    if (status === 401 || status === 403) return true;
    const msg = String(portalErrorMessage(err?.body, err?.message || "")).toLowerCase();
    return (
      msg.includes("invalid") ||
      msg.includes("incorrect") ||
      msg.includes("not found") ||
      msg.includes("unauthorized")
    );
  }

  function initPasswordToggle() {
    const input = $("#loginPassword");
    const btn = $("#toggleLoginPassword");
    if (!input || !btn) return;

    btn.addEventListener("click", () => {
      const show = input.type === "password";
      input.type = show ? "text" : "password";
      btn.setAttribute("aria-pressed", show ? "true" : "false");
      btn.setAttribute("aria-label", show ? "Hide password" : "Show password");
      const icon = btn.querySelector("[data-lucide]");
      if (icon) {
        icon.setAttribute("data-lucide", show ? "eye-off" : "eye");
        initLucide();
      }
    });
  }

  function initPanelNavigation() {
    $("#showForgotPassword")?.addEventListener("click", () => switchPanel("forgotPanel"));
    $("#backToLogin")?.addEventListener("click", () => switchPanel("loginPanel"));
    $("#forgotSuccessBack")?.addEventListener("click", () => {
      switchPanel("loginPanel");
      $("#forgotPasswordForm")?.reset();
    });
  }

  function initLoginForm() {
    const form = $("#candidateLoginForm");
    const usernameInput = $("#loginUsername");
    const passwordInput = $("#loginPassword");
    const usernameError = $("#loginUsernameError");
    const passwordError = $("#loginPasswordError");
    const submitBtn = $("#loginSubmitBtn");
    const card = $("#loginPortalCard");

    form?.addEventListener("submit", async (e) => {
      e.preventDefault();

      const username = usernameInput?.value.trim() || "";
      const password = passwordInput?.value || "";
      const remember = $("#rememberMe")?.checked;

      let valid = true;
      if (!validateRegisteredEmail(username)) {
        setFieldError(usernameInput, usernameError, "Enter your registered email address.");
        valid = false;
      } else {
        setFieldError(usernameInput, usernameError, "");
      }

      if (!password.trim()) {
        setFieldError(passwordInput, passwordError, "Passkey is required.");
        valid = false;
      } else {
        setFieldError(passwordInput, passwordError, "");
      }

      if (!valid) {
        card?.classList.add("login-shake");
        window.setTimeout(() => card?.classList.remove("login-shake"), 480);
        return;
      }

      setLoading(submitBtn, true);

      try {
        const result = await apiLogin(username, password);
        const profile = candidateProfileFromApiResult(result, username);

        saveSession(
          {
            username,
            candidate: profile.candidate,
            firstName: profile.firstName,
            lastName: profile.lastName,
            email: profile.email,
            fullName: profile.fullName,
            message: result.message || "Login successful.",
            action: result.action || PORTAL_REQ.verifyLogin,
          },
          remember
        );

        showToast(result.message || "Login successful.", "success");
        showCandidatePortal({
          username,
          candidate: profile.candidate,
          firstName: profile.firstName,
          lastName: profile.lastName,
          email: profile.email,
          fullName: profile.fullName,
          message: result.message || "Login successful.",
        });
      } catch (err) {
        const apiMessage = portalErrorMessage(err.body, "");
        if (isAuthFailure(err)) {
          setFieldError(
            passwordInput,
            passwordError,
            apiMessage || "Invalid username or password."
          );
          card?.classList.add("login-shake");
          window.setTimeout(() => card?.classList.remove("login-shake"), 480);
        } else {
          showToast(
            apiMessage ||
              `Unable to sign in right now. Email ${LOGIN_PORTAL_CONFIG.supportEmail} or call +91 76784 40305.`,
            "error"
          );
        }
      } finally {
        setLoading(submitBtn, false);
      }
    });

    [usernameInput, passwordInput].forEach((el) => {
      el?.addEventListener("input", () => {
        if (el.classList.contains("is-invalid")) {
          setFieldError(el, el.id === "loginUsername" ? usernameError : passwordError, "");
        }
      });
    });
  }

  function initForgotForm() {
    const form = $("#forgotPasswordForm");
    const input = $("#forgotUsername");
    const errorEl = $("#forgotUsernameError");
    const submitBtn = $("#forgotSubmitBtn");
    const successMsg = $("#forgotSuccessMessage");

    form?.addEventListener("submit", async (e) => {
      e.preventDefault();
      const identifier = input?.value.trim() || "";

      if (!validateRegisteredEmail(identifier)) {
        setFieldError(input, errorEl, "Enter your registered email address.");
        return;
      }
      setFieldError(input, errorEl, "");
      setLoading(submitBtn, true);

      try {
        const result = await apiForgotPassword(identifier);
        if (successMsg) {
          successMsg.textContent =
            result.message ||
            "If an account exists for that email, you will receive password reset instructions shortly. Check your inbox and spam folder.";
        }
        switchPanel("forgotSuccessPanel");
      } catch (err) {
        const apiMessage = portalErrorMessage(err.body, "");
        if (apiMessage) {
          setFieldError(input, errorEl, apiMessage);
        } else {
          showToast("Could not send reset email. Please contact support.", "error");
        }
      } finally {
        setLoading(submitBtn, false);
      }
    });
  }

  function initInputFocusEffects() {
    document.querySelectorAll(".login-input-wrap input").forEach((input) => {
      input.addEventListener("focus", () => {
        input.closest(".login-input-wrap")?.classList.add("is-focused");
      });
      input.addEventListener("blur", () => {
        input.closest(".login-input-wrap")?.classList.remove("is-focused");
      });
    });
  }

  document.addEventListener("DOMContentLoaded", () => {
    initLucide();
    initPasswordToggle();
    initPanelNavigation();
    initLoginForm();
    initForgotForm();
    initInputFocusEffects();
    initSessionGate();
    initSignOut();
  });
})();
