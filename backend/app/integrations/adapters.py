import httpx
from ..config import get_settings


async def fetch_weather(lat: float = 18.1514, lon: float = 74.5768) -> dict:
    settings = get_settings()
    if settings.openweather_api_key:
        try:
            async with httpx.AsyncClient(timeout=5.0) as client:
                r = await client.get(
                    "https://api.openweathermap.org/data/2.5/weather",
                    params={"lat": lat, "lon": lon, "units": "metric", "appid": settings.openweather_api_key},
                )
                r.raise_for_status()
                d = r.json()
                return {
                    "temperature_c": d["main"]["temp"],
                    "humidity_pct": d["main"]["humidity"],
                    "wind_kmh": round(d["wind"]["speed"] * 3.6, 1),
                    "source": "OpenWeatherMap Live API",
                    "is_sample_data": False,
                }
        except Exception:
            pass

    return {
        "temperature_c": 27.4,
        "humidity_pct": 68,
        "wind_kmh": 11.2,
        "source": "SAMPLE DATA (Configure OPENWEATHER_API_KEY for live station data)",
        "is_sample_data": True,
    }


def estimate_revenue(
    land_area_acres: float, yield_quintals_per_acre: float, price_per_quintal_inr: float, input_cost_per_acre_inr: float
) -> dict:
    total_yield = round(land_area_acres * yield_quintals_per_acre, 2)
    gross = round(total_yield * price_per_quintal_inr)
    cost = round(land_area_acres * input_cost_per_acre_inr)
    net = gross - cost
    roi = round((net / cost) * 100, 1) if cost > 0 else 0.0
    return {
        "total_yield_quintals": total_yield,
        "gross_revenue_inr": gross,
        "total_input_cost_inr": cost,
        "net_profit_inr": net,
        "roi_pct": roi,
    }
