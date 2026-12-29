/**
 * Read side of the candidate portal. Every query is limited to the signed-in
 * candidate's own records or to content published for the candidate's batch.
 */
public with sharing class PortalQueryService {

    private static final String DEFAULT_TIMEZONE = 'Asia/Kolkata';

    public static List<Candidate_Registration__c> findByEmail(String email) {
        return [
            SELECT Id, First_Name__c, Last_Name__c, Email__c, Passkey__c,
                   Passkey_Hash__c, Passkey_Salt__c, Failed_Login_Count__c,
                   Locked_Until__c, Enrolled_Courses__c, Batch_Type__c,
                   Training_Mode__c, Preferred_Time_Slot__c, Portal_Certificate_URL__c,
                   Batch__c, Batch__r.Name, Batch__r.Course_Name__c,
                   Batch__r.Mentor_Name__c, Batch__r.Timezone__c,
                   Sessions_Held__c, Sessions_Attended__c,
                   Attendance_Percent__c, Topics_Completed__c
            FROM Candidate_Registration__c
            WHERE Email__c = :email
            AND Passkey__c != null
            WITH USER_MODE
            LIMIT 2
        ];
    }

    public static Candidate_Registration__c findById(Id candidateId) {
        List<Candidate_Registration__c> rows = [
            SELECT Id, First_Name__c, Last_Name__c, Email__c, Passkey__c,
                   Passkey_Hash__c, Passkey_Salt__c, Failed_Login_Count__c,
                   Locked_Until__c, Enrolled_Courses__c, Batch_Type__c,
                   Training_Mode__c, Preferred_Time_Slot__c, Portal_Certificate_URL__c,
                   Batch__c, Batch__r.Name, Batch__r.Course_Name__c,
                   Batch__r.Mentor_Name__c, Batch__r.Timezone__c,
                   Sessions_Held__c, Sessions_Attended__c,
                   Attendance_Percent__c, Topics_Completed__c
            FROM Candidate_Registration__c
            WHERE Id = :candidateId
            WITH USER_MODE
            LIMIT 1
        ];
        return rows.isEmpty() ? null : rows[0];
    }

    public static Map<String, Object> profile(Candidate_Registration__c c) {
        Map<String, Object> p = new Map<String, Object>();
        p.put('id', c.Id);
        p.put('firstName', c.First_Name__c);
        p.put('lastName', c.Last_Name__c);
        p.put('email', c.Email__c);
        p.put('enrolledPrograms', c.Enrolled_Courses__c);
        p.put('batchType', c.Batch_Type__c);
        p.put('trainingMode', c.Training_Mode__c);
        p.put('preferredTimeSlots', c.Preferred_Time_Slot__c);
        return p;
    }

    public static List<Map<String, Object>> announcements(Candidate_Registration__c c) {
        Datetime now = Datetime.now();
        Id batchId = c.Batch__c;
        List<Announcement__c> rows = [
            SELECT Id, Name, Body__c, Type__c, Publish_At__c, CreatedDate
            FROM Announcement__c
            WHERE Active__c = true
              AND (Publish_At__c = null OR Publish_At__c <= :now)
              AND (Expires_At__c = null OR Expires_At__c > :now)
              AND (Batch__c = null OR Batch__c = :batchId)
            WITH USER_MODE
            ORDER BY Publish_At__c DESC NULLS LAST, CreatedDate DESC
            LIMIT 50
        ];
        List<Map<String, Object>> items = new List<Map<String, Object>>();
        for (Announcement__c a : rows) {
            Map<String, Object> item = new Map<String, Object>();
            item.put('id', a.Id);
            item.put('title', a.Name);
            item.put('body', a.Body__c);
            item.put('publishedAt', iso(a.Publish_At__c != null ? a.Publish_At__c : a.CreatedDate));
            item.put('type', a.Type__c == null ? 'info' : a.Type__c.toLowerCase());
            items.add(item);
        }
        return items;
    }

    public static Map<String, Object> calendar(Candidate_Registration__c c) {
        Map<String, Object> cal = new Map<String, Object>();
        cal.put('batchCode', c.Batch__c == null ? null : c.Batch__r.Name);
        cal.put('mentorName', c.Batch__c != null && String.isNotBlank(c.Batch__r.Mentor_Name__c)
            ? c.Batch__r.Mentor_Name__c : 'Mentor assigned at batch start');
        cal.put('timezone', c.Batch__c != null && String.isNotBlank(c.Batch__r.Timezone__c)
            ? c.Batch__r.Timezone__c : DEFAULT_TIMEZONE);

        List<Map<String, Object>> upcoming = new List<Map<String, Object>>();
        if (c.Batch__c != null) {
            Id batchId = c.Batch__c;
            Datetime now = Datetime.now();
            List<Batch_Session__c> sessions = [
                SELECT Id, Name, Session_Start__c, Session_End__c, Topic__c,
                       Meeting_Link__c, Status__c
                FROM Batch_Session__c
                WHERE Batch__c = :batchId
                  AND Status__c != 'Cancelled'
                  AND Session_Start__c >= :now
                WITH USER_MODE
                ORDER BY Session_Start__c ASC
                LIMIT 50
            ];
            for (Batch_Session__c s : sessions) {
                Map<String, Object> item = new Map<String, Object>();
                item.put('id', s.Id);
                item.put('title', s.Name);
                item.put('topic', s.Topic__c);
                item.put('startsAt', iso(s.Session_Start__c));
                item.put('endsAt', iso(s.Session_End__c));
                item.put('meetingLink', s.Meeting_Link__c);
                item.put('status', s.Status__c);
                upcoming.add(item);
            }
        }
        cal.put('nextSessionAt', upcoming.isEmpty() ? null : upcoming[0].get('startsAt'));
        cal.put('upcomingSessions', upcoming);
        return cal;
    }

    public static List<Map<String, Object>> assignments(Candidate_Registration__c c) {
        List<Map<String, Object>> items = new List<Map<String, Object>>();
        if (c.Batch__c == null) {
            return items;
        }
        Id batchId = c.Batch__c;
        Id candidateId = c.Id;
        List<Assignment__c> rows = [
            SELECT Id, Name, Description__c, Due_Date__c, Max_Score__c, Topic_Key__c
            FROM Assignment__c
            WHERE Batch__c = :batchId AND Active__c = true
            WITH USER_MODE
            ORDER BY Due_Date__c ASC NULLS LAST, CreatedDate ASC
            LIMIT 100
        ];
        Map<Id, Assignment_Submission__c> submissions = new Map<Id, Assignment_Submission__c>();
        if (!rows.isEmpty()) {
            for (Assignment_Submission__c s : [
                SELECT Id, Assignment__c, Status__c, Submitted_At__c, Submission_Link__c,
                       Score__c, Feedback__c
                FROM Assignment_Submission__c
                WHERE Candidate__c = :candidateId AND Assignment__c IN :rows
                WITH USER_MODE
                LIMIT 200
            ]) {
                submissions.put(s.Assignment__c, s);
            }
        }
        for (Assignment__c a : rows) {
            Assignment_Submission__c sub = submissions.get(a.Id);
            Map<String, Object> item = new Map<String, Object>();
            item.put('id', a.Id);
            item.put('title', a.Name);
            item.put('description', a.Description__c);
            item.put('dueDate', iso(a.Due_Date__c));
            item.put('maxScore', a.Max_Score__c);
            item.put('topicId', a.Topic_Key__c);
            item.put('status', sub == null ? 'pending' : statusKey(sub.Status__c));
            item.put('submittedAt', sub == null ? null : iso(sub.Submitted_At__c));
            item.put('submissionLink', sub == null ? null : sub.Submission_Link__c);
            item.put('score', sub == null ? null : sub.Score__c);
            item.put('feedback', sub == null ? null : sub.Feedback__c);
            items.add(item);
        }
        return items;
    }

    public static Map<String, Object> attendance(Candidate_Registration__c c) {
        Id candidateId = c.Id;
        List<Attendance__c> rows = [
            SELECT Id, Status__c, Marked_At__c, Session__r.Name,
                   Session__r.Topic__c, Session__r.Session_Start__c
            FROM Attendance__c
            WHERE Candidate__c = :candidateId
            WITH USER_MODE
            ORDER BY Marked_At__c DESC NULLS LAST
            LIMIT 30
        ];
        List<Map<String, Object>> records = new List<Map<String, Object>>();
        for (Attendance__c a : rows) {
            Map<String, Object> item = new Map<String, Object>();
            item.put('id', a.Id);
            item.put('session', a.Session__r.Name);
            item.put('topic', a.Session__r.Topic__c);
            item.put('sessionDate', iso(a.Session__r.Session_Start__c));
            item.put('status', a.Status__c);
            records.add(item);
        }
        Map<String, Object> att = new Map<String, Object>();
        att.put('sessionsHeld', c.Sessions_Held__c == null ? 0 : c.Sessions_Held__c.intValue());
        att.put('sessionsAttended', c.Sessions_Attended__c == null ? 0 : c.Sessions_Attended__c.intValue());
        att.put('percent', c.Attendance_Percent__c == null ? 0 : c.Attendance_Percent__c);
        att.put('lastMarkedAt', rows.isEmpty() ? null : iso(rows[0].Marked_At__c));
        att.put('records', records);
        return att;
    }

    public static Map<String, Object> journey(Candidate_Registration__c c) {
        Set<String> completedKeys = new Set<String>();
        Id candidateId = c.Id;
        for (Topic_Progress__c p : [
            SELECT Topic__r.Topic_Key__c
            FROM Topic_Progress__c
            WHERE Candidate__c = :candidateId
            WITH USER_MODE
            LIMIT 1000
        ]) {
            completedKeys.add(p.Topic__r.Topic_Key__c);
        }

        List<Course_Topic__c> topics = new List<Course_Topic__c>();
        String course = c.Batch__c == null ? null : c.Batch__r.Course_Name__c;
        if (String.isNotBlank(course)) {
            topics = [
                SELECT Id, Name, Topic_Key__c, Sequence__c
                FROM Course_Topic__c
                WHERE Course_Name__c = :course
                WITH USER_MODE
                ORDER BY Sequence__c ASC NULLS LAST, Name ASC
                LIMIT 500
            ];
        }

        List<String> completedIds = new List<String>();
        List<Map<String, Object>> topicItems = new List<Map<String, Object>>();
        String currentTopicId = null;
        for (Course_Topic__c t : topics) {
            Boolean done = completedKeys.contains(t.Topic_Key__c);
            if (done) {
                completedIds.add(t.Topic_Key__c);
            } else if (currentTopicId == null) {
                currentTopicId = t.Topic_Key__c;
            }
            Map<String, Object> item = new Map<String, Object>();
            item.put('id', t.Topic_Key__c);
            item.put('title', t.Name);
            item.put('completed', done);
            topicItems.add(item);
        }

        Map<String, Object> journey = new Map<String, Object>();
        journey.put('completedTopicIds', completedIds);
        journey.put('currentTopicId', currentTopicId);
        journey.put('percentComplete', topics.isEmpty() ? 0
            : Math.round(100.0 * completedIds.size() / topics.size()));
        journey.put('topics', topicItems);
        return journey;
    }

    public static Map<String, Object> certificate(
        Candidate_Registration__c c,
        Map<String, Object> journey
    ) {
        Id candidateId = c.Id;
        List<Certificate__c> certs = [
            SELECT Id, Name, Issued_Date__c, Verification_Code__c, Certificate_URL__c
            FROM Certificate__c
            WHERE Candidate__c = :candidateId
            WITH USER_MODE
            ORDER BY Issued_Date__c DESC NULLS LAST, CreatedDate DESC
            LIMIT 1
        ];
        Integer pct = (Integer) journey.get('percentComplete');
        Map<String, Object> cert = new Map<String, Object>();
        Boolean issued = !certs.isEmpty();
        String url = issued ? certs[0].Certificate_URL__c : c.Portal_Certificate_URL__c;
        Boolean eligible = issued || String.isNotBlank(url) || pct >= 100;
        cert.put('eligible', eligible);
        cert.put('downloadUrl', url);
        cert.put('label', eligible ? 'Certificate of completion'
            : 'Certificate unlocks at 100% progress');
        cert.put('issuedAt', issued && certs[0].Issued_Date__c != null
            ? String.valueOf(certs[0].Issued_Date__c) : null);
        cert.put('verificationCode', issued ? certs[0].Verification_Code__c : null);
        return cert;
    }

    public static String iso(Datetime value) {
        return value == null ? null
            : value.formatGmt('yyyy-MM-dd\'T\'HH:mm:ss\'Z\'');
    }

    private static String statusKey(String status) {
        return String.isBlank(status) ? 'submitted'
            : status.toLowerCase().replace(' ', '_');
    }
}