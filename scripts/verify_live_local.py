"""Live HTTP checks against the disposable server; never reads local env files."""
import io
import uuid
import requests
from docx import Document
from pypdf import PdfWriter
from pypdf.generic import DictionaryObject, NameObject, DecodedStreamObject

BASE = 'http://127.0.0.1:8000'

def main():
    def request(method, path, **kwargs):
        return requests.request(method, BASE + path, timeout=15, **kwargs)
    suffix = uuid.uuid4().hex
    password = 'DisposableTestPassword123'
    email = f'live-{suffix}@example.com'
    registration = request('POST', '/api/auth/register', json={'email': email, 'password': password})
    assert registration.status_code == 200
    headers = {'Authorization': 'Bearer ' + registration.json()['access_token']}
    profile = {'full_name': 'Synthetic Candidate', 'technical_skills': ['Python', 'JavaScript', 'SQL', 'Git'],
               'desired_job_roles': ['Software Engineer'], 'work_experience': [{'description': 'Built APIs', 'experience_level': 'Senior'}]}
    assert request('PUT', '/api/profile', headers=headers, json=profile).status_code == 200
    login = request('POST', '/api/auth/login', json={'email': email, 'password': password})
    assert login.status_code == 200
    headers = {'Authorization': 'Bearer ' + login.json()['access_token']}
    assert request('GET', '/api/profile', headers=headers).json()['work_experience'] == profile['work_experience']
    other = request('POST', '/api/auth/register', json={'email': f'other-{suffix}@example.com', 'password': password})
    other_headers = {'Authorization': 'Bearer ' + other.json()['access_token']}
    assert request('GET', '/api/profile', headers=other_headers).json()['full_name'] is None
    print('PASS: register, profile persistence after login, account isolation')
    document = Document()
    document.add_paragraph('Synthetic Candidate: Python engineer. Built APIs and reduced latency 20%.')
    docx = io.BytesIO()
    document.save(docx)
    writer = PdfWriter()
    page = writer.add_blank_page(width=612, height=792)
    font = DictionaryObject({NameObject('/Type'): NameObject('/Font'), NameObject('/Subtype'): NameObject('/Type1'), NameObject('/BaseFont'): NameObject('/Helvetica')})
    page[NameObject('/Resources')] = DictionaryObject({NameObject('/Font'): DictionaryObject({NameObject('/F1'): font})})
    stream = DecodedStreamObject()
    stream.set_data(b'BT /F1 12 Tf 50 700 Td (Synthetic Candidate: Python engineer. Built APIs improving latency 20%.) Tj ET')
    page[NameObject('/Contents')] = stream
    pdf = io.BytesIO()
    writer.write(pdf)
    for name, content in [('synthetic.pdf', pdf.getvalue()), ('synthetic.docx', docx.getvalue())]:
        upload = request('POST', '/api/resumes/upload', headers=headers, files={'file': (name, content)})
        assert upload.status_code == 200
        resume_id = upload.json()['id']
        analysis = request('GET', f'/api/resumes/{resume_id}/analysis', headers=headers)
        assert analysis.status_code == 200 and analysis.json()['source'] == 'fallback'
        assert analysis.json()['disclaimer']
        assert request('GET', f'/api/resumes/{resume_id}/download', headers=other_headers).status_code == 404
    assert request('POST', '/api/resumes/upload', headers=headers, files={'file': ('corrupt.pdf', b'not PDF')}).status_code == 422
    print('PASS: valid PDF/DOCX analysis, fallback labels, corrupt upload rejection, download ownership')
    empty = request('POST', '/api/career/recommendations', headers=other_headers, json={'target_role':'Software Engineer'}).json()
    full = request('POST', '/api/career/recommendations', headers=headers, json={'target_role':'Software Engineer'}).json()
    assert empty['match_percentage'] == 0 and empty['existing_skills'] == []
    assert full['match_percentage'] > 0 and 'Pytorch' not in full['missing_skills']
    print('PASS: empty-profile and populated-profile career matching')
    conversation = request('POST', '/api/chat/conversations', headers=headers).json()['id']
    path = f'/api/chat/conversations/{conversation}/messages'
    response = request('POST', path, headers=headers, json={'content':'Help improve my resume'})
    assert response.status_code == 503
    assert not any(m['role'] == 'assistant' for m in request('GET', path, headers=headers).json())
    print('PASS: disabled AI returns 503 with no fabricated assistant message')
    return 0

if __name__ == '__main__':
    raise SystemExit(main())
