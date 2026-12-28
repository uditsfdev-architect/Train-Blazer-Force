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

  function announcementTypeClass(type) {
    const t = String(type || "info").toLowerCase();
    if (t === "alert" || t === "warning") return "alert";
    if (t === "success") return "success";
    return "info";
  }

  function assignmentStatusLabel(status) {
    const s = String(status || "pending").toLowerCase();
    if (s === "submitted" || s === "done" || s === "completed") return "Submitted";
    if (s === "overdue") return "Overdue";
    if (s === "in_progress") return "In progress";
    return "Pending";
  }

  function renderAnnouncements(announcements) {
    if (!announcements.length) return "";
    const cards = announcements
      .map(
        (a) => `
        <article class="candidate-announcement candidate-announcement--${announcementTypeClass(a.type)}">
          <div class="candidate-announcement-icon" aria-hidden="true"><i data-lucide="megaphone"></i></div>
          <div>
            <h3>${escapeHtml(a.title)}</h3>
            <p>${escapeHtml(a.body)}</p>
            ${a.publishedAt ? `<time class="candidate-announcement-time" datetime="${escapeHtml(a.publishedAt)}">${escapeHtml(Data.formatPortalDate(a.publishedAt))}</time>` : ""}
          </div>
        </article>`
      )
      .join("");
    return `<h2 class="candidate-section-title">Announcements</h2><div class="candidate-announcement-list">${cards}</div>`;
  }

  function renderBatchCalendar(cal) {
    const sessions =
      cal.upcomingSessions.length > 0
        ? `<ul class="candidate-session-list">
            ${cal.upcomingSessions
              .map(
                (s) => `
              <li>
                <span class="candidate-session-time">${escapeHtml(Data.formatPortalDate(s.startsAt))}</span>
                <span class="candidate-session-label">${escapeHtml(s.label)}</span>
                ${s.mode ? `<span class="candidate-session-mode">${escapeHtml(s.mode)}</span>` : ""}
              </li>`
              )
              .join("")}
          </ul>`
        : `<p class="candidate-empty-note">Upcoming sessions will be listed when your mentor publishes the batch calendar in Salesforce.</p>`;

    return `
      <motion/>
      <div class="candidate-batch-hero">
        <div>
          <span class="candidate-batch-code">${escapeHtml(cal.batchCode)}</span>
          <p class="candidate-batch-mentor"><i data-lucide="user" aria-hidden="true"></i> ${escapeHtml(cal.mentorName)}</p>
        </div>
        <div class="candidate-next-session">
          <span class="candidate-next-session-label">Next session</span>
          <strong>${escapeHtml(Data.formatPortalDate(cal.nextSessionAt))}</strong>
          <span class="candidate-next-session-tz">${escapeHtml(cal.timezone)}</span>
        </div>
      </div>
      ${sessions}`.replace("<motion/>", "");
  }

  function renderAssignments(assignments) {
    if (!assignments.length) {
      return `<p class="candidate-empty-note">No assignments yet. New tasks will appear when mentors assign them.</p>`;
    }
    return `<ul class="candidate-assignment-list">
      ${assignments
        .map((a) => {
          const status = String(a.status || "pending").toLowerCase();
          return `
        <li class="candidate-assignment candidate-assignment--${escapeHtml(status)}">
          <div class="candidate-assignment-main">
            <h3>${escapeHtml(a.title)}</h3>
            <p>Due: ${a.dueDate ? escapeHtml(a.dueDate) : "Not set"}${a.topicId ? ` · Topic: ${escapeHtml(a.topicId)}` : ""}</p>
          </div>
          <span class="candidate-assignment-status">${escapeHtml(assignmentStatusLabel(a.status))}</span>
        </li>`;
        })
        .join("")}
    </ul>`;
  }

  function renderAttendanceCard(att) {
    return `
      <h2 class="candidate-section-title">Attendance</h2>
      <div class="candidate-attendance-ring-wrap">
        <span class="candidate-attendance-percent">${att.percent}%</span>
        <span class="candidate-attendance-label">present</span>
      </div>
      <p class="candidate-attendance-meta">${att.sessionsAttended} of ${att.sessionsHeld} sessions attended</p>
      ${att.lastMarkedAt ? `<p class="candidate-attendance-updated">Updated ${escapeHtml(Data.formatPortalDate(att.lastMarkedAt))}</p>` : ""}`;
  }

  function renderCertificateCard(cert) {
    const action = cert.eligible && cert.downloadUrl
      ? `<a class="btn-tbf btn-primary btn-glow candidate-cert-btn" href="${escapeHtml(cert.downloadUrl)}" target="_blank" rel="noopener noreferrer">Download certificate</a>`
      : `<p class="candidate-cert-locked"><i data-lucide="lock" aria-hidden="true"></i> Complete your journey to unlock</p>`;
    return `
      <h2 class="candidate-section-title">Certificate</h2>
      <p class="candidate-cert-label">${escapeHtml(cert.label)}</p>
      ${cert.issuedAt ? `<p class="candidate-cert-issued">Issued ${escapeHtml(Data.formatPortalDate(cert.issuedAt))}</p>` : ""}
      ${action}`;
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
    const announcements = Data.announcementsList(candidate);
    const batchCal = Data.batchCalendar(candidate);
    const assignments = Data.assignmentsList(candidate);
    const attendance = Data.attendanceSummary(candidate);
    const certificate = Data.certificateInfo(candidate, progress);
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

    const announcementsEl = $("#portalAnnouncements");
    if (announcementsEl) {
      if (announcements.length) {
        announcementsEl.innerHTML = renderAnnouncements(announcements);
        announcementsEl.hidden = false;
      } else {
        announcementsEl.innerHTML = "";
        announcementsEl.hidden = true;
      }
    }

    $("#portalBatchCalendar").innerHTML = renderBatchCalendar(batchCal);
    $("#portalAssignments").innerHTML = renderAssignments(assignments);
    $("#portalAttendanceCard").innerHTML = renderAttendanceCard(attendance);
    $("#portalCertificateCard").innerHTML = renderCertificateCard(certificate);
    $("#portalCertificateCard")?.classList.toggle(
      "candidate-sidebar-card--unlocked",
      Boolean(certificate.eligible)
    );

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