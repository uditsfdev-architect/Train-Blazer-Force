/* Display helpers — portal payloads from Salesforce; static curriculum for topic-by-topic UI. */
(function (global) {
  "use strict";

  /**
   * Topic IDs align with Course_Topic__c Topic_Key__c when configured in Salesforce.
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

  function flatTopics() {
    return CURRICULUM_PHASES.flatMap((phase) =>
      phase.topics.map((topic) => ({ ...topic, phaseId: phase.id }))
    );
  }

  function readCurriculumProgress(candidate) {
    const journey = journeyView(candidate);
    const completedFromList = journey.topics
      .filter((t) => t.completed)
      .map((t) => t.id);
    const completedIds = [
      ...new Set([...journey.completedTopicIds, ...completedFromList]),
    ];

    const all = flatTopics();
    const total = all.length;
    let percent = Number(journey.percentComplete);
    if (!Number.isFinite(percent)) {
      percent = total
        ? Math.round((completedIds.length / total) * 100)
        : journey.topics.length
          ? Math.round(
              (journey.topics.filter((t) => t.completed).length /
                journey.topics.length) *
                100
            )
          : 0;
    }
    percent = Math.max(0, Math.min(100, Math.round(percent)));

    const completedSet = new Set(completedIds);
    let currentTopicId = journey.currentTopicId || "";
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

  function activeCurriculumPhaseId(progress) {
    return (
      CURRICULUM_PHASES.find((p) =>
        p.topics.some((t) => t.id === progress.currentTopicId)
      )?.id || CURRICULUM_PHASES[0].id
    );
  }

  function asArray(value) {
    return Array.isArray(value) ? value : [];
  }

  function asObject(value) {
    return value && typeof value === "object" && !Array.isArray(value) ? value : {};
  }

  /** Uses journey fields exactly as returned (no percent recomputation). */
  function journeyView(candidate) {
    const j = asObject(candidate?.journey);
    return {
      percentComplete: j.percentComplete ?? 0,
      currentTopicId: j.currentTopicId ? String(j.currentTopicId) : "",
      completedTopicIds: asArray(j.completedTopicIds).map(String),
      topics: asArray(j.topics).map((t) => {
        const row = asObject(t);
        return {
          id: String(row.id || ""),
          title: String(row.title || "Topic"),
          completed: row.completed === true,
        };
      }),
    };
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
      batchCode: cal.batchCode != null ? String(cal.batchCode) : null,
      mentorName: cal.mentorName != null ? String(cal.mentorName) : "—",
      nextSessionAt: cal.nextSessionAt ? String(cal.nextSessionAt) : "",
      timezone: String(cal.timezone || "Asia/Kolkata"),
      upcomingSessions: asArray(cal.upcomingSessions).map((s, i) => {
        const row = asObject(s);
        return {
          id: String(row.id || `session-${i}`),
          title: String(row.title || row.label || "Session"),
          topic: String(row.topic || ""),
          startsAt: row.startsAt ? String(row.startsAt) : "",
          endsAt: row.endsAt ? String(row.endsAt) : "",
          meetingLink: row.meetingLink ? String(row.meetingLink) : "",
          status: String(row.status || ""),
        };
      }),
    };
  }

  function assignmentsList(candidate) {
    return asArray(candidate?.assignments).map((item, index) => {
      const row = asObject(item);
      return {
        id: String(row.id || `assignment-${index}`),
        title: String(row.title || "Assignment"),
        description: String(row.description || ""),
        dueDate: row.dueDate ? String(row.dueDate) : "",
        maxScore: row.maxScore,
        topicId: row.topicId ? String(row.topicId) : "",
        status: String(row.status || "pending"),
        submittedAt: row.submittedAt ? String(row.submittedAt) : "",
        submissionLink: row.submissionLink ? String(row.submissionLink) : "",
        score: row.score,
        feedback: row.feedback ? String(row.feedback) : "",
      };
    });
  }

  function attendanceView(candidate) {
    const att = asObject(candidate?.attendance);
    return {
      sessionsHeld: att.sessionsHeld ?? 0,
      sessionsAttended: att.sessionsAttended ?? 0,
      percent: att.percent ?? 0,
      lastMarkedAt: att.lastMarkedAt ? String(att.lastMarkedAt) : "",
      records: asArray(att.records).map((item, i) => {
        const row = asObject(item);
        return {
          id: String(row.id || `rec-${i}`),
          session: String(row.session || "Session"),
          topic: String(row.topic || ""),
          sessionDate: row.sessionDate ? String(row.sessionDate) : "",
          status: String(row.status || ""),
        };
      }),
    };
  }

  function certificateView(candidate) {
    const cert = asObject(candidate?.certificate);
    return {
      eligible: cert.eligible === true,
      downloadUrl: cert.downloadUrl ? String(cert.downloadUrl) : "",
      label: String(cert.label || ""),
      issuedAt: cert.issuedAt ? String(cert.issuedAt) : "",
      verificationCode: cert.verificationCode
        ? String(cert.verificationCode)
        : "",
    };
  }

  function formatPortalDate(iso, timeZone) {
    if (!iso) return "—";
    const d = new Date(iso);
    if (Number.isNaN(d.getTime())) return iso;
    return d.toLocaleString("en-IN", {
      dateStyle: "medium",
      timeStyle: iso.includes("T") ? "short" : undefined,
      timeZone: timeZone || "Asia/Kolkata",
    });
  }

  function scheduleSummary(candidate) {
    return {
      enrolledPrograms: String(candidate?.enrolledPrograms || "—"),
      batchType: String(candidate?.batchType || "—"),
      trainingMode: String(candidate?.trainingMode || "—"),
      preferredTimeSlots: String(candidate?.preferredTimeSlots || ""),
    };
  }

  function assignmentAllowsSubmit(status) {
    const s = String(status || "").toLowerCase();
    return (
      s === "pending" ||
      s === "submitted" ||
      s === "under_review" ||
      s === "resubmit_requested"
    );
  }

  global.TBFCandidatePortalData = {
    CURRICULUM_PHASES,
    flatTopics,
    readCurriculumProgress,
    topicStatus,
    activeCurriculumPhaseId,
    journeyView,
    announcementsList,
    batchCalendar,
    assignmentsList,
    attendanceView,
    certificateView,
    formatPortalDate,
    scheduleSummary,
    assignmentAllowsSubmit,
    asArray,
    asObject,
  };
})(typeof window !== "undefined" ? window : globalThis);