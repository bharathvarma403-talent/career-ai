from pathlib import Path
path = Path(__file__).resolve().parents[1] / 'main.py'
s = path.read_text(encoding='utf-8')
s = s.replace('import uuid', 'import uuid\nimport tempfile\nfrom pathlib import Path')
s = s.replace('from fastapi.responses import JSONResponse', 'from fastapi.responses import JSONResponse, Response\nfrom backend.storage import get_storage, StorageUnavailable\nfrom backend.uploads import read_validated_upload')
start = s.index('    if not file.filename or not validate_file_type(file.filename):')
end = s.index('    # Create resume record', start)
s = s[:start] + '''    original_name, file_ext, content = read_validated_upload(file)
    secure_filename = f"{uuid.uuid4().hex}.{file_ext}"
    media_type = 'application/pdf' if file_ext == 'pdf' else 'application/vnd.openxmlformats-officedocument.wordprocessingml.document'
    storage = get_storage()
    key = f"{current_user.id}/{secure_filename}"
    try:
        saved_file_path = storage.put(key, content, media_type)
    except StorageUnavailable:
        raise HTTPException(503, 'Resume storage unavailable. Please retry.') from None

''' + s[end:]
s = s.replace('original_name=file.filename,', 'original_name=original_name,')
s = s.replace('analysis_result = AnalysisPayload.model_validate(analyze_resume_file(saved_file_path, api_key)).model_dump()', '''with tempfile.TemporaryDirectory(prefix='careerai-analysis-') as directory:
            analysis_path = Path(directory) / secure_filename
            analysis_path.write_bytes(content)
            analysis_result = AnalysisPayload.model_validate(analyze_resume_file(str(analysis_path), api_key)).model_dump()''')
s = s.replace('logger.error(f"Error analyzing resume: {str(e)}")', 'logger.error("Resume analysis failed")')
s = s.replace('        resume.status = "error"\n        db.commit()', '        db.rollback()\n        resume.status = "error"\n        db.commit()\n        raise HTTPException(503, "Resume analysis unavailable. Please retry.") from None')
at = s.index('@app.get("/api/resumes",')
s = s[:at] + '''@app.get("/api/resumes/{resume_id}/download")
def download_resume(resume_id: int, current_user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    resume = db.query(Resume).filter(Resume.id == resume_id, Resume.user_id == current_user.id).first()
    if not resume:
        raise HTTPException(404, 'Resume not found')
    try:
        content = get_storage().get(resume.file_path)
    except StorageUnavailable:
        raise HTTPException(503, 'Resume download unavailable. Please retry.') from None
    return Response(content, media_type='application/pdf' if resume.file_type == 'pdf' else 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
                    headers={'Content-Disposition': f'attachment; filename="{resume.filename}"', 'Cache-Control': 'private, no-store'})


''' + s[at:]
path.write_text(s, encoding='utf-8')
