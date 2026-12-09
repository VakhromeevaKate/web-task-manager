from datetime import date, datetime
from sqlalchemy import String, Date, DateTime, ForeignKey, JSON, UniqueConstraint, CheckConstraint
from sqlalchemy.orm import Mapped, mapped_column
from app.database import Base

class Medication(Base):
    __tablename__ = 'medications'
    id: Mapped[int] = mapped_column(primary_key=True)
    name: Mapped[str] = mapped_column(String(200))
    dosage: Mapped[str] = mapped_column(String(100))
    instructions: Mapped[str] = mapped_column(String(500), default='')
    start_date: Mapped[date] = mapped_column(Date)
    end_date: Mapped[date] = mapped_column(Date)
    schedule: Mapped[list[str]] = mapped_column(JSON)
    __table_args__ = (CheckConstraint('end_date >= start_date'),)

class Intake(Base):
    __tablename__ = 'intake_logs'
    id: Mapped[int] = mapped_column(primary_key=True)
    medication_id: Mapped[int] = mapped_column(ForeignKey('medications.id', ondelete='CASCADE'))
    scheduled_at: Mapped[datetime] = mapped_column(DateTime)
    status: Mapped[str] = mapped_column(String(10), default='pending')
    taken_at: Mapped[datetime | None] = mapped_column(DateTime, nullable=True)
    __table_args__ = (UniqueConstraint('medication_id','scheduled_at'), CheckConstraint("status IN ('pending','taken','missed')"))
