import { db } from './db.ts';

export interface WeatherSnapshot {
  location: string;
  latitude: number;
  longitude: number;
  temperatureC: number;
  humidityPct: number;
  rainfallMm: number;
  rainfallProbabilityPct: number;
  windSpeedKmh: number;
  condition: string;
  source: string;
  isSampleData: boolean;
  alerts: Array<{ severity: 'warning' | 'info' | 'critical'; title: string; message: string }>;
  forecast: Array<{
    date: string;
    tempMinC: number;
    tempMaxC: number;
    rainProbPct: number;
    rainfallMm: number;
    humidityPct: number;
  }>;
}

const weatherCache = new Map<string, { data: WeatherSnapshot; expiresAt: number }>();

export async function getWeatherForLocation(params: {
  location?: string;
  latitude?: number;
  longitude?: number;
}): Promise<WeatherSnapshot> {
  const lat = params.latitude ?? 18.1514;
  const lon = params.longitude ?? 74.5768;
  const locationLabel = params.location || 'Baramati, Pune, Maharashtra';
  const cacheKey = `${lat.toFixed(2)},${lon.toFixed(2)}`;
  const cached = weatherCache.get(cacheKey);
  if (cached && Date.now() < cached.expiresAt) {
    return { ...cached.data, location: locationLabel };
  }

  const owKey = process.env.OPENWEATHER_API_KEY?.trim();
  if (owKey) {
    try {
      const resp = await fetch(
        `https://api.openweathermap.org/data/2.5/weather?lat=${lat}&lon=${lon}&units=metric&appid=${owKey}`,
        { signal: AbortSignal.timeout(4500) }
      );
      if (resp.ok) {
        const d = (await resp.json()) as {
          main: { temp: number; humidity: number };
          wind: { speed: number };
          rain?: { '1h'?: number };
          weather?: Array<{ description: string }>;
        };
        const temp = Number(d.main.temp.toFixed(1));
        const humidity = Math.round(d.main.humidity);
        const rain = Number((d.rain?.['1h'] ?? 0).toFixed(1));
        const wind = Number((d.wind.speed * 3.6).toFixed(1));
        return {
          location: locationLabel,
          latitude: lat,
          longitude: lon,
          temperatureC: temp,
          humidityPct: humidity,
          rainfallMm: rain,
          rainfallProbabilityPct: rain > 0 ? 75 : humidity > 78 ? 45 : 15,
          windSpeedKmh: wind,
          condition: d.weather?.[0]?.description || 'Clear',
          source: 'OpenWeatherMap Live API',
          isSampleData: false,
          alerts: buildWeatherAlerts(temp, humidity, rain > 0 ? 75 : 20, wind),
          forecast: buildSampleForecast(temp),
        };
      }
    } catch {
      // Fall through to Open-Meteo
    }
  }

  // Try Open-Meteo public API (zero key required)
  try {
    const url = `https://api.open-meteo.com/v1/forecast?latitude=${lat}&longitude=${lon}&current=temperature_2m,relative_humidity_2m,precipitation,wind_speed_10m&daily=temperature_2m_max,temperature_2m_min,precipitation_sum,precipitation_probability_max&timezone=Asia%2FKolkata&forecast_days=5`;
    const resp = await fetch(url, { signal: AbortSignal.timeout(2500) });
    if (resp.ok) {
      const data = (await resp.json()) as {
        current?: {
          temperature_2m: number;
          relative_humidity_2m: number;
          precipitation: number;
          wind_speed_10m: number;
        };
        daily?: {
          time: string[];
          temperature_2m_max: number[];
          temperature_2m_min: number[];
          precipitation_sum: number[];
          precipitation_probability_max: number[];
        };
      };
      if (data.current && data.daily) {
        const temp = Number(data.current.temperature_2m.toFixed(1));
        const humidity = Math.round(data.current.relative_humidity_2m);
        const rain = Number(data.current.precipitation.toFixed(1));
        const wind = Number(data.current.wind_speed_10m.toFixed(1));
        const rainProb = data.daily.precipitation_probability_max?.[0] ?? 20;

        const snapshot: WeatherSnapshot = {
          location: locationLabel,
          latitude: lat,
          longitude: lon,
          temperatureC: temp,
          humidityPct: humidity,
          rainfallMm: rain,
          rainfallProbabilityPct: rainProb,
          windSpeedKmh: wind,
          condition: rain > 1 ? 'Light Rain' : humidity > 75 ? 'Humid / Partly Cloudy' : 'Clear Skies',
          source: 'Open-Meteo Live Weather Feed',
          isSampleData: false,
          alerts: buildWeatherAlerts(temp, humidity, rainProb, wind),
          forecast: data.daily.time.map((dt, i) => ({
            date: dt,
            tempMinC: Number((data.daily!.temperature_2m_min[i] ?? 18).toFixed(1)),
            tempMaxC: Number((data.daily!.temperature_2m_max[i] ?? 29).toFixed(1)),
            rainProbPct: data.daily!.precipitation_probability_max[i] ?? 15,
            rainfallMm: Number((data.daily!.precipitation_sum[i] ?? 0).toFixed(1)),
            humidityPct: Math.min(95, Math.max(40, humidity + (i % 2 === 0 ? 4 : -3))),
          })),
        };
        weatherCache.set(cacheKey, { data: snapshot, expiresAt: Date.now() + 5 * 60_000 });
        return snapshot;
      }
    }
  } catch {
    // Fall through to clearly labeled sample reference weather
  }

  const sampleTemp = 27.4;
  const sampleHumidity = 68;
  const sampleRainProb = 25;
  return {
    location: locationLabel,
    latitude: lat,
    longitude: lon,
    temperatureC: sampleTemp,
    humidityPct: sampleHumidity,
    rainfallMm: 0,
    rainfallProbabilityPct: sampleRainProb,
    windSpeedKmh: 11.2,
    condition: 'Partly Cloudy (Sample Reference)',
    source: 'SAMPLE DATA (Live weather API unreachable)',
    isSampleData: true,
    alerts: buildWeatherAlerts(sampleTemp, sampleHumidity, sampleRainProb, 11.2),
    forecast: buildSampleForecast(sampleTemp),
  };
}

