/* Train Blazer Force — signed-in candidate portal UI */
(function (global) {
  "use strict";

  const Data = global.TBFCandidatePortalData;
  const $ = (sel, root = document) => root.querySelector(sel);

  function escapeHtml(value) {
    return String(value)
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;");
  }

  function renderProgressRing(percent) {
    const r = 42;
    const c = 2 * Math.PI * r;
    const offset = c - (percent / 100) * c;
    return `
      <svg class="candidate-progress-ring" viewBox="0 0 96 96" role="img" aria-label="${percent}% program complete">
        <circle class="candidate-progress-ring-bg" cx="48" cy="48" r="${r}" />
        <circle class="candidate-progress-ring-fill" cx="48" cy="48" r="${r}"
          style="stroke-dasharray:${c};stroke-dashoffset:${offset}" />
        <text x="48" y="48" class="candidate-progress-ring-text" text-anchor="middle" dominant-baseline="central">${percent}%</text>
      </svg>`;
  }

  function renderMilestones(progress) {
    return Data.JOURNEY_MILESTONES.map((m, index) => {
      const state = Data.milestoneState(m.id, progress);
      const isLast = index === Data.JOURNEY_MILESTONES.length - 1;
      return `
        <li class="candidate-milestone candidate-milestone--${state}">
          <motion_strip class="ignore"/>
          <span class="candidate-milestone-node" aria-hidden="true">
            <i data-lucide="${escapeHtml(m.icon)}"></i>
          </span>
          <span class="candidate-milestone-label">${escapeHtml(m.label)}</span>
          ${isLast ? "" : '<span class="candidate-milestone-connector" aria-hidden="true"></span>'}
        </li>`;
    })
      .join("")
      .replace(/<motion_strip class="ignore"\/>/g, "");
  }

  function renderScheduleCards(schedule, program) {
    const slotsHtml =
      schedule.slots.length > 0
        ? schedule.slots
            .slice(0, 4)
            .map(
              (slot) =>
                `<li><i data-lucide="clock" aria-hidden="true"></i>${escapeHtml(slot)}</li>`
            )
            .join("") +
          (schedule.slots.length > 4
            ? `<li class="candidate-slot-more">+${schedule.slots.length - 4} more slots saved</li>`
            : "")
        : `<li class="candidate-slot-muted"><i data-lucide="info" aria-hidden="true"></i>Time slots appear after registration is confirmed at the center.</li>`;

    return `
      <article class="candidate-schedule-card">
        <div class="candidate-schedule-card-icon blue"><i data-lucide="calendar-days"></i></div>
        <h3>Program</h3>
        <p class="candidate-schedule-value">${escapeHtml(program.label)}</p>
        <p class="candidate-schedule-meta">${program.durationDays}-day Salesforce + AI journey</p>
      </article>
      <article class="candidate-schedule-card">
        <div class="candidate-schedule-card-icon purple"><i data-lucide="layers"></i></div>
        <h3>Batch & mode</h3>
        <p class="candidate-schedule-value">${escapeHtml(schedule.batchType)}</p>
        <p class="candidate-schedule-meta">${escapeHtml(schedule.trainingMode)} · ${escapeHtml(schedule.slotHint)}</p>
      </article>
      <article class="candidate-schedule-card candidate-schedule-card--wide">
        <div class="candidate-schedule-card-icon green"><i data-lucide="clock"></i></div>
        <h3>Your timings</h3>
        <p class="candidate-schedule-meta">Available window: ${escapeHtml(schedule.hoursWindow)}</p>
        <ul class="candidate-slot-list">${slotsHtml}</ul>
      </article>`;
  }

  function renderPhase(phase, progress, openByDefault) {
    const doneCount = phase.topics.filter((t) =>
      progress.completedSet.has(t.id)
    ).length;
    const topicsHtml = phase.topics
      .map((topic) => {
        const status = Data.topicStatus(topic.id, progress);
        const icon =
          status === "done" ? "check" : status === "current" ? "play" : "circle";
        return `
          <li class="candidate-topic candidate-topic--${status}">
            <span class="candidate-topic-marker" aria-hidden="true"><i data-lucide="${icon}"></i></span>
            <span class="candidate-topic-title">${escapeHtml(topic.title)}</span>
            <span class="candidate-topic-badge">${status === "done" ? "Done" : status === "current" ? "In progress" : "Up next"}</span>
          </li>`;
      })
      .join("");

    return `
      <div class="candidate-phase tbf-acc-item${openByDefault ? " is-open" : ""}" data-phase-id="${escapeHtml(phase.id)}">
        <button class="tbf-acc-trigger candidate-phase-trigger" type="button" aria-expanded="${openByDefault ? "true" : "false"}">
          <span class="candidate-phase-head">
            <span class="candidate-phase-icon"><i data-lucide="${escapeHtml(phase.icon)}"></i></span>
            <span>
              <span class="candidate-phase-title">${escapeHtml(phase.title)}</span>
              <span class="candidate-phase-sub">${escapeHtml(phase.weeks)} · ${doneCount}/${phase.topics.length} topics</span>
            </span>
          </span>
          <span class="candidate-phase-tag">${escapeHtml(phase.tag)}</span>
          <i data-lucide="chevron-down"></i>
        </button>
        <div class="tbf-acc-panel">
          <div class="tbf-acc-panel-inner">
            <p class="candidate-phase-summary">${escapeHtml(phase.summary)}</p>
            <ul class="candidate-topic-list">${topicsHtml}</ul>
          </div>
        </div>
      </div>`;
  }

  function bindPhaseAccordions(root) {
    root.querySelectorAll(".candidate-phase-trigger").forEach((btn) => {
      btn.addEventListener("click", () => {
        const item = btn.closest(".candidate-phase");
        const isOpen = item?.classList.contains("is-open");
        item?.classList.toggle("is-open", !isOpen);
        btn.setAttribute("aria-expanded", isOpen ? "false" : "true");
      });
    });
  }

  function render(session) {
    const root = $("#candidatePortalRoot");
    if (!root || !Data) return;

    const candidate = session?.candidate || {};
    const program = Data.programMeta(candidate);
    const progress = Data.readJourneyProgress(candidate);
    const schedule = Data.scheduleSummary(candidate);
    const greet = session.firstName || session.fullName || "Candidate";

    const activePhaseId =
      Data.CURRICULUM_PHASES.find((p) =>
        p.topics.some((t) => t.id === progress.currentTopicId)
      )?.id || Data.CURRICULUM_PHASES[0].id;

    const currentTopic = Data.flatTopics().find(
      (t) => t.id === progress.currentTopicId
    );

    $("#portalHeroTitle").textContent = `Welcome back, ${greet}`;
    $("#portalHeroLead").textContent =
      progress.percent > 0
        ? `You are ${progress.percent}% through your ${program.durationDays}-day program. Keep the momentum going.`
        : `Your ${program.durationDays}-day Salesforce + AI journey starts here. Track modules, timings, and milestones below.`;

    $("#portalProfileName").textContent = session.fullName || "—";
    $("#portalProfileEmail").textContent =
      session.email || session.username || "—";

    $("#portalProgressStats").innerHTML = `
      <div class="candidate-stat-card candidate-stat-card--ring">
        ${renderProgressRing(progress.percent)}
        <div>
          <h3>Overall progress</h3>
          <p>${progress.completedCount} of ${progress.totalTopics} topics completed</p>
        </div>
      </div>
      <div class="candidate-stat-card">
        <div class="candidate-stat-icon purple"><i data-lucide="map"></i></div>
        <h3>Current focus</h3>
        <p>${currentTopic ? escapeHtml(currentTopic.title) : "Kick-off & onboarding"}</p>
      </div>
      <div class="candidate-stat-card">
        <div class="candidate-stat-icon green"><i data-lucide="target"></i></div>
        <h3>Next milestone</h3>
        <p>${escapeHtml(
          Data.JOURNEY_MILESTONES.find((m) => Data.milestoneState(m.id, progress) === "current")?.label ||
            "Program completion"
        )}</p>
      </div>`;

    $("#portalJourneyTrack").innerHTML = `
      <div class="candidate-journey-head">
        <h2>Your learning journey</h2>
        <p>Topic-wise curriculum aligned with Train Blazer Force academy tracks.</p>
      </div>
      <div class="candidate-journey-bar" role="progressbar" aria-valuenow="${progress.percent}" aria-valuemin="0" aria-valuemax="100">
        <span class="candidate-journey-bar-fill" style="width:${progress.percent}%"></span>
      </div>
      <ol class="candidate-milestone-row">${renderMilestones(progress)}</ol>`;

    $("#portalScheduleGrid").innerHTML = renderScheduleCards(schedule, program);

    $("#portalCurriculum").innerHTML = Data.CURRICULUM_PHASES.map((phase) =>
      renderPhase(phase, progress, phase.id === activePhaseId)
    ).join("");

    bindPhaseAccordions(root);

    document.title = `${greet} · Candidate Portal | Train Blazer Force`;
  }

  function showShell() {
    document.body.classList.add("login-portal-page--authenticated");
    $("#loginAuthShell")?.setAttribute("hidden", "hidden");
    const root = $("#candidatePortalRoot");
    root?.removeAttribute("hidden");
  }

  function hideShell() {
    document.body.classList.remove("login-portal-page--authenticated");
    $("#candidatePortalRoot")?.setAttribute("hidden", "hidden");
    $("#loginAuthShell")?.removeAttribute("hidden");
    document.title = "Candidate Login | Train Blazer Force";
  }

  global.TBFCandidatePortalUI = {
    render,
    showShell,
    hideShell,
  };
})(typeof window !== "undefined" ? window : globalThis);