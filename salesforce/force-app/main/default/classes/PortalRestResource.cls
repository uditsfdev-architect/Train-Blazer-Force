/**
 * Versioned REST API for the candidate portal.
 *
 * POST /portal/v1/auth/login               {username, password}
 * POST /portal/v1/auth/forgot              {username}
 * POST /portal/v1/auth/logout
 * GET  /portal/v1/dashboard | announcements | calendar | assignments
 *                           | attendance | certificate | journey
 * POST /portal/v1/assignments/{id}/submit  {submissionLink, submissionText, files[]}
 * POST /portal/v1/progress/topics/{key}/complete
 *
 * Authenticated calls send the session token in the X-Portal-Token header.
 */
@RestResource(urlMapping='/portal/v1/*')
global with sharing class PortalRestResource {

    private static final String TOKEN_HEADER = 'x-portal-token';
    private static final String BASE_PATH = '/portal/v1/';

    @HttpGet
    global static void doGet() {
        try {
            List<String> path = pathSegments();
            Candidate_Registration__c candidate = authenticatedCandidate();
            String resource = path.isEmpty() ? '' : path[0].toLowerCase();

            if (resource == 'dashboard') {
                ok(PortalCandidateJsonBuilder.build(candidate));
            } else if (resource == 'announcements') {
                ok(wrap('announcements', PortalQueryService.announcements(candidate)));
            } else if (resource == 'calendar') {
                ok(wrap('batchCalendar', PortalQueryService.calendar(candidate)));
            } else if (resource == 'assignments') {
                ok(wrap('assignments', PortalQueryService.assignments(candidate)));
            } else if (resource == 'attendance') {
                ok(wrap('attendance', PortalQueryService.attendance(candidate)));
            } else if (resource == 'journey') {
                ok(wrap('journey', PortalQueryService.journey(candidate)));
            } else if (resource == 'certificate') {
                Map<String, Object> journey = PortalQueryService.journey(candidate);
                ok(wrap('certificate', PortalQueryService.certificate(candidate, journey)));
            } else {
                throw new PortalException(404, 'Unknown resource.');
            }
        } catch (Exception e) {
            fail(e);
        }
    }

    @HttpPost
    global static void doPost() {
        try {
            List<String> path = pathSegments();
            String resource = path.isEmpty() ? '' : path[0].toLowerCase();
            String action = path.size() > 1 ? path[1].toLowerCase() : '';

            if (resource == 'auth') {
                handleAuth(action);
                return;
            }

            Candidate_Registration__c candidate = authenticatedCandidate();
            if (resource == 'assignments' && path.size() == 3 && path[2].toLowerCase() == 'submit') {
                PortalActionService.SubmissionInput input =
                    (PortalActionService.SubmissionInput) JSON.deserialize(
                        bodyText(), PortalActionService.SubmissionInput.class);
                ok(PortalActionService.submitAssignment(candidate, toId(path[1]), input));
            } else if (resource == 'progress' && path.size() == 4 &&
                       path[1].toLowerCase() == 'topics' && path[3].toLowerCase() == 'complete') {
                ok(wrap('journey', PortalActionService.completeTopic(candidate, path[2])));
            } else {
                throw new PortalException(404, 'Unknown resource.');
            }
        } catch (Exception e) {
            fail(e);
        }
    }

    private static void handleAuth(String action) {
        if (action == 'login') {
            Map<String, Object> body = jsonBody();
            PortalAuthService.LoginResult result = PortalAuthService.login(
                (String) body.get('username'), (String) body.get('password'));
            Map<String, Object> data = new Map<String, Object>();
            data.put('sessionToken', result.token);
            data.put('expiresAt', PortalQueryService.iso(result.expiresAt));
            data.put('candidate', PortalCandidateJsonBuilder.build(result.candidate));
            ok(data);
        } else if (action == 'forgot') {
            Boolean sent = PortalAuthService.requestPasswordHelp(
                (String) jsonBody().get('username'));
            if (!sent) {
                throw new PortalException(500, 'Unable to send the email. Please try again.');
            }
            Map<String, Object> data = new Map<String, Object>();
            data.put('message', 'If the account exists, password assistance ' +
                'instructions will be sent to the registered email.');
            ok(data);
        } else if (action == 'logout') {
            PortalAuthService.logout(tokenHeader());
            ok(new Map<String, Object>());
        } else {
            throw new PortalException(404, 'Unknown resource.');
        }
    }

    private static Candidate_Registration__c authenticatedCandidate() {
        return PortalAuthService.authenticate(tokenHeader());
    }

    private static String tokenHeader() {
        for (String name : RestContext.request.headers.keySet()) {
            if (name.toLowerCase() == TOKEN_HEADER) {
                return RestContext.request.headers.get(name);
            }
        }
        return null;
    }

    private static List<String> pathSegments() {
        String uri = RestContext.request.requestURI;
        Integer idx = uri.indexOf(BASE_PATH);
        String rest = idx < 0 ? '' : uri.substring(idx + BASE_PATH.length());
        List<String> segments = new List<String>();
        for (String s : rest.split('/')) {
            if (String.isNotBlank(s)) {
                segments.add(EncodingUtil.urlDecode(s, 'UTF-8'));
            }
        }
        return segments;
    }

    private static String bodyText() {
        Blob body = RestContext.request.requestBody;
        if (body == null || body.size() == 0) {
            throw new PortalException(400, 'Request body is required.');
        }
        return body.toString();
    }

    private static Map<String, Object> jsonBody() {
        try {
            return (Map<String, Object>) JSON.deserializeUntyped(bodyText());
        } catch (JSONException e) {
            throw new PortalException(400, 'Request body must be valid JSON.');
        }
    }

    private static Id toId(String value) {
        try {
            return (Id) value;
        } catch (Exception e) {
            throw new PortalException(400, 'Invalid id.');
        }
    }

    private static Map<String, Object> wrap(String key, Object value) {
        Map<String, Object> data = new Map<String, Object>();
        data.put(key, value);
        return data;
    }

    private static void ok(Map<String, Object> data) {
        Map<String, Object> body = new Map<String, Object>();
        body.put('success', true);
        body.put('data', data);
        write(200, body);
    }

    private static void fail(Exception e) {
        Integer status = 500;
        String message = 'Unable to process the request.';
        if (e instanceof PortalException) {
            status = ((PortalException) e).statusCode;
            message = e.getMessage();
        } else if (e instanceof JSONException) {
            status = 400;
            message = 'Request body must be valid JSON.';
        } else {
            System.debug(LoggingLevel.ERROR, 'Portal API error: ' + e.getMessage() +
                '\n' + e.getStackTraceString());
        }
        Map<String, Object> body = new Map<String, Object>();
        body.put('success', false);
        body.put('message', message);
        write(status, body);
    }

    private static void write(Integer status, Map<String, Object> body) {
        RestContext.response.statusCode = status;
        RestContext.response.addHeader('Content-Type', 'application/json');
        RestContext.response.responseBody = Blob.valueOf(JSON.serialize(body));
    }
}