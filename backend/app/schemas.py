"""Request and response models, with the spec's field rules."""

from __future__ import annotations

from datetime import date, datetime
from typing import Annotated, ClassVar, Literal
from urllib.parse import urlparse

from email_validator import EmailNotValidError, validate_email
from pydantic import AfterValidator, BaseModel, BeforeValidator, ConfigDict, Field, StringConstraints, model_validator

from .rules import Industry

Stage = Literal["new", "qualified", "proposal", "negotiation", "won", "lost"]
Status = Literal["lead", "qualified", "customer"]
ActivityType = Literal["note", "call", "email", "meeting"]

MAX_VALUE_CENTS = 10_000_000_000_00  # ten billion dollars


def _strip(v: object) -> object:
    return v.strip() if isinstance(v, str) else v


def _blank_to_none(v: object) -> object:
    if isinstance(v, str):
        v = v.strip()
        return v or None
    return v


def _check_website(v: str | None) -> str | None:
    if v is None:
        return None
    lower = v.lower()
    if not lower.startswith(("http://", "https://")):
        raise ValueError("Enter a web address starting with http:// or https://.")
    parsed = urlparse(v)
    if not parsed.netloc or any(c.isspace() for c in v):
        raise ValueError("Enter a valid web address, such as https://example.com.")
    return v


def _check_email(v: str | None) -> str | None:
    if v is None:
        return None
    try:
        return validate_email(v, check_deliverability=False).normalized
    except EmailNotValidError:
        raise ValueError("Enter a valid email address, such as jane@example.com.") from None


# Text fields by their longest allowed length. Required text is trimmed and can't be empty;
# optional text is trimmed and a blank one is saved as null.
RequiredText100 = Annotated[str, BeforeValidator(_strip), StringConstraints(min_length=1, max_length=100)]
RequiredText200 = Annotated[str, BeforeValidator(_strip), StringConstraints(min_length=1, max_length=200)]
RequiredText5000 = Annotated[str, BeforeValidator(_strip), StringConstraints(min_length=1, max_length=5000)]
OptionalText50 = Annotated[Annotated[str, StringConstraints(max_length=50)] | None, BeforeValidator(_blank_to_none)]
OptionalText100 = Annotated[Annotated[str, StringConstraints(max_length=100)] | None, BeforeValidator(_blank_to_none)]
OptionalText200 = Annotated[Annotated[str, StringConstraints(max_length=200)] | None, BeforeValidator(_blank_to_none)]
OptionalText5000 = Annotated[Annotated[str, StringConstraints(max_length=5000)] | None, BeforeValidator(_blank_to_none)]


Website = Annotated[
    Annotated[str, StringConstraints(max_length=500)] | None,
    BeforeValidator(_blank_to_none),
    AfterValidator(_check_website),
]
Email = Annotated[
    Annotated[str, StringConstraints(max_length=254)] | None,
    BeforeValidator(_blank_to_none),
    AfterValidator(_check_email),
]
OptionalIndustry = Annotated[Industry | None, BeforeValidator(_blank_to_none)]
Money = Annotated[int, Field(ge=0, le=MAX_VALUE_CENTS)]
Percent = Annotated[int, Field(ge=0, le=100)]


class Strict(BaseModel):
    model_config = ConfigDict(extra="forbid")


class PatchModel(Strict):
    """A partial update. Fields that are required on create can't be set to null."""

    not_null: ClassVar[tuple[str, ...]] = ()

    @model_validator(mode="after")
    def _required_not_null(self):
        for name in self.not_null:
            if name in self.model_fields_set and getattr(self, name) is None:
                raise ValueError(f"{name.replace('_', ' ').capitalize()} is required.")
        return self


# Organizations


class OrganizationIn(Strict):
    name: RequiredText200
    website: Website = None
    industry: OptionalIndustry = None
    notes: OptionalText5000 = None


class OrganizationPatch(PatchModel):
    not_null = ("name",)
    name: RequiredText200 | None = None
    website: Website = None
    industry: OptionalIndustry = None
    notes: OptionalText5000 = None


class Organization(BaseModel):
    id: int
    name: str
    website: str | None
    industry: str | None
    notes: str | None
    contact_count: int
    open_deal_count: int
    deal_count: int
    open_value_cents: int
    created_at: datetime
    updated_at: datetime


# Contacts


class ContactIn(Strict):
    first_name: RequiredText100
    last_name: OptionalText100 = None
    email: Email = None
    phone: OptionalText50 = None
    job_title: OptionalText200 = None
    organization_id: int | None = None
    status: Status = "lead"


class ContactPatch(PatchModel):
    not_null = ("first_name", "status")
    first_name: RequiredText100 | None = None
    last_name: OptionalText100 = None
    email: Email = None
    phone: OptionalText50 = None
    job_title: OptionalText200 = None
    organization_id: int | None = None
    status: Status | None = None


class Contact(BaseModel):
    id: int
    first_name: str
    last_name: str | None
    name: str
    email: str | None
    phone: str | None
    job_title: str | None
    organization_id: int | None
    organization_name: str | None
    status: str
    created_at: datetime
    updated_at: datetime


# Deals


class DealIn(Strict):
    name: RequiredText200
    organization_id: int
    main_contact_id: int | None = None
    stage: Stage = "new"
    value_cents: Money
    probability: Percent | None = None
    close_date: date


class DealPatch(PatchModel):
    not_null = ("name", "organization_id", "stage", "value_cents", "probability", "close_date")
    name: RequiredText200 | None = None
    organization_id: int | None = None
    main_contact_id: int | None = None
    stage: Stage | None = None
    value_cents: Money | None = None
    probability: Percent | None = None
    close_date: date | None = None


class DealMove(Strict):
    stage: Stage
    above_id: int | None = None
    below_id: int | None = None


class Deal(BaseModel):
    id: int
    name: str
    organization_id: int
    organization_name: str
    main_contact_id: int | None
    main_contact_name: str | None
    stage: str
    value_cents: int
    probability: int
    expected_cents: int
    close_date: date
    late: bool
    position: float
    created_at: datetime
    updated_at: datetime


# Activities


class ActivityIn(Strict):
    type: ActivityType
    contact_id: int | None = None
    deal_id: int | None = None
    description: RequiredText5000
    occurred_at: datetime | None = None
    follow_up_date: date | None = None
    done: bool = False

    @model_validator(mode="after")
    def _one_parent(self):
        if (self.contact_id is None) == (self.deal_id is None):
            raise ValueError("An activity relates to exactly one contact or one deal.")
        return self


class ActivityPatch(PatchModel):
    not_null = ("type", "description", "occurred_at", "done")
    type: ActivityType | None = None
    description: RequiredText5000 | None = None
    occurred_at: datetime | None = None
    follow_up_date: date | None = None
    done: bool | None = None


class Activity(BaseModel):
    id: int
    type: str
    contact_id: int | None
    contact_name: str | None
    deal_id: int | None
    deal_name: str | None
    organization_name: str | None
    description: str
    occurred_at: datetime
    follow_up_date: date | None
    done: bool
    follow_up_state: Literal["overdue", "upcoming"] | None
    created_at: datetime
    updated_at: datetime


class Page(BaseModel):
    items: list
    total: int
    page: int
    page_size: int


class DeleteImpact(BaseModel):
    name: str
    blocked: bool = False
    message: str
    counts: dict[str, int]
