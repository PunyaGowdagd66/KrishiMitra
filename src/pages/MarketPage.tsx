import { useEffect, useState } from 'react';
import {
  ResponsiveContainer,
  LineChart,
  Line,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
} from 'recharts';
import { DashboardLayout } from '../layouts/DashboardLayout';
import { apiRequest } from '../services/api';
import { useToast } from '../context/ToastContext';
import type { MarketPriceRecord } from '../types';

export function MarketPage() {
  const { showToast } = useToast();
  const [records, setRecords] = useState<MarketPriceRecord[]>([]);
  const [sourceLabel, setSourceLabel] = useState('');
  const [isSample, setIsSample] = useState(true);
  const [cropFilter, setCropFilter] = useState('');
  const [trends, setTrends] = useState<Array<{ month: string; price: number }>>([]);

  // Revenue Estimator
  const [acres, setAcres] = useState('4');
  const [yieldPerAcre, setYieldPerAcre] = useState('22');
  const [pricePerQuintal, setPricePerQuintal] = useState('2460');
  const [inputCostPerAcre, setInputCostPerAcre] = useState('16500');
  const [estimate, setEstimate] = useState<{
    totalYieldQuintals: number;
    grossRevenueInr: number;
    totalInputCostInr: number;
    netProfitInr: number;
    roiPct: number;
  } | null>(null);

  const loadMarket = async (crop?: string) => {
    try {
      const q = crop ? `?crop=${encodeURIComponent(crop)}` : '';
      const [pRes, tRes] = await Promise.all([
        apiRequest<{ isSampleData: boolean; sourceLabel: string; records: MarketPriceRecord[] }>(`/api/market/prices${q}`),
        apiRequest<{ trends: Array<{ month: string; price: number }> }>(`/api/market/trends${q}`),
      ]);
      setRecords(pRes.records);
      setIsSample(pRes.isSampleData);
      setSourceLabel(pRes.sourceLabel);
      setTrends(tRes.trends);
    } catch {
      showToast('Failed to load market data', 'error');
    }
  };

  useEffect(() => {
    loadMarket();
    runEstimate();
  }, []);

  const runEstimate = async (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    try {
      const res = await apiRequest<{
        totalYieldQuintals: number;
        grossRevenueInr: number;
        totalInputCostInr: number;
        netProfitInr: number;
        roiPct: number;
      }>('/api/market/estimate-revenue', {
        method: 'POST',
        body: JSON.stringify({
          land_area_acres: Number(acres),
          expected_yield_quintals_per_acre: Number(yieldPerAcre),
          price_per_quintal_inr: Number(pricePerQuintal),
          input_cost_per_acre_inr: Number(inputCostPerAcre),
        }),
      });
      setEstimate(res);
    } catch {
      showToast('Invalid calculator input', 'error');
    }
  };

  return (
    <DashboardLayout title="Market Intelligence">
      <div className="space-y-6">
        {isSample && (
          <div className="bg-[#E8F3E5] border border-[#347653]/30 rounded-xl px-5 py-3 text-xs text-[#183B2B] font-medium">
            {sourceLabel} — Configure ENAM_API_KEY in server secrets for live exchange quotes.
          </div>
        )}

        {/* Filter & Trend Chart */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          <div className="lg:col-span-7 bg-white rounded-xl border border-[#183B2B]/10 p-6">
            <div className="flex flex-wrap items-center justify-between gap-4 mb-4">
              <h2 className="font-display text-base font-semibold text-[#183B2B]">
                6-Month Mandi Price Trend (₹/Quintal)
              </h2>
              <select
                aria-label="Filter crop market prices"
                value={cropFilter}
                onChange={(e) => {
                  setCropFilter(e.target.value);
                  loadMarket(e.target.value);
                }}
                className="px-3 py-1.5 rounded-lg border border-[#183B2B]/20 text-xs bg-white"
              >
                <option value="">All Crops</option>
                {['Paddy (Rice)', 'Wheat', 'Soybean', 'Cotton', 'Sugarcane', 'Tomato'].map((c) => (
                  <option key={c} value={c}>
                    {c}
                  </option>
                ))}
              </select>
            </div>
            <div className="h-64 w-full">
              <ResponsiveContainer width="100%" height="100%">
                <LineChart data={trends}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#E5EBE3" />
                  <XAxis dataKey="month" tick={{ fontSize: 11 }} />
                  <YAxis tick={{ fontSize: 11 }} />
                  <Tooltip />
                  <Line type="monotone" dataKey="price" name="Modal Price (₹)" stroke="#183B2B" strokeWidth={2.5} isAnimationActive={false} />
                </LineChart>
              </ResponsiveContainer>
            </div>
          </div>

          {/* Revenue Calculator */}
          <div className="lg:col-span-5 bg-white rounded-xl border border-[#183B2B]/10 p-6">
            <h2 className="font-display text-base font-semibold text-[#183B2B]">
              Estimated Harvest Revenue & Profit (INR)
            </h2>
            <form onSubmit={runEstimate} className="mt-4 grid grid-cols-2 gap-3">
              <div>
                <label htmlFor="mkt-acres" className="block text-xs font-medium mb-1">
                  Area (Acres)
                </label>
                <input
                  id="mkt-acres"
                  type="number"
                  step="0.1"
                  value={acres}
                  onChange={(e) => setAcres(e.target.value)}
                  className="w-full px-3 py-2 rounded-lg border border-[#183B2B]/20 text-sm font-mono"
                />
              </div>
              <div>
                <label htmlFor="mkt-yield" className="block text-xs font-medium mb-1">
                  Yield (Qtl/Acre)
                </label>
                <input
                  id="mkt-yield"
                  type="number"
                  step="0.5"
                  value={yieldPerAcre}
                  onChange={(e) => setYieldPerAcre(e.target.value)}
                  className="w-full px-3 py-2 rounded-lg border border-[#183B2B]/20 text-sm font-mono"
                />
              </div>
              <div>
                <label htmlFor="mkt-price" className="block text-xs font-medium mb-1">
                  Price (₹/Quintal)
                </label>
                <input
                  id="mkt-price"
                  type="number"
                  value={pricePerQuintal}
                  onChange={(e) => setPricePerQuintal(e.target.value)}
                  className="w-full px-3 py-2 rounded-lg border border-[#183B2B]/20 text-sm font-mono"
                />
              </div>
              <div>
                <label htmlFor="mkt-cost" className="block text-xs font-medium mb-1">
                  Cost (₹/Acre)
                </label>
                <input
                  id="mkt-cost"
                  type="number"
                  value={inputCostPerAcre}
                  onChange={(e) => setInputCostPerAcre(e.target.value)}
                  className="w-full px-3 py-2 rounded-lg border border-[#183B2B]/20 text-sm font-mono"
                />
              </div>
              <div className="col-span-2">
                <button
                  type="submit"
                  className="w-full py-2 rounded-lg bg-[#183B2B] hover:bg-[#347653] text-white text-xs font-medium"
                >
                  Calculate Net Profit
                </button>
              </div>
            </form>

            {estimate && (
              <div className="mt-4 pt-4 border-t border-[#183B2B]/10 grid grid-cols-2 gap-3 text-xs">
                <div>
                  <span className="text-[#14231B]/60 block">Total Output</span>
                  <span className="font-mono text-sm font-semibold tabular-nums">
                    {estimate.totalYieldQuintals} Quintals
                  </span>
                </div>
                <div>
                  <span className="text-[#14231B]/60 block">Gross Revenue</span>
                  <span className="font-mono text-sm font-semibold tabular-nums">
                    ₹{estimate.grossRevenueInr.toLocaleString('en-IN')}
                  </span>
                </div>
                <div>
                  <span className="text-[#14231B]/60 block">Estimated Net Profit</span>
                  <span className="font-mono text-sm font-semibold text-[#347653] tabular-nums">
                    ₹{estimate.netProfitInr.toLocaleString('en-IN')}
                  </span>
                </div>
                <div>
                  <span className="text-[#14231B]/60 block">Return on Input Cost</span>
                  <span className="font-mono text-sm font-semibold tabular-nums">{estimate.roiPct}%</span>
                </div>
              </div>
            )}
          </div>
        </div>

        {/* Mandi Price Comparison Table */}
        <div className="bg-white rounded-xl border border-[#183B2B]/10 p-6">
          <h2 className="font-display text-base font-semibold text-[#183B2B] mb-4">
            Mandi Price Comparison Across APMC Markets
          </h2>
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b border-[#183B2B]/10 text-left text-xs text-[#14231B]/60">
                  <th className="pb-2.5">Crop</th>
                  <th className="pb-2.5">Mandi Market</th>
                  <th className="pb-2.5">Location</th>
                  <th className="pb-2.5">Demand</th>
                  <th className="pb-2.5">Date</th>
                  <th className="pb-2.5 text-right">Modal Price (₹/Qtl)</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#183B2B]/10">
                {records.map((r) => (
                  <tr key={r.id} className="h-11 hover:bg-[#F5F7F3]/70">
                    <td className="font-medium text-[#183B2B]">{r.crop_name}</td>
                    <td>{r.market_name}</td>
                    <td className="text-xs text-[#14231B]/70">{r.location}</td>
                    <td className="text-xs font-medium text-[#347653]">{r.demand_level}</td>
                    <td className="font-mono text-xs tabular-nums">{r.recorded_at}</td>
                    <td className="text-right font-mono font-semibold tabular-nums text-[#183B2B]">
                      ₹{r.price.toLocaleString('en-IN')}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      </div>
    </DashboardLayout>
  );
}