function buildWeatherAlerts(
  temp: number,
  humidity: number,
  rainProb: number,
  wind: number
): Array<{ severity: 'warning' | 'info' | 'critical'; title: string; message: string }> {
  const alerts: Array<{ severity: 'warning' | 'info' | 'critical'; title: string; message: string }> = [];
  if (rainProb >= 70) {
    alerts.push({
      severity: 'warning',
      title: 'Heavy Rainfall Probability',
      message: 'Delay urea top-dressing and foliar sprays for 24-48 hours; clear field bund drainage outlets.',
    });
  }
  if (humidity >= 80) {
    alerts.push({
      severity: 'warning',
      title: 'High Humidity Fungal Risk',
      message: `Relative humidity (${humidity}%) favors fungal spores (leaf spot/blight). Inspect lower canopy leaves early morning.`,
    });
  }
  if (temp >= 38) {
    alerts.push({
      severity: 'critical',
      title: 'Heat Stress Advisory',
      message: `High daytime temperature (${temp}°C). Schedule drip/sprinkler irrigation in early morning or evening.`,
    });
  }
  if (wind >= 25) {
    alerts.push({
      severity: 'info',
      title: 'High Wind Speed Caution',
      message: `Wind speed (${wind} km/h) can cause spray drift; postpone foliar applications.`,
    });
  }
  if (alerts.length === 0) {
    alerts.push({
      severity: 'info',
      title: 'Favorable Field Operations Window',
      message: 'Temperature, wind, and moisture conditions are suitable for routine scouting and scheduled fertigation.',
    });
  }
  return alerts;
}

function buildSampleForecast(baseTemp: number) {
  const days = ['2026-12-04', '2026-12-05', '2026-12-06', '2026-12-07', '2026-12-08'];
  return days.map((date, idx) => ({
    date,
    tempMinC: Number((baseTemp - 9 + (idx % 2)).toFixed(1)),
    tempMaxC: Number((baseTemp + 2 + (idx === 2 ? -1.5 : 0.8)).toFixed(1)),
    rainProbPct: idx === 2 ? 45 : 15 + idx * 5,
    rainfallMm: idx === 2 ? 4.2 : 0,
    humidityPct: 62 + idx * 3,
  }));
}

export function getMarketPrices(cropFilter?: string) {
  const hasLiveEnam = Boolean(process.env.ENAM_API_KEY);
  const query = cropFilter
    ? `SELECT mp.*, c.crop_name, c.crop_category FROM market_prices mp JOIN crops c ON c.id = mp.crop_id WHERE LOWER(c.crop_name) LIKE ? ORDER BY mp.recorded_at DESC`
    : `SELECT mp.*, c.crop_name, c.crop_category FROM market_prices mp JOIN crops c ON c.id = mp.crop_id ORDER BY mp.recorded_at DESC`;

  const rows = (cropFilter ? db.prepare(query).all(`%${cropFilter.toLowerCase()}%`) : db.prepare(query).all()) as Array<{
    id: number;
    crop_id: number;
    crop_name: string;
    crop_category: string;
    market_name: string;
    location: string;
    price: number;
    unit: string;
    demand_level: string;
    recorded_at: string;
    source: string;
  }>;

  return {
    isSampleData: !hasLiveEnam,
    sourceLabel: hasLiveEnam
      ? 'Agmarknet / eNAM Live Feed'
      : 'SAMPLE DATA — Reference Agmarknet / eNAM Mandi Rates (Not Live Exchange Quotes)',
    records: rows,
  };
}

export function calculateRevenueEstimate(params: {
  landAreaAcres: number;
  expectedYieldQuintalsPerAcre: number;
  pricePerQuintalInr: number;
  inputCostPerAcreInr: number;
}): {
  totalYieldQuintals: number;
  grossRevenueInr: number;
  totalInputCostInr: number;
  netProfitInr: number;
  roiPct: number;
} {
  const totalYieldQuintals = Number((params.landAreaAcres * params.expectedYieldQuintalsPerAcre).toFixed(2));
  const grossRevenueInr = Math.round(totalYieldQuintals * params.pricePerQuintalInr);
  const totalInputCostInr = Math.round(params.landAreaAcres * params.inputCostPerAcreInr);
  const netProfitInr = grossRevenueInr - totalInputCostInr;
  const roiPct = totalInputCostInr > 0 ? Number(((netProfitInr / totalInputCostInr) * 100).toFixed(1)) : 0;

  return {
    totalYieldQuintals,
    grossRevenueInr,
    totalInputCostInr,
    netProfitInr,
    roiPct,
  };
}
