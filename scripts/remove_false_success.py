"""Apply reviewed replacements while retaining existing page presentation."""
from pathlib import Path
import re
root = Path(__file__).resolve().parents[1]
for name, action in [('LoginPage','login'), ('RegisterPage','register')]:
    path = root / f'frontend/src/pages/{name}.tsx'
    source = path.read_text(encoding='utf-8')
    source = source.replace("import GoogleAuthButton", "import { apiRequest, errorMessage, saveSession } from '../lib/api'\nimport type { AuthResponse } from '../lib/api'\nimport GoogleAuthButton")
    start = source.index('    try {')
    end = source.index('    } finally {', start)
    source = source[:start] + f'''    try {{
      const data = await apiRequest<AuthResponse>('/api/auth/{action}', {{
        method: 'POST', body: JSON.stringify({{ email: email.trim(), password }})
      }})
      saveSession(data)
      navigate('/dashboard')
    }} catch (failure) {{
      setError(errorMessage(failure))
''' + source[end:]
    source = re.sub(r'          <div className="pt-2">.*?          </div>', '', source, flags=re.S)
    source = source.replace(', Sparkles', '')
    path.write_text(source, encoding='utf-8')

path = root / 'frontend/src/pages/ResumeUpload.tsx'
source = path.read_text(encoding='utf-8').replace("import { useNavigate }", "import { apiRequest, errorMessage } from '../lib/api'\nimport { useNavigate }")
source = source.replace("  const token = localStorage.getItem('token')\n", '')
source = source.replace("['.pdf', '.docx', '.doc']", "['.pdf', '.docx']")
start = source.index('    try {\n      localStorage.setItem')
end = source.index('    const formData', start)
source = source[:start] + source[end:]
start = source.index("    try {\n      const res = await fetch")
end = source.index('    } finally {', start)
source = source[:start] + '''    try {
      const data = await apiRequest<{id: number; status: string}>('/api/resumes/upload', {method: 'POST', body: formData})
      if (!data || !Number.isInteger(data.id) || data.status !== 'processed') throw new Error('Resume processing failed. Please retry.')
      navigate(`/analysis/${data.id}`)
    } catch (failure) {
      setError(errorMessage(failure))
''' + source[end:]
source = source.replace('    } finally {\n      setUploading(false)', '    } finally {\n      clearTimeout(stageTimer1)\n      clearTimeout(stageTimer2)\n      setUploading(false)')
path.write_text(source, encoding='utf-8')

path = root / 'frontend/src/components/Navbar.tsx'
source = path.read_text(encoding='utf-8')
source = "import { clearSession } from '../lib/api'\n" + source
source = source.replace("    localStorage.removeItem('token')\n    localStorage.removeItem('user_id')\n    localStorage.removeItem('email')", '    clearSession()')
path.write_text(source, encoding='utf-8')

path = root / 'main.py'
source = path.read_text(encoding='utf-8')
source = source.replace('    if not user:\n        raise HTTPException(\n            status_code=status_codes.HTTP_401_UNAUTHORIZED,', '    if not user or not user.is_active:\n        raise HTTPException(\n            status_code=status_codes.HTTP_401_UNAUTHORIZED,', 1)
start = source.index('    # Try calling Gemini', source.index('def generate_ai_chat_reply'))
end = source.index('# --- Health Check ---', start)
source = source[:start] + '''    if not GEMINI_API_KEY:
        raise HTTPException(status_code=503, detail="Career AI is unavailable. Please retry.")
    try:
        import requests
        url = f"https://generativelanguage.googleapis.com/v1beta/models/{GEMINI_MODEL or 'gemini-flash-latest'}:generateContent"
        response = requests.post(url, headers={"x-goog-api-key": GEMINI_API_KEY},
                                 json={"contents": [{"parts": [{"text": prompt}]}]}, timeout=6.0)
        if response.status_code != 200:
            raise ValueError("Provider unavailable")
        reply = response.json()["candidates"][0]["content"]["parts"][0]["text"]
        if not isinstance(reply, str) or not reply.strip():
            raise ValueError("Empty provider response")
        return reply.strip()
    except Exception:
        raise HTTPException(status_code=503, detail="Career AI is unavailable. Please retry.") from None


''' + source[end:]
source = source.replace('    # Save user message\n', '    ai_reply_text = generate_ai_chat_reply(conversation_id, message_data.content, current_user, db)\n\n    # Save user message\n')
source = source.replace('    # Generate AI response\n    ai_reply_text = generate_ai_chat_reply(conversation_id, message_data.content, current_user, db)\n', '')
path.write_text(source, encoding='utf-8')
