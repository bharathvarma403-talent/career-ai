"""
Career AI FastAPI Application

AI-powered career guidance and resume feedback chatbot backend.
"""

import os
import uuid
import tempfile
from pathlib import Path
import logging
import json
import secrets
import urllib.request
from datetime import datetime, timedelta, timezone
from typing import List, Optional, Dict, Any

from fastapi import FastAPI, HTTPException, Depends, UploadFile, File, Query, Request, status as status_codes
from fastapi.exceptions import RequestValidationError
from fastapi.exception_handlers import request_validation_exception_handler
from backend.google_identity import verify_google_identity, InvalidGoogleIdentity, GoogleIdentityUnavailable
from backend.schemas import AnalysisPayload
from backend.config import CORS_ORIGINS
from fastapi.security import OAuth2PasswordBearer
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import JSONResponse, Response
from backend.storage import get_storage, StorageUnavailable
from backend.uploads import read_validated_upload
from sqlalchemy import func, text
from sqlalchemy.exc import IntegrityError, OperationalError
from sqlalchemy.orm import Session
from pydantic import EmailStr
import jwt
import bcrypt

from backend.database import engine, SessionLocal, init_db, database_error_reason
from backend.models import (
    User, UserProfile, Resume, ResumeAnalysis, ResumeIssue,
    Skill, UserSkill, SkillGap, CareerRecommendation,
    ChatConversation, ChatMessage
)
from backend.schemas import (
    UserRegister, UserLogin, GoogleAuthRequest, PasswordSetup, UserLoginResponse, UserProfileCreate,
    UserProfileUpdate, UserProfileResponse, ResumeUpload,
    ResumeResponse, ResumeAnalysisResponse, SkillBase,
    SkillCreate, SkillResponse, UserSkillBase, UserSkillCreate,
    UserSkillResponse, SkillGapCreate, SkillGapResponse, SkillGapAnalyzeRequest,
    CareerRecommendationCreate, CareerRecommendationResponse, CareerRecommendationRequest,
    ChatMessageCreate, ChatMessageResponse, ChatConversationResponse
)
from backend.config import (
    APP_ENV, SECRET_KEY, ALGORITHM, ACCESS_TOKEN_EXPIRE_MINUTES,
    GEMINI_API_KEY, GEMINI_MODEL, UPLOAD_DIR, GOOGLE_CLIENT_ID
)
from backend.ai import analyze_resume_file, build_fallback_analysis, detect_resume_sections

# Deployed databases use Alembic migrations.
if APP_ENV == 'development':
    init_db()

# Setup logging
logging.basicConfig(level=logging.INFO)
logger = logging.getLogger(__name__)

# Create FastAPI app
app = FastAPI(
    title="Career AI API",
    description="AI-powered career guidance and resume feedback chatbot",
    version="1.0.0"
)

@app.exception_handler(OperationalError)
async def database_unavailable(request: Request, exc: OperationalError):
    logger.error("Database unavailable: %s", database_error_reason(exc))
    return JSONResponse(status_code=503, content={"detail": "Database unavailable. Please retry."})


@app.exception_handler(RequestValidationError)
async def invalid_auth_input(request: Request, exc: RequestValidationError):
    if request.url.path in ("/api/auth/google", "/api/auth/google/link"):
        status = 403 if request.url.path.endswith("/link") else 401
        return JSONResponse(status_code=status, content={"detail": "A valid Google ID token is required"})
    if request.url.path == "/api/auth/password":
        return JSONResponse(status_code=422, content={"detail": "Choose a password of at least 6 characters and at most 72 UTF-8 bytes."})
    return await request_validation_exception_handler(request, exc)

