from fastapi import FastAPI, Depends, HTTPException, UploadFile, File
from fastapi.middleware.cors import CORSMiddleware
from sqlalchemy.orm import Session
from sqlalchemy import text
from .config import get_settings
from .database import get_db
from .models.entities import User, FarmerProfile, Farm, SoilReport, Crop, MarketPrice, Notification
from .schemas.dto import RegisterRequest, LoginRequest, FarmCreate, SoilReportCreate, AdvisorChatRequest
from .security.auth import hash_password, verify_password, create_token, get_current_user, require_admin
from .agents.coordinator import coordinate_advice
from .rag.pipeline import ingest_document
from .integrations.adapters import fetch_weather

settings = get_settings()

app = FastAPI(
    title="KrishiMitra AI Smart Farming Assistant API",
    version="1.0.0",
    description="Multi-agent agricultural intelligence platform backed by IBM Granite (watsonx.ai) and PostgreSQL + pgvector.",
)

origins = [o.strip() for o in settings.allowed_origins.split(",") if o.strip()]
app.add_middleware(
    CORSMiddleware,
    allow_origins=origins,
    allow_credentials=True,
    allow_methods=["GET", "POST", "PUT", "DELETE"],
    allow_headers=["Authorization", "Content-Type"],
)


@app.get("/api/health")
def health(db: Session = Depends(get_db)):
    db.execute(text("SELECT 1"))
    return {
        "status": "healthy",
        "database": "connected",
        "watsonx_configured": settings.watsonx_configured,
    }


@app.post("/api/auth/register", status_code=201)
def register(payload: RegisterRequest, db: Session = Depends(get_db)):
    if db.query(User).filter(User.email == payload.email.lower()).first():
        raise HTTPException(status_code=409, detail="Email already registered")
    user = User(
        full_name=payload.full_name,
        email=payload.email.lower(),
        phone=payload.phone,
        password_hash=hash_password(payload.password),
        role="farmer",
        state=payload.state,
        district=payload.district,
        village=payload.village,
    )
    db.add(user)
    db.flush()
    db.add(FarmerProfile(user_id=user.id, preferred_language=payload.preferred_language))
    db.commit()
    return {
        "access_token": create_token(user.id, user.role, "access"),
        "refresh_token": create_token(user.id, user.role, "refresh"),
        "token_type": "bearer",
    }


@app.post("/api/auth/login")
def login(payload: LoginRequest, db: Session = Depends(get_db)):
    user = db.query(User).filter(User.email == payload.email.lower()).first()
    if not user or not verify_password(payload.password, user.password_hash):
        raise HTTPException(status_code=401, detail="Invalid credentials")
    return {
        "access_token": create_token(user.id, user.role, "access"),
        "refresh_token": create_token(user.id, user.role, "refresh"),
        "token_type": "bearer",
    }


@app.get("/api/farmers/me")
def get_me(current_user: User = Depends(get_current_user)):
    return {
        "id": current_user.id,
        "full_name": current_user.full_name,
        "email": current_user.email,
        "role": current_user.role,
        "state": current_user.state,
        "district": current_user.district,
        "village": current_user.village,
    }


@app.get("/api/farms")
def list_farms(current_user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    return {"farms": db.query(Farm).filter(Farm.user_id == current_user.id).all()}


@app.post("/api/farms", status_code=201)
def create_farm(payload: FarmCreate, current_user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    farm = Farm(user_id=current_user.id, **payload.model_dump())
    db.add(farm)
    db.commit()
    db.refresh(farm)
    return {"farm": farm}


@app.delete("/api/farms/{farm_id}")
def delete_farm(farm_id: int, current_user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    farm = db.query(Farm).filter(Farm.id == farm_id, Farm.user_id == current_user.id).first()
    if not farm:
        raise HTTPException(status_code=404, detail="Farm not found")
    db.delete(farm)
    db.commit()
    return {"message": "Farm deleted"}


@app.post("/api/advisor/chat")
async def advisor_chat(
    payload: AdvisorChatRequest,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    return await coordinate_advice(db, current_user.id, payload.question, payload.language or "English")


@app.get("/api/weather/current")
async def current_weather(current_user: User = Depends(get_current_user)):
    return await fetch_weather()


@app.post("/api/soil", status_code=201)
def add_soil_report(
    payload: SoilReportCreate,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    farm = db.query(Farm).filter(Farm.id == payload.farm_id, Farm.user_id == current_user.id).first()
    if not farm:
        raise HTTPException(status_code=404, detail="Farm not found")
    report = SoilReport(**payload.model_dump())
    db.add(report)
    db.commit()
    db.refresh(report)
    return {"report": report}


@app.get("/api/crops")
def list_crops(db: Session = Depends(get_db)):
    return {"crops": db.query(Crop).all()}


@app.get("/api/market/prices")
def market_prices(current_user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    return {"is_sample_data": not bool(settings.enam_api_key), "records": db.query(MarketPrice).all()}


@app.get("/api/notifications")
def list_notifications(current_user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    return {"notifications": db.query(Notification).filter(Notification.user_id == current_user.id).all()}


@app.put("/api/notifications/{notif_id}/read")
def mark_notification_read(
    notif_id: int, current_user: User = Depends(get_current_user), db: Session = Depends(get_db)
):
    n = db.query(Notification).filter(Notification.id == notif_id, Notification.user_id == current_user.id).first()
    if not n:
        raise HTTPException(status_code=404, detail="Notification not found")
    n.is_read = True
    db.commit()
    return {"message": "Marked as read"}


@app.get("/api/admin/farmers")
def admin_farmers(admin: User = Depends(require_admin), db: Session = Depends(get_db)):
    return {"farmers": db.query(User).all()}


@app.post("/api/admin/knowledge/upload", status_code=201)
async def admin_upload_knowledge(
    title: str,
    source: str,
    document_type: str = "Government Advisory",
    file: UploadFile = File(...),
    admin: User = Depends(require_admin),
    db: Session = Depends(get_db),
):
    raw = await file.read()
    if len(raw) > 5 * 1024 * 1024:
        raise HTTPException(status_code=400, detail="File exceeds 5 MB limit")
    text_content = raw.decode("utf-8", errors="ignore")
    return ingest_document(db, title=title, source=source, document_type=document_type, content=text_content)
