from alembic import op
import sqlalchemy as sa
revision = '0002_identity_provenance'
down_revision = '0001_baseline'
branch_labels = depends_on = None

def upgrade():
    with op.batch_alter_table('users') as batch:
        batch.add_column(sa.Column('google_sub', sa.String(255), nullable=True))
        batch.add_column(sa.Column('email_verified', sa.Boolean(), nullable=False, server_default=sa.false()))
        batch.create_unique_constraint('uq_users_google_sub', ['google_sub'])
    with op.batch_alter_table('resume_analyses') as batch:
        batch.add_column(sa.Column('source', sa.String(20), nullable=False, server_default='fallback'))
        batch.add_column(sa.Column('disclaimer', sa.Text(), nullable=False, server_default='Legacy analysis: provider provenance was not recorded. Scores are indicative.'))

def downgrade():
    with op.batch_alter_table('resume_analyses') as batch:
        batch.drop_column('disclaimer')
        batch.drop_column('source')
    with op.batch_alter_table('users') as batch:
        batch.drop_constraint('uq_users_google_sub', type_='unique')
        batch.drop_column('email_verified')
        batch.drop_column('google_sub')
