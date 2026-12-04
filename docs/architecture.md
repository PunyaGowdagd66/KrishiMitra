# KrishiMitra – System Architecture

## 1. Overview
KrishiMitra is a full-stack AI Smart Farming Assistant built for Indian agriculture. It pairs a React + TypeScript + Tailwind CSS frontend with a modular backend implementing:
- **Multi-Agent Orchestration**: Central Coordinator coordinating 4 specialist agents (Crop Advisory, Weather & Irrigation, Pest & Disease, Market Insights) with parallel execution, per-agent 5s timeouts, execution logging, and conflict resolution (e.g., delaying urea top-dressing when >=70% rainfall is forecast).
- **IBM Granite via watsonx.ai**: Official IAM token exchange and `/ml/v1/text/generation` invocation using `ibm/granite-3-8b-instruct` (or configured Granite model ID). Automatically activates when `WATSONX_API_KEY` and `WATSONX_PROJECT_ID` are provided and displays explicit **DEMO MODE** otherwise.
- **RAG Pipeline**: Document extraction (PDF, DOCX, TXT), sentence-aware chunking, semantic vector embeddings (`pgvector` in PostgreSQL / vector similarity in local SQLite), duplicate SHA-256 detection, and source attribution.
- **Multimodal & Vision**: Crop disease/pest inspection via configured vision model (`GEMINI_API_KEY` -> `gemini-4-hydrogen`), with an explicit KVK expert-review workflow when vision credentials are absent.
- **Data Adapters**: Weather (OpenWeatherMap -> Open-Meteo -> clearly labeled sample data) and Mandi Market Prices (eNAM/Agmarknet -> clearly labeled sample reference rates).

## 2. Development Tooling & Cloud Runtime
- **Development Agents**: Google Antigravity + IBM Bob (development-time assistants).
- **Production Runtime**: IBM Cloud Code Engine + IBM Cloud Databases for PostgreSQL (`pgvector`) + IBM watsonx.ai.
- **Local Preview Runtime**: Node.js + Express (`server.ts`) + Vite + React + built-in SQLite (`node:sqlite`) mirroring the identical REST API and 17-table schema.
