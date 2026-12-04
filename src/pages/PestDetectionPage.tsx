import { useEffect, useState } from 'react';
import { Camera, Upload, AlertTriangle } from 'lucide-react';
import { DashboardLayout } from '../layouts/DashboardLayout';
import { apiRequest } from '../services/api';
import { useToast } from '../context/ToastContext';
import type { Farm } from '../types';

interface VisionResult {
  available: boolean;
  provider: string;
  possibleDisease: string;
  confidence: number;
  confirmationLevel: string;
  visibleSymptoms: string[];
  safeNextSteps: string[];
  whenToConsultExpert: string;
  summary: string;
}

interface PestHistoryRow {
  id: number;
  image_url: string;
  possible_disease: string;
  confidence: number;
  status: string;
  analysis: string;
  created_at: string;
}

export function PestDetectionPage() {
  const { showToast } = useToast();
  const [farms, setFarms] = useState<Farm[]>([]);
  const [selectedFarmId, setSelectedFarmId] = useState('');
  const [cropName, setCropName] = useState('Paddy (Rice)');
  const [notes, setNotes] = useState('');
  const [file, setFile] = useState<File | null>(null);
  const [previewUrl, setPreviewUrl] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [uploadError, setUploadError] = useState<string | null>(null);
  const [latestResult, setLatestResult] = useState<{ id: number; status: string; vision: VisionResult } | null>(null);
  const [history, setHistory] = useState<PestHistoryRow[]>([]);
  const [visionMode, setVisionMode] = useState<'LIVE' | 'UNAVAILABLE'>('LIVE');

  const loadData = async () => {
    try {
      const [fRes, hRes] = await Promise.all([
        apiRequest<{ farms: Farm[] }>('/api/farms'),
        apiRequest<{ history: PestHistoryRow[] }>('/api/pest/history'),
      ]);
      setFarms(fRes.farms);
      if (fRes.farms.length > 0 && !selectedFarmId) setSelectedFarmId(String(fRes.farms[0].id));
      setHistory(hRes.history);
    } catch {
      // Ignore initial empty state
    }
  };

  useEffect(() => {
    apiRequest<{ providers: { geminiVision: { mode: 'LIVE' | 'UNAVAILABLE' } } }>('/api/health')
      .then((res) => setVisionMode(res.providers.geminiVision.mode))
      .catch(() => {});
    loadData();
  }, []);

  const handleFilePick = (e: React.ChangeEvent<HTMLInputElement>) => {
    const picked = e.target.files?.[0];
    if (!picked) return;
    if (picked.size > 5 * 1024 * 1024) {
      showToast('Image must be 5 MB or smaller.', 'error');
      return;
    }
    setFile(picked);
    setPreviewUrl(URL.createObjectURL(picked));
  };

  const handleAnalyze = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!file) {
      showToast('Please select or capture a crop leaf image first.', 'error');
      return;
    }
    setSubmitting(true);
    setUploadError(null);
    try {
      const form = new FormData();
      form.append('image', file);
      if (selectedFarmId) form.append('farm_id', selectedFarmId);
      form.append('crop_name', cropName);
      if (notes) form.append('farmer_notes', notes);

      const res = await apiRequest<{ id: number; status: string; vision: VisionResult }>('/api/pest/analyze', {
        method: 'POST',
        body: form,
      });
      setLatestResult(res);
      showToast(
        res.vision.available
          ? 'Image analyzed by vision model.'
          : 'Vision model unavailable — image saved for expert review workflow.',
        res.vision.available ? 'success' : 'info'
      );
      loadData();
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Upload failed';
      setUploadError(message);
      showToast(message, 'error');
    } finally {
      setSubmitting(false);
    }
  };

  const submitForKvkReview = async (pestId: number) => {
    try {
      const res = await apiRequest<{ message: string }>(`/api/pest/${pestId}/expert-review`, {
        method: 'POST',
        body: JSON.stringify({ notes }),
      });
      showToast(res.message, 'success');
      loadData();
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Failed to queue review', 'error');
    }
  };

  return (
    <DashboardLayout title="Crop Pest & Disease Detection">
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        {/* Upload & Camera Form */}
        <div className="lg:col-span-5 bg-white rounded-xl border border-[#183B2B]/10 p-6">
          <h2 className="font-display text-lg font-semibold text-[#183B2B]">Upload or Capture Crop Photo</h2>
          <p className="text-xs text-[#14231B]/65 mt-1">
            Images are evaluated by the configured vision AI service (never fabricated from filenames).
          </p>
          {visionMode === 'UNAVAILABLE' && (
            <div className="mt-3 bg-amber-50 border border-amber-200 rounded-lg p-3 text-xs text-amber-900">
              <span className="font-semibold">DEMO / Expert Queue Mode:</span> Vision AI key is not configured on the server; uploads are archived for KVK expert review.
            </div>
          )}

          <form onSubmit={handleAnalyze} className="mt-4 space-y-4">
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label htmlFor="pest-farm" className="block text-xs font-medium mb-1">
                  Farm Plot
                </label>
                <select
                  id="pest-farm"
                  value={selectedFarmId}
                  onChange={(e) => setSelectedFarmId(e.target.value)}
                  className="w-full px-3 py-2 rounded-lg border border-[#183B2B]/20 text-sm bg-white"
                >
                  <option value="">General</option>
                  {farms.map((f) => (
                    <option key={f.id} value={f.id}>
                      {f.farm_name}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label htmlFor="pest-crop" className="block text-xs font-medium mb-1">
                  Crop Type
                </label>
                <input
                  id="pest-crop"
                  type="text"
                  value={cropName}
                  onChange={(e) => setCropName(e.target.value)}
                  className="w-full px-3 py-2 rounded-lg border border-[#183B2B]/20 text-sm"
                />
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <label className="flex items-center justify-center gap-2 py-2.5 px-3 rounded-lg border border-[#183B2B]/20 hover:bg-[#F5F7F3] text-xs font-medium cursor-pointer">
                <Upload className="w-4 h-4 text-[#347653]" />
                <span>Choose Image</span>
                <input
                  type="file"
                  accept="image/jpeg,image/png,image/webp"
                  onChange={handleFilePick}
                  className="sr-only"
                />
              </label>

              <label className="flex items-center justify-center gap-2 py-2.5 px-3 rounded-lg border border-[#183B2B]/20 hover:bg-[#F5F7F3] text-xs font-medium cursor-pointer">
                <Camera className="w-4 h-4 text-[#347653]" />
                <span>Use Camera</span>
                <input
                  type="file"
                  accept="image/jpeg,image/png,image/webp"
                  capture="environment"
                  onChange={handleFilePick}
                  className="sr-only"
                />
              </label>
            </div>

            {previewUrl && (
              <div className="rounded-xl overflow-hidden border border-[#183B2B]/10 h-52 bg-[#F5F7F3]">
                <img src={previewUrl} alt="Uploaded crop leaf preview" className="w-full h-full object-cover" />
              </div>
            )}

            <div>
              <label htmlFor="pest-notes" className="block text-xs font-medium mb-1">
                Visible Field Notes
              </label>
              <textarea
                id="pest-notes"
                rows={2}
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
                placeholder="e.g., Brown circular spots on lower leaves after 3 days of morning fog"
                className="w-full px-3.5 py-2 rounded-lg border border-[#183B2B]/20 text-sm"
              />
            </div>

            <button
              type="submit"
              disabled={submitting}
              className="w-full py-2.5 px-4 rounded-lg bg-[#183B2B] hover:bg-[#347653] text-white text-sm font-medium"
            >
              {submitting ? 'Inspecting Image...' : 'Run Pest & Disease Inspection'}
            </button>
          </form>
        </div>

        {/* Analysis Result + History */}
        <div className="lg:col-span-7 space-y-6">
          <div className="bg-white rounded-xl border border-[#183B2B]/10 p-6">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h2 className="font-display text-lg font-semibold text-[#183B2B]">Diagnostic Report</h2>
              {latestResult && (
                <span className="text-xs font-mono text-[#14231B]/60">{latestResult.vision.provider}</span>
              )}
            </div>
            {uploadError && (
              <div className="mt-3 flex items-start gap-3 bg-red-50 border border-red-200 rounded-xl p-4 text-xs text-red-900">
                <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
                <div>
                  <div className="font-semibold">Inspection Failed</div>
                  <p className="mt-1">{uploadError}</p>
                </div>
              </div>
            )}
            {!latestResult ? (
              <p className="text-sm text-[#14231B]/60 mt-3">
                Upload a leaf or stem photograph to view symptom analysis, certainty level, and safe next steps.
              </p>
            ) : (
              <div className="mt-4 space-y-4 text-sm">
                {!latestResult.vision.available && (
                  <div className="flex items-start gap-3 bg-amber-50 border border-amber-200 rounded-xl p-4 text-xs text-amber-900">
                    <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
                    <div>
                      <div className="font-semibold">Vision Model Unavailable — Expert Review Workflow Active</div>
                      <p className="mt-1">{latestResult.vision.summary}</p>
                    </div>
                  </div>
                )}

                <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 border-b border-[#183B2B]/10 pb-4">
                  <div>
                    <div className="text-xs text-[#14231B]/60">Assessment</div>
                    <div className="font-semibold text-[#183B2B] mt-0.5">{latestResult.vision.possibleDisease}</div>
                  </div>
                  <div>
                    <div className="text-xs text-[#14231B]/60">Certainty</div>
                    <div className="font-mono font-semibold text-[#347653] mt-0.5 tabular-nums">
                      {latestResult.vision.available ? `${Math.round(latestResult.vision.confidence * 100)}%` : 'Pending KVK'}
                    </div>
                  </div>
                  <div>
                    <div className="text-xs text-[#14231B]/60">Verification Status</div>
                    <div className="text-xs font-medium text-[#183B2B] mt-0.5">{latestResult.vision.confirmationLevel}</div>
                  </div>
                </div>

                {latestResult.vision.visibleSymptoms.length > 0 && (
                  <div>
                    <h3 className="font-semibold text-[#183B2B]">Observed Leaf Symptoms</h3>
                    <ul className="mt-1.5 list-disc list-inside space-y-1 text-[#14231B]/80">
                      {latestResult.vision.visibleSymptoms.map((sym, i) => (
                        <li key={i}>{sym}</li>
                      ))}
                    </ul>
                  </div>
                )}

                <div>
                  <h3 className="font-semibold text-[#183B2B]">Safe Next Steps</h3>
                  <ul className="mt-1.5 list-disc list-inside space-y-1 text-[#14231B]/80">
                    {latestResult.vision.safeNextSteps.map((s, i) => (
                      <li key={i}>{s}</li>
                    ))}
                  </ul>
                </div>

                <div className="flex flex-wrap items-center justify-between gap-3 pt-2">
                  <span className="text-xs text-[#14231B]/70">{latestResult.vision.whenToConsultExpert}</span>
                  <button
                    type="button"
                    onClick={() => submitForKvkReview(latestResult.id)}
                    className="px-4 py-2 rounded-lg bg-[#E8F3E5] hover:bg-[#347653] hover:text-white text-[#183B2B] text-xs font-medium transition-colors"
                  >
                    Submit to KVK Expert Review Queue
                  </button>
                </div>
              </div>
            )}
          </div>

          <div className="bg-white rounded-xl border border-[#183B2B]/10 p-6">
            <h3 className="font-display text-base font-semibold text-[#183B2B] mb-3">Saved Analysis History</h3>
            {history.length === 0 ? (
              <p className="text-xs text-[#14231B]/60">No leaf scans uploaded yet.</p>
            ) : (
              <div className="divide-y divide-[#183B2B]/10">
                {history.map((item) => (
                  <div key={item.id} className="py-3 flex items-center justify-between gap-4 text-xs">
                    <div>
                      <div className="font-medium text-[#183B2B]">{item.possible_disease}</div>
                      <div className="text-[#14231B]/60 mt-0.5">
                        Status: {item.status} · <span className="font-mono">{item.created_at}</span>
                      </div>
                    </div>
                    <span className="font-mono tabular-nums text-[#347653]">
                      {item.confidence > 0 ? `${Math.round(item.confidence * 100)}%` : 'Expert Queue'}
                    </span>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      </div>
    </DashboardLayout>
  );
}
