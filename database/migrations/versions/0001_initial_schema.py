"""Initial KrishiMitra PostgreSQL + pgvector schema (17 tables).

Revision ID: 0001_initial
Revises:
Create Date: 2026-12-04
"""

from alembic import op
import sqlalchemy as sa
from pgvector.sqlalchemy import Vector

revision = "0001_initial"
down_revision = None
branch_labels = None
depends_on = None


def upgrade() -> None:
    op.execute("CREATE EXTENSION IF NOT EXISTS vector;")

    op.create_table(
        "users",
        sa.Column("id", sa.Integer, primary_key=True),
        sa.Column("full_name", sa.String(150), nullable=False),
        sa.Column("email", sa.String(255), nullable=False, unique=True),
        sa.Column("phone", sa.String(20), nullable=False),
        sa.Column("password_hash", sa.String(255), nullable=False),
        sa.Column("role", sa.String(20), nullable=False, server_default="farmer"),
        sa.Column("state", sa.String(100), nullable=False),
        sa.Column("district", sa.String(100), nullable=False),
        sa.Column("village", sa.String(100), nullable=False),
        sa.Column("is_active", sa.Boolean, nullable=False, server_default=sa.text("true")),
        sa.Column("created_at", sa.DateTime, nullable=False, server_default=sa.func.now()),
        sa.Column("updated_at", sa.DateTime, nullable=False, server_default=sa.func.now()),
    )

    op.create_table(
        "farmer_profiles",
        sa.Column("id", sa.Integer, primary_key=True),
        sa.Column("user_id", sa.Integer, sa.ForeignKey("users.id", ondelete="CASCADE"), unique=True, nullable=False),
        sa.Column("preferred_language", sa.String(40), nullable=False, server_default="English"),
        sa.Column("farming_experience", sa.Integer, nullable=False, server_default="1"),
        sa.Column("total_land_area", sa.Float, nullable=False, server_default="0"),
        sa.Column("created_at", sa.DateTime, nullable=False, server_default=sa.func.now()),
    )

    op.create_table(
        "farms",
        sa.Column("id", sa.Integer, primary_key=True),
        sa.Column("user_id", sa.Integer, sa.ForeignKey("users.id", ondelete="CASCADE"), nullable=False),
        sa.Column("farm_name", sa.String(150), nullable=False),
        sa.Column("location", sa.String(255), nullable=False),
        sa.Column("latitude", sa.Float, nullable=True),
        sa.Column("longitude", sa.Float, nullable=True),
        sa.Column("land_area", sa.Float, nullable=False),
        sa.Column("soil_type", sa.String(80), nullable=False),
        sa.Column("irrigation_type", sa.String(80), nullable=False),
        sa.Column("created_at", sa.DateTime, nullable=False, server_default=sa.func.now()),
    )

    op.create_table(
        "crops",
        sa.Column("id", sa.Integer, primary_key=True),
        sa.Column("crop_name", sa.String(120), unique=True, nullable=False),
        sa.Column("crop_category", sa.String(80), nullable=False),
        sa.Column("crop_description", sa.Text, nullable=False),
        sa.Column("season", sa.String(60), nullable=False),
        sa.Column("growth_duration", sa.Integer, nullable=False),
    )

    op.create_table(
        "farm_crops",
        sa.Column("id", sa.Integer, primary_key=True),
        sa.Column("farm_id", sa.Integer, sa.ForeignKey("farms.id", ondelete="CASCADE"), nullable=False),
        sa.Column("crop_id", sa.Integer, sa.ForeignKey("crops.id", ondelete="CASCADE"), nullable=False),
        sa.Column("sowing_date", sa.String(30), nullable=False),
        sa.Column("expected_harvest_date", sa.String(30), nullable=False),
        sa.Column("growth_stage", sa.String(80), nullable=False),
        sa.Column("status", sa.String(30), nullable=False),
    )

    op.create_table(
        "soil_reports",
        sa.Column("id", sa.Integer, primary_key=True),
        sa.Column("farm_id", sa.Integer, sa.ForeignKey("farms.id", ondelete="CASCADE"), nullable=False),
        sa.Column("soil_ph", sa.Float, nullable=False),
        sa.Column("nitrogen", sa.Float, nullable=False),
        sa.Column("phosphorus", sa.Float, nullable=False),
        sa.Column("potassium", sa.Float, nullable=False),
        sa.Column("moisture", sa.Float, nullable=False),
        sa.Column("organic_carbon", sa.Float, nullable=False),
        sa.Column("report_file", sa.String(255), nullable=True),
        sa.Column("created_at", sa.DateTime, nullable=False, server_default=sa.func.now()),
    )

    op.create_table(
        "weather_records",
        sa.Column("id", sa.Integer, primary_key=True),
        sa.Column("farm_id", sa.Integer, sa.ForeignKey("farms.id", ondelete="SET NULL"), nullable=True),
        sa.Column("temperature", sa.Float, nullable=False),
        sa.Column("humidity", sa.Float, nullable=False),
        sa.Column("rainfall", sa.Float, nullable=False),
        sa.Column("wind_speed", sa.Float, nullable=False),
        sa.Column("recorded_at", sa.DateTime, nullable=False, server_default=sa.func.now()),
        sa.Column("source", sa.String(120), nullable=False),
    )

    op.create_table(
        "advisory_records",
        sa.Column("id", sa.Integer, primary_key=True),
        sa.Column("user_id", sa.Integer, sa.ForeignKey("users.id", ondelete="CASCADE"), nullable=False),
        sa.Column("farm_id", sa.Integer, sa.ForeignKey("farms.id", ondelete="SET NULL"), nullable=True),
        sa.Column("question", sa.Text, nullable=False),
        sa.Column("response", sa.Text, nullable=False),
        sa.Column("recommendation_type", sa.String(80), nullable=False),
        sa.Column("ai_provider", sa.String(120), nullable=False),
        sa.Column("created_at", sa.DateTime, nullable=False, server_default=sa.func.now()),
    )

    op.create_table(
        "pest_analyses",
        sa.Column("id", sa.Integer, primary_key=True),
        sa.Column("user_id", sa.Integer, sa.ForeignKey("users.id", ondelete="CASCADE"), nullable=False),
        sa.Column("farm_id", sa.Integer, sa.ForeignKey("farms.id", ondelete="SET NULL"), nullable=True),
        sa.Column("image_url", sa.String(255), nullable=False),
        sa.Column("possible_disease", sa.String(180), nullable=False),
        sa.Column("confidence", sa.Float, nullable=False),
        sa.Column("analysis", sa.Text, nullable=False),
        sa.Column("created_at", sa.DateTime, nullable=False, server_default=sa.func.now()),
    )

    op.create_table(
        "market_prices",
        sa.Column("id", sa.Integer, primary_key=True),
        sa.Column("crop_id", sa.Integer, sa.ForeignKey("crops.id", ondelete="CASCADE"), nullable=False),
        sa.Column("market_name", sa.String(150), nullable=False),
        sa.Column("location", sa.String(150), nullable=False),
        sa.Column("price", sa.Float, nullable=False),
        sa.Column("unit", sa.String(40), nullable=False),
        sa.Column("recorded_at", sa.String(30), nullable=False),
        sa.Column("source", sa.String(120), nullable=False),
    )

    op.create_table(
        "notifications",
        sa.Column("id", sa.Integer, primary_key=True),
        sa.Column("user_id", sa.Integer, sa.ForeignKey("users.id", ondelete="CASCADE"), nullable=False),
        sa.Column("title", sa.String(160), nullable=False),
        sa.Column("message", sa.Text, nullable=False),
        sa.Column("notification_type", sa.String(40), nullable=False),
        sa.Column("is_read", sa.Boolean, nullable=False, server_default=sa.text("false")),
        sa.Column("created_at", sa.DateTime, nullable=False, server_default=sa.func.now()),
    )

    op.create_table(
        "conversations",
        sa.Column("id", sa.Integer, primary_key=True),
        sa.Column("user_id", sa.Integer, sa.ForeignKey("users.id", ondelete="CASCADE"), nullable=False),
        sa.Column("title", sa.String(160), nullable=False),
        sa.Column("created_at", sa.DateTime, nullable=False, server_default=sa.func.now()),
    )

    op.create_table(
        "conversation_messages",
        sa.Column("id", sa.Integer, primary_key=True),
        sa.Column("conversation_id", sa.Integer, sa.ForeignKey("conversations.id", ondelete="CASCADE"), nullable=False),
        sa.Column("role", sa.String(20), nullable=False),
        sa.Column("message", sa.Text, nullable=False),
        sa.Column("created_at", sa.DateTime, nullable=False, server_default=sa.func.now()),
    )

    op.create_table(
        "knowledge_documents",
        sa.Column("id", sa.Integer, primary_key=True),
        sa.Column("title", sa.String(255), nullable=False),
        sa.Column("source", sa.String(255), nullable=False),
        sa.Column("document_type", sa.String(80), nullable=False),
        sa.Column("content", sa.Text, nullable=False),
        sa.Column("content_hash", sa.String(64), unique=True, nullable=False),
        sa.Column("created_at", sa.DateTime, nullable=False, server_default=sa.func.now()),
    )

    op.create_table(
        "knowledge_chunks",
        sa.Column("id", sa.Integer, primary_key=True),
        sa.Column("document_id", sa.Integer, sa.ForeignKey("knowledge_documents.id", ondelete="CASCADE"), nullable=False),
        sa.Column("content", sa.Text, nullable=False),
        sa.Column("embedding", Vector(64), nullable=False),
        sa.Column("metadata", sa.Text, nullable=False),
    )

    op.create_table(
        "farming_activities",
        sa.Column("id", sa.Integer, primary_key=True),
        sa.Column("farm_id", sa.Integer, sa.ForeignKey("farms.id", ondelete="CASCADE"), nullable=False),
        sa.Column("user_id", sa.Integer, sa.ForeignKey("users.id", ondelete="CASCADE"), nullable=False),
        sa.Column("activity_type", sa.String(80), nullable=False),
        sa.Column("description", sa.Text, nullable=False),
        sa.Column("activity_date", sa.String(30), nullable=False),
    )

    op.create_table(
        "agent_execution_logs",
        sa.Column("id", sa.Integer, primary_key=True),
        sa.Column("user_id", sa.Integer, sa.ForeignKey("users.id", ondelete="CASCADE"), nullable=False),
        sa.Column("agent_name", sa.String(80), nullable=False),
        sa.Column("execution_status", sa.String(40), nullable=False),
        sa.Column("execution_time", sa.Integer, nullable=False),
        sa.Column("created_at", sa.DateTime, nullable=False, server_default=sa.func.now()),
    )


def downgrade() -> None:
    for tbl in [
        "agent_execution_logs",
        "farming_activities",
        "knowledge_chunks",
        "knowledge_documents",
        "conversation_messages",
        "conversations",
        "notifications",
        "market_prices",
        "pest_analyses",
        "advisory_records",
        "weather_records",
        "soil_reports",
        "farm_crops",
        "crops",
        "farms",
        "farmer_profiles",
        "users",
    ]:
        op.drop_table(tbl)
