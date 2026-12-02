"""Google's verifier validates signatures; explicit claims fail closed too."""
import time
from google.auth import exceptions
from google.auth.transport.requests import Request
from google.oauth2 import id_token


class InvalidGoogleIdentity(ValueError):
    pass


class GoogleIdentityUnavailable(RuntimeError):
    pass


class BoundedRequest(Request):
    def __call__(self, *args, **kwargs):
        kwargs["timeout"] = 10
        return super().__call__(*args, **kwargs)


def verify_google_identity(credential: str, client_id: str) -> dict:
    if not client_id:
        raise GoogleIdentityUnavailable("Google sign-in is not configured")
    try:
        claims = id_token.verify_oauth2_token(credential, BoundedRequest(), audience=client_id)
    except exceptions.TransportError:
        raise GoogleIdentityUnavailable("Google verification is temporarily unavailable") from None
    except (ValueError, exceptions.GoogleAuthError):
        raise InvalidGoogleIdentity("Invalid Google credential") from None
    expiry = claims.get("exp")
    subject = claims.get("sub")
    email = claims.get("email")
    if (
        claims.get("aud") != client_id
        or claims.get("iss") not in ("accounts.google.com", "https://accounts.google.com")
        or not isinstance(expiry, (int, float)) or expiry <= time.time()
        or claims.get("email_verified") is not True
        or not isinstance(subject, str) or not subject or len(subject) > 255
        or not isinstance(email, str) or "@" not in email or len(email) > 255
    ):
        raise InvalidGoogleIdentity("Invalid Google credential")
    return dict(claims)
