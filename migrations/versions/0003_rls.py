from alembic import op
revision = '0003_rls'
down_revision = '0002_identity_provenance'
branch_labels = depends_on = None
TABLES = ('users', 'user_profiles', 'resumes', 'resume_analyses', 'resume_issues', 'skills', 'user_skills', 'skill_gaps', 'career_recommendations', 'chat_conversations', 'chat_messages')

def upgrade():
    if op.get_bind().dialect.name == 'postgresql':
        for table in TABLES:
            op.execute(f'ALTER TABLE "{table}" ENABLE ROW LEVEL SECURITY')

def downgrade():
    if op.get_bind().dialect.name == 'postgresql':
        for table in TABLES:
            op.execute(f'ALTER TABLE "{table}" DISABLE ROW LEVEL SECURITY')
