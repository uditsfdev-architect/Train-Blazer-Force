/* Display helpers only — all portal data comes from Salesforce via /api/portal. */
(function (global) {
  "use strict";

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