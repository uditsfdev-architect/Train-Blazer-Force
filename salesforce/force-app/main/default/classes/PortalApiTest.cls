@IsTest
private class PortalApiTest {

    private static final String PASSKEY = 'secret123';

    @TestSetup
    static void setup() {
        Batch__c batch = new Batch__c(
            Name = 'TBF-Test', Course_Name__c = 'Admin and CRM',
            Mentor_Name__c = 'Asha Mentor', Status__c = 'Active'
        );
        insert batch;

        Candidate_Registration__c candidate = new Candidate_Registration__c(
            First_Name__c = 'Test', Last_Name__c = 'Candidate',
            Email__c = 'portal.test@example.com', Passkey__c = PASSKEY,
            Batch__c = batch.Id
        );
        insert candidate;

        Batch_Session__c session = new Batch_Session__c(
            Name = 'Day 1', Batch__c = batch.Id, Topic__c = 'Intro',
            Session_Start__c = Datetime.now().addDays(1), Status__c = 'Scheduled'
        );
        insert session;
        insert new Attendance__c(
            Session__c = session.Id, Candidate__c = candidate.Id, Status__c = 'Present'
        );

        insert new List<Course_Topic__c>{
            new Course_Topic__c(Name = 'Admin', Topic_Key__c = 'admin-crm',
                Course_Name__c = 'Admin and CRM', Sequence__c = 1),
            new Course_Topic__c(Name = 'Flows', Topic_Key__c = 'flows',
                Course_Name__c = 'Admin and CRM', Sequence__c = 2)
        };
        insert new Assignment__c(
            Name = 'Build an app', Batch__c = batch.Id,
            Due_Date__c = Datetime.now().addDays(3), Max_Score__c = 10, Active__c = true
        );
        insert new List<Announcement__c>{
            new Announcement__c(Name = 'Global notice', Body__c = 'Hello', Active__c = true),
            new Announcement__c(Name = 'Old notice', Body__c = 'Gone', Active__c = true,
                Expires_At__c = Datetime.now().addDays(-1)),
            new Announcement__c(Name = 'Hidden notice', Body__c = 'Hidden', Active__c = false)
        };
    }

    // ---------- helpers ----------

    private static Map<String, Object> call(String method, String path, String body, String token) {
        RestRequest req = new RestRequest();
        req.requestURI = '/services/apexrest/portal/v1/' + path;
        req.httpMethod = method;
        if (body != null) {
            req.requestBody = Blob.valueOf(body);
        }
        if (token != null) {
            req.headers.put('X-Portal-Token', token);
        }
        RestContext.request = req;
        RestContext.response = new RestResponse();
        if (method == 'GET') {
            PortalRestResource.doGet();
        } else {
            PortalRestResource.doPost();
        }
        return (Map<String, Object>) JSON.deserializeUntyped(
            RestContext.response.responseBody.toString());
    }

    private static Integer status() {
        return RestContext.response.statusCode;
    }

    private static String login() {
        Map<String, Object> res = call('POST', 'auth/login',
            '{"username":"portal.test@example.com","password":"' + PASSKEY + '"}', null);
        return (String) ((Map<String, Object>) res.get('data')).get('sessionToken');
    }

    // ---------- tests ----------

    @IsTest
    static void loginMigratesLegacyPasskeyAndReturnsPortalData() {
        Test.startTest();
        Map<String, Object> res = call('POST', 'auth/login',
            '{"username":"portal.test@example.com","password":"' + PASSKEY + '"}', null);
        Test.stopTest();

        System.assertEquals(200, status());
        Map<String, Object> data = (Map<String, Object>) res.get('data');
        System.assertNotEquals(null, data.get('sessionToken'));
        Map<String, Object> candidate = (Map<String, Object>) data.get('candidate');
        System.assertEquals('Test', candidate.get('firstName'));
        List<Object> announcements = (List<Object>) candidate.get('announcements');
        System.assertEquals(1, announcements.size(), 'Only the active, unexpired notice is visible');
        Map<String, Object> attendance = (Map<String, Object>) candidate.get('attendance');
        System.assertEquals(1, attendance.get('sessionsHeld'));
        System.assertEquals(100, Integer.valueOf(attendance.get('percent')));

        Candidate_Registration__c stored = [
            SELECT Passkey__c, Passkey_Hash__c, Passkey_Salt__c
            FROM Candidate_Registration__c LIMIT 1
        ];
        System.assertEquals(null, stored.Passkey__c, 'Plain passkey is cleared after migration');
        System.assertNotEquals(null, stored.Passkey_Hash__c);
        System.assertNotEquals(PASSKEY, stored.Passkey_Hash__c);

        call('POST', 'auth/login',
            '{"username":"portal.test@example.com","password":"' + PASSKEY + '"}', null);
        System.assertEquals(200, status(), 'Hashed passkey also works');
    }

