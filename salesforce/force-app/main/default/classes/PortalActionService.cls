/**
 * Write side of the candidate portal. Candidates can only submit assignments
 * for their own batch and mark course topics complete. Attendance, scores and
 * certificates are managed by staff in Salesforce.
 */
public with sharing class PortalActionService {

    public static final Integer MAX_FILES = 3;
    public static final Integer MAX_TOTAL_FILE_BYTES = 3000000;
    private static final Integer MAX_TEXT_LENGTH = 32768;

    public class FileInput {
        public String fileName;
        public String base64;
    }

    public class SubmissionInput {
        public String submissionLink;
        public String submissionText;
        public List<FileInput> files;
    }

    public static Map<String, Object> submitAssignment(
        Candidate_Registration__c candidate,
        Id assignmentId,
        SubmissionInput input
    ) {
        if (candidate.Batch__c == null) {
            throw new PortalException(403, 'You are not assigned to a batch yet.');
        }
        Id batchId = candidate.Batch__c;
        List<Assignment__c> assignments = [
            SELECT Id
            FROM Assignment__c
            WHERE Id = :assignmentId AND Batch__c = :batchId AND Active__c = true
            WITH USER_MODE
            LIMIT 1
        ];
        if (assignments.isEmpty()) {
            throw new PortalException(404, 'Assignment not found.');
        }

        validate(input);

        Id candidateId = candidate.Id;
        List<Assignment_Submission__c> existing = [
            SELECT Id, Status__c
            FROM Assignment_Submission__c
            WHERE Assignment__c = :assignmentId AND Candidate__c = :candidateId
            WITH USER_MODE
            LIMIT 1
        ];
        if (!existing.isEmpty() && existing[0].Status__c == 'Graded') {
            throw new PortalException(409, 'This assignment has already been graded.');
        }

        Assignment_Submission__c submission = existing.isEmpty()
            ? new Assignment_Submission__c(Assignment__c = assignmentId, Candidate__c = candidateId)
            : existing[0];
        submission.Status__c = 'Submitted';
        submission.Submitted_At__c = Datetime.now();
        submission.Submission_Link__c = input.submissionLink;
        submission.Submission_Text__c = input.submissionText;
        if (existing.isEmpty()) {
            insert as user submission;
        } else {
            update as user submission;
        }

        Integer fileCount = attachFiles(submission.Id, input.files);

        Map<String, Object> result = new Map<String, Object>();
        result.put('submissionId', submission.Id);
        result.put('assignmentId', assignmentId);
        result.put('status', 'submitted');
        result.put('filesAttached', fileCount);
        return result;
    }

    public static Map<String, Object> completeTopic(
        Candidate_Registration__c candidate,
        String topicKey
    ) {
        if (String.isBlank(topicKey)) {
            throw new PortalException(400, 'Topic is required.');
        }
        String course = candidate.Batch__c == null ? null : candidate.Batch__r.Course_Name__c;
        if (String.isBlank(course)) {
            throw new PortalException(403, 'You are not assigned to a course yet.');
        }
        List<Course_Topic__c> topics = [
            SELECT Id
            FROM Course_Topic__c
            WHERE Topic_Key__c = :topicKey AND Course_Name__c = :course
            WITH USER_MODE
            LIMIT 1
        ];
        if (topics.isEmpty()) {
            throw new PortalException(404, 'Topic not found.');
        }

        Id candidateId = candidate.Id;
        Id topicId = topics[0].Id;
        List<Topic_Progress__c> existing = [
            SELECT Id
            FROM Topic_Progress__c
            WHERE Candidate__c = :candidateId AND Topic__c = :topicId
            WITH USER_MODE
            LIMIT 1
        ];
        if (existing.isEmpty()) {
            insert as user new Topic_Progress__c(
                Candidate__c = candidateId,
                Topic__c = topicId,
                Completed_On__c = Datetime.now()
            );
        }
        return PortalQueryService.journey(PortalQueryService.findById(candidateId));
    }

    private static void validate(SubmissionInput input) {
        Boolean hasLink = String.isNotBlank(input.submissionLink);
        Boolean hasText = String.isNotBlank(input.submissionText);
        Boolean hasFiles = input.files != null && !input.files.isEmpty();
        if (!hasLink && !hasText && !hasFiles) {
            throw new PortalException(400, 'Provide a link, text, or at least one file.');
        }
        if (hasLink && !(input.submissionLink.startsWithIgnoreCase('https://') ||
                input.submissionLink.startsWithIgnoreCase('http://'))) {
            throw new PortalException(400, 'Submission link must start with http:// or https://.');
        }
        if (hasLink && input.submissionLink.length() > 255) {
            throw new PortalException(400, 'Submission link is too long.');
        }
        if (hasText && input.submissionText.length() > MAX_TEXT_LENGTH) {
            throw new PortalException(400, 'Submission text is too long.');
        }
        if (hasFiles && input.files.size() > MAX_FILES) {
            throw new PortalException(400, 'You can attach up to ' + MAX_FILES + ' files.');
        }
    }

    private static Integer attachFiles(Id submissionId, List<FileInput> files) {
        if (files == null || files.isEmpty()) {
            return 0;
        }
        List<ContentVersion> versions = new List<ContentVersion>();
        Integer totalBytes = 0;
        for (FileInput f : files) {
            if (String.isBlank(f.fileName) || String.isBlank(f.base64)) {
                throw new PortalException(400, 'Each file needs a fileName and base64 content.');
            }
            Blob body;
            try {
                body = EncodingUtil.base64Decode(f.base64);
            } catch (Exception e) {
                throw new PortalException(400, 'File content is not valid base64.');
            }
            totalBytes += body.size();
            if (totalBytes > MAX_TOTAL_FILE_BYTES) {
                throw new PortalException(413, 'Files are too large. The total limit is 3 MB.');
            }
            String safeName = f.fileName.replaceAll('[^A-Za-z0-9._ -]', '_');
            versions.add(new ContentVersion(
                Title = safeName,
                PathOnClient = safeName,
                VersionData = body,
                FirstPublishLocationId = submissionId
            ));
        }
        insert as user versions;
        return versions.size();
    }
}