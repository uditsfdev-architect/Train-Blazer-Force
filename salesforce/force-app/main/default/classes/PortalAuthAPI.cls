/**
 * Original portal endpoint (POST /portal/?reqtype=verifyLogin|forgetpassword).
 * Kept so the existing website keeps working; it now delegates to the same
 * services as the versioned API and also returns a session token.
 */
@RestResource(urlMapping='/portal/*')
global with sharing class PortalAuthAPI {

    global class APIResponse {
        public Boolean success;
        public String message;
        public String action;
        public Map<String, Object> candidate;
        public String sessionToken;
        public String expiresAt;

        public APIResponse(Boolean success, String message, String action) {
            this.success = success;
            this.message = message;
            this.action = action;
        }
    }

    @HttpPost
    global static void handleRequest() {
        RestRequest req = RestContext.request;
        RestContext.response.addHeader('Content-Type', 'application/json');
        String reqType = req.params.get('reqtype');

        try {
            if (String.isBlank(reqType)) {
                respond(400, new APIResponse(false, 'Missing reqtype parameter.', null));
                return;
            }

            Map<String, Object> body =
                (Map<String, Object>) JSON.deserializeUntyped(req.requestBody.toString());

            if (reqType.equalsIgnoreCase('verifyLogin')) {
                verifyLogin(body);
            } else if (reqType.equalsIgnoreCase('forgetpassword')) {
                forgotPassword(body);
            } else {
                respond(400, new APIResponse(false, 'Invalid request type.', reqType));
            }
        } catch (PortalException e) {
            respond(e.statusCode, new APIResponse(false, e.getMessage(), reqType));
        } catch (Exception e) {
            respond(500, new APIResponse(false, 'Unable to process the request.', null));
        }
    }

    private static void verifyLogin(Map<String, Object> body) {
        PortalAuthService.LoginResult result = PortalAuthService.login(
            (String) body.get('username'), (String) body.get('password'));

        APIResponse response = new APIResponse(true, 'Login successful.', 'verifyLogin');
        response.candidate = PortalCandidateJsonBuilder.build(result.candidate);
        response.sessionToken = result.token;
        response.expiresAt = PortalQueryService.iso(result.expiresAt);
        respond(200, response);
    }

    private static void forgotPassword(Map<String, Object> body) {
        Boolean sent = PortalAuthService.requestPasswordHelp((String) body.get('username'));
        if (!sent) {
            respond(500, new APIResponse(false,
                'Unable to send the email. Please try again.', 'forgetpassword'));
            return;
        }
        respond(200, new APIResponse(true,
            'If the account exists, password assistance instructions will be sent ' +
            'to the registered email.', 'forgetpassword'));
    }

    private static void respond(Integer statusCode, APIResponse body) {
        RestContext.response.statusCode = statusCode;
        RestContext.response.responseBody = Blob.valueOf(JSON.serialize(body));
    }
}