from datetime import date, datetime
from typing import Literal
from pydantic import BaseModel, Field, field_validator, model_validator, ConfigDict
import re

class MedicationCreate(BaseModel):
    model_config = ConfigDict(str_strip_whitespace=True)
    name: str = Field(min_length=1,max_length=200)
    dosage: str = Field(min_length=1,max_length=100)
    instructions: str = Field(default='',max_length=500)
    start_date: date
    end_date: date
    schedule: list[str] = Field(min_length=1,max_length=8)
    @field_validator('schedule')
    @classmethod
    def valid_times(cls, values):
        if any(not re.fullmatch(r'(?:[01][0-9]|2[0-3]):[0-5][0-9]', v) for v in values):
            raise ValueError('Время должно быть в формате ЧЧ:ММ')
        return sorted(set(values))
    @model_validator(mode='after')
    def valid_dates(self):
        if not 0 <= (self.end_date-self.start_date).days <= 365:
            raise ValueError('Продолжительность курса: от 1 до 366 дней')
        return self

class MedicationOut(MedicationCreate):
    model_config = ConfigDict(from_attributes=True)
    id: int

class IntakeUpdate(BaseModel):
    status: Literal['pending','taken','missed']
    now: datetime
    @field_validator('now')
    @classmethod
    def local_time(cls, value):
        if value.tzinfo is not None:
            raise ValueError('Используйте локальное время без смещения')
        return value

class IntakeOut(BaseModel):
    id: int
    medication_id: int
    scheduled_at: datetime
    status: Literal['pending','taken','missed']
    taken_at: datetime | None
    name: str
    dosage: str
