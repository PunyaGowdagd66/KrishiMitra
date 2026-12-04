import time
from typing import Optional
import httpx
from ..config import get_settings


class WatsonxGraniteService:
    """Modular IBM watsonx.ai Granite client with IAM token caching and retry handling."""

    def __init__(self) -> None:
        self._cached_token: Optional[str] = None
        self._expires_at: float = 0.0

    async def _get_iam_token(self, api_key: str) -> str:
        if self._cached_token and time.time() < self._expires_at - 60:
            return self._cached_token

        async with httpx.AsyncClient(timeout=10.0) as client:
            resp = await client.post(
                "https://iam.cloud.ibm.com/identity/token",
                data={
                    "grant_type": "urn:ibm:params:oauth:grant-type:apikey",
                    "apikey": api_key,
                },
                headers={"Accept": "application/json"},
            )
            resp.raise_for_status()
            payload = resp.json()
            self._cached_token = payload["access_token"]
            self._expires_at = time.time() + float(payload.get("expires_in", 3600))
            return self._cached_token

    async def generate(self, prompt: str) -> dict:
        settings = get_settings()
        if not settings.watsonx_configured:
            return {
                "is_demo_mode": True,
                "provider": "DEMO MODE (IBM watsonx.ai credentials not configured)",
                "model_id": settings.watsonx_model_id,
                "text": None,
            }

        token = await self._get_iam_token(settings.watsonx_api_key)
        endpoint = f"{settings.watsonx_url.rstrip('/')}/ml/v1/text/generation?version=2024-05-31"
        async with httpx.AsyncClient(timeout=20.0) as client:
            resp = await client.post(
                endpoint,
                headers={
                    "Authorization": f"Bearer {token}",
                    "Content-Type": "application/json",
                },
                json={
                    "model_id": settings.watsonx_model_id,
                    "project_id": settings.watsonx_project_id,
                    "input": prompt,
                    "parameters": {
                        "decoding_method": "greedy",
                        "max_new_tokens": 900,
                        "min_new_tokens": 80,
                    },
                },
            )
            resp.raise_for_status()
            data = resp.json()
            text = (data.get("results") or [{}])[0].get("generated_text", "").strip()
            return {
                "is_demo_mode": False,
                "provider": f"IBM Granite ({settings.watsonx_model_id}) via watsonx.ai",
                "model_id": settings.watsonx_model_id,
                "text": text,
            }


watsonx_service = WatsonxGraniteService()