# CORS configuration
app.add_middleware(
    CORSMiddleware,
    allow_origins=CORS_ORIGINS,
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

# OAuth2 Scheme for Bearer Token
oauth2_scheme = OAuth2PasswordBearer(tokenUrl="/api/auth/login", auto_error=False)

# Database dependency
def get_db():
    db = SessionLocal()
    try:
        yield db
    finally:
        db.close()


# --- Authentication Helpers ---

# The prefix records that the unverified password identity was claimed by its
# mailbox owner. Keep requiring post-link sessions even after password setup.
PASSWORD_PENDING = "google-claimed:pending:"
PASSWORD_ENABLED = "google-claimed:enabled:"

def verify_password(plain_password: str, hashed_password: str) -> bool:
    """Verify a password against its bcrypt hash."""
    try:
        return bcrypt.checkpw(plain_password.encode('utf-8'), hashed_password.encode('utf-8'))
    except Exception:
        return False

def hash_password(password: str) -> str:
    """Hash password using bcrypt."""
    return bcrypt.hashpw(password.encode('utf-8'), bcrypt.gensalt()).decode('utf-8')

def authenticate_user(email: str, password: str, db: Session) -> Optional[User]:
    """Authenticate a user by email and password."""
    user = db.query(User).filter(User.email == email).first()
    if not user:
        return None
    if user.hashed_password.startswith(PASSWORD_PENDING):
        return None
    if verify_password(password, user.hashed_password.removeprefix(PASSWORD_ENABLED)):
        return user
    return None

def create_access_token(subject: str = None, expires_minutes: int = ACCESS_TOKEN_EXPIRE_MINUTES, **kwargs) -> str:
    """Create a JWT access token standardizing the user ID string in sub."""
    sub_val = str(kwargs.get("sub", subject))
    now = datetime.now(timezone.utc)
    expire = now + timedelta(minutes=expires_minutes)
    to_encode = {"exp": expire, "iat": now, "sub": sub_val}
    if kwargs.get("google_sub"):
        to_encode["google_sub"] = kwargs["google_sub"]
    encoded_jwt = jwt.encode(to_encode, SECRET_KEY, algorithm=ALGORITHM)
    return encoded_jwt

def decode_token(token: str) -> Optional[dict]:
    """Decode and validate a JWT token."""
    try:
        payload = jwt.decode(token, SECRET_KEY, algorithms=[ALGORITHM])
        return payload
    except Exception:
        return None

def get_current_user(token: Optional[str] = Depends(oauth2_scheme), db: Session = Depends(get_db)) -> User:
    """Get the current authenticated user from JWT Bearer token."""
    if not token:
        raise HTTPException(
            status_code=status_codes.HTTP_401_UNAUTHORIZED,
            detail="Missing authentication credentials",
            headers={"WWW-Authenticate": "Bearer"},
        )
    payload = decode_token(token)
    if payload is None:
        raise HTTPException(
            status_code=status_codes.HTTP_401_UNAUTHORIZED,
            detail="Invalid or expired token",
            headers={"WWW-Authenticate": "Bearer"},
        )
    
    sub_val = payload.get("sub")
    if sub_val is None:
        raise HTTPException(
            status_code=status_codes.HTTP_401_UNAUTHORIZED,
            detail="Malformed token payload",
            headers={"WWW-Authenticate": "Bearer"},
        )
    
    user = None
    try:
        user_id = int(sub_val)
        user = db.query(User).filter(User.id == user_id).first()
    except (ValueError, TypeError):
        pass

    if user is None:
        user = db.query(User).filter(User.email == str(sub_val)).first()

    if user is None:
        raise HTTPException(
            status_code=status_codes.HTTP_404_NOT_FOUND,
            detail="User not found"
        )
    if not user.is_active:
        raise HTTPException(
            status_code=status_codes.HTTP_400_BAD_REQUEST,
            detail="Inactive user account"
        )
    if user.hashed_password.startswith((PASSWORD_PENDING, PASSWORD_ENABLED)):
        if not user.google_sub or payload.get("google_sub") != user.google_sub:
            raise HTTPException(401, "Please sign in again.")
    return user


# --- Authentication Routes ---

@app.post("/api/auth/register", response_model=UserLoginResponse)
def register(user_data: UserRegister, db: Session = Depends(get_db)):
    """Register a new user."""
    # Check if user already exists
    existing_user = db.query(User).filter(func.lower(User.email) == user_data.email.lower()).first()
    if existing_user:
        raise HTTPException(
            status_code=status_codes.HTTP_400_BAD_REQUEST,
            detail="Email already registered"
        )
    
    if len(user_data.password) < 6:
        raise HTTPException(
            status_code=status_codes.HTTP_400_BAD_REQUEST,
            detail="Password must be at least 6 characters long"
        )

    # Hash password
    hashed_pw = hash_password(user_data.password)
    
    # Create user
    new_user = User(
        email=user_data.email,
        hashed_password=hashed_pw
    )
    db.add(new_user)
    db.commit()
    db.refresh(new_user)
    
    # Create associated user profile
    profile = UserProfile(user_id=new_user.id)
    db.add(profile)
    db.commit()
    
    # Create access token with user ID
    access_token = create_access_token(subject=str(new_user.id))
    
    return UserLoginResponse(
        access_token=access_token,
        token_type="bearer",
        user_id=new_user.id,
        email=new_user.email
    )

@app.post("/api/auth/login", response_model=UserLoginResponse)
def login(user_data: UserLogin, db: Session = Depends(get_db)):
    """Login user."""
    user = authenticate_user(user_data.email, user_data.password, db)
    if not user or not user.is_active:
        raise HTTPException(
            status_code=status_codes.HTTP_401_UNAUTHORIZED,
            detail="Incorrect email or password"
        )
    
    access_token = create_access_token(subject=str(user.id), google_sub=user.google_sub)
    
    return UserLoginResponse(
        access_token=access_token,
        token_type="bearer",
        user_id=user.id,
        email=user.email
    )

@app.post("/api/auth/google", response_model=UserLoginResponse)
def google_auth(auth_data: GoogleAuthRequest, db: Session = Depends(get_db)):
    return sign_in_with_google(auth_data, db)


@app.post("/api/auth/google/link", response_model=UserLoginResponse)
def link_google(auth_data: GoogleAuthRequest, current_user: User = Depends(get_current_user),
                db: Session = Depends(get_db)):
    return sign_in_with_google(auth_data, db, link_user_id=current_user.id)


def sign_in_with_google(auth_data: GoogleAuthRequest, db: Session, link_user_id: Optional[int] = None):
    try:
        identity = verify_google_identity(auth_data.credential, GOOGLE_CLIENT_ID)
    except InvalidGoogleIdentity:
        raise HTTPException(status_code=403 if link_user_id is not None else 401,
                            detail="Invalid Google ID token") from None
    except GoogleIdentityUnavailable:
        raise HTTPException(status_code=503, detail="Google sign-in is unavailable. Please retry.") from None
    except Exception:
        raise HTTPException(status_code=503, detail="Google verification is unavailable. Please retry.") from None

    email = identity["email"].lower()
    subject = identity["sub"]
    user = db.query(User).filter(User.google_sub == subject).first()
    if user and link_user_id is not None and user.id != link_user_id:
        raise HTTPException(403, "This Google account is linked to a different CareerAI account.")
    if not user:
        # Serialize first-time links so two Google identities cannot replace each other.
        matches = (db.query(User).filter(func.lower(User.email) == email)
                   .with_for_update().populate_existing().limit(2).all())
        if len(matches) > 1:
            raise HTTPException(403, "Multiple CareerAI accounts match this address. Contact support to resolve the duplicate.")
        if link_user_id is not None and (not matches or matches[0].id != link_user_id):
            raise HTTPException(403, "Choose the Google account matching your CareerAI email.")
        if matches:
            user = matches[0]
            if not user.is_active:
                raise HTTPException(403, "Inactive user account")
            if user.google_sub and user.google_sub != subject:
                raise HTTPException(403, "This account is already linked to another Google identity.")
            if not user.google_sub:
                # Google vouches for current Gmail and hosted Workspace mailboxes.
                # Other Google accounts may have verified an external address long ago.
                hosted_domain = identity.get("hd")
                authoritative = email.endswith("@gmail.com") or (
                    isinstance(hosted_domain, str) and bool(hosted_domain.strip())
                )
                if not authoritative and link_user_id is None:
                    raise HTTPException(403, "Connect this Google account from your signed-in CareerAI profile first.")
                if not user.email_verified:
                    user.hashed_password = PASSWORD_PENDING + user.hashed_password
                user.google_sub = subject
                user.email_verified = True
        else:
            user = User(email=email, hashed_password=hash_password(secrets.token_urlsafe(32)),
                        google_sub=subject, email_verified=True)
            user.profile = UserProfile(full_name=identity.get("name") or email.split("@")[0].title())
            db.add(user)
        try:
            db.commit()
        except IntegrityError:
            db.rollback()
            user = db.query(User).filter(User.google_sub == subject).first()
            if not user or (link_user_id is not None and user.id != link_user_id):
                raise HTTPException(403, "The account changed. Please start Google sign-in again.") from None

    if not user.is_active:
        raise HTTPException(status_code=403, detail="Inactive user account")
    access_token = create_access_token(subject=str(user.id), google_sub=subject)

    return UserLoginResponse(
        access_token=access_token,
        token_type="bearer",
        user_id=user.id,
        email=user.email
    )

@app.get("/api/auth/sign-in-methods")
def sign_in_methods(current_user: User = Depends(get_current_user)):
    return {"google_linked": bool(current_user.google_sub),
            "password_setup_available": current_user.hashed_password.startswith(PASSWORD_PENDING)}


@app.post("/api/auth/password", status_code=204)
def enable_password(data: PasswordSetup, current_user: User = Depends(get_current_user),
                    db: Session = Depends(get_db), token: str = Depends(oauth2_scheme)):
    claims = decode_token(token)
    if not claims or claims.get("iat", 0) < datetime.now(timezone.utc).timestamp() - 600:
        raise HTTPException(403, "Sign in with Google again to set your password.")
    user = db.query(User).filter(User.id == current_user.id).with_for_update().populate_existing().one()
    if (not user.is_active or not user.google_sub or claims.get("google_sub") != user.google_sub
            or not user.hashed_password.startswith(PASSWORD_PENDING)):
        raise HTTPException(403, "Password setup is unavailable for this session.")
    if verify_password(data.password, user.hashed_password.removeprefix(PASSWORD_PENDING)):
        raise HTTPException(400, "Choose a different password from your old one.")
    user.hashed_password = PASSWORD_ENABLED + hash_password(data.password)
    db.commit()
    return Response(status_code=204)


@app.get("/api/auth/me", response_model=UserProfileResponse)
def me(current_user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    """Get current user profile."""
    profile = db.query(UserProfile).filter(UserProfile.user_id == current_user.id).first()
    if not profile:
        profile = UserProfile(user_id=current_user.id)
        db.add(profile)
        db.commit()
        db.refresh(profile)
    return profile


# --- Profile Routes ---

@app.get("/api/profile", response_model=UserProfileResponse)
def get_profile(current_user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    """Get current user's profile."""
    profile = db.query(UserProfile).filter(UserProfile.user_id == current_user.id).first()
    if not profile:
        profile = UserProfile(user_id=current_user.id)
        db.add(profile)
        db.commit()
        db.refresh(profile)
    return profile

@app.put("/api/profile", response_model=UserProfileResponse)
def update_profile(
    profile_data: UserProfileUpdate,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db)
):
    """Update user profile."""
    profile = db.query(UserProfile).filter(UserProfile.user_id == current_user.id).first()
    if not profile:
        profile = UserProfile(user_id=current_user.id)
        db.add(profile)
        db.commit()
        db.refresh(profile)
    
    for field, value in profile_data.model_dump(exclude_unset=True).items():
        setattr(profile, field, value)
    if "technical_skills" in profile_data.model_fields_set:
        db.query(SkillGap).filter(SkillGap.profile_id == profile.id).delete()
        db.query(CareerRecommendation).filter(CareerRecommendation.profile_id == profile.id).delete()

    db.commit()
    db.refresh(profile)
    return profile


# --- Resume Routes ---

def validate_file_type(filename: str) -> bool:
    """Validate that the file has an allowed extension."""
    allowed_extensions = {"pdf", "docx"}
    ext = filename.rsplit(".", 1)[-1].lower() if "." in filename else ""
    return ext in allowed_extensions

@app.post("/api/resumes/upload", response_model=ResumeResponse)
def upload_resume(
    file: UploadFile = File(...),
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db)
):
    """Upload a resume file and trigger analysis."""
    user_id = current_user.id
    # End the read-only authentication transaction before file and network I/O.
    db.rollback()
    original_name, file_ext, content = read_validated_upload(file)
    secure_filename = f"{uuid.uuid4().hex}.{file_ext}"
    media_type = 'application/pdf' if file_ext == 'pdf' else 'application/vnd.openxmlformats-officedocument.wordprocessingml.document'
    storage = get_storage()
    key = f"{user_id}/{secure_filename}"
    try:
        saved_file_path = storage.put(key, content, media_type)
    except StorageUnavailable:
        raise HTTPException(503, 'Resume storage unavailable. Please retry.') from None

    resume = Resume(
        user_id=user_id,
        filename=secure_filename,
        original_name=original_name,
        file_path=saved_file_path,
        file_type=file_ext,
        file_size=len(content),
        status="processing"
    )
    db.add(resume)
    db.flush()
    resume_id = resume.id
    # Keep the generated fields without refreshing the row after commit.
    db.expunge(resume)
    db.commit()

    try:
        api_key = GEMINI_API_KEY or os.getenv("GEMINI_API_KEY")
        with tempfile.TemporaryDirectory(prefix='careerai-analysis-') as directory:
            analysis_path = Path(directory) / secure_filename
            analysis_path.write_bytes(content)
            analysis_result = AnalysisPayload.model_validate(analyze_resume_file(str(analysis_path), api_key)).model_dump()
        
        analysis = ResumeAnalysis(user_id=user_id, resume_id=resume_id, **analysis_result)
        for mistake in analysis_result["detected_mistakes"] or []:
            analysis.issues.append(ResumeIssue(
                category=mistake.get("category", "other"),
                message=mistake.get("message", ""),
                severity=mistake.get("severity", "medium"),
                suggestion=mistake.get("suggestion", "")
            ))

        # Publish the analysis, its issues and the processed state atomically.
        resume.status = "processed"
        db.add_all([resume, analysis])
        db.flush()
        db.expunge(resume)
        db.commit()
    except Exception:
        logger.error("Resume analysis failed")
        db.rollback()
        db.query(Resume).filter(
            Resume.id == resume_id, Resume.user_id == user_id, Resume.status == "processing"
        ).update({Resume.status: "error"}, synchronize_session=False)
        db.commit()
        raise HTTPException(503, "Resume analysis unavailable. Please retry.") from None
    
    return resume

@app.get("/api/resumes/{resume_id}/download")
def download_resume(resume_id: int, current_user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    resume = db.query(Resume.file_path, Resume.file_type, Resume.filename).filter(
        Resume.id == resume_id, Resume.user_id == current_user.id
    ).first()
    if not resume:
        raise HTTPException(404, 'Resume not found')
    db.rollback()
    try:
        content = get_storage().get(resume.file_path)
    except StorageUnavailable:
        raise HTTPException(503, 'Resume download unavailable. Please retry.') from None
    return Response(content, media_type='application/pdf' if resume.file_type == 'pdf' else 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
                    headers={'Content-Disposition': f'attachment; filename="{resume.filename}"', 'Cache-Control': 'private, no-store'})


@app.get("/api/resumes", response_model=List[ResumeResponse])
def list_resumes(offset: int = Query(0, ge=0), limit: int = Query(20, ge=1, le=100),
                 current_user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    return db.query(Resume).filter(Resume.user_id == current_user.id).order_by(
        Resume.created_at.desc(), Resume.id.desc()).offset(offset).limit(limit).all()


@app.get("/api/resumes/{resume_id}/analysis", response_model=ResumeAnalysisResponse)
def get_resume_analysis(
    resume_id: int,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db)
):
    """Get resume analysis results."""
    result = db.query(Resume.id, ResumeAnalysis).outerjoin(
        ResumeAnalysis,
        (ResumeAnalysis.resume_id == Resume.id) & (ResumeAnalysis.user_id == Resume.user_id),
    ).filter(Resume.id == resume_id, Resume.user_id == current_user.id).first()
    if result is None:
        raise HTTPException(status_code=status_codes.HTTP_404_NOT_FOUND, detail="Resume not found")
    _, analysis = result
    if analysis is None:
        raise HTTPException(
            status_code=status_codes.HTTP_404_NOT_FOUND,
            detail="Analysis not yet ready or failed for this resume"
        )
    
    return analysis

@app.get("/api/analyses/history", response_model=List[ResumeAnalysisResponse])
def get_analysis_history(
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db)
):
    """Get analysis history for the user."""
    analyses = db.query(ResumeAnalysis).filter(
        ResumeAnalysis.user_id == current_user.id
    ).order_by(ResumeAnalysis.created_at.desc()).all()
    return analyses


# --- Skill Routes ---

@app.get("/api/skills", response_model=List[SkillResponse])
def list_skills(
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db)
):
    """List user's skills."""
    profile = db.query(UserProfile).filter(UserProfile.user_id == current_user.id).first()
    if not profile:
        return []
    
    user_skills = db.query(UserSkill).filter(UserSkill.profile_id == profile.id).all()
    skills = []
    for us in user_skills:
        skill = db.query(Skill).filter(Skill.id == us.skill_id).first()
        if skill:
            skills.append({
                "id": skill.id,
                "name": skill.name,
                "category": skill.category,
                "proficiency": us.proficiency,
                "years_experience": us.years_experience
            })
    return skills

