import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  ResponsiveContainer,
  AreaChart,
  Area,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
} from 'recharts';
import { DashboardLayout } from '../layouts/DashboardLayout';
import { apiRequest } from '../services/api';
import { useAuth } from '../context/AuthContext';
import type { Farm, MarketPriceRecord, SoilReport, WeatherData } from '../types';

interface DashboardPayload {
  summary: {
    totalLandAcres: number;
    farmCount: number;
    activeCrop: string;
    growthStage: string;
    irrigationType: string;
    unreadNotifications: number;
  };
  farms: Farm[];
  weather: WeatherData;
  latestSoil: SoilReport | null;
  recentAdvisories: Array<{
    id: number;
    question: string;
    recommendation_type: string;
    ai_provider: string;
    created_at: string;
  }>;
  recentActivities: Array<{
    id: number;
    farm_name: string;
    activity_type: string;
    description: string;
    activity_date: string;
  }>;
  topMarketPrices: MarketPriceRecord[];
  isSampleMarketData: boolean;
}

export function DashboardPage() {
  const { user } = useAuth();
  const [data, setData] = useState<DashboardPayload | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    apiRequest<DashboardPayload>('/api/analytics/dashboard')
      .then(setData)
      .catch((err) => setError(err instanceof Error ? err.message : 'Unable to load dashboard'));
  }, []);

  return (
    <DashboardLayout title="Farmer Dashboard">
      {error ? (
        <div className="bg-white rounded-xl border border-red-200 p-6 text-sm text-red-700">{error}</div>
      ) : !data ? (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 animate-pulse">
          {[1, 2, 3, 4].map((i) => (
            <div key={i} className="h-28 bg-white rounded-xl border border-[#183B2B]/10" />
          ))}
        </div>
      ) : (
        <div className="space-y-6">
          {/* Welcome Banner */}
          <div className="bg-white rounded-xl border border-[#183B2B]/10 p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div>
              <p className="text-xs text-[#347653] font-medium">
                {user?.village}, {user?.district}, {user?.state} · Preferred Language: {user?.preferred_language || 'English'}
              </p>
              <h2 className="font-display text-2xl font-bold text-[#183B2B] mt-1">
                Namaste, {user?.full_name}
              </h2>
            </div>
            <div className="flex flex-wrap gap-3">
              <Link
                to="/farms"
                className="px-4 py-2 rounded-lg border border-[#183B2B]/20 text-xs font-medium text-[#183B2B] hover:bg-[#F5F7F3] whitespace-nowrap"
              >
                Manage Farms
              </Link>
              <Link
                to="/pest-detection"
                className="px-4 py-2 rounded-lg bg-[#347653] hover:bg-[#183B2B] text-white text-xs font-medium whitespace-nowrap"
              >
                Scan Crop Leaf
              </Link>
            </div>
          </div>

          {/* 4 KPI Summary Cards */}
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            <div className="bg-white rounded-xl border border-[#183B2B]/10 p-5">
              <div className="text-xs text-[#14231B]/60">Total Farmland</div>
              <div className="font-mono text-2xl font-semibold text-[#183B2B] mt-2 tabular-nums">
                {data.summary.totalLandAcres} acres
              </div>
              <div className="text-xs text-[#347653] mt-1 tabular-nums">
                {data.summary.farmCount} registered plots · {data.summary.irrigationType}
              </div>
            </div>

            <div className="bg-white rounded-xl border border-[#183B2B]/10 p-5">
              <div className="text-xs text-[#14231B]/60">Primary Active Crop</div>
              <div className="font-display text-xl font-semibold text-[#183B2B] mt-2 truncate">
                {data.summary.activeCrop}
              </div>
              <div className="text-xs text-[#14231B]/70 mt-1">Stage: {data.summary.growthStage}</div>
            </div>

            <div className="bg-white rounded-xl border border-[#183B2B]/10 p-5">
              <div className="text-xs text-[#14231B]/60">
                Weather ({data.weather.isSampleData ? 'Sample Data' : data.weather.source})
              </div>
              <div className="font-mono text-2xl font-semibold text-[#183B2B] mt-2 tabular-nums">
                {data.weather.temperatureC}°C
              </div>
              <div className="text-xs text-[#14231B]/70 mt-1 tabular-nums">
                Humidity {data.weather.humidityPct}% · Rain prob {data.weather.rainfallProbabilityPct}%
              </div>
            </div>

            <div className="bg-white rounded-xl border border-[#183B2B]/10 p-5">
              <div className="text-xs text-[#14231B]/60">Soil Health Overview</div>
              <div className="font-mono text-2xl font-semibold text-[#183B2B] mt-2 tabular-nums">
                {data.latestSoil ? `pH ${data.latestSoil.soil_ph}` : 'No Report'}
              </div>
              <div className="text-xs text-[#14231B]/70 mt-1 tabular-nums">
                {data.latestSoil
                  ? `N:${data.latestSoil.nitrogen} · P:${data.latestSoil.phosphorus} · K:${data.latestSoil.potassium} kg/ha`
                  : 'Upload Soil Health Card'}
              </div>
            </div>
          </div>

          {/* Forecast Chart + Weather/Pest Alerts */}
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
            <div className="lg:col-span-7 bg-white rounded-xl border border-[#183B2B]/10 p-6">
              <div className="flex items-center justify-between gap-4 mb-4">
                <div>
                  <h3 className="font-display text-base font-semibold text-[#183B2B]">
                    5-Day Temperature & Rainfall Probability
                  </h3>
                  <p className="text-xs text-[#14231B]/60">{data.weather.location}</p>
                </div>
                <Link to="/weather-soil" className="text-xs font-medium text-[#347653] hover:underline whitespace-nowrap">
                  Full Weather & Soil
                </Link>
              </div>
              <div className="h-64 w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <AreaChart data={data.weather.forecast}>
                    <CartesianGrid strokeDasharray="3 3" stroke="#E5EBE3" />
                    <XAxis dataKey="date" tick={{ fontSize: 11 }} />
                    <YAxis tick={{ fontSize: 11 }} />
                    <Tooltip />
                    <Area
                      type="monotone"
                      dataKey="tempMaxC"
                      name="Max Temp (°C)"
                      stroke="#183B2B"
                      fill="#E8F3E5"
                      isAnimationActive={false}
                    />
                    <Area
                      type="monotone"
                      dataKey="rainProbPct"
                      name="Rain Prob (%)"
                      stroke="#347653"
                      fill="#347653"
                      fillOpacity={0.15}
                      isAnimationActive={false}
                    />
                  </AreaChart>
                </ResponsiveContainer>
              </div>
            </div>

            <div className="lg:col-span-5 bg-white rounded-xl border border-[#183B2B]/10 p-6 flex flex-col justify-between">
              <div>
                <div className="flex items-center justify-between mb-4">
                  <h3 className="font-display text-base font-semibold text-[#183B2B]">
                    Field Alerts & Irrigation Status
                  </h3>
                  <Link to="/notifications" className="text-xs font-medium text-[#347653] hover:underline">
                    All ({data.summary.unreadNotifications} unread)
                  </Link>
                </div>
                <div className="divide-y divide-[#183B2B]/10">
                  {data.weather.alerts.map((al, idx) => (
                    <div key={idx} className="py-3 first:pt-0 last:pb-0">
                      <div className="text-xs font-semibold text-[#183B2B]">
                        {al.severity.toUpperCase()} · {al.title}
                      </div>
                      <p className="text-xs text-[#14231B]/75 mt-1 leading-relaxed">{al.message}</p>
                    </div>
                  ))}
                </div>
              </div>
              <Link
                to="/recommendations"
                className="mt-5 block text-center py-2 px-4 rounded-lg bg-[#E8F3E5] text-[#183B2B] text-xs font-medium hover:bg-[#347653] hover:text-white transition-colors"
              >
                View Personalized Farm Recommendations
              </Link>
            </div>
          </div>

          {/* Market Rates + Recent Activities + Advisory History */}
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
            <div className="lg:col-span-6 bg-white rounded-xl border border-[#183B2B]/10 p-6">
              <div className="flex items-center justify-between mb-4">
                <div>
                  <h3 className="font-display text-base font-semibold text-[#183B2B]">Mandi Price Watch (₹/Quintal)</h3>
                  <p className="text-xs text-[#14231B]/60">
                    {data.isSampleMarketData ? 'Sample Reference Mandi Rates' : 'Live eNAM Feed'}
                  </p>
                </div>
                <Link to="/market" className="text-xs font-medium text-[#347653] hover:underline">
                  Profit Estimator
                </Link>
              </div>
              <div className="overflow-x-auto">
                <table className="w-full text-sm">
                  <thead>
                    <tr className="border-b border-[#183B2B]/10 text-left text-xs text-[#14231B]/60">
                      <th className="pb-2 font-medium">Crop</th>
                      <th className="pb-2 font-medium">Mandi Yard</th>
                      <th className="pb-2 font-medium text-right">Price (₹)</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#183B2B]/10">
                    {data.topMarketPrices.map((m) => (
                      <tr key={m.id} className="h-10">
                        <td className="font-medium text-[#183B2B]">{m.crop_name}</td>
                        <td className="text-xs text-[#14231B]/75">{m.market_name}</td>
                        <td className="text-right font-mono tabular-nums font-medium text-[#347653]">
                          ₹{m.price.toLocaleString('en-IN')}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>

            <div className="lg:col-span-6 bg-white rounded-xl border border-[#183B2B]/10 p-6">
              <div className="flex items-center justify-between mb-4">
                <h3 className="font-display text-base font-semibold text-[#183B2B]">Recent Farm Activities & Advisories</h3>
                <Link to="/analytics" className="text-xs font-medium text-[#347653] hover:underline">
                  Log Activity
                </Link>
              </div>
              {data.recentActivities.length === 0 && data.recentAdvisories.length === 0 ? (
                <p className="text-sm text-[#14231B]/60 py-6 text-center">
                  No activities or advisories logged yet. Ask the AI Farming Advisor to start.
                </p>
              ) : (
                <div className="space-y-3">
                  {data.recentActivities.slice(0, 3).map((act) => (
                    <div key={`act-${act.id}`} className="text-xs border-b border-[#183B2B]/10 pb-2.5">
                      <div className="font-medium text-[#183B2B]">
                        {act.activity_type} · {act.farm_name} · <span className="font-mono">{act.activity_date}</span>
                      </div>
                      <p className="text-[#14231B]/75 mt-0.5">{act.description}</p>
                    </div>
                  ))}
                  {data.recentAdvisories.slice(0, 2).map((adv) => (
                    <div key={`adv-${adv.id}`} className="text-xs pt-1">
                      <div className="font-medium text-[#347653]">AI Advisory · {adv.recommendation_type}</div>
                      <p className="text-[#14231B]/80 mt-0.5 truncate">{adv.question}</p>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        </div>
      )}
    </DashboardLayout>
  );
}
