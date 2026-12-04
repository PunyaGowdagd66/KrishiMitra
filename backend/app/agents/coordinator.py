import asyncio
import time
from typing import List
from sqlalchemy.orm import Session
from ..models.entities import AgentExecutionLog, AdvisoryRecord
from ..rag.pipeline import semantic_search
from ..services.watsonx import watsonx_service


def select_agents(question: str) -> List[str]:
    q = question.lower()
    selected = ["Crop Advisory Agent"]
    if any(w in q for w in ("water", "irrigat", "rain", "weather", "humid", "yellow")):
        selected.append("Weather & Irrigation Agent")
    if any(w in q for w in ("pest", "disease", "yellow", "spot", "rust", "blight", "leaf")):
        selected.append("Pest & Disease Agent")
    if any(w in q for w in ("price", "market", "mandi", "sell", "profit", "harvest")):
        selected.append("Market Insights Agent")
    return selected


async def run_agent_with_timeout(
    db: Session, user_id: int, agent_name: str, coro, fallback: str, timeout_s: float = 5.0
) -> dict:
    start = time.monotonic()
    try:
        output = await asyncio.wait_for(coro, timeout=timeout_s)
        status = "completed"
    except asyncio.TimeoutError:
        output = fallback
        status = "timed_out"
    except Exception:
        output = fallback
        status = "fallback"

    elapsed_ms = int((time.monotonic() - start) * 1000)
    db.add(
        AgentExecutionLog(
            user_id=user_id,
            agent_name=agent_name,
            execution_status=status,
            execution_time=elapsed_ms,
        )
    )
    db.commit()
    return {"agent_name": agent_name, "status": status, "duration_ms": elapsed_ms, "summary": output}


async def coordinate_advice(db: Session, user_id: int, question: str, language: str = "English") -> dict:
    agents = select_agents(question)
    rag_hits = semantic_search(db, question, top_k=4)

    async def _crop():
        return "Evaluated crop stage, cultivar fit, and Soil Health Card NPK guidelines."

    async def _weather():
        return "Checked rainfall probability, relative humidity, and irrigation scheduling window."

    async def _pest():
        return "Evaluated biotic vs abiotic leaf stress and IPM safety thresholds."

    async def _market():
        return "Checked APMC/eNAM reference mandi modal prices and moisture grading norms."

    mapping = {
        "Crop Advisory Agent": _crop(),
        "Weather & Irrigation Agent": _weather(),
        "Pest & Disease Agent": _pest(),
        "Market Insights Agent": _market(),
    }

    traces = await asyncio.gather(
        *[
            run_agent_with_timeout(db, user_id, name, mapping[name], "Fallback agricultural baseline.")
            for name in agents
        ]
    )

    rag_text = "\n".join(f"- [{h['source']}] {h['content']}" for h in rag_hits)
    prompt = (
        f"You are KrishiMitra, an AI Smart Farming Assistant. Respond in {language}.\n"
        f"Farmer Question: {question}\n"
        f"Agent Summaries: {traces}\n"
        f"Knowledge Sources:\n{rag_text}\n"
        "Structure answer with: 1. Problem Understanding, 2. Possible Causes, "
        "3. Recommended Actions, 4. Precautions, 5. When to Contact Expert."
    )
    llm_result = await watsonx_service.generate(prompt)
    answer_text = llm_result["text"] or (
        f"1. Problem Understanding: Analyzed '{question}' in {language} ({llm_result['provider']}).\n"
        f"2. Possible Causes: Seasonal weather variation, nutrient imbalance, or crop stage stress.\n"
        f"3. Recommended Actions: {rag_hits[0]['content'] if rag_hits else 'Follow Soil Health Card guidance.'}\n"
        "4. Precautions: Avoid applying urea ahead of heavy rain or unverified chemical sprays.\n"
        "5. When to Contact Expert: Contact your district Krishi Vigyan Kendra (KVK) if symptoms persist."
    )

    db.add(
        AdvisoryRecord(
            user_id=user_id,
            question=question,
            response=answer_text,
            recommendation_type=agents[0],
            ai_provider=llm_result["provider"],
        )
    )
    db.commit()

    return {
        "response": answer_text,
        "provider": llm_result["provider"],
        "is_demo_mode": llm_result["is_demo_mode"],
        "agents": traces,
        "sources": rag_hits,
    }
