/* Signed-in candidate portal UI — renders Salesforce data only */
(function (global) {
  "use strict";

  const Data = global.TBFCandidatePortalData;
  const $ = (sel, root = document) => root.querySelector(sel);
  const $$ = (sel, root = document) => root.querySelectorAll(sel);

  let handlers = {};

  function escapeHtml(value) {
    return String(value)
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;");
  }

  function announcementTypeClass(type) {
    const t = String(type || "info").toLowerCase();
    if (t === "urgent" || t === "warning") return "alert";
    if (t === "success") return "success";
    return "info";
  }

  function assignmentStatusLabel(status) {
    const labels = {
      pending: "Pending",
      submitted: "Submitted",
      under_review: "Under review",
      graded: "Graded",
      resubmit_requested: "Resubmit requested",
    };
    return labels[String(status || "").toLowerCase()] || status;
  }

  function renderProgressRing(percent) {
    const p = Number(percent) || 0;
    const r = 42;
    const c = 2 * Math.PI * r;
    const offset = c - (p / 100) * c;
    return `
      <svg class="candidate-progress-ring" viewBox="0 0 96 96" role="img" aria-label="${p}% program complete">
        <circle class="candidate-progress-ring-bg" cx="48" cy="48" r="${r}" />
        <circle class="candidate-progress-ring-fill" cx="48" cy="48" r="${r}"
          style="stroke-dasharray:${c};stroke-dashoffset:${offset}" />
        <text x="48" y="48" class="candidate-progress-ring-text" text-anchor="middle" dominant-baseline="central">${p}%</text>
      </svg>`;
  }

  function renderAnnouncements(announcements, tz) {
    if (!announcements.length) {
      return `<p class="candidate-empty-note">No announcements yet.</p>`;
    }
    return announcements
      .map(
        (a) => `
      <article class="candidate-announcement candidate-announcement--${announcementTypeClass(a.type)}">
        <div class="candidate-announcement-icon" aria-hidden="true"><i data-lucide="megaphone"></i></div>
        <div>
          <h3>${escapeHtml(a.title)}</h3>
          <p>${escapeHtml(a.body)}</p>
          ${a.publishedAt ? `<time class="candidate-announcement-time" datetime="${escapeHtml(a.publishedAt)}">${escapeHtml(Data.formatPortalDate(a.publishedAt, tz))}</time>` : ""}
        </div>
      </article>`
      )
      .join("");
  }

  function renderBatchCalendar(cal) {
    const batchLabel =
      cal.batchCode != null && cal.batchCode !== ""
        ? cal.batchCode
        : "Batch not assigned";
    const sessions =
      cal.upcomingSessions.length > 0
        ? `<ul class="candidate-session-list">
            ${cal.upcomingSessions
              .map(
                (s) => `
              <li>
                <span class="candidate-session-time">${escapeHtml(Data.formatPortalDate(s.startsAt, cal.timezone))}</span>
                <span class="candidate-session-label">${escapeHtml(s.title)}${s.topic ? ` · ${escapeHtml(s.topic)}` : ""}</span>
                <span class="candidate-session-mode">${escapeHtml(s.status)}</span>
                ${s.meetingLink ? `<a class="candidate-session-link" href="${escapeHtml(s.meetingLink)}" target="_blank" rel="noopener noreferrer">Join</a>` : ""}
              </li>`
              )
              .join("")}
          </ul>`
        : `<p class="candidate-empty-note">No upcoming sessions on your calendar yet.</p>`;

    return `
      <div class="candidate-batch-hero">
        <div>
          <span class="candidate-batch-code">${escapeHtml(batchLabel)}</span>
          <p class="candidate-batch-mentor"><i data-lucide="user" aria-hidden="true"></i> ${escapeHtml(cal.mentorName)}</p>
        </div>
        <div class="candidate-next-session">
          <span class="candidate-next-session-label">Next session</span>
          <strong>${escapeHtml(Data.formatPortalDate(cal.nextSessionAt, cal.timezone))}</strong>
          <span class="candidate-next-session-tz">${escapeHtml(cal.timezone)}</span>
        </div>
      </div>
      ${sessions}`;
  }

  function renderAssignmentItem(a) {
    const status = String(a.status || "pending").toLowerCase();
    const graded = status === "graded";
    const canSubmit = Data.assignmentAllowsSubmit(a.status);

    let body = `
      <div class="candidate-assignment-main">
        <h3>${escapeHtml(a.title)}</h3>
        ${a.description ? `<p class="candidate-assignment-desc">${escapeHtml(a.description)}</p>` : ""}
        <p class="candidate-assignment-meta">Due: ${a.dueDate ? escapeHtml(Data.formatPortalDate(a.dueDate, "Asia/Kolkata")) : "Not set"}${a.topicId ? ` · Topic: ${escapeHtml(a.topicId)}` : ""}</p>
      </div>
      <span class="candidate-assignment-status">${escapeHtml(assignmentStatusLabel(a.status))}</span>`;

    if (graded) {
      body += `
        <div class="candidate-assignment-grade" data-assignment-panel="${escapeHtml(a.id)}">
          <p><strong>Score:</strong> ${escapeHtml(String(a.score ?? "—"))} / ${escapeHtml(String(a.maxScore ?? "—"))}</p>
          ${a.feedback ? `<p><strong>Feedback:</strong> ${escapeHtml(a.feedback)}</p>` : ""}
        </div>`;
    } else if (canSubmit) {
      body += `
        <form class="candidate-assignment-form" data-assignment-id="${escapeHtml(a.id)}">
          <label class="login-field">
            <span class="login-field-label">Submission link</span>
            <input type="url" name="submissionLink" placeholder="https://..." autocomplete="off" value="${escapeHtml(a.submissionLink || "")}">
          </label>
          <label class="login-field">
            <span class="login-field-label">Written answer</span>
            <textarea name="submissionText" rows="3" placeholder="Optional notes"></textarea>
          </label>
          <label class="login-field">
            <span class="login-field-label">Files (max 3, 3 MB total)</span>
            <input type="file" name="files" multiple accept=".pdf,.doc,.docx,.png,.jpg,.jpeg,.zip">
          </label>
          <p class="candidate-assignment-form-error" role="alert" hidden></p>
          <button type="submit" class="btn-tbf btn-primary btn-glow">Submit assignment</button>
        </form>`;
    }

    return `<li class="candidate-assignment candidate-assignment--${escapeHtml(status)}">${body}</li>`;
  }

  function renderAssignments(assignments) {
    if (!assignments.length) {
      return `<p class="candidate-empty-note">No assignments yet.</p>`;
    }
    return `<ul class="candidate-assignment-list">${assignments.map(renderAssignmentItem).join("")}</ul>`;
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

  function renderJourneyTopics(journey, tz) {
    if (!journey.topics.length) {
      return `<p class="candidate-empty-note">Your topic list will appear when your course is configured in Salesforce.</p>`;
    }
    return `<ul class="candidate-topic-list">
      ${journey.topics
        .map((topic) => {
          const isCurrent = topic.id === journey.currentTopicId;
          const state = topic.completed ? "done" : isCurrent ? "current" : "upcoming";
          const icon = topic.completed ? "check" : isCurrent ? "play" : "circle";
          const completeBtn =
            !topic.completed
              ? `<button type="button" class="btn-tbf btn-ghost candidate-topic-complete" data-topic-key="${escapeHtml(topic.id)}">Mark complete</button>`
              : "";
          return `
        <li class="candidate-topic candidate-topic--${state}">
          <span class="candidate-topic-marker" aria-hidden="true"><i data-lucide="${icon}"></i></span>
          <span class="candidate-topic-title">${escapeHtml(topic.title)}</span>
          <span class="candidate-topic-badge">${topic.completed ? "Done" : isCurrent ? "In progress" : "Up next"}</span>
          ${completeBtn}
        </li>`;
        })
        .join("")}
    </ul>`;
  }

  function renderAttendanceCard(att, tz) {
    const records =
      att.records.length > 0
        ? `<ul class="candidate-attendance-records">
          ${att.records
            .map(
              (r) => `
            <li class="candidate-attendance-rec candidate-attendance-rec--${escapeHtml(r.status.toLowerCase())}">
              <span>${escapeHtml(r.session)}</span>
              <span>${escapeHtml(Data.formatPortalDate(r.sessionDate, tz))}</span>
              <span>${escapeHtml(r.status)}</span>
            </li>`
            )
            .join("")}
        </ul>`
        : "";
    return `
      <h2 class="candidate-section-title">Attendance</h2>
      <div class="candidate-attendance-ring-wrap">
        <span class="candidate-attendance-percent">${escapeHtml(String(att.percent))}%</span>
        <span class="candidate-attendance-label">present</span>
      </div>
      <p class="candidate-attendance-meta">${escapeHtml(String(att.sessionsAttended))} of ${escapeHtml(String(att.sessionsHeld))} sessions attended</p>
      ${att.lastMarkedAt ? `<p class="candidate-attendance-updated">Updated ${escapeHtml(Data.formatPortalDate(att.lastMarkedAt, tz))}</p>` : ""}
      ${records}`;
  }

  function renderCertificateCard(cert) {
    let action;
    if (cert.downloadUrl) {
      action = `<a class="btn-tbf btn-primary btn-glow candidate-cert-btn" href="${escapeHtml(cert.downloadUrl)}" target="_blank" rel="noopener noreferrer">Download certificate</a>`;
    } else if (cert.eligible) {
      action = `<p class="candidate-cert-pending"><i data-lucide="award" aria-hidden="true"></i> Certificate earned — download link coming soon.</p>`;
    } else {
      action = `<p class="candidate-cert-locked"><i data-lucide="lock" aria-hidden="true"></i> ${escapeHtml(cert.label || "Certificate not yet available")}</p>`;
    }
    return `
      <h2 class="candidate-section-title">Certificate</h2>
      <p class="candidate-cert-label">${escapeHtml(cert.label || "—")}</p>
      ${cert.issuedAt ? `<p class="candidate-cert-issued">Issued ${escapeHtml(cert.issuedAt)}</p>` : ""}
      ${cert.verificationCode ? `<p class="candidate-cert-code">Verification: ${escapeHtml(cert.verificationCode)}</p>` : ""}
      ${action}`;
  }

  function renderScheduleCards(schedule) {
    const slots = schedule.preferredTimeSlots
      ? schedule.preferredTimeSlots
          .split(/[;|]/)
          .map((s) => s.trim())
          .filter(Boolean)
      : [];
    const slotsHtml =
      slots.length > 0
        ? slots.map((slot) => `<li><i data-lucide="clock"></i>${escapeHtml(slot)}</li>`).join("")
        : `<li class="candidate-slot-muted"><i data-lucide="info"></i>No preferred slots on file</li>`;

    return `
      <article class="candidate-schedule-card">
        <div class="candidate-schedule-card-icon blue"><i data-lucide="calendar-days"></i></div>
        <h3>Program</h3>
        <p class="candidate-schedule-value">${escapeHtml(schedule.enrolledPrograms)}</p>
      </article>
      <article class="candidate-schedule-card">
        <div class="candidate-schedule-card-icon purple"><i data-lucide="layers"></i></div>
        <h3>Batch & mode</h3>
        <p class="candidate-schedule-value">${escapeHtml(schedule.batchType)}</p>
        <p class="candidate-schedule-meta">${escapeHtml(schedule.trainingMode)}</p>
      </article>
      <article class="candidate-schedule-card candidate-schedule-card--wide">
        <div class="candidate-schedule-card-icon green"><i data-lucide="clock"></i></div>
        <h3>Preferred timings</h3>
        <ul class="candidate-slot-list">${slotsHtml}</ul>
      </article>`;
  }

  async function filesToPayload(fileList) {
    const files = [];
    let total = 0;
    const max = 3 * 1024 * 1024;
    for (const file of Array.from(fileList || []).slice(0, 3)) {
      total += file.size;
      if (total > max) {
        throw new Error("Uploaded files are too large (maximum 3 MB total).");
      }
      const base64 = await readFileBase64(file);
      files.push({ fileName: file.name, base64 });
    }
    return files;
  }

  function readFileBase64(file) {
    return new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = () => {
        const result = String(reader.result || "");
        const idx = result.indexOf("base64,");
        resolve(idx >= 0 ? result.slice(idx + 7) : result);
      };
      reader.onerror = () => reject(new Error("Could not read file."));
      reader.readAsDataURL(file);
    });
  }

  function bindInteractions(root) {
    root.querySelectorAll(".candidate-assignment-form").forEach((form) => {
      form.addEventListener("submit", async (e) => {
        e.preventDefault();
        const errEl = form.querySelector(".candidate-assignment-form-error");
        const id = form.getAttribute("data-assignment-id");
        const link = form.submissionLink?.value?.trim() || "";
        const text = form.submissionText?.value?.trim() || "";
        try {
          const files = await filesToPayload(form.files?.files);
          if (!link && !text && !files.length) {
            throw new Error("Add a link, written answer, or at least one file.");
          }
          if (link && !/^https?:\/\//i.test(link)) {
            throw new Error("Submission link must start with http:// or https://");
          }
          if (errEl) errEl.hidden = true;
          form.querySelector("button[type=submit]").disabled = true;
          await handlers.onSubmitAssignment?.(id, {
            submissionLink: link || undefined,
            submissionText: text || undefined,
            files,
          });
        } catch (err) {
          if (errEl) {
            errEl.textContent = err.message || "Could not submit.";
            errEl.hidden = false;
          }
          form.querySelector("button[type=submit]").disabled = false;
        }
      });
    });

    root.querySelectorAll(".candidate-topic-complete").forEach((btn) => {
      btn.addEventListener("click", async () => {
        const key = btn.getAttribute("data-topic-key");
        btn.disabled = true;
        try {
          await handlers.onCompleteTopic?.(key);
        } catch {
          btn.disabled = false;
        }
      });
    });
  }

  function render(session, options = {}) {
    handlers = options;
    const root = $("#candidatePortalRoot");
    if (!root || !Data) return;

    $("#portalBatchGate")?.setAttribute("hidden", "hidden");
    root.querySelector(".candidate-portal-container")?.removeAttribute("hidden");

    const candidate = session?.candidate || {};
    const journey = Data.journeyView(candidate);
    const curriculumProgress = Data.readCurriculumProgress(candidate);
    const schedule = Data.scheduleSummary(candidate);
    const announcements = Data.announcementsList(candidate);
    const batchCal = Data.batchCalendar(candidate);
    const assignments = Data.assignmentsList(candidate);
    const attendance = Data.attendanceView(candidate);
    const certificate = Data.certificateView(candidate);
    const tz = batchCal.timezone;
    const greet = session.firstName || session.fullName || "Candidate";
    const completedCount = journey.topics.filter((t) => t.completed).length;
    const totalTopics = journey.topics.length;
    const currentTopic = journey.topics.find((t) => t.id === journey.currentTopicId);

    $("#portalHeroTitle").textContent = `Welcome back, ${greet}`;
    $("#portalHeroLead").textContent =
      journey.percentComplete > 0
        ? `You are ${journey.percentComplete}% through your program.`
        : "Your training hub — all updates come from your center in Salesforce.";

    $("#portalProfileName").textContent = session.fullName || "—";
    $("#portalProfileEmail").textContent = session.email || "—";

    $("#portalProgressStats").innerHTML = `
      <div class="candidate-stat-card candidate-stat-card--ring">
        ${renderProgressRing(journey.percentComplete)}
        <div>
          <h3>Overall progress</h3>
          <p>${completedCount} of ${totalTopics} topics completed</p>
        </div>
      </div>
      <div class="candidate-stat-card">
        <div class="candidate-stat-icon purple"><i data-lucide="map"></i></div>
        <h3>Current focus</h3>
        <p>${currentTopic ? escapeHtml(currentTopic.title) : "—"}</p>
      </div>
      <div class="candidate-stat-card">
        <div class="candidate-stat-icon green"><i data-lucide="target"></i></div>
        <h3>Attendance</h3>
        <p>${escapeHtml(String(attendance.percent))}% present</p>
      </div>`;

    const announcementsEl = $("#portalAnnouncements");
    if (announcementsEl) {
      announcementsEl.innerHTML = `<h2 class="candidate-section-title">Announcements</h2><div class="candidate-announcement-list">${renderAnnouncements(announcements, tz)}</div>`;
      announcementsEl.hidden = false;
    }

    $("#portalBatchCalendar").innerHTML = renderBatchCalendar(batchCal);
    $("#portalAssignments").innerHTML = renderAssignments(assignments);
    $("#portalAttendanceCard").innerHTML = renderAttendanceCard(attendance, tz);
    $("#portalCertificateCard").innerHTML = renderCertificateCard(certificate);
    $("#portalCertificateCard")?.classList.toggle(
      "candidate-sidebar-card--unlocked",
      Boolean(certificate.eligible)
    );

    $("#portalJourneyTrack").innerHTML = `
      <div class="candidate-journey-head">
        <h2>Your learning journey</h2>
        <p>Topic progress is maintained in Salesforce.</p>
      </div>
      <div class="candidate-journey-bar" role="progressbar" aria-valuenow="${journey.percentComplete}" aria-valuemin="0" aria-valuemax="100">
        <span class="candidate-journey-bar-fill" style="width:${Number(journey.percentComplete) || 0}%"></span>
      </div>
      ${renderJourneyTopics(journey, tz)}`;

    $("#portalScheduleGrid").innerHTML = renderScheduleCards(schedule);

    const activePhaseId = Data.activeCurriculumPhaseId(curriculumProgress);
    $("#portalCurriculum").innerHTML = Data.CURRICULUM_PHASES.map((phase) =>
      renderPhase(phase, curriculumProgress, phase.id === activePhaseId)
    ).join("");

    bindInteractions(root);
    bindPhaseAccordions(root);
    if (global.lucide?.createIcons) global.lucide.createIcons();
    document.title = `${greet} · Candidate Portal | Train Blazer Force`;
  }

  function renderBatchGate(message) {
    const root = $("#candidatePortalRoot");
    root?.removeAttribute("hidden");
    document.body.classList.add("login-portal-page--authenticated");
    $("#loginAuthShell")?.setAttribute("hidden", "hidden");
    root.querySelector(".candidate-portal-container")?.setAttribute("hidden", "hidden");
    let gate = $("#portalBatchGate");
    if (gate) {
      gate.innerHTML = `
        <motion_remove/>
        <h2>Portal access pending</h2>
        <p>${escapeHtml(message)}</p>
        <button type="button" class="btn-tbf btn-ghost" id="candidateSignOutBtnGate">Sign out</button>`;
      gate.innerHTML = gate.innerHTML.replace("<motion_remove/>", "");
      gate.hidden = false;
      gate.querySelector("#candidateSignOutBtnGate")?.addEventListener("click", () => {
        $("#candidateSignOutBtn")?.click();
      });
    }
    if (global.lucide?.createIcons) global.lucide.createIcons();
  }

  function showShell() {
    document.body.classList.add("login-portal-page--authenticated");
    $("#loginAuthShell")?.setAttribute("hidden", "hidden");
    $("#candidatePortalRoot")?.removeAttribute("hidden");
    $("#portalBatchGate")?.setAttribute("hidden", "hidden");
    $("#candidatePortalRoot .candidate-portal-container")?.removeAttribute("hidden");
  }

  function hideShell() {
    document.body.classList.remove("login-portal-page--authenticated");
    $("#candidatePortalRoot")?.setAttribute("hidden", "hidden");
    $("#loginAuthShell")?.removeAttribute("hidden");
    document.title = "Candidate Login | Train Blazer Force";
  }

  global.TBFCandidatePortalUI = {
    render,
    renderBatchGate,
    showShell,
    hideShell,
  };
})(typeof window !== "undefined" ? window : globalThis);