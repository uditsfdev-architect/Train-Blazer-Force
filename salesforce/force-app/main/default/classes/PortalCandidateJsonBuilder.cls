/**
 * Builds the candidate.* payload for the Train Blazer Force portal from real
 * records (batch, sessions, announcements, assignments, attendance, topic
 * progress and certificates). The JSON shape matches the earlier JSON-field
 * implementation so the website does not need to change.
 */
public with sharing class PortalCandidateJsonBuilder {

    public static Map<String, Object> build(Candidate_Registration__c row) {
        Map<String, Object> payload = PortalQueryService.profile(row);
        Map<String, Object> journey = PortalQueryService.journey(row);

        payload.put('journey', journey);
        payload.put('announcements', PortalQueryService.announcements(row));
        payload.put('batchCalendar', PortalQueryService.calendar(row));
        payload.put('assignments', PortalQueryService.assignments(row));
        payload.put('attendance', PortalQueryService.attendance(row));
        payload.put('certificate', PortalQueryService.certificate(row, journey));
        return payload;
    }
}