/* Train Blazer Force — portal curriculum & progress helpers */
(function (global) {
  "use strict";

  const PROGRAM_META = {
    "Campus-to-Career Program": { durationDays: 60, label: "Campus-to-Career", tone: "blue" },
    "Career Switch Program": { durationDays: 70, label: "Career Switch", tone: "purple" },
    "Job Ready Program": { durationDays: 90, label: "Job Ready", tone: "green" },
  };

  /**
   * Topic-wise curriculum (single source for portal journey UI).
   * topic.id values should match Salesforce journey.completedTopicIds when synced from Apex.
   */
  const CURRICULUM_PHASES = [
    {
      id: "admin",
      title: "Salesforce Admin",
      tag: "Core",
      icon: "shield-check",
      weeks: "Weeks 1–4",
      summary: "CRM fundamentals, security, automation, and reporting.",
      topics: [
        { id: "admin-crm", title: "CRM & cloud concepts · Org navigation" },
        { id: "admin-security", title: "Users, profiles & permission sets" },
        { id: "admin-data-model", title: "Objects, fields & relationships" },
        { id: "admin-validation", title: "Validation rules & formula fields" },
        { id: "admin-layouts", title: "Page layouts & record types" },
        { id: "admin-flows", title: "Flow Builder automation" },
        { id: "admin-reports", title: "Reports & dashboards" },
        { id: "admin-clouds", title: "Sales Cloud & Service Cloud" },
        { id: "admin-data", title: "Data import & export" },
        { id: "admin-agentforce", title: "AI & Agentforce basics" },
      ],
    },
    {
      id: "developer",
      title: "Salesforce Developer",
      tag: "Build",
      icon: "code-2",
      weeks: "Weeks 5–8",
      summary: "Apex, LWC, integrations, and scalable delivery practices.",
      topics: [
        { id: "dev-apex", title: "Apex programming & triggers" },
        { id: "dev-soql", title: "SOQL & SOSL" },
        { id: "dev-lwc", title: "Lightning Web Components" },
        { id: "dev-visualforce", title: "Visualforce development" },
        { id: "dev-flow-dev", title: "Advanced flow automation" },
        { id: "dev-rest", title: "REST API & integrations" },
        { id: "dev-async", title: "Async Apex & platform events" },
        { id: "dev-sharing", title: "Security & sharing" },
        { id: "dev-agentforce", title: "Agentforce development basics" },
        { id: "dev-tooling", title: "VS Code, Git, SFDX · testing & debugging" },
      ],
    },
    {
      id: "ai",
      title: "AI & Modern Tools",
      tag: "Accelerate",
      icon: "sparkles",
      weeks: "Weeks 9–10",
      summary: "AI-assisted development and interview-ready confidence.",
      topics: [
        { id: "ai-copilot", title: "GitHub Copilot — AI pair programming" },
        { id: "ai-cursor", title: "Cursor IDE — AI-first workflow" },
        { id: "ai-vscode", title: "VS Code AI assistance" },
        { id: "ai-einstein", title: "Einstein & Prompt Builder basics" },
        { id: "ai-interview", title: "Interview prep frameworks & mock drills" },
        { id: "ai-capstone", title: "Assignments, quizzes & certificate" },
      ],
    },
  ];

  const JOURNEY_MILESTONES = [
    { id: "enrolled", label: "Enrolled", icon: "badge-check" },
    { id: "admin", label: "Admin core", icon: "layout-dashboard" },
    { id: "developer", label: "Developer", icon: "terminal" },
    { id: "ai", label: "AI & placement", icon: "rocket" },
  ];

  function flatTopics() {
    return CURRICULUM_PHASES.flatMap((phase) =>
      phase.topics.map((topic) => ({ ...topic, phaseId: phase.id }))
    );
  }

  function parseProgramNames(raw) {
    if (!raw) return [];
    return String(raw)
      .split(/[;,|]/)
      .map((s) => s.trim())
      .filter(Boolean);
  }

  function parseTimeSlots(raw) {
    if (!raw) return [];
    return String(raw)
      .split(/[;|]/)
      .map((s) => s.trim())
      .filter(Boolean);
  }

  function primaryProgram(candidate) {
    const programs = parseProgramNames(
      candidate?.enrolledPrograms || candidate?.enrolledCourses
    );
    if (programs.length) return programs[0];
    return "Career Switch Program";
  }

  function programMeta(candidate) {
    const name = primaryProgram(candidate);
    const meta = PROGRAM_META[name];
    return {
      name,
      durationDays: meta?.durationDays || 70,
      label: meta?.label || name,
      tone: meta?.tone || "blue",
    };
  }

  function readJourneyProgress(candidate) {
    const journey = candidate?.journey && typeof candidate.journey === "object"
      ? candidate.journey
      : {};
    let completedIds = [];
    if (Array.isArray(journey.completedTopicIds)) {
      completedIds = journey.completedTopicIds.map(String);
    } else if (Array.isArray(candidate?.completedTopicIds)) {
      completedIds = candidate.completedTopicIds.map(String);
    }

    const all = flatTopics();
    const total = all.length;
    let percent = Number(
      journey.percentComplete ?? candidate?.progressPercent ?? NaN
    );

    if (!Number.isFinite(percent)) {
      percent = total ? Math.round((completedIds.length / total) * 100) : 0;
    }
    percent = Math.max(0, Math.min(100, Math.round(percent)));

    const completedSet = new Set(completedIds);
    let currentTopicId =
      journey.currentTopicId || candidate?.currentTopicId || "";

    if (!currentTopicId) {
      const firstOpen = all.find((t) => !completedSet.has(t.id));
      currentTopicId = firstOpen?.id || "";
    }

    return {
      completedIds,
      completedSet,
      currentTopicId,
      percent,
      totalTopics: total,
      completedCount: completedIds.length,
    };
  }

  function topicStatus(topicId, progress) {
    if (progress.completedSet.has(topicId)) return "done";
    if (topicId === progress.currentTopicId) return "current";
    return "upcoming";
  }

  function milestoneState(milestoneId, progress) {
    if (milestoneId === "enrolled") {
      return "done";
    }

    const phase = CURRICULUM_PHASES.find((p) => p.id === milestoneId);
    if (!phase) {
      return "upcoming";
    }
    const phaseTopicIds = phase.topics.map((t) => t.id);
    const done = phaseTopicIds.every((id) => progress.completedSet.has(id));
    if (done) return "done";
    const any =
      phaseTopicIds.some((id) => progress.completedSet.has(id)) ||
      phaseTopicIds.includes(progress.currentTopicId);
    if (any) return "current";
    const phaseIndex = CURRICULUM_PHASES.findIndex((p) => p.id === milestoneId);
    const prior = CURRICULUM_PHASES.slice(0, phaseIndex);
    const priorDone = prior.every((p) =>
      p.topics.every((t) => progress.completedSet.has(t.id))
    );
    if (priorDone && phaseIndex === 0) return "current";
    if (priorDone) return "current";
    return "upcoming";
  }

  function asArray(value) {
    return Array.isArray(value) ? value : [];
  }

  function asObject(value) {
    return value && typeof value === "object" && !Array.isArray(value) ? value : {};
  }

  function announcementsList(candidate) {
    return asArray(candidate?.announcements).map((item, index) => {
      const row = asObject(item);
      return {
        id: String(row.id || `announcement-${index}`),
        title: String(row.title || "Update"),
        body: String(row.body || ""),
        publishedAt: row.publishedAt ? String(row.publishedAt) : "",
        type: String(row.type || "info"),
      };
    });
  }

  function batchCalendar(candidate) {
    const cal = asObject(candidate?.batchCalendar);
    return {
      batchCode: String(cal.batchCode || "—"),
      mentorName: String(cal.mentorName || "—"),
      nextSessionAt: cal.nextSessionAt ? String(cal.nextSessionAt) : "",
      timezone: String(cal.timezone || "Asia/Kolkata"),
      upcomingSessions: asArray(cal.upcomingSessions).map((s, i) => {
        const row = asObject(s);
        return {
          id: String(row.id || `session-${i}`),
          label: String(row.label || "Session"),
          startsAt: row.startsAt ? String(row.startsAt) : "",
          mode: String(row.mode || ""),
        };
      }),
    };
  }

  function assignmentsList(candidate) {
    return asArray(candidate?.assignments).map((item, index) => {
      const row = asObject(item);
      const status = String(row.status || "pending").toLowerCase();
      return {
        id: String(row.id || `assignment-${index}`),
        title: String(row.title || "Assignment"),
        dueDate: row.dueDate ? String(row.dueDate) : "",
        status,
        topicId: String(row.topicId || ""),
      };
    });
  }

  function attendanceSummary(candidate) {
    const att = asObject(candidate?.attendance);
    const held = Number(att.sessionsHeld) || 0;
    const attended = Number(att.sessionsAttended) || 0;
    let percent = Number(att.percent);
    if (!Number.isFinite(percent)) {
      percent = held > 0 ? Math.round((attended / held) * 100) : 0;
    }
    return {
      sessionsHeld: held,
      sessionsAttended: attended,
      percent: Math.max(0, Math.min(100, Math.round(percent))),
      lastMarkedAt: att.lastMarkedAt ? String(att.lastMarkedAt) : "",
    };
  }

  function certificateInfo(candidate, progress) {
    const cert = asObject(candidate?.certificate);
    const eligible =
      cert.eligible === true ||
      Boolean(cert.downloadUrl) ||
      progress.percent >= 100;
    return {
      eligible,
      downloadUrl: cert.downloadUrl ? String(cert.downloadUrl) : "",
      label: String(
        cert.label ||
          (eligible ? "Certificate of completion" : "Certificate unlocks at 100%")
      ),
      issuedAt: cert.issuedAt ? String(cert.issuedAt) : "",
    };
  }

  function formatPortalDate(iso) {
    if (!iso) return "—";
    const d = new Date(iso);
    if (Number.isNaN(d.getTime())) return iso;
    return d.toLocaleString("en-IN", {
      dateStyle: "medium",
      timeStyle: "short",
      timeZone: "Asia/Kolkata",
    });
  }

  function scheduleSummary(candidate) {
    const batchType = String(candidate?.batchType || "—").trim() || "—";
    const trainingMode = String(candidate?.trainingMode || "—").trim() || "—";
    const slots = parseTimeSlots(candidate?.preferredTimeSlots);
    const slotHint =
      batchType.includes("Weekend")
        ? "3.5-hour weekend blocks"
        : batchType.includes("Weekday")
          ? "1.5-hour weekday sessions"
          : "Center-scheduled sessions";
    return {
      batchType,
      trainingMode,
      slots,
      slotHint,
      hoursWindow: "7:00 AM – 9:00 PM IST",
    };
  }

  global.TBFCandidatePortalData = {
    CURRICULUM_PHASES,
    JOURNEY_MILESTONES,
    PROGRAM_META,
    flatTopics,
    parseProgramNames,
    parseTimeSlots,
    primaryProgram,
    programMeta,
    readJourneyProgress,
    topicStatus,
    milestoneState,
    scheduleSummary,
    announcementsList,
    batchCalendar,
    assignmentsList,
    attendanceSummary,
    certificateInfo,
    formatPortalDate,
    asArray,
    asObject,
  };
})(typeof window !== "undefined" ? window : globalThis);