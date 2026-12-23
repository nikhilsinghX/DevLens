from alembic import context

from app.database.connection import connect
from app.models.snapshot import Base

args = context.get_x_argument(as_dictionary=True)
engine = connect(owner=True, test=args.get("test") == "1")
with engine.begin() as connection:
    context.configure(connection=connection, target_metadata=Base.metadata)
    with context.begin_transaction():
        context.run_migrations()
