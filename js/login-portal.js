/* Train Blazer Force — Candidate login portal (Salesforce REST) */
(function () {
  "use strict";

  const SALESFORCE_SITE_BASE =
    "https://d2v000001uzk4eao-dev-ed.my.salesforce-sites.com";

  const LOGIN_PORTAL_CONFIG = {
    portalRestUrl: `${SALESFORCE_SITE_BASE}/services/apexrest/portal`,
    postLoginRedirect: "../index.html",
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

  function isPortalSuccess(result) {
    if (result?.success === false) return false;
    if (result?.success === true) return true;
    if (result?.isSuccess === false) return false;
    if (result?.isSuccess === true) return true;
    if (result?.status === "error" || result?.status === "failed") return false;
    return true;
  }

  /**
   * Salesforce portal REST: /services/apexrest/portal?reqtype=verifyLogin|forgetpassword
   */
  async function callPortalApi(reqtype, payload) {
    const url =
      LOGIN_PORTAL_CONFIG.portalRestUrl +
      "?reqtype=" +
      encodeURIComponent(reqtype);

    const response = await fetch(url, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload),
      keepalive: true,
    });

    const result = await parseSalesforceJson(response);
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

  function validateEmailLike(value) {
    const v = value.trim();
    if (!v) return false;
    if (v.includes("@")) {
      return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(v);
    }
    return v.length >= 3;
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

  async function apiLogin(username, password) {
    return callPortalApi(PORTAL_REQ.verifyLogin, {
      username,
      password,
    });
  }

  async function apiForgotPassword(identifier) {
    const trimmed = identifier.trim();
    const payload = { email: trimmed };
    if (!trimmed.includes("@")) {
      payload.username = trimmed;
    }
    return callPortalApi(PORTAL_REQ.forgetPassword, payload);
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
      if (!validateEmailLike(username)) {
        setFieldError(usernameInput, usernameError, "Enter a valid username or email.");
        valid = false;
      } else {
        setFieldError(usernameInput, usernameError, "");
      }

      if (password.length < 6) {
        setFieldError(passwordInput, passwordError, "Password must be at least 6 characters.");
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

        saveSession(
          {
            username,
            token: result.token || result.sessionToken || null,
            candidateId: result.candidateId || result.contactId || null,
            profile: result.profile || result.data || null,
          },
          remember
        );

        const successMessage = result.message || "Signed in successfully. Redirecting…";
        showToast(successMessage, "success");

        window.setTimeout(() => {
          window.location.href =
            result.redirectUrl ||
            result.redirect ||
            LOGIN_PORTAL_CONFIG.postLoginRedirect;
        }, 600);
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
    const input = $("#forgotIdentifier");
    const errorEl = $("#forgotIdentifierError");
    const submitBtn = $("#forgotSubmitBtn");
    const successMsg = $("#forgotSuccessMessage");

    form?.addEventListener("submit", async (e) => {
      e.preventDefault();
      const identifier = input?.value.trim() || "";

      if (!validateEmailLike(identifier)) {
        setFieldError(input, errorEl, "Enter the username or email used during registration.");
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
  });
})();
