import { useEffect, useState } from 'react';
import { RefreshCw } from 'lucide-react';
import { DashboardLayout } from '../layouts/DashboardLayout';
import { apiRequest } from '../services/api';
import { useToast } from '../context/ToastContext';
import type { Farm } from '../types';

interface RecommendationItem {
  category: string;
  recommendation: string;
  reason: string;
  expectedBenefit: string;
  timing: string;
  precautions: string;
  source: string;
}

export function RecommendationsPage() {
  const { showToast } = useToast();
  const [farms, setFarms] = useState<Farm[]>([]);
  const [selectedFarmId, setSelectedFarmId] = useState('');
  const [recs, setRecs] = useState<RecommendationItem[]>([]);
  const [meta, setMeta] = useState<{ weatherSource: string; isSampleWeather: boolean } | null>(null);
  const [graniteMode, setGraniteMode] = useState<'LIVE' | 'DEMO MODE'>('DEMO MODE');
  const [loading, setLoading] = useState(false);

  const generate = async (farmId?: string) => {
    setLoading(true);
    try {
      const res = await apiRequest<{
        weatherSource: string;
        isSampleWeather: boolean;
        recommendations: RecommendationItem[];
      }>('/api/advisory/generate', {
        method: 'POST',
        body: JSON.stringify({ farm_id: farmId ? Number(farmId) : undefined }),
      });
      setRecs(res.recommendations);
      setMeta({ weatherSource: res.weatherSource, isSampleWeather: res.isSampleWeather });
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Failed to generate recommendations', 'error');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    apiRequest<{ providers: { ibmGranite: { mode: 'LIVE' | 'DEMO MODE' } } }>('/api/health')
      .then((res) => setGraniteMode(res.providers.ibmGranite.mode))
      .catch(() => {});

    apiRequest<{ farms: Farm[] }>('/api/farms')
      .then((res) => {
        setFarms(res.farms);
        const id = res.farms[0] ? String(res.farms[0].id) : '';
        setSelectedFarmId(id);
        generate(id);
      })
      .catch(() => generate());
  }, []);

  return (
    <DashboardLayout title="Personalized Farming Recommendations">
      <div className="space-y-6">
        <div className="bg-white rounded-xl border border-[#183B2B]/10 p-5 flex flex-wrap items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <label htmlFor="rec-farm" className="text-xs font-medium text-[#14231B]/75">
              Plot Context:
            </label>
            <select
              id="rec-farm"
              value={selectedFarmId}
              onChange={(e) => {
                setSelectedFarmId(e.target.value);
                generate(e.target.value);
              }}
              className="px-3 py-2 rounded-lg border border-[#183B2B]/20 text-sm bg-white"
            >
              {farms.map((f) => (
                <option key={f.id} value={f.id}>
                  {f.farm_name} ({f.active_crop || f.soil_type})
                </option>
              ))}
            </select>
          </div>
          <div className="flex flex-wrap items-center gap-3">
            {graniteMode !== 'LIVE' && (
              <span className="text-[11px] font-mono bg-amber-50 text-amber-900 border border-amber-200 px-2.5 py-1 rounded-md">
                IBM Granite: DEMO MODE (Rule + ICAR RAG)
              </span>
            )}
            {meta && (
              <span className="text-xs font-mono text-[#347653]">
                {meta.weatherSource}
                {meta.isSampleWeather ? ' (Sample Weather)' : ''}
              </span>
            )}
            <button
              type="button"
              onClick={() => generate(selectedFarmId)}
              disabled={loading}
              className="px-4 py-2 rounded-lg bg-[#183B2B] hover:bg-[#347653] text-white text-xs font-medium inline-flex items-center gap-1.5"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
              <span>Refresh Plan</span>
            </button>
          </div>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
          {recs.map((r, idx) => (
            <div key={idx} className="bg-white rounded-xl border border-[#183B2B]/10 p-6 space-y-3">
              <div className="text-xs font-medium text-[#347653]">{r.category}</div>
              <h3 className="font-display text-lg font-semibold text-[#183B2B]">{r.recommendation}</h3>
              <div className="text-xs space-y-2 pt-2 border-t border-[#183B2B]/10 text-[#14231B]/80">
                <p>
                  <span className="font-semibold text-[#183B2B]">Reason: </span>
                  {r.reason}
                </p>
                <p>
                  <span className="font-semibold text-[#183B2B]">Expected Benefit: </span>
                  {r.expectedBenefit}
                </p>
                <p>
                  <span className="font-semibold text-[#183B2B]">Suitable Timing: </span>
                  {r.timing}
                </p>
                <p>
                  <span className="font-semibold text-[#183B2B]">Precautions: </span>
                  {r.precautions}
                </p>
                <p className="text-[#347653]">Source: {r.source}</p>
              </div>
            </div>
          ))}
        </div>
      </div>
    </DashboardLayout>
  );
}