@app.post("/api/skills", response_model=SkillResponse)
def add_skill(
    skill_data: SkillCreate,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db)
):
    """Add a skill to user profile."""
    profile = db.query(UserProfile).filter(UserProfile.user_id == current_user.id).first()
    if not profile:
        profile = UserProfile(user_id=current_user.id)
        db.add(profile)
        db.commit()
        db.refresh(profile)

    skill = db.query(Skill).filter(Skill.name.ilike(skill_data.name)).first()
    if not skill:
        skill = Skill(name=skill_data.name, category=skill_data.category)
        db.add(skill)
        db.commit()
        db.refresh(skill)
    
    # Check if user already has this skill
    user_skill = db.query(UserSkill).filter(
        UserSkill.profile_id == profile.id,
        UserSkill.skill_id == skill.id
    ).first()
    
    if not user_skill:
        user_skill = UserSkill(
            profile_id=profile.id,
            skill_id=skill.id,
            proficiency="intermediate"
        )
        db.add(user_skill)
        db.commit()
    
    return skill


# --- Skill Gap Analysis Routes ---

ROLE_CORE_SKILLS = {
    "ai / machine learning engineer": ["python", "pytorch", "vector dbs", "rag pipelines", "docker", "system design", "fastapi"],
    "machine learning engineer": ["python", "pytorch", "vector dbs", "rag pipelines", "docker", "system design"],
    "senior full-stack engineer": ["react", "typescript", "python", "fastapi", "postgresql", "docker", "microservices", "ci/cd"],
    "full-stack engineer": ["react", "typescript", "python", "fastapi", "postgresql", "docker", "git"],
    "cloud solutions architect": ["aws", "gcp", "terraform", "kubernetes", "security architecture", "cost optimization", "docker"],
    "devops & platform engineer": ["docker", "kubernetes", "ci/cd", "linux", "aws", "terraform", "monitoring"],
    "devops engineer": ["docker", "kubernetes", "ci/cd", "linux", "aws", "terraform", "monitoring"],
    "frontend specialist": ["javascript", "react", "html/css", "typescript", "responsive design", "tailwind", "performance", "git"],
    "frontend developer": ["javascript", "react", "html/css", "typescript", "responsive design", "tailwind", "git"],
    "data engineer": ["python", "sql", "spark", "kafka", "postgresql", "data pipelines", "airflow"],
    "data scientist": ["python", "statistics", "machine learning", "sql", "pandas", "data visualization", "scikit-learn"],
    "backend developer": ["python", "fastapi", "sql", "postgresql", "docker", "apis", "system design", "git"],
    "software engineer": ["python", "javascript", "git", "sql", "docker", "api design", "testing", "algorithms"],
    "product manager": ["product strategy", "roadmap planning", "user research", "agile", "analytics", "stakeholder management"]
}

SKILL_ALIASES = {"js": "javascript", "ts": "typescript", "postgres": "postgresql", "k8s": "kubernetes", "amazon web services": "aws"}

def normalize_skill(value):
    key = value.strip().lower()
    return SKILL_ALIASES.get(key, key)

def role_requirements(role):
    import re
    normalize = lambda value: re.sub(r"[^a-z0-9]+", " ", value.lower()).strip()
    key = normalize(role)
    return next((skills for name, skills in ROLE_CORE_SKILLS.items() if normalize(name) == key),
                ["core fundamentals", "git", "testing", "communication"])

def skill_weight(skill, required):
    return 2 if skill in required[:4] else 1

@app.post("/api/skill-gaps/analyze", response_model=List[SkillGapResponse])
def analyze_skill_gaps(
    target_role: Optional[str] = Query(None),
    body_data: Optional[SkillGapAnalyzeRequest] = None,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db)
):
    """Analyze skill gaps for a target role dynamically."""
    role = target_role or (body_data.target_role if body_data else None) or "Software Engineer"
    
    profile = db.query(UserProfile).filter(UserProfile.user_id == current_user.id).first()
    if not profile:
        profile = UserProfile(user_id=current_user.id)
        db.add(profile)
        db.commit()
        db.refresh(profile)
        
    user_skills = set()
    # From technical_skills list in profile
    if profile.technical_skills and isinstance(profile.technical_skills, list):
        for s in profile.technical_skills:
            if isinstance(s, str):
                user_skills.add(normalize_skill(s)) if s.strip() else None
    
    # From user_skills table
    db_skills = db.query(UserSkill).filter(UserSkill.profile_id == profile.id).all()
    for us in db_skills:
        sk = db.query(Skill).filter(Skill.id == us.skill_id).first()
        if sk:
            user_skills.add(normalize_skill(sk.name)) if sk.name.strip() else None
    
    required_skills = role_requirements(role)

    gaps = []
    for skill in required_skills:
        has_skill = normalize_skill(skill) in user_skills
        if has_skill:
            gaps.append({
                "skill_name": skill.title(),
                "current_status": "possessed",
                "gap_description": f"Verified in your profile skills",
                "priority": "low",
                "recommended_learning": "Advanced project application & system architecture"
            })
        else:
            gaps.append({
                "skill_name": skill.title(),
                "current_status": "missing",
                "gap_description": f"Key requirement for {role} but not found in profile",
                "priority": "high",
                "recommended_learning": f"Foundational course or hands-on implementation project in {skill.title()}"
            })

    saved_gaps = []
    for gap in gaps:
        existing = db.query(SkillGap).filter(
            SkillGap.profile_id == profile.id,
            SkillGap.target_role == role,
            SkillGap.skill_name == gap["skill_name"]
        ).first()
        
        if not existing:
            rec = SkillGap(
                profile_id=profile.id,
                target_role=role,
                skill_name=gap["skill_name"],
                current_status=gap["current_status"],
                gap_description=gap["gap_description"],
                priority=gap["priority"],
                recommended_learning=gap["recommended_learning"]
            )
            db.add(rec)
            db.commit()
            db.refresh(rec)
        else:
            rec = existing
            for field, value in gap.items():
                setattr(rec, field, value)
            db.commit()
            db.refresh(rec)

        saved_gaps.append(rec)
        
    return saved_gaps

@app.get("/api/skill-gaps", response_model=List[SkillGapResponse])
def get_user_skill_gaps(
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db)
):
    """Get all saved skill gaps for current user."""
    profile = db.query(UserProfile).filter(UserProfile.user_id == current_user.id).first()
    if not profile:
        return []
    return db.query(SkillGap).filter(SkillGap.profile_id == profile.id).all()


# --- Career Recommendation Routes ---

def generate_personalized_recommendation(target_role: str, profile: UserProfile, db: Session) -> Dict[str, Any]:
    """Generate dynamic career recommendation combining user profile and AI/deterministic logic."""
    target_role = target_role or "Software Engineer"
    role_lower = target_role.lower()

    # Extract user's technical skills
    user_skills = []
    if profile.technical_skills and isinstance(profile.technical_skills, list):
        user_skills.extend([normalize_skill(s) for s in profile.technical_skills if isinstance(s, str) and s.strip()])
    
    db_skills = db.query(UserSkill).filter(UserSkill.profile_id == profile.id).all()
    for us in db_skills:
        sk = db.query(Skill).filter(Skill.id == us.skill_id).first()
        if sk:
            user_skills.append(normalize_skill(sk.name)) if sk.name.strip() else None
    user_skills = list(set(user_skills))

    # Check for recent resume analysis
    recent_analysis = db.query(ResumeAnalysis).filter(ResumeAnalysis.user_id == profile.user_id).order_by(ResumeAnalysis.created_at.desc()).first()

    required = role_requirements(target_role)

    if not user_skills:
        return {
            "match_percentage": 0.0,
            "reason": f"No skills registered in your profile. Add your technical skills in your Profile to calculate an accurate role match score for {target_role}.",
            "existing_skills": [],
            "missing_skills": [m.title() for m in required],
            "learning_priorities": [f"Learn {m.title()}" for m in required[:3]],
            "project_suggestions": [
                f"Build a foundational project targeting {target_role} skills like {required[0]}"
            ],
            "next_steps": "Navigate to the Profile page to add your verified technical skills, then re-run recommendation analysis."
        }

    matched = [s for s in required if normalize_skill(s) in user_skills]
    missing = [s for s in required if s not in matched]

    overlap_ratio = sum(skill_weight(s, required) for s in matched) / sum(skill_weight(s, required) for s in required)
    match_percentage = round(overlap_ratio * 100, 1)
    
    reason = (
        f"Based on your profile with {len(user_skills)} registered skills "
        f"({', '.join(user_skills[:4]) if user_skills else 'general technical background'}), "
        f"you demonstrate {len(matched)} of {len(required)} primary competencies for {target_role}. "
        f"Must-have skills ({', '.join(required[:4])}) count twice; other listed requirements count once."
    )
    if recent_analysis and recent_analysis.overall_score:
        reason += f" Your resume reflects an indicative quality score of {recent_analysis.overall_score}/100."

    return {
        "match_percentage": match_percentage,
        "reason": reason,
        "existing_skills": [m.title() for m in matched],
        "missing_skills": [m.title() for m in missing],
        "learning_priorities": [f"Deep dive into {m.title()}" for m in missing[:3]] if missing else ["Portfolio optimization", "Mock technical interviews"],
        "project_suggestions": [
            f"Build an end-to-end {target_role} project featuring {missing[0] if missing else 'production CI/CD'}",
            f"Design an open-source tool demonstrating clean code in {matched[0] if matched else 'core languages'}"
        ],
        "next_steps": f"Work through the missing skills priority list, update your resume with quantifiable metrics, and practice domain interviews."
    }

@app.post("/api/career/recommendations", response_model=CareerRecommendationResponse)
def create_career_recommendation(
    target_role: Optional[str] = Query(None),
    body_data: Optional[CareerRecommendationRequest] = None,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db)
):
    """Generate and save career recommendations for a target role."""
    profile = db.query(UserProfile).filter(UserProfile.user_id == current_user.id).first()
    if not profile:
        profile = UserProfile(user_id=current_user.id)
        db.add(profile)
        db.commit()
        db.refresh(profile)
    
    role = target_role or (body_data.target_role if body_data else None) or "Software Engineer"
    rec_data = generate_personalized_recommendation(role, profile, db)
    
    rec = CareerRecommendation(
        profile_id=profile.id,
        target_role=role,
        match_percentage=rec_data.get("match_percentage"),
        reason=rec_data.get("reason"),
        existing_skills=rec_data.get("existing_skills"),
        missing_skills=rec_data.get("missing_skills"),
        learning_priorities=rec_data.get("learning_priorities"),
        project_suggestions=rec_data.get("project_suggestions"),
        next_steps=rec_data.get("next_steps")
    )
    db.add(rec)
    db.commit()
    db.refresh(rec)
    return rec

@app.get("/api/career/recommendations", response_model=List[CareerRecommendationResponse])
def get_career_recommendations(
    target_role: Optional[str] = Query(None),
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db)
):
    """Get career recommendations for user, creating a new recommendation if requested."""
    profile = db.query(UserProfile).filter(UserProfile.user_id == current_user.id).first()
    if not profile:
        profile = UserProfile(user_id=current_user.id)
        db.add(profile)
        db.commit()
        db.refresh(profile)

    if target_role:
        # Generate new one
        new_rec = create_career_recommendation(target_role=target_role, current_user=current_user, db=db)
        return [new_rec]

    # Return existing recommendations or generate default
    all_recs = db.query(CareerRecommendation).filter(
        CareerRecommendation.profile_id == profile.id
    ).order_by(CareerRecommendation.created_at.desc()).all()
    
    if not all_recs:
        default_role = "Software Engineer"
        if profile.desired_job_roles and isinstance(profile.desired_job_roles, list) and len(profile.desired_job_roles) > 0:
            default_role = profile.desired_job_roles[0]
        gen = create_career_recommendation(target_role=default_role, current_user=current_user, db=db)
        return [gen]

    return all_recs


# --- Chat Routes ---

@app.get("/api/chat/conversations", response_model=List[ChatConversationResponse])
def list_conversations(
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db)
):
    """List all chat conversations for the current user."""
    conversations = db.query(ChatConversation).filter(
        ChatConversation.user_id == current_user.id
    ).order_by(ChatConversation.created_at.desc()).all()
    
    results = []
    for conv in conversations:
        msg_count = db.query(ChatMessage).filter(ChatMessage.conversation_id == conv.id).count()
        results.append(ChatConversationResponse(
            id=conv.id,
            user_id=conv.user_id,
            title=conv.title or "Conversation",
            created_at=conv.created_at,
            message_count=msg_count
        ))
    return results

@app.post("/api/chat/conversations", response_model=ChatConversationResponse)
def create_chat_conversation(
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db)
):
    """Create a new chat conversation."""
    conversation = ChatConversation(user_id=current_user.id, title="New Conversation")
    db.add(conversation)
    db.commit()
    db.refresh(conversation)
    
    return ChatConversationResponse(
        id=conversation.id,
        user_id=current_user.id,
        title=conversation.title,
        created_at=conversation.created_at,
        message_count=0
    )

@app.get("/api/chat/conversations/{conversation_id}/messages", response_model=List[ChatMessageResponse])
def get_conversation_messages(
    conversation_id: int,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db)
):
    """Get message history for a conversation."""
    conv = db.query(ChatConversation).filter(
        ChatConversation.id == conversation_id,
        ChatConversation.user_id == current_user.id
    ).first()
    if not conv:
        raise HTTPException(
            status_code=status_codes.HTTP_404_NOT_FOUND,
            detail="Conversation not found"
        )
    return db.query(ChatMessage).filter(ChatMessage.conversation_id == conversation_id).order_by(ChatMessage.timestamp.asc()).all()

