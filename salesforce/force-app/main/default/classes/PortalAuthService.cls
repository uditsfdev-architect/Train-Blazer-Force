/**
 * Authentication for the candidate portal: salted passkey hashing, lockout,
 * and expiring session tokens. Only a hash of the token is stored.
 */
public with sharing class PortalAuthService {

    public static final Integer MAX_FAILED_ATTEMPTS = 5;
    public static final Integer LOCK_MINUTES = 15;
    public static final Integer SESSION_HOURS = 8;
    private static final Integer HASH_ROUNDS = 1000;

    public class LoginResult {
        public Candidate_Registration__c candidate;
        public String token;
        public Datetime expiresAt;
    }

    /** Verifies the credentials and opens a session. Throws PortalException on failure. */
    public static LoginResult login(String username, String passkey) {
        if (String.isBlank(username) || String.isBlank(passkey)) {
            throw new PortalException(400, 'Username and password are required.');
        }

        List<Candidate_Registration__c> matches =
            PortalQueryService.findByEmail(username.trim());
        if (matches.size() != 1) {
            throw new PortalException(401, 'Invalid username or password.');
        }
        Candidate_Registration__c candidate = matches[0];

        if (candidate.Locked_Until__c != null &&
            candidate.Locked_Until__c > Datetime.now()) {
            throw new PortalException(429,
                'Too many failed attempts. Please try again later.');
        }

        if (!verifyAndUpgrade(candidate, passkey)) {
            recordFailure(candidate);
            throw new PortalException(401, 'Invalid username or password.');
        }

        if ((candidate.Failed_Login_Count__c != null &&
                candidate.Failed_Login_Count__c > 0) ||
            candidate.Locked_Until__c != null) {
            Candidate_Registration__c reset = new Candidate_Registration__c(
                Id = candidate.Id,
                Failed_Login_Count__c = 0,
                Locked_Until__c = null
            );
            update as user reset;
        }

        LoginResult result = new LoginResult();
        result.candidate = candidate;
        result.expiresAt = Datetime.now().addHours(SESSION_HOURS);
        result.token = EncodingUtil.convertToHex(Crypto.generateAesKey(256));

        Portal_Session__c session = new Portal_Session__c(
            Candidate__c = candidate.Id,
            Token_Hash__c = sha256(result.token),
            Expires_At__c = result.expiresAt
        );
        insert as user session;
        return result;
    }

    /** Returns the candidate that owns a valid, unexpired token. Throws 401 otherwise. */
    public static Candidate_Registration__c authenticate(String token) {
        if (String.isBlank(token)) {
            throw new PortalException(401, 'Missing session token.');
        }
        String tokenHash = sha256(token);
        Datetime now = Datetime.now();
        List<Portal_Session__c> sessions = [
            SELECT Candidate__c
            FROM Portal_Session__c
            WHERE Token_Hash__c = :tokenHash
              AND Revoked__c = false
              AND Expires_At__c > :now
            WITH USER_MODE
            LIMIT 1
        ];
        if (sessions.isEmpty()) {
            throw new PortalException(401, 'Session expired or invalid.');
        }
        Candidate_Registration__c candidate =
            PortalQueryService.findById(sessions[0].Candidate__c);
        if (candidate == null) {
            throw new PortalException(401, 'Session expired or invalid.');
        }
        return candidate;
    }

    public static void logout(String token) {
        if (String.isBlank(token)) {
            return;
        }
        String tokenHash = sha256(token);
        List<Portal_Session__c> sessions = [
            SELECT Id
            FROM Portal_Session__c
            WHERE Token_Hash__c = :tokenHash
            WITH USER_MODE
            LIMIT 1
        ];
        for (Portal_Session__c s : sessions) {
            s.Revoked__c = true;
        }
        update as user sessions;
    }

    /** Sends password assistance. Always behaves the same whether or not the account exists. */
    public static Boolean requestPasswordHelp(String username) {
        if (String.isBlank(username)) {
            throw new PortalException(400, 'Username is required.');
        }
        List<Candidate_Registration__c> matches =
            PortalQueryService.findByEmail(username.trim());
        if (matches.size() != 1) {
            return true;
        }
        Candidate_Registration__c candidate = matches[0];

        Messaging.SingleEmailMessage email = new Messaging.SingleEmailMessage();
        email.setToAddresses(new String[] {
            candidate.Email__c,
            'support@trainblazerforce.com'
        });
        email.setSubject('Train Blazer Force - Password Assistance');
        email.setPlainTextBody(
            'Hello ' + (String.isBlank(candidate.First_Name__c)
                ? 'Candidate' : candidate.First_Name__c) + ',\n\n' +
            'We received a password assistance request for your ' +
            'Train Blazer Force account.\n\n' +
            'For your security, your existing passkey has not been ' +
            'included in this email. Please contact ' +
            'support@trainblazerforce.com to complete a secure ' +
            'password reset.\n\n' +
            'If you did not request this, you can ignore this email.\n\n' +
            'Regards,\nTrain Blazer Force Support'
        );
        email.setSaveAsActivity(false);

        List<Messaging.SendEmailResult> results = Messaging.sendEmail(
            new Messaging.SingleEmailMessage[] { email }, false);
        return results[0].isSuccess();
    }

    /** Sets a new passkey for a candidate (stores only salt and hash). */
    public static void setPasskey(Id candidateId, String passkey) {
        String salt = newSalt();
        Candidate_Registration__c row = new Candidate_Registration__c(
            Id = candidateId,
            Passkey_Salt__c = salt,
            Passkey_Hash__c = hashPasskey(salt, passkey),
            Passkey__c = null
        );
        update as user row;
    }

    public static String newSalt() {
        return EncodingUtil.convertToHex(Crypto.generateAesKey(128));
    }

    public static String hashPasskey(String salt, String passkey) {
        Blob key = Blob.valueOf(salt);
        Blob digest = Blob.valueOf(passkey);
        for (Integer i = 0; i < HASH_ROUNDS; i++) {
            digest = Crypto.generateMac('HmacSHA256', digest, key);
        }
        return EncodingUtil.convertToHex(digest);
    }

    public static String sha256(String value) {
        return EncodingUtil.convertToHex(
            Crypto.generateDigest('SHA-256', Blob.valueOf(value))
        );
    }

    public static Boolean constantTimeEquals(String a, String b) {
        if (a == null || b == null || a.length() != b.length()) {
            return false;
        }
        Integer diff = 0;
        for (Integer i = 0; i < a.length(); i++) {
            diff |= a.charAt(i) ^ b.charAt(i);
        }
        return diff == 0;
    }

    /**
     * Checks the passkey against the hash. A candidate that still has only a
     * plain passkey is verified once and migrated to a salted hash.
     */
    private static Boolean verifyAndUpgrade(
        Candidate_Registration__c candidate,
        String passkey
    ) {
        if (String.isNotBlank(candidate.Passkey_Hash__c) &&
            String.isNotBlank(candidate.Passkey_Salt__c)) {
            return constantTimeEquals(
                candidate.Passkey_Hash__c,
                hashPasskey(candidate.Passkey_Salt__c, passkey)
            );
        }
        if (String.isNotBlank(candidate.Passkey__c) &&
            constantTimeEquals(candidate.Passkey__c, passkey)) {
            setPasskey(candidate.Id, passkey);
            return true;
        }
        return false;
    }

    private static void recordFailure(Candidate_Registration__c candidate) {
        Integer failed = candidate.Failed_Login_Count__c == null
            ? 1 : candidate.Failed_Login_Count__c.intValue() + 1;
        Candidate_Registration__c row = new Candidate_Registration__c(Id = candidate.Id);
        if (failed >= MAX_FAILED_ATTEMPTS) {
            row.Failed_Login_Count__c = 0;
            row.Locked_Until__c = Datetime.now().addMinutes(LOCK_MINUTES);
        } else {
            row.Failed_Login_Count__c = failed;
        }
        update as user row;
    }
}