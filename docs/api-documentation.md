# KrishiMitra – REST API Documentation

## Health
- `GET /api/health` — Returns service health, database connectivity, and AI/external provider live vs demo status.

## Authentication & Admin Bootstrap
- `POST /api/auth/register` — Register farmer (`full_name`, `email`, `phone`, `password`, `state`, `district`, `village`).
- `POST /api/auth/login` — Authenticate and receive JWT `access_token` + `refresh_token`.
- `POST /api/auth/refresh` — Exchange refresh token for a new access token.
- `POST /api/auth/forgot-password` & `POST /api/auth/reset-password` — Tokenized password reset.
- `GET /api/admin/bootstrap-status` & `POST /api/admin/bootstrap` — One-time initial admin claim flow.

## Farmer & Farms (Bearer Auth + Ownership Enforced)
- `GET /api/farmers/me` | `PUT /api/farmers/me`
- `GET /api/farms` | `POST /api/farms` | `GET /api/farms/{id}` | `PUT /api/farms/{id}` | `DELETE /api/farms/{id}`
- `POST /api/farms/{id}/crops` — Assign active crop and sowing date.

## AI Advisor, Multimodal & Pest Detection
- `POST /api/advisor/chat` — Multi-agent + RAG + IBM Granite/Demo Mode advisory.
- `GET /api/advisor/history` | `GET /api/advisor/conversations/{id}`
- `POST /api/multimodal/analyze` — Multipart text/image/PDF/DOCX/voice analysis.
- `POST /api/pest/analyze` | `POST /api/pest/{id}/expert-review` | `GET /api/pest/history`

## Weather, Soil, Crops, Market, Analytics, Notifications & Admin
- `GET /api/weather/current` | `GET /api/weather/forecast`
- `GET /api/soil/{farm_id}` | `POST /api/soil` | `POST /api/soil/upload-report`
- `GET /api/crops` | `GET /api/crops/{id}` | `POST /api/advisory/generate`
- `GET /api/market/prices` | `GET /api/market/trends` | `GET /api/market/forecast` | `POST /api/market/estimate-revenue`
- `GET /api/notifications` | `PUT /api/notifications/{id}/read`
- `GET /api/analytics/dashboard` | `GET /api/analytics/crop-progress` | `POST /api/analytics/activities`
- `GET /api/admin/farmers` | `PUT /api/admin/farmers/{id}/status` | `GET /api/admin/analytics` | `GET /api/admin/knowledge` | `POST /api/admin/knowledge/upload` | `POST /api/admin/crops`
