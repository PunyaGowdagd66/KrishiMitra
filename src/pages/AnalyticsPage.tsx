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
import type { Farm } from '../types';

interface ProgressData {
  activities: Array<{
    id: number;
    farm_name: string;
    activity_type: string;
    description: string;
    activity_date: string;
  }>;
  farmCrops: Array<{
    id: number;
    farm_name: string;
    crop_name: string;
    sowing_date: string;
    expected_harvest_date: string;
    growth_stage: string;
    status: string;
  }>;
  stats: {
    totalActivities: number;
    advisoriesCompleted: number;
    pestScansLogged: number;
  };
}

export function AnalyticsPage() {
  const { showToast } = useToast();
  const [data, setData] = useState<ProgressData | null>(null);
  const [farms, setFarms] = useState<Farm[]>([]);
  const [farmId, setFarmId] = useState('');
  const [activityType, setActivityType] = useState('Irrigation');
  const [description, setDescription] = useState('');
  const [activityDate, setActivityDate] = useState(new Date().toISOString().slice(0, 10));

  const load = async () => {
    try {
      const [pRes, fRes] = await Promise.all([
        apiRequest<ProgressData>('/api/analytics/crop-progress'),
        apiRequest<{ farms: Farm[] }>('/api/farms'),
      ]);
      setData(pRes);
      setFarms(fRes.farms);
      if (fRes.farms.length > 0 && !farmId) setFarmId(String(fRes.farms[0].id));
    } catch {
      showToast('Failed to load progress analytics', 'error');
    }
  };

  useEffect(() => {
    load();
  }, []);

  const addActivity = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!farmId) {
      showToast('Register a farm plot first.', 'error');
      return;
    }
    try {
      await apiRequest('/api/analytics/activities', {
        method: 'POST',
        body: JSON.stringify({
          farm_id: Number(farmId),
          activity_type: activityType,
          description,
          activity_date: activityDate,
        }),
      });
      showToast('Farming activity logged!', 'success');
      setDescription('');
      load();
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Failed to log activity', 'error');
    }
  };

  const chartData = data
    ? Object.entries(
        data.activities.reduce<Record<string, number>>((acc, a) => {
          acc[a.activity_type] = (acc[a.activity_type] || 0) + 1;
          return acc;
        }, {})
      ).map(([type, count]) => ({ type, count }))
    : [];

  return (
    <DashboardLayout title="Farming Progress Analytics">
      {!data ? (
        <div className="bg-white rounded-xl border border-[#183B2B]/10 p-6 text-sm text-[#14231B]/60">
          Loading progress analytics...
        </div>
      ) : (
        <div className="space-y-6">
          {/* Summary Stats */}
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <div className="bg-white rounded-xl border border-[#183B2B]/10 p-5">
              <div className="text-xs text-[#14231B]/60">Logged Field Activities</div>
              <div className="font-mono text-2xl font-semibold text-[#183B2B] mt-1 tabular-nums">
                {data.stats.totalActivities}
              </div>
            </div>
            <div className="bg-white rounded-xl border border-[#183B2B]/10 p-5">
              <div className="text-xs text-[#14231B]/60">AI Advisories Completed</div>
              <div className="font-mono text-2xl font-semibold text-[#347653] mt-1 tabular-nums">
                {data.stats.advisoriesCompleted}
              </div>
            </div>
            <div className="bg-white rounded-xl border border-[#183B2B]/10 p-5">
              <div className="text-xs text-[#14231B]/60">Pest & Leaf Scans Logged</div>
              <div className="font-mono text-2xl font-semibold text-[#183B2B] mt-1 tabular-nums">
                {data.stats.pestScansLogged}
              </div>
            </div>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
            {/* Log Activity Form */}
            <div className="lg:col-span-5 bg-white rounded-xl border border-[#183B2B]/10 p-6">
              <h2 className="font-display text-lg font-semibold text-[#183B2B]">Record Farming Activity</h2>
              <form onSubmit={addActivity} className="mt-4 space-y-4">
                <div>
                  <label htmlFor="act-farm" className="block text-xs font-medium mb-1">
                    Farm Plot
                  </label>
                  <select
                    id="act-farm"
                    value={farmId}
                    onChange={(e) => setFarmId(e.target.value)}
                    className="w-full px-3 py-2 rounded-lg border border-[#183B2B]/20 text-sm bg-white"
                  >
                    {farms.map((f) => (
                      <option key={f.id} value={f.id}>
                        {f.farm_name}
                      </option>
                    ))}
                  </select>
                </div>
                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label htmlFor="act-type" className="block text-xs font-medium mb-1">
                      Activity Type
                    </label>
                    <select
                      id="act-type"
                      value={activityType}
                      onChange={(e) => setActivityType(e.target.value)}
                      className="w-full px-3 py-2 rounded-lg border border-[#183B2B]/20 text-sm bg-white"
                    >
                      {['Irrigation', 'Fertilizer', 'Scouting', 'Weeding', 'Harvesting'].map((t) => (
                        <option key={t} value={t}>
                          {t}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <label htmlFor="act-date" className="block text-xs font-medium mb-1">
                      Date
                    </label>
                    <input
                      id="act-date"
                      type="date"
                      value={activityDate}
                      onChange={(e) => setActivityDate(e.target.value)}
                      className="w-full px-3 py-2 rounded-lg border border-[#183B2B]/20 text-sm font-mono"
                    />
                  </div>
                </div>
                <div>
                  <label htmlFor="act-desc" className="block text-xs font-medium mb-1">
                    Activity Notes
                  </label>
                  <textarea
                    id="act-desc"
                    rows={2}
                    required
                    value={description}
                    onChange={(e) => setDescription(e.target.value)}
                    placeholder="e.g., Applied 25 kg/acre split urea after soil moisture check"
                    className="w-full px-3.5 py-2 rounded-lg border border-[#183B2B]/20 text-sm"
                  />
                </div>
                <button
                  type="submit"
                  className="w-full py-2.5 rounded-lg bg-[#183B2B] hover:bg-[#347653] text-white text-sm font-medium"
                >
                  Log Activity
                </button>
              </form>
            </div>

            {/* Chart */}
            <div className="lg:col-span-7 bg-white rounded-xl border border-[#183B2B]/10 p-6">
              <h2 className="font-display text-base font-semibold text-[#183B2B] mb-4">
                Operations Breakdown by Activity Type
              </h2>
              <div className="h-64 w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={chartData}>
                    <CartesianGrid strokeDasharray="3 3" stroke="#E5EBE3" />
                    <XAxis dataKey="type" tick={{ fontSize: 11 }} />
                    <YAxis allowDecimals={false} tick={{ fontSize: 11 }} />
                    <Tooltip />
                    <Bar dataKey="count" name="Records" fill="#347653" radius={[4, 4, 0, 0]} isAnimationActive={false} />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </div>
          </div>

          {/* Crop Milestones + Activity Table */}
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            <div className="bg-white rounded-xl border border-[#183B2B]/10 p-6">
              <h3 className="font-display text-base font-semibold text-[#183B2B] mb-4">Crop Growth Milestones</h3>
              {data.farmCrops.length === 0 ? (
                <p className="text-xs text-[#14231B]/60">No active crop cycles tracked yet.</p>
              ) : (
                <div className="divide-y divide-[#183B2B]/10 text-xs">
                  {data.farmCrops.map((fc) => (
                    <div key={fc.id} className="py-3 flex items-center justify-between">
                      <div>
                        <div className="font-semibold text-[#183B2B]">
                          {fc.crop_name} · {fc.farm_name}
                        </div>
                        <div className="text-[#14231B]/65 mt-0.5 font-mono">
                          Sown {fc.sowing_date} · Harvest est. {fc.expected_harvest_date}
                        </div>
                      </div>
                      <span className="font-medium text-[#347653]">{fc.growth_stage}</span>
                    </div>
                  ))}
                </div>
              )}
            </div>

            <div className="bg-white rounded-xl border border-[#183B2B]/10 p-6">
              <h3 className="font-display text-base font-semibold text-[#183B2B] mb-4">Recent Activity History</h3>
              <div className="divide-y divide-[#183B2B]/10 text-xs max-h-72 overflow-y-auto">
                {data.activities.map((a) => (
                  <div key={a.id} className="py-3">
                    <div className="font-semibold text-[#183B2B]">
                      {a.activity_type} · {a.farm_name} · <span className="font-mono">{a.activity_date}</span>
                    </div>
                    <p className="text-[#14231B]/75 mt-1">{a.description}</p>
                  </div>
                ))}
              </div>
            </div>
          </div>
        </div>
      )}
    </DashboardLayout>
  );
}
