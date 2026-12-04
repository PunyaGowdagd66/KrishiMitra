# KrishiMitra – AI Smart Farming Assistant

KrishiMitra is an AI-powered smart farming advisory platform designed for Indian farmers. It combines multi-agent agricultural intelligence, Retrieval-Augmented Generation (RAG) over ICAR/government guidelines, IBM Granite via watsonx.ai, multimodal pest & soil analysis, weather intelligence, and APMC/eNAM market insights.

## Key Capabilities
- **Multi-Agent Coordinator**: Orchestrates 4 specialist agents (Crop Advisory, Weather & Irrigation, Pest & Disease, Market Insights) with conflict resolution and execution logging.
- **IBM Granite & watsonx.ai**: Official IAM + watsonx.ai text generation integration with explicit **DEMO MODE** fallback when credentials are unconfigured.
- **RAG Knowledge Base**: Admin ingestion of PDF/DOCX/TXT agricultural advisories with chunking, vector embeddings, deduplication, and source citations.
- **Crop Pest & Disease Detection**: Camera/file image upload routed to configured vision AI with safe IPM recommendations and KVK expert-review workflow.
- **Weather, Soil & Market Intelligence**: Configurable OpenWeather/Open-Meteo and eNAM/Agmarknet adapters (clearly marking sample data when live keys are absent), plus INR (`₹`) revenue & ROI calculator.
- **Multilingual Ready**: English, Hindi, Kannada, Tamil, Telugu, and Marathi advisory output selection.

## Quick Start (Local Full-Stack Preview)
```bash
npm install
npm run dev
# Opens on http://localhost:3000
```

## Quick Start (Docker Compose + PostgreSQL pgvector + FastAPI)
```bash
cp .env.example .env
docker compose up --build
```

## Running Tests
```bash
# TypeScript backend unit tests (RAG, Multi-Agent, Revenue, Security)
npm test

# Python core unit tests
python3 -m unittest backend/tests/test_core.py
```

## Documentation
- [Architecture](docs/architecture.md)
- [Database Schema](docs/database-schema.md)
- [REST API Documentation](docs/api-documentation.md)
- [IBM Cloud Deployment Guide](docs/deployment-guide.md)
