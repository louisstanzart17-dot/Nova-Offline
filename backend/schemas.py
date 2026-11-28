"""Validasi data (pydantic). Satu model per koleksi yang bisa diedit lewat API."""
from __future__ import annotations

from typing import Annotated, Literal, Optional

from pydantic import BaseModel, ConfigDict, Field, StringConstraints

Date = Annotated[str, StringConstraints(pattern=r"^\d{4}-\d{2}-\d{2}$")]
Month = Annotated[str, StringConstraints(pattern=r"^\d{4}-\d{2}$")]
Time = Annotated[str, StringConstraints(pattern=r"^([01]\d|2[0-3]):[0-5]\d$")]
Priority = Literal["high", "normal", "low"]

EXPENSE_CATEGORIES = ["Food", "Transportation", "Education", "Shopping", "Entertainment", "Personal care", "Other"]
INCOME_CATEGORIES = ["Allowance", "Salary", "Gift", "Prize", "Other"]
EVENT_CATEGORIES = ["school", "tutoring", "exam", "personal", "deadline"]
LABEL_ID = {
    "Food": "Makanan", "Transportation": "Transportasi", "Education": "Pendidikan", "Shopping": "Belanja",
    "Entertainment": "Hiburan", "Personal care": "Perawatan diri", "Other": "Lainnya",
    "Allowance": "Uang saku", "Salary": "Gaji", "Gift": "Hadiah", "Prize": "Hadiah lomba",
}


class Base(BaseModel):
    model_config = ConfigDict(extra="ignore", str_strip_whitespace=True)


class Task(Base):
    title: str = Field(min_length=1, max_length=200)
    date: Optional[Date] = None
    time: Optional[Time] = None
    minutes: int = Field(default=60, ge=5, le=720)
    deadline: Optional[Date] = None
    priority: Priority = "normal"
    kind: Literal["task", "study", "assignment"] = "task"
    subject: str = ""
    done: bool = False
    notes: str = Field(default="", max_length=1000)


class Goal(Base):
    title: str = Field(min_length=1, max_length=200)
    date: Date
    priority: Priority = "normal"
    deadline_time: Optional[Time] = None
    progress: int = Field(default=0, ge=0, le=100)
    done: bool = False
    notes: str = Field(default="", max_length=1000)


class Recurrence(Base):
    freq: Literal["daily", "weekly", "monthly"] = "weekly"
    interval: int = Field(default=1, ge=1, le=52)
    days: list[int] = Field(default_factory=list)  # 0=Senin ... 6=Minggu (untuk weekly)
    until: Optional[Date] = None


class Event(Base):
    title: str = Field(min_length=1, max_length=200)
    date: Date
    end_date: Optional[Date] = None
    start: Optional[Time] = None
    end: Optional[Time] = None
    category: Literal["school", "tutoring", "exam", "personal", "deadline"] = "personal"
    location: str = Field(default="", max_length=200)
    notes: str = Field(default="", max_length=1000)
    recurrence: Optional[Recurrence] = None
    exceptions: list[Date] = Field(default_factory=list)


class JournalEntry(Base):
    date: Date
    title: str = Field(default="", max_length=200)
    mood: str = Field(default="", max_length=40)
    page_count: int = Field(default=1, ge=1, le=50)


class JournalPage(Base):
    entry_id: str
    index: int = Field(default=0, ge=0, le=49)
    background: str = "cream"
    width: int = 1000
    height: int = 1400
    canvas: dict = Field(default_factory=dict)  # JSON Fabric.js
    thumbnail: str = ""


class JournalAsset(Base):
    entry_id: str = ""
    file_id: str
    name: str = ""
    content_type: str = ""
    url: str = ""


class Transaction(Base):
    amount: int = Field(gt=0, le=10_000_000_000)
    category: str
    date: Date
    description: str = Field(default="", max_length=200)


class Income(Transaction):
    category: Literal["Allowance", "Salary", "Gift", "Prize", "Other"] = "Other"


class Expense(Transaction):
    category: Literal["Food", "Transportation", "Education", "Shopping", "Entertainment", "Personal care", "Other"] = "Other"


class Budget(Base):
    month: Month
    spending_budget: int = Field(default=0, ge=0)
    savings_allocation: int = Field(default=0, ge=0)
    flexible_budget: int = Field(default=0, ge=0)


class SavingsGoal(Base):
    name: str = Field(min_length=1, max_length=100)
    target: int = Field(gt=0)
    current: int = Field(default=0, ge=0)
    target_date: Optional[Date] = None


class Wishlist(Base):
    name: str = Field(min_length=1, max_length=100)
    price: int = Field(gt=0)
    category: str = "Other"
    priority: Priority = "normal"
    desired_date: Optional[Date] = None
    status: Literal["wishlist", "bought", "dropped"] = "wishlist"
    last_evaluation: Optional[dict] = None


class RewardHistory(Base):
    kind: Literal["milestone", "purchase"] = "milestone"
    title: str = Field(min_length=1, max_length=200)
    amount: int = Field(default=0, ge=0)
    date: Date
    achieved: bool = False
    wishlist_id: Optional[str] = None
    note: str = ""


class Subject(Base):
    name: str = Field(min_length=1, max_length=80)
    group: str = "XII SB"
    progress: int = Field(default=0, ge=0, le=100)
    color: str = "lav"
    topics: list[str] = Field(default_factory=list)


class Examination(Base):
    subject: str = Field(min_length=1, max_length=80)
    date: Date
    start: Optional[Time] = None
    end: Optional[Time] = None
    room: str = ""
    verified: bool = False
    notes: str = ""


class StudySession(Base):
    subject: str = ""
    date: Date
    minutes: int = Field(gt=0, le=720)


class NotificationSettings(Base):
    enabled: bool = True
    school: bool = True
    tutoring: bool = True
    exam: bool = True
    deadline: bool = True
    goals: bool = True
    study: bool = True
    custom: bool = True
    school_lead: int = Field(default=30, ge=0, le=720)     # menit sebelum kegiatan
    tutoring_lead: int = Field(default=45, ge=0, le=720)
    exam_lead: int = Field(default=60, ge=0, le=1440)
    deadline_lead: int = Field(default=720, ge=0, le=4320)
    goals_time: Time = "07:00"
    vibrate: bool = True
    sound: bool = True


class Profile(Base):
    name: str = Field(default="Vanessa", max_length=40)
    school: str = "SMA Dr. Wahidin Sudirohusodo Medan"
    group: str = "XII-4 SB"
    dream_program: str = ""


MODELS = {
    "tasks": Task, "goals": Goal, "events": Event, "journal_entries": JournalEntry, "journal_pages": JournalPage,
    "income_transactions": Income, "expense_transactions": Expense, "budgets": Budget,
    "savings_goals": SavingsGoal, "wishlists": Wishlist, "reward_history": RewardHistory,
    "subjects": Subject, "examinations": Examination, "study_sessions": StudySession,
}
