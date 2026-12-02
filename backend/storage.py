"""Private resume storage. Callers must authorize ownership before reads."""
from pathlib import Path
from urllib.parse import quote
import httpx
from backend import config

class StorageUnavailable(RuntimeError):
    pass

class LocalStorage:
    def put(self, key: str, content: bytes, media_type: str) -> str:
        path = (config.UPLOAD_DIR / key).resolve()
        if not path.is_relative_to(config.UPLOAD_DIR.resolve()):
            raise ValueError('Invalid storage key')
        path.parent.mkdir(parents=True, exist_ok=True)
        path.write_bytes(content)
        return str(path)

    def get(self, location: str) -> bytes:
        path = Path(location).resolve()
        if not path.is_relative_to(config.UPLOAD_DIR.resolve()):
            raise StorageUnavailable('Invalid storage location')
        try:
            return path.read_bytes()
        except OSError:
            raise StorageUnavailable('Resume file unavailable') from None

class SupabaseStorage:
    def __init__(self):
        self.base = config.SUPABASE_URL
        self.headers = {'Authorization': 'Bearer ' + config.SUPABASE_SERVICE_ROLE_KEY,
                        'apikey': config.SUPABASE_SERVICE_ROLE_KEY}

    def request(self, method, path, **kwargs):
        try:
            with httpx.Client(timeout=20, follow_redirects=False) as client:
                response = client.request(method, self.base + '/storage/v1/' + path,
                                          headers=self.headers, **kwargs)
            if not response.is_success:
                raise StorageUnavailable('Private resume storage unavailable')
            return response
        except (httpx.HTTPError, ValueError):
            raise StorageUnavailable('Private resume storage unavailable') from None

    def require_private(self):
        try:
            bucket = self.request('GET', 'bucket/resumes').json()
            if bucket.get('id') != 'resumes' or bucket.get('public') is not False:
                raise StorageUnavailable('Resume bucket must be private')
        except (ValueError, AttributeError):
            raise StorageUnavailable('Private bucket could not be verified') from None

    def put(self, key: str, content: bytes, media_type: str) -> str:
        self.require_private()
        self.request('POST', 'object/resumes/' + quote(key, safe='/'), content=content)
        return key

    def get(self, location: str) -> bytes:
        self.require_private()
        return self.request('GET', 'object/authenticated/resumes/' + quote(location, safe='/')).content

def get_storage():
    return LocalStorage() if config.APP_ENV == 'development' else SupabaseStorage()