    @IsTest
    static void wrongPasswordLocksAccountAfterFiveAttempts() {
        String bad = '{"username":"portal.test@example.com","password":"nope"}';
        for (Integer i = 0; i < 5; i++) {
            call('POST', 'auth/login', bad, null);
            System.assertEquals(401, status());
        }
        call('POST', 'auth/login', bad, null);
        System.assertEquals(429, status());
        call('POST', 'auth/login',
            '{"username":"portal.test@example.com","password":"' + PASSKEY + '"}', null);
        System.assertEquals(429, status(), 'Correct password is also blocked while locked');
    }

    @IsTest
    static void unknownUserAndMissingFieldsAreRejected() {
        call('POST', 'auth/login', '{"username":"nobody@example.com","password":"x"}', null);
        System.assertEquals(401, status());
        call('POST', 'auth/login', '{"username":""}', null);
        System.assertEquals(400, status());
        call('POST', 'auth/login', 'not json', null);
        System.assertEquals(400, status());
    }

    @IsTest
    static void protectedEndpointsNeedAValidToken() {
        call('GET', 'dashboard', null, null);
        System.assertEquals(401, status());
        call('GET', 'dashboard', null, 'bad-token');
        System.assertEquals(401, status());
    }

    @IsTest
    static void readEndpointsReturnCandidateData() {
        String token = login();
        for (String path : new List<String>{
            'dashboard', 'announcements', 'calendar', 'assignments',
            'attendance', 'certificate', 'journey'
        }) {
            Map<String, Object> res = call('GET', path, null, token);
            System.assertEquals(200, status(), path);
            System.assertEquals(true, res.get('success'), path);
        }
        Map<String, Object> cal = (Map<String, Object>) ((Map<String, Object>)
            call('GET', 'calendar', null, token).get('data')).get('batchCalendar');
        System.assertEquals('TBF-Test', cal.get('batchCode'));
        System.assertEquals(1, ((List<Object>) cal.get('upcomingSessions')).size());

        call('GET', 'nothing', null, token);
        System.assertEquals(404, status());
    }

    @IsTest
    static void submitAssignmentCreatesThenUpdatesSubmissionWithFile() {
        String token = login();
        Assignment__c assignment = [SELECT Id FROM Assignment__c LIMIT 1];
        String path = 'assignments/' + assignment.Id + '/submit';

        call('POST', path, '{}', token);
        System.assertEquals(400, status(), 'Empty submission is rejected');
        call('POST', path, '{"submissionLink":"ftp://bad"}', token);
        System.assertEquals(400, status());

        call('POST', path,
            '{"submissionLink":"https://github.com/x/y","files":[{"fileName":"a b.txt","base64":"aGVsbG8="}]}',
            token);
        System.assertEquals(200, status());
        call('POST', path, '{"submissionText":"second try"}', token);
        System.assertEquals(200, status());

        List<Assignment_Submission__c> subs = [
            SELECT Status__c, Submission_Text__c FROM Assignment_Submission__c
        ];
        System.assertEquals(1, subs.size(), 'Resubmitting updates the same record');
        System.assertEquals('second try', subs[0].Submission_Text__c);
        System.assertEquals(1, [SELECT COUNT() FROM ContentDocumentLink
            WHERE LinkedEntityId = :subs[0].Id]);

        subs[0].Status__c = 'Graded';
        update subs;
        call('POST', path, '{"submissionText":"too late"}', token);
        System.assertEquals(409, status());

        Map<String, Object> listRes = call('GET', 'assignments', null, token);
        List<Object> items = (List<Object>) ((Map<String, Object>) listRes.get('data')).get('assignments');
        System.assertEquals('graded', ((Map<String, Object>) items[0]).get('status'));
    }

    @IsTest
    static void cannotSubmitToAnotherBatchsAssignment() {
        Batch__c other = new Batch__c(Name = 'Other', Course_Name__c = 'X');
        insert other;
        Assignment__c foreign = new Assignment__c(Name = 'Foreign', Batch__c = other.Id, Active__c = true);
        insert foreign;
        String token = login();
        call('POST', 'assignments/' + foreign.Id + '/submit', '{"submissionText":"hi"}', token);
        System.assertEquals(404, status());
        call('POST', 'assignments/not-an-id/submit', '{"submissionText":"hi"}', token);
        System.assertEquals(400, status());
    }

