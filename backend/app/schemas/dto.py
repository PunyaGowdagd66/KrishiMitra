from typing import Optional
from pydantic import BaseModel, EmailStr, Field


class RegisterRequest(BaseModel):
    full_name: str = Field(min_length=2, max_length=150)
    email: EmailStr
    phone: str = Field(min_length=8, max_length=20)
    password: str = Field(min_length=6, max_length=128)
    state: str
    district: str
    village: str
    preferred_language: str = "English"


class LoginRequest(BaseModel):
    email: EmailStr
    password: str


class FarmCreate(BaseModel):
    farm_name: str = Field(min_length=2, max_length=150)
    location: str
    latitude: Optional[float] = None
    longitude: Optional[float] = None
    land_area: float = Field(gt=0)
    soil_type: str
    irrigation_type: str


class SoilReportCreate(BaseModel):
    farm_id: int
    soil_ph: float = Field(ge=3.0, le=10.5)
    nitrogen: float = Field(ge=0)
    phosphorus: float = Field(ge=0)
    potassium: float = Field(ge=0)
    moisture: float = Field(ge=0, le=100)
    organic_carbon: float = Field(ge=0, le=15)


class AdvisorChatRequest(BaseModel):
    question: str = Field(min_length=3, max_length=2000)
    conversation_id: Optional[int] = None
    farm_id: Optional[int] = None
    language: Optional[str] = "English"
