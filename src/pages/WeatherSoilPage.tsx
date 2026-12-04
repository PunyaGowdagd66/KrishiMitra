import { useEffect, useState } from 'react';
import {
  ResponsiveContainer,
  BarChart,
  Bar,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
} from 'recharts';
import { DashboardLayout } from '../layouts/DashboardLayout';
import { apiRequest } from '../services/api';
import { useToast } from '../context/ToastContext';
import type { Farm, SoilReport, WeatherData } from '../types';

export function WeatherSoilPage() {
  const { showToast } = useToast();
  const [farms, setFarms] = useState<Farm[]>([]);
  const [selectedFarmId, setSelectedFarmId] = useState<string>('');
  const [weather, setWeather] = useState<WeatherData | null>(null);
  const [soilReports, setSoilReports] = useState<SoilReport[]>([]);

  const [soilPh, setSoilPh] = useState('6.8');
  const [nitrogen, setNitrogen] = useState('250');
  const [phosphorus, setPhosphorus] = useState('24');
  const [potassium, setPotassium] = useState('280');
  const [moisture, setMoisture] = useState('42');
  const [organicCarbon, setOrganicCarbon] = useState('0.65');

  useEffect(() => {
    apiRequest<{ farms: Farm[] }>('/api/farms')
      .then((res) => {
        setFarms(res.farms);
        if (res.farms.length > 0) {
          setSelectedFarmId(String(res.farms[0].id));
        }
      })
      .catch(() => {});
  }, []);

  useEffect(() => {
    const q = selectedFarmId ? `?farm_id=${selectedFarmId}` : '';
    apiRequest<WeatherData>(`/api/weather/current${q}`)
      .then(setWeather)
      .catch(() => {});

    if (selectedFarmId) {
      apiRequest<{ reports: SoilReport[] }>(`/api/soil/${selectedFarmId}`)
        .then((res) => setSoilReports(res.reports))
        .catch(() => {});
    }
  }, [selectedFarmId]);

  const handleSaveSoil = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedFarmId) {
      showToast('Add a farm plot first before saving soil test reports.', 'error');
      return;
    }
    try {
      await apiRequest('/api/soil', {
        method: 'POST',
        body: JSON.stringify({
          farm_id: Number(selectedFarmId),
          soil_ph: Number(soilPh),
          nitrogen: Number(nitrogen),
          phosphorus: Number(phosphorus),
          potassium: Number(potassium),
          moisture: Number(moisture),
          organic_carbon: Number(organicCarbon),
        }),
      });
      showToast('Soil test report saved!', 'success');
      const res = await apiRequest<{ reports: SoilReport[] }>(`/api/soil/${selectedFarmId}`);
      setSoilReports(res.reports);
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Failed to save soil data', 'error');
    }
  };

  const handleSoilFileUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const f = e.target.files?.[0];
    if (!f || !selectedFarmId) return;
    const form = new FormData();
    form.append('farm_id', selectedFarmId);
    form.append('report', f);
    try {
      const res = await apiRequest<{ message: string }>('/api/soil/upload-report', {
        method: 'POST',
        body: form,
      });
      showToast(res.message, 'success');
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Report upload failed', 'error');
    }
  };

  return (
    <DashboardLayout title="Weather & Soil Intelligence">
      <div className="space-y-6">
        {/* Farm selector */}
        <div className="bg-white rounded-xl border border-[#183B2B]/10 p-4 flex flex-wrap items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <label htmlFor="ws-farm" className="text-xs font-medium text-[#14231B]/75">
              Select Farm Plot:
            </label>
            <select
              id="ws-farm"
              value={selectedFarmId}
              onChange={(e) => setSelectedFarmId(e.target.value)}
              className="px-3 py-1.5 rounded-lg border border-[#183B2B]/20 text-sm bg-white"
            >
              {farms.length === 0 ? (
                <option value="">Default District Station</option>
              ) : (
                farms.map((f) => (
                  <option key={f.id} value={f.id}>
                    {f.farm_name} ({f.location})
                  </option>
                ))
              )}
            </select>
          </div>
          {weather && (
            <span className="text-xs font-mono text-[#347653]">
              Source: {weather.source}
            </span>
          )}
        </div>

        {/* Weather Section */}
        {weather && (
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
            <div className="lg:col-span-5 bg-white rounded-xl border border-[#183B2B]/10 p-6 space-y-4">
              <div>
                <h2 className="font-display text-lg font-semibold text-[#183B2B]">Current Field Weather</h2>
                <p className="text-xs text-[#14231B]/65">
                  {weather.location} · {weather.condition}
                </p>
              </div>
              <div className="grid grid-cols-2 gap-4 pt-2">
                <div className="p-3.5 rounded-lg bg-[#F5F7F3]">
                  <div className="text-xs text-[#14231B]/60">Temperature</div>
                  <div className="font-mono text-xl font-semibold text-[#183B2B] tabular-nums">
                    {weather.temperatureC}°C
                  </div>
                </div>
                <div className="p-3.5 rounded-lg bg-[#F5F7F3]">
                  <div className="text-xs text-[#14231B]/60">Humidity</div>
                  <div className="font-mono text-xl font-semibold text-[#183B2B] tabular-nums">
                    {weather.humidityPct}%
                  </div>
                </div>
                <div className="p-3.5 rounded-lg bg-[#F5F7F3]">
                  <div className="text-xs text-[#14231B]/60">Rainfall Prob</div>
                  <div className="font-mono text-xl font-semibold text-[#183B2B] tabular-nums">
                    {weather.rainfallProbabilityPct}%
                  </div>
                </div>
                <div className="p-3.5 rounded-lg bg-[#F5F7F3]">
                  <div className="text-xs text-[#14231B]/60">Wind Speed</div>
                  <div className="font-mono text-xl font-semibold text-[#183B2B] tabular-nums">
                    {weather.windSpeedKmh} km/h
                  </div>
                </div>
              </div>
              <div className="pt-2 space-y-2">
                {weather.alerts.map((a, i) => (
                  <div key={i} className="text-xs p-3 rounded-lg bg-[#E8F3E5] text-[#183B2B]">
                    <span className="font-semibold">{a.title}: </span>
                    {a.message}
                  </div>
                ))}
              </div>
            </div>

            <div className="lg:col-span-7 bg-white rounded-xl border border-[#183B2B]/10 p-6">
              <h3 className="font-display text-base font-semibold text-[#183B2B] mb-4">5-Day Rainfall & Max Temp Forecast</h3>
              <div className="h-64 w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={weather.forecast}>
                    <CartesianGrid strokeDasharray="3 3" stroke="#E5EBE3" />
                    <XAxis dataKey="date" tick={{ fontSize: 11 }} />
                    <YAxis tick={{ fontSize: 11 }} />
                    <Tooltip />
                    <Bar dataKey="tempMaxC" name="Max Temp (°C)" fill="#183B2B" radius={[4, 4, 0, 0]} isAnimationActive={false} />
                    <Bar dataKey="rainProbPct" name="Rain Prob (%)" fill="#347653" radius={[4, 4, 0, 0]} isAnimationActive={false} />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </div>
          </div>
        )}

        {/* Soil Health Section */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          <div className="lg:col-span-5 bg-white rounded-xl border border-[#183B2B]/10 p-6">
            <h2 className="font-display text-lg font-semibold text-[#183B2B]">Enter Soil Health Card Values</h2>
            <form onSubmit={handleSaveSoil} className="mt-4 grid grid-cols-2 gap-3">
              <div>
                <label htmlFor="soil-ph" className="block text-xs font-medium mb-1">
                  Soil pH
                </label>
                <input
                  id="soil-ph"
                  type="number"
                  step="0.1"
                  required
                  value={soilPh}
                  onChange={(e) => setSoilPh(e.target.value)}
                  className="w-full px-3 py-2 rounded-lg border border-[#183B2B]/20 text-sm font-mono"
                />
              </div>
              <div>
                <label htmlFor="soil-oc" className="block text-xs font-medium mb-1">
                  Organic Carbon (%)
                </label>
                <input
                  id="soil-oc"
                  type="number"
                  step="0.01"
                  required
                  value={organicCarbon}
                  onChange={(e) => setOrganicCarbon(e.target.value)}
                  className="w-full px-3 py-2 rounded-lg border border-[#183B2B]/20 text-sm font-mono"
                />
              </div>
              <div>
                <label htmlFor="soil-n" className="block text-xs font-medium mb-1">
                  Nitrogen (kg/ha)
                </label>
                <input
                  id="soil-n"
                  type="number"
                  required
                  value={nitrogen}
                  onChange={(e) => setNitrogen(e.target.value)}
                  className="w-full px-3 py-2 rounded-lg border border-[#183B2B]/20 text-sm font-mono"
                />
              </div>
              <div>
                <label htmlFor="soil-p" className="block text-xs font-medium mb-1">
                  Phosphorus (kg/ha)
                </label>
                <input
                  id="soil-p"
                  type="number"
                  required
                  value={phosphorus}
                  onChange={(e) => setPhosphorus(e.target.value)}
                  className="w-full px-3 py-2 rounded-lg border border-[#183B2B]/20 text-sm font-mono"
                />
              </div>
              <div>
                <label htmlFor="soil-k" className="block text-xs font-medium mb-1">
                  Potassium (kg/ha)
                </label>
                <input
                  id="soil-k"
                  type="number"
                  required
                  value={potassium}
                  onChange={(e) => setPotassium(e.target.value)}
                  className="w-full px-3 py-2 rounded-lg border border-[#183B2B]/20 text-sm font-mono"
                />
              </div>
              <div>
                <label htmlFor="soil-moist" className="block text-xs font-medium mb-1">
                  Moisture (%)
                </label>
                <input
                  id="soil-moist"
                  type="number"
                  required
                  value={moisture}
                  onChange={(e) => setMoisture(e.target.value)}
                  className="w-full px-3 py-2 rounded-lg border border-[#183B2B]/20 text-sm font-mono"
                />
              </div>
              <div className="col-span-2 pt-2">
                <button
                  type="submit"
                  className="w-full py-2.5 rounded-lg bg-[#183B2B] hover:bg-[#347653] text-white text-sm font-medium"
                >
                  Save Soil Test Report
                </button>
              </div>
            </form>

            <div className="mt-4 pt-4 border-t border-[#183B2B]/10">
              <label htmlFor="soil-file" className="block text-xs font-medium mb-1.5">
                Upload Soil Report File (PDF / Image / TXT)
              </label>
              <input id="soil-file" type="file" onChange={handleSoilFileUpload} className="text-xs w-full" />
            </div>
          </div>

          <div className="lg:col-span-7 bg-white rounded-xl border border-[#183B2B]/10 p-6">
            <h2 className="font-display text-lg font-semibold text-[#183B2B] mb-4">Recorded Soil Health Reports</h2>
            {soilReports.length === 0 ? (
              <p className="text-sm text-[#14231B]/60">No soil reports recorded for this farm plot yet.</p>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-sm">
                  <thead>
                    <tr className="border-b border-[#183B2B]/10 text-left text-xs text-[#14231B]/60">
                      <th className="pb-2">pH</th>
                      <th className="pb-2">N / P / K (kg/ha)</th>
                      <th className="pb-2">OC (%)</th>
                      <th className="pb-2">Moisture</th>
                      <th className="pb-2">Source</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#183B2B]/10 font-mono text-xs tabular-nums">
                    {soilReports.map((r) => (
                      <tr key={r.id} className="h-10">
                        <td className="font-semibold text-[#183B2B]">{r.soil_ph}</td>
                        <td>
                          {r.nitrogen} / {r.phosphorus} / {r.potassium}
                        </td>
                        <td>{r.organic_carbon}%</td>
                        <td>{r.moisture}%</td>
                        <td className="font-sans text-[#14231B]/70">{r.source}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </div>
      </div>
    </DashboardLayout>
  );
}