    @IsTest
    static void tooManyFilesAreRejected() {
        String token = login();
        Assignment__c assignment = [SELECT Id FROM Assignment__c LIMIT 1];
        String file = '{"fileName":"a.txt","base64":"aGVsbG8="}';
        call('POST', 'assignments/' + assignment.Id + '/submit',
            '{"files":[' + file + ',' + file + ',' + file + ',' + file + ']}', token);
        System.assertEquals(400, status());
    }

    @IsTest
    static void completingTopicsUpdatesJourney() {
        String token = login();
        call('POST', 'progress/topics/admin-crm/complete', null, token);
        System.assertEquals(200, status());
        call('POST', 'progress/topics/admin-crm/complete', null, token);
        System.assertEquals(200, status(), 'Completing twice is idempotent');
        System.assertEquals(1, [SELECT COUNT() FROM Topic_Progress__c]);

        Map<String, Object> res = call('GET', 'journey', null, token);
        Map<String, Object> journey = (Map<String, Object>)
            ((Map<String, Object>) res.get('data')).get('journey');
        System.assertEquals(50, journey.get('percentComplete'));
        System.assertEquals('flows', journey.get('currentTopicId'));

        call('POST', 'progress/topics/unknown/complete', null, token);
        System.assertEquals(404, status());
    }

    @IsTest
    static void certificateIssuedByStaffIsReturned() {
        Candidate_Registration__c candidate = [SELECT Id FROM Candidate_Registration__c LIMIT 1];
        insert new Certificate__c(
            Candidate__c = candidate.Id, Issued_Date__c = Date.today(),
            Verification_Code__c = 'VERIFY-1', Certificate_URL__c = 'https://example.com/cert.pdf'
        );
        String token = login();
        Map<String, Object> cert = (Map<String, Object>) ((Map<String, Object>)
            call('GET', 'certificate', null, token).get('data')).get('certificate');
        System.assertEquals(true, cert.get('eligible'));
        System.assertEquals('https://example.com/cert.pdf', cert.get('downloadUrl'));
    }

    @IsTest
    static void logoutRevokesTheToken() {
        String token = login();
        call('POST', 'auth/logout', null, token);
        System.assertEquals(200, status());
        call('GET', 'dashboard', null, token);
        System.assertEquals(401, status());
    }

    @IsTest
    static void forgotPasswordNeverRevealsWhetherAccountExists() {
        call('POST', 'auth/forgot', '{"username":"portal.test@example.com"}', null);
        System.assertEquals(200, status());
        call('POST', 'auth/forgot', '{"username":"nobody@example.com"}', null);
        System.assertEquals(200, status());
        call('POST', 'auth/forgot', '{}', null);
        System.assertEquals(400, status());
    }

    @IsTest
    static void legacyEndpointStillWorksAndReturnsToken() {
        RestRequest req = new RestRequest();
        req.requestURI = '/services/apexrest/portal/';
        req.httpMethod = 'POST';
        req.addParameter('reqtype', 'verifyLogin');
        req.requestBody = Blob.valueOf(
            '{"username":"portal.test@example.com","password":"' + PASSKEY + '"}');
        RestContext.request = req;
        RestContext.response = new RestResponse();
        PortalAuthAPI.handleRequest();
        System.assertEquals(200, RestContext.response.statusCode);
        Map<String, Object> res = (Map<String, Object>) JSON.deserializeUntyped(
            RestContext.response.responseBody.toString());
        System.assertEquals(true, res.get('success'));
        System.assertNotEquals(null, res.get('sessionToken'));
        System.assertNotEquals(null, res.get('candidate'));

        req.params.put('reqtype', 'bogus');
        PortalAuthAPI.handleRequest();
        System.assertEquals(400, RestContext.response.statusCode);

        req.params.remove('reqtype');
        PortalAuthAPI.handleRequest();
        System.assertEquals(400, RestContext.response.statusCode);

        req.params.put('reqtype', 'forgetpassword');
        req.requestBody = Blob.valueOf('{"username":"portal.test@example.com"}');
        PortalAuthAPI.handleRequest();
        System.assertEquals(200, RestContext.response.statusCode);
    }

    @IsTest
    static void attendanceKeyPreventsDuplicates() {
        Attendance__c existing = [SELECT Session__c, Candidate__c FROM Attendance__c LIMIT 1];
        Boolean blocked = false;
        try {
            insert new Attendance__c(
                Session__c = existing.Session__c, Candidate__c = existing.Candidate__c,
                Status__c = 'Absent');
        } catch (DmlException e) {
            blocked = true;
        }
        System.assert(blocked, 'Second attendance row for the same session and candidate must fail');
    }
}