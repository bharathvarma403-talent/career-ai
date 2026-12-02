"""Frozen legacy schema; never imports application models."""
from alembic import op
from sqlalchemy import Column, Integer, String, Text, Boolean, DateTime, ForeignKey, JSON, Float
revision = '0001_baseline'
down_revision = None
branch_labels = depends_on = None

def upgrade():
    op.create_table('users',
        Column('id', Integer, primary_key=True, index=True),
        Column('email', String(255), unique=True, nullable=False, index=True),
        Column('hashed_password', String(255), nullable=False),
        Column('is_active', Boolean),
        Column('is_superuser', Boolean),
        Column('created_at', DateTime),
    )
    op.create_table('user_profiles',
        Column('id', Integer, primary_key=True, index=True),
        Column('user_id', Integer, ForeignKey('users.id'), unique=True, nullable=False),
        Column('full_name', String(255)),
        Column('education', Text),
        Column('degree', String(255)),
        Column('specialization', String(255)),
        Column('current_skills', Text),
        Column('technical_skills', JSON),
        Column('soft_skills', JSON),
        Column('work_experience', JSON),
        Column('projects', JSON),
        Column('certifications', JSON),
        Column('interests', JSON),
        Column('preferred_industries', JSON),
        Column('career_goals', Text),
        Column('desired_job_roles', JSON),
    )
    op.create_table('resumes',
        Column('id', Integer, primary_key=True, index=True),
        Column('user_id', Integer, ForeignKey('users.id'), nullable=False),
        Column('filename', String(255), nullable=False),
        Column('original_name', String(255), nullable=False),
        Column('file_path', String(500), nullable=True),
        Column('file_type', String(50), nullable=False),
        Column('file_size', Integer),
        Column('status', String(50)),
        Column('created_at', DateTime),
    )
    op.create_table('resume_analyses',
        Column('id', Integer, primary_key=True, index=True),
        Column('user_id', Integer, ForeignKey('users.id'), nullable=False),
        Column('resume_id', Integer, ForeignKey('resumes.id'), nullable=False),
        Column('overall_score', Float, nullable=True),
        Column('section_scores', JSON, nullable=True),
        Column('detected_mistakes', JSON, nullable=True),
        Column('strengths', Text, nullable=True),
        Column('weaknesses', Text, nullable=True),
        Column('suggestions', Text, nullable=True),
        Column('improved_bullets', JSON, nullable=True),
        Column('section_assessment', JSON, nullable=True),
        Column('created_at', DateTime),
    )
    op.create_table('resume_issues',
        Column('id', Integer, primary_key=True, index=True),
        Column('analysis_id', Integer, ForeignKey('resume_analyses.id'), nullable=False),
        Column('category', String(100), nullable=False),
        Column('message', Text, nullable=False),
        Column('severity', String(20)),
        Column('location', String(255), nullable=True),
        Column('suggestion', Text, nullable=True),
        Column('created_at', DateTime),
    )
    op.create_table('skills',
        Column('id', Integer, primary_key=True, index=True),
        Column('name', String(255), unique=True, nullable=False),
        Column('category', String(100), nullable=True),
        Column('description', Text, nullable=True),
    )
    op.create_table('user_skills',
        Column('id', Integer, primary_key=True, index=True),
        Column('profile_id', Integer, ForeignKey('user_profiles.id'), nullable=False),
        Column('skill_id', Integer, ForeignKey('skills.id'), nullable=False),
        Column('proficiency', String(50), nullable=True),
        Column('years_experience', Integer, nullable=True),
        Column('last_updated', DateTime),
    )
    op.create_table('skill_gaps',
        Column('id', Integer, primary_key=True, index=True),
        Column('profile_id', Integer, ForeignKey('user_profiles.id'), nullable=False),
        Column('target_role', String(255), nullable=False),
        Column('skill_name', String(255), nullable=False),
        Column('current_status', String(50), nullable=False),
        Column('gap_description', Text, nullable=True),
        Column('priority', String(50), nullable=True),
        Column('recommended_learning', Text, nullable=True),
        Column('created_at', DateTime),
    )
    op.create_table('career_recommendations',
        Column('id', Integer, primary_key=True, index=True),
        Column('profile_id', Integer, ForeignKey('user_profiles.id'), nullable=False),
        Column('target_role', String(255), nullable=False),
        Column('match_percentage', Float, nullable=True),
        Column('reason', Text, nullable=True),
        Column('existing_skills', JSON, nullable=True),
        Column('missing_skills', JSON, nullable=True),
        Column('learning_priorities', JSON, nullable=True),
        Column('project_suggestions', JSON, nullable=True),
        Column('next_steps', Text, nullable=True),
        Column('created_at', DateTime),
    )
    op.create_table('chat_conversations',
        Column('id', Integer, primary_key=True, index=True),
        Column('user_id', Integer, ForeignKey('users.id'), nullable=False),
        Column('title', String(255), nullable=True),
        Column('created_at', DateTime),
    )
    op.create_table('chat_messages',
        Column('id', Integer, primary_key=True, index=True),
        Column('conversation_id', Integer, ForeignKey('chat_conversations.id'), nullable=False),
        Column('role', String(50), nullable=False),
        Column('content', Text, nullable=False),
        Column('timestamp', DateTime),
    )

def downgrade():
    op.drop_table('chat_messages')
    op.drop_table('chat_conversations')
    op.drop_table('career_recommendations')
    op.drop_table('skill_gaps')
    op.drop_table('user_skills')
    op.drop_table('skills')
    op.drop_table('resume_issues')
    op.drop_table('resume_analyses')
    op.drop_table('resumes')
    op.drop_table('user_profiles')
    op.drop_table('users')
