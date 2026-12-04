# KrishiMitra – Database Schema (17 Tables)

1. `users` — Farmer & Admin accounts (`id`, `full_name`, `email`, `phone`, `password_hash`, `role`, `state`, `district`, `village`, `is_active`, timestamps).
2. `farmer_profiles` — Preferred regional language (`English`, `Hindi`, `Kannada`, `Tamil`, `Telugu`, `Marathi`), experience, total land area.
3. `farms` — Farm plots with GPS coordinates, area (`acres`), `soil_type`, `irrigation_type`.
4. `crops` — Reference Indian crops (season, duration, ideal pH, water needs).
5. `farm_crops` — Active/completed crop plantings per farm with sowing & expected harvest dates and growth stage.
6. `soil_reports` — Soil pH, Nitrogen, Phosphorus, Potassium, Moisture, Organic Carbon, uploaded report path.
7. `weather_records` — Recorded weather snapshots linked to farms and source label.
8. `advisory_records` — Historical AI advisor questions, 5-part responses, provider (`IBM Granite` / `DEMO MODE`), and language.
9. `pest_analyses` — Uploaded crop images, probable disease, confidence, analysis JSON, status (`analyzed` / `pending_expert_review` / `submitted_to_kvk`).
10. `market_prices` — Crop mandi rates in `INR/Quintal`, market name, location, demand level, source.
11. `notifications` — Weather alerts, irrigation reminders, pest warnings, market updates (`is_read` flag).
12. `conversations` — Multi-turn advisor chat threads per farmer.
13. `conversation_messages` — Individual user and assistant messages inside conversations.
14. `knowledge_documents` — Admin-uploaded ICAR / SAU / government advisory documents with SHA-256 deduplication.
15. `knowledge_chunks` — Chunked text with `pgvector` embeddings (`Vector(64)`) and crop metadata.
16. `farming_activities` — Farmer activity logs (irrigation, fertilizer, scouting, harvest).
17. `agent_execution_logs` — Multi-agent execution timings and completion/fallback telemetry.
