from datetime import datetime
from typing import Annotated, Literal
from uuid import UUID

from pydantic import BaseModel, ConfigDict, EmailStr, Field, StringConstraints

Name = Annotated[str, StringConstraints(strip_whitespace=True, min_length=1, max_length=80)]
Password = Annotated[str, StringConstraints(min_length=10, max_length=256)]
Style = Literal[
    "raw",
    "smart",
    "professional",
    "casual",
    "email",
    "developer",
    "academic",
    "creative",
    "concise",
    "custom",
]
Intensity = Literal["off", "light", "balanced", "advanced"]


class Login(BaseModel):
    email: EmailStr
    password: Annotated[str, StringConstraints(min_length=1, max_length=256)]


class Registration(Login):
    name: Name
    password: Password


class Profile(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: UUID
    email: EmailStr
    name: str
    role: str


class Preferences(BaseModel):
    save_history: bool


class TermsInput(BaseModel):
    trigger: Annotated[str, StringConstraints(strip_whitespace=True, min_length=1, max_length=160)]
    category: Annotated[str, StringConstraints(strip_whitespace=True, max_length=60)] = ""


class DictionaryInput(TermsInput):
    replacement: Annotated[str, StringConstraints(strip_whitespace=True, min_length=1, max_length=240)]


class SnippetInput(TermsInput):
    replacement: Annotated[str, StringConstraints(strip_whitespace=True, min_length=1, max_length=6000)]


class TermView(SnippetInput):
    model_config = ConfigDict(from_attributes=True)

    id: UUID


class FormatRequest(BaseModel):
    text: Annotated[str, StringConstraints(strip_whitespace=True, min_length=1, max_length=30000)]
    style: Style = "smart"
    intensity: Intensity = "balanced"
    instructions: Annotated[str, StringConstraints(max_length=1000)] = ""


class Result(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: UUID | None = None
    created_at: datetime
    raw: str
    formatted: str
    language: str
    style: Style
    provider: str
    model: str
    word_count: int
    duration: float
    favorite: bool = False
    format_status: str = "saved"


class HistoryEdit(BaseModel):
    formatted: (
        Annotated[str, StringConstraints(strip_whitespace=True, min_length=1, max_length=30000)] | None
    ) = None
    favorite: bool | None = None


class DeleteAccount(BaseModel):
    password: Annotated[str, StringConstraints(min_length=1, max_length=256)]


class UsageResponse(BaseModel):
    words: int
    duration: float
    today_seconds: float
    daily_limit_seconds: int
    estimated_minutes_saved: float
    average_wpm: int
    activity: list[dict[str, int | str]] = Field(default_factory=list)
