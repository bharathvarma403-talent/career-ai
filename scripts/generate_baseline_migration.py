"""Freeze legacy Column declarations without importing live models."""
import ast
from pathlib import Path
root = Path(__file__).resolve().parents[1]
tree = ast.parse((root / 'backend/models.py').read_text())
lines = ['"""Frozen legacy schema; never imports application models."""', 'from alembic import op',
         'from sqlalchemy import Column, Integer, String, Text, Boolean, DateTime, ForeignKey, JSON, Float',
         "revision = '0001_baseline'", 'down_revision = None', 'branch_labels = depends_on = None', '', 'def upgrade():']
tables = []
for cls in tree.body:
    if not isinstance(cls, ast.ClassDef): continue
    columns, name = [], None
    for assignment in cls.body:
        if not isinstance(assignment, ast.Assign): continue
        field = assignment.targets[0].id if isinstance(assignment.targets[0], ast.Name) else ''
        if field == '__tablename__': name = ast.literal_eval(assignment.value)
        elif isinstance(assignment.value, ast.Call) and isinstance(assignment.value.func, ast.Name) and assignment.value.func.id == 'Column':
            if field in ('google_sub','email_verified','source','disclaimer'): continue
            call = assignment.value
            call.args.insert(0, ast.Constant(field))
            call.keywords = [kw for kw in call.keywords if kw.arg != 'default']
            columns.append(ast.unparse(call))
    if name:
        tables.append(name)
        lines.append(f'    op.create_table({name!r},')
        lines.extend('        ' + column + ',' for column in columns)
        lines.append('    )')
lines += ['', 'def downgrade():'] + [f'    op.drop_table({name!r})' for name in reversed(tables)]
(root / 'migrations/versions/0001_baseline.py').write_text('\n'.join(lines) + '\n')
