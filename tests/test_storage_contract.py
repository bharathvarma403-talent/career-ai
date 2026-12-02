"""Storage contract tests: synthetic documents and mocked remote transport only."""
import io
import unittest
from unittest.mock import patch
import httpx
from fastapi import HTTPException, UploadFile
from backend import config
from backend.storage import SupabaseStorage, StorageUnavailable
from backend.uploads import read_validated_upload
import test_backend_audit as audit

class StorageContractTests(unittest.TestCase):
    def test_upload_read_is_bounded_and_stops_at_limit(self):
        class Source:
            reads = 0
            def read(self, size):
                self.assert_size(size)
                self.reads += 1
                return b'x' * size
            def assert_size(self, size):
                if size != 65536:
                    raise AssertionError('Upload read must be bounded')
        source = Source()
        with self.assertRaises(HTTPException) as error:
            read_validated_upload(UploadFile(filename='large.pdf', file=source))
        self.assertEqual(error.exception.status_code, 413)
        self.assertEqual(source.reads, config.MAX_FILE_SIZE // 65536 + 1)

    def test_public_bucket_rejected_before_upload(self):
        calls = []
        def respond(request):
            calls.append(request.method)
            return httpx.Response(200, json={'id': 'resumes', 'public': True})
        original = httpx.Client
        with patch.object(config, 'SUPABASE_URL', 'https://storage.example.invalid'), patch.object(config, 'SUPABASE_SERVICE_ROLE_KEY', 'synthetic-key'), patch('backend.storage.httpx.Client', side_effect=lambda **kw: original(transport=httpx.MockTransport(respond), **kw)):
            with self.assertRaises(StorageUnavailable):
                SupabaseStorage().put('1/test.pdf', b'%PDF-', 'application/pdf')
        self.assertEqual(calls, ['GET'])

    def test_private_storage_put_and_read(self):
        calls = []
        def respond(request):
            calls.append((request.method, request.url.path))
            if '/bucket/' in request.url.path:
                return httpx.Response(200, json={'id': 'resumes', 'public': False})
            return httpx.Response(200, content=b'fixture')
        original = httpx.Client
        with patch.object(config, 'SUPABASE_URL', 'https://storage.example.invalid'), patch.object(config, 'SUPABASE_SERVICE_ROLE_KEY', 'synthetic-key'), patch('backend.storage.httpx.Client', side_effect=lambda **kw: original(transport=httpx.MockTransport(respond), **kw)):
            store = SupabaseStorage()
            self.assertEqual(store.put('7/test.pdf', b'fixture', 'application/pdf'), '7/test.pdf')
            self.assertEqual(store.get('7/test.pdf'), b'fixture')
        self.assertIn(('POST', '/storage/v1/object/resumes/7/test.pdf'), calls)
        self.assertIn(('GET', '/storage/v1/object/authenticated/resumes/7/test.pdf'), calls)

    def test_download_requires_ownership(self):
        fixture = audit.BackendHTTPAudit('test_health_and_openapi')
        fixture.setUpClass()
        try:
            fixture.setUp()
            content = fixture.docx()
            uploaded = fixture.upload(content=content).json()
            url = f"/api/resumes/{uploaded['id']}/download"
            self.assertEqual(fixture.client.get(url).status_code, 401)
            self.assertEqual(fixture.client.get(url, headers=fixture.other_headers).status_code, 404)
            self.assertEqual(fixture.get(url).content, content)
        finally:
            fixture.doCleanups()
            fixture.tearDownClass()