@app.post("/api/chat/conversations/{conversation_id}/messages", response_model=ChatMessageResponse)
def send_message(
    conversation_id: int,
    message_data: ChatMessageCreate,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db)
):
    """Send a message in a conversation and receive an advisor reply."""
    conversation = db.query(ChatConversation).filter(
        ChatConversation.id == conversation_id,
        ChatConversation.user_id == current_user.id
    ).first()
    
    if not conversation:
        raise HTTPException(
            status_code=status_codes.HTTP_404_NOT_FOUND,
            detail="Conversation not found"
        )
    
    ai_reply_text = generate_ai_chat_reply(conversation_id, message_data.content, current_user, db)

    # Save user message
    user_message = ChatMessage(
        conversation_id=conversation_id,
        role="user",
        content=message_data.content
    )
    db.add(user_message)
    db.commit()
    db.refresh(user_message)
    
    
    # Save assistant message
    ai_message = ChatMessage(
        conversation_id=conversation_id,
        role="assistant",
        content=ai_reply_text
    )
    db.add(ai_message)
    db.commit()
    db.refresh(ai_message)
    
    # Update title from first message
    if conversation.title in ("New Conversation", "New conversation"):
        title_snippet = message_data.content[:45] + "..." if len(message_data.content) > 45 else message_data.content
        conversation.title = title_snippet
        db.commit()
        
    return ai_message

def generate_ai_chat_reply(
    conversation_id: int,
    user_message: str,
    current_user: User,
    db: Session
) -> str:
    """Generate contextual career advice using Gemini or fallback."""
    profile = db.query(UserProfile).filter(UserProfile.user_id == current_user.id).first()
    recent_resume = db.query(Resume).filter(Resume.user_id == current_user.id).order_by(Resume.created_at.desc()).first()
    analysis = None
    if recent_resume:
        analysis = db.query(ResumeAnalysis).filter(ResumeAnalysis.resume_id == recent_resume.id).first()
        
    skill_gaps = []
    if profile:
        skill_gaps = db.query(SkillGap).filter(SkillGap.profile_id == profile.id).limit(3).all()
        
    # Get last 4 messages for multi-turn history
    prior_messages = db.query(ChatMessage).filter(
        ChatMessage.conversation_id == conversation_id,
        ChatMessage.content != user_message
    ).order_by(ChatMessage.timestamp.desc()).limit(4).all()
    prior_messages.reverse()

    # Assemble contextual prompt
    context_lines = []
    if profile:
        if profile.full_name:
            context_lines.append(f"Candidate Name: {profile.full_name}")
        if profile.degree:
            context_lines.append(f"Education: {profile.degree} in {profile.specialization or 'general studies'}")
        if profile.technical_skills:
            context_lines.append(f"Technical Skills: {', '.join(profile.technical_skills if isinstance(profile.technical_skills, list) else [str(profile.technical_skills)])}")
        if profile.desired_job_roles:
            context_lines.append(f"Target Roles: {', '.join(profile.desired_job_roles if isinstance(profile.desired_job_roles, list) else [str(profile.desired_job_roles)])}")

    if analysis and analysis.overall_score:
        context_lines.append(f"Resume Overall Score: {analysis.overall_score}/100")
        if analysis.strengths:
            context_lines.append(f"Resume Strengths: {analysis.strengths}")
        if analysis.weaknesses:
            context_lines.append(f"Resume Areas to Improve: {analysis.weaknesses}")

    if skill_gaps:
        gaps_str = ", ".join([f"{g.skill_name} ({g.current_status})" for g in skill_gaps])
        context_lines.append(f"Identified Skill Gaps: {gaps_str}")

    history_lines = []
    for pm in prior_messages:
        history_lines.append(f"{pm.role.title()}: {pm.content}")

    prompt = f"""You are Career AI, an empathetic, highly knowledgeable senior career advisor and technical coach.

Candidate Profile & Context:
{chr(10).join(context_lines) if context_lines else 'No profile information provided yet.'}

Recent Conversation History:
{chr(10).join(history_lines) if history_lines else 'None'}

User Message:
{user_message}

Guidelines:
1. Provide practical, actionable, personalized career guidance.
2. If the user asks about their resume, reference their actual score and feedback where applicable.
3. Keep the answer concise, encouraging, and focused (2-3 paragraphs maximum).
4. Never invent qualifications or experience not present in the profile.
5. Provide text only without raw Markdown code blocks."""

    if not GEMINI_API_KEY:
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


# --- Health Check ---

@app.get("/api/health")
def health_check():
    """Verify the runtime database connection without changing data."""
    with engine.connect() as connection:
        connection.execute(text("SELECT 1"))
    return {"status": "healthy", "message": "Career AI API is running"}


# --- Startup Event ---

@app.on_event("startup")
async def startup():
    """Run on startup."""
    logger.info("Career AI API started successfully.")

if __name__ == "__main__":
    import uvicorn
    uvicorn.run(app, host="0.0.0.0", port=8000)
