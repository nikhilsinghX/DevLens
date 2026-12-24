from datetime import datetime

from sqlalchemy import (
    ARRAY,
    JSON,
    REAL,
    DateTime,
    ForeignKey,
    ForeignKeyConstraint,
    Text,
    func,
)
from sqlalchemy.orm import DeclarativeBase, Mapped, mapped_column


class Base(DeclarativeBase):
    pass


class Repository(Base):
    __tablename__ = "repositories"
    name: Mapped[str] = mapped_column(primary_key=True)


class Run(Base):
    __tablename__ = "analysis_runs"
    id: Mapped[str] = mapped_column(primary_key=True)
    repository: Mapped[str] = mapped_column(ForeignKey("repositories.name"), index=True)
    revision: Mapped[str | None]
    status: Mapped[str]
    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), server_default=func.now(), index=True
    )
    details: Mapped[dict] = mapped_column(JSON)


class File(Base):
    __tablename__ = "files"
    run_id: Mapped[str] = mapped_column(
        ForeignKey("analysis_runs.id", ondelete="CASCADE"), primary_key=True
    )
    position: Mapped[int] = mapped_column(primary_key=True)
    path: Mapped[str]
    source: Mapped[str] = mapped_column(Text, deferred=True)
    details: Mapped[dict] = mapped_column(JSON)
    report: Mapped[dict | None] = mapped_column(JSON, deferred=True)


class Metric(Base):
    __tablename__ = "metrics"
    run_id: Mapped[str] = mapped_column(
        ForeignKey("analysis_runs.id", ondelete="CASCADE"), primary_key=True
    )
    name: Mapped[str] = mapped_column(primary_key=True)
    value: Mapped[int]


class Record:
    run_id: Mapped[str] = mapped_column(primary_key=True)
    position: Mapped[int] = mapped_column(primary_key=True)
    ordinal: Mapped[int] = mapped_column(primary_key=True)
    details: Mapped[dict] = mapped_column(JSON)


def file_key():
    return ForeignKeyConstraint(
        ["run_id", "position"], ["files.run_id", "files.position"], ondelete="CASCADE"
    )


class Symbol(Record, Base):
    __tablename__ = "code_symbols"
    __table_args__ = (file_key(),)


class ImportRecord(Record, Base):
    __tablename__ = "imports"
    __table_args__ = (file_key(),)


class Chunk(Record, Base):
    __tablename__ = "code_chunks"
    __table_args__ = (file_key(),)
    strategy: Mapped[str] = mapped_column(primary_key=True)
    version: Mapped[str] = mapped_column(primary_key=True)


class Embedding(Base):
    __tablename__ = "chunk_embeddings"
    __table_args__ = (
        ForeignKeyConstraint(
            ["strategy", "version", "run_id", "position", "ordinal"],
            [
                "code_chunks." + field
                for field in ("strategy", "version", "run_id", "position", "ordinal")
            ],
            ondelete="CASCADE",
        ),
    )
    run_id: Mapped[str] = mapped_column(primary_key=True)
    strategy: Mapped[str] = mapped_column(primary_key=True)
    version: Mapped[str] = mapped_column(primary_key=True)
    model: Mapped[str] = mapped_column(primary_key=True)
    position: Mapped[int] = mapped_column(primary_key=True)
    ordinal: Mapped[int] = mapped_column(primary_key=True)
    vector: Mapped[list[float]] = mapped_column(ARRAY(REAL))
