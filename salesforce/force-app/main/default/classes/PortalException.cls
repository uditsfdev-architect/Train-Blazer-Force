/**
 * Carries an HTTP status code from the portal service layer to the REST layer.
 */
public class PortalException extends Exception {
    public Integer statusCode;

    public PortalException(Integer statusCode, String message) {
        this(message);
        this.statusCode = statusCode;
    }
}