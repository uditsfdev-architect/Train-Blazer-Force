/* Train Blazer Force — Candidate login portal (/api/portal proxy) */
(function () {
  "use strict";

  const SUPPORT_EMAIL = "support@trainblazerforce.com";
  const LEGACY_SESSION_KEY = "tbf_candidate_session";

  function portalLog(msg, detail) {
    if (window.TBF_CONFIG && window.TBF_CONFIG.portalDebug === false) return;
    if (detail !== undefined) console.log("[TBF Portal UI]", msg, detail);
    else console.log("[TBF Portal UI]", msg);
  }

  const Api = () => window.TBFPortalApi;
  const $ = (sel, root = document) => root.querySelector(sel);

  let activeSession = null;

  function initLucide() {
    if (window.lucide && typeof window.lucide.createIcons === "function") {
      window.lucide.createIcons();
    }
  }

  function purgeLegacyClientStorage() {
    try {
      localStorage.removeItem(LEGACY_SESSION_KEY);
      sessionStorage.removeItem(LEGACY_SESSION_KEY);
    } catch (_) {}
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

  function handleAuthError(err, passwordInput, passwordError, card) {
    const status = err?.status;
    if (status === 401) {
      showSignInView();
      showToast("Your session has expired. Please sign in again.", "info");
      return;
    }
    if (status === 403) {
      showBatchGate(err.message);
      return;
    }
    if (status === 429) {
      showToast(err.message || "Too many attempts. Try again in 15 minutes.", "error");
      return;
    }
    if (passwordInput && passwordError && status === 401) {
      setFieldError(passwordInput, passwordError, err.message);
      card?.classList.add("login-shake");
      window.setTimeout(() => card?.classList.remove("login-shake"), 480);
      return;
    }
    showToast(err.message || "Something went wrong. Please try again.", "error");
  }

  function showBatchGate(message) {
    window.TBFCandidatePortalUI?.showShell();
    window.TBFCandidatePortalUI?.renderBatchGate(
      message || "Your batch has not been assigned yet."
    );
    initLucide();
  }

  function showCandidatePortal(session) {
    activeSession = session;
    window.TBFCandidatePortalUI?.showShell();
    window.TBFCandidatePortalUI?.render(session, {
      onRefresh: refreshDashboard,
      onSubmitAssignment: submitAssignment,
      onCompleteTopic: completeTopic,
    });
    initLucide();
  }

  function showSignInView() {
    activeSession = null;
    window.TBFCandidatePortalUI?.hideShell();
    $("#loginInfoBanner")?.removeAttribute("hidden");
    switchPanel("loginPanel");
    $("#candidateLoginForm")?.reset();
  }

  async function refreshDashboard() {
    const data = await Api().getDashboard();
    const candidate = data?.id ? data : { ...activeSession?.candidate, ...data };
    const session = Api().sessionFromCandidate(candidate);
    showCandidatePortal(session);
    return session;
  }

  async function submitAssignment(assignmentId, payload) {
    await Api().submitAssignment(assignmentId, payload);
    const assignData = await Api().getAssignments();
    if (activeSession?.candidate) {
      activeSession.candidate.assignments = assignData.assignments || [];
    }
    showCandidatePortal(activeSession);
    showToast("Assignment submitted.", "success");
  }

  async function completeTopic(topicKey) {
    const data = await Api().completeTopic(topicKey);
    if (activeSession?.candidate && data?.journey) {
      activeSession.candidate.journey = data.journey;
    }
    showCandidatePortal(activeSession);
    showToast("Topic marked complete.", "success");
  }

  async function initSessionGate() {
    portalLog("Session gate: checking existing cookie session");
    try {
      const data = await Api().getDashboard();
      portalLog("Session gate: restored dashboard", {
        email: data?.email,
        id: data?.id,
      });
      showCandidatePortal(Api().sessionFromCandidate(data));
    } catch (err) {
      portalLog("Session gate: no session", {
        status: err?.status,
        message: err?.message,
      });
      if (err?.status === 401) return;
      if (err?.status === 403) {
        showBatchGate(err.message);
        return;
      }
      if (err?.status === 404 || err?.status === 503) {
        showToast(err.message || "Portal API is unavailable.", "warning");
      }
    }
  }

  function initSignOut() {
    $("#candidateSignOutBtn")?.addEventListener("click", async () => {
      try {
        await Api().logout();
      } catch (_) {}
      showSignInView();
      showToast("You have been signed out.", "info");
    });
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
      portalLog("Login submit", { username });
      try {
        const data = await Api().login(username, password);
        portalLog("Login success", {
          email: data?.candidate?.email,
          expiresAt: data?.expiresAt,
        });
        showToast("Login successful.", "success");
        showCandidatePortal(Api().sessionFromCandidate(data.candidate));
      } catch (err) {
        portalLog("Login failed", { status: err?.status, message: err?.message });
        if (err?.status === 401) {
          setFieldError(
            passwordInput,
            passwordError,
            err.message || "Invalid username or password."
          );
          card?.classList.add("login-shake");
          window.setTimeout(() => card?.classList.remove("login-shake"), 480);
        } else if (err?.status === 429) {
          showToast(err.message, "error");
        } else {
          showToast(
            err.message ||
              `Unable to sign in right now. Email ${SUPPORT_EMAIL} or call +91 76784 40305.`,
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
        const data = await Api().forgot(identifier);
        if (successMsg) {
          successMsg.textContent =
            data?.message ||
            "If the account exists, password assistance instructions will be sent to the registered email.";
        }
        switchPanel("forgotSuccessPanel");
      } catch (err) {
        showToast(err.message || "Could not send reset email.", "error");
      } finally {
        setLoading(submitBtn, false);
      }
    });
  }

  function setLiveApiBanner(visible, detail) {
    const el = $("#livePortalApiBanner");
    if (!el) return;
    el.hidden = !visible;
    if (visible && detail) portalLog("Live API unavailable", detail);
  }

  async function checkLiveApiHealth() {
    if (
      window.TBF_CONFIG?.portalTransport === "salesforce-sites-direct" ||
      window.TBF_CONFIG?.portalTransport === "salesforce-v1-direct"
    ) {
      const banner = $("#livePortalApiBanner");
      if (banner) banner.hidden = true;
      return;
    }
    if (window.TBF_CONFIG?.environment !== "live") return;
    const api = window.TBFPortalApi;
    if (!api?._apiPrefix) return;
    const healthUrl = `${api._apiPrefix().replace(/\/$/, "")}/health`;
    portalLog("Health check", { healthUrl });
    try {
      const response = await fetch(healthUrl, { method: "GET", mode: "cors" });
      let json = {};
      try {
        json = await response.json();
      } catch (_) {}
      if (response.ok && json.success === true) {
        setLiveApiBanner(false);
        return;
      }
      setLiveApiBanner(true, { status: response.status, body: json });
    } catch (err) {
      setLiveApiBanner(true, { error: String(err) });
    }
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
    portalLog("Live portal ready", {
      environment: window.TBF_CONFIG?.environment,
      transport: window.TBF_CONFIG?.portalTransport,
      salesforcePortalV1: window.TBF_CONFIG?.salesforcePortalV1Base,
      page: window.location.href,
    });
    purgeLegacyClientStorage();
    initLucide();
    initPasswordToggle();
    initPanelNavigation();
    initLoginForm();
    initForgotForm();
    initInputFocusEffects();
    checkLiveApiHealth().finally(() => initSessionGate());
    initSignOut();
  });
})();