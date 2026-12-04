import { useEffect, useState } from 'react';
import { DashboardLayout } from '../layouts/DashboardLayout';
import { apiRequest } from '../services/api';
import { useToast } from '../context/ToastContext';

interface AdminAnalytics {
  counts: {
    farmers: number;
    farms: number;
    advisories: number;
    pestAnalyses: number;
    knowledgeDocs: number;
    knowledgeChunks: number;
  };
  agentLogs: Array<{ agent_name: string; execution_status: string; runs: number; avg_ms: number }>;
  recentAdvisories: Array<{ id: number; full_name: string; question: string; ai_provider: string; created_at: string }>;
  providers: {
    ibmGranite: { configured: boolean; mode: string; modelId: string };
    geminiVision: { configured: boolean; mode: string; modelId: string };
    weather: { mode: string };
    market: { mode: string };
  };
}

interface AdminFarmer {
  id: number;
  full_name: string;
  email: string;
  role: string;
  state: string;
  district: string;
  is_active: number;
  farm_count: number;
  total_acres: number;
}

interface KnowledgeDoc {
  id: number;
  title: string;
  source: string;
  document_type: string;
  chunk_count: number;
  created_at: string;
}

export function AdminPage() {
  const { showToast } = useToast();
  const [analytics, setAnalytics] = useState<AdminAnalytics | null>(null);
  const [farmers, setFarmers] = useState<AdminFarmer[]>([]);
  const [docs, setDocs] = useState<KnowledgeDoc[]>([]);

  const [docTitle, setDocTitle] = useState('');
  const [docSource, setDocSource] = useState('ICAR / State Agricultural University');
  const [docType, setDocType] = useState('Government Advisory');
  const [docCrop, setDocCrop] = useState('General');
  const [docContent, setDocContent] = useState('');
  const [docFile, setDocFile] = useState<File | null>(null);

  const loadAll = async () => {
    try {
      const [aRes, fRes, kRes] = await Promise.all([
        apiRequest<AdminAnalytics>('/api/admin/analytics'),
        apiRequest<{ farmers: AdminFarmer[] }>('/api/admin/farmers'),
        apiRequest<{ documents: KnowledgeDoc[] }>('/api/admin/knowledge'),
      ]);
      setAnalytics(aRes);
      setFarmers(fRes.farmers);
      setDocs(kRes.documents);
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Admin load failed', 'error');
    }
  };

  useEffect(() => {
    loadAll();
  }, []);

  const toggleFarmerStatus = async (id: number, current: number) => {
    try {
      await apiRequest(`/api/admin/farmers/${id}/status`, {
        method: 'PUT',
        body: JSON.stringify({ is_active: current !== 1 }),
      });
      showToast('Account status updated.', 'success');
      loadAll();
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Update failed', 'error');
    }
  };

  const uploadKnowledge = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      const form = new FormData();
      form.append('title', docTitle);
      form.append('source', docSource);
      form.append('document_type', docType);
      form.append('crop', docCrop);
      if (docContent) form.append('content', docContent);
      if (docFile) form.append('file', docFile);

      const res = await apiRequest<{ duplicate: boolean; chunkCount: number }>('/api/admin/knowledge/upload', {
        method: 'POST',
        body: form,
      });
      showToast(
        res.duplicate
          ? 'Duplicate document already indexed in RAG store.'
          : `Ingested document into ${res.chunkCount} semantic RAG chunks!`,
        res.duplicate ? 'info' : 'success'
      );
      setDocTitle('');
      setDocContent('');
      setDocFile(null);
      loadAll();
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Knowledge upload failed', 'error');
    }
  };

  return (
    <DashboardLayout title="Admin Console">
      <div className="space-y-6">
        {/* Top Metrics & Integration Health */}
        {analytics && (
          <>
            <div className="grid grid-cols-2 lg:grid-cols-6 gap-4">
              {[
                { label: 'Farmers', value: analytics.counts.farmers },
                { label: 'Farms', value: analytics.counts.farms },
                { label: 'AI Advisories', value: analytics.counts.advisories },
                { label: 'Pest Scans', value: analytics.counts.pestAnalyses },
                { label: 'KB Docs', value: analytics.counts.knowledgeDocs },
                { label: 'RAG Chunks', value: analytics.counts.knowledgeChunks },
              ].map((m) => (
                <div key={m.label} className="bg-white rounded-xl border border-[#183B2B]/10 p-4">
                  <div className="text-xs text-[#14231B]/60">{m.label}</div>
                  <div className="font-mono text-xl font-semibold text-[#183B2B] mt-1 tabular-nums">{m.value}</div>
                </div>
              ))}
            </div>

            <div className="bg-white rounded-xl border border-[#183B2B]/10 p-6">
              <h2 className="font-display text-base font-semibold text-[#183B2B] mb-3">
                System Health & Configured Data Integrations
              </h2>
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 text-xs">
                <div className="p-3.5 rounded-lg bg-[#F5F7F3]">
                  <div className="text-[#14231B]/60">IBM Granite (watsonx.ai)</div>
                  <div className="font-semibold text-[#183B2B] mt-1">
                    {analytics.providers.ibmGranite.mode} · {analytics.providers.ibmGranite.modelId}
                  </div>
                </div>
                <div className="p-3.5 rounded-lg bg-[#F5F7F3]">
                  <div className="text-[#14231B]/60">Vision AI</div>
                  <div className="font-semibold text-[#183B2B] mt-1">
                    {analytics.providers.geminiVision.mode} ({analytics.providers.geminiVision.modelId})
                  </div>
                </div>
                <div className="p-3.5 rounded-lg bg-[#F5F7F3]">
                  <div className="text-[#14231B]/60">Weather Adapter</div>
                  <div className="font-semibold text-[#183B2B] mt-1">{analytics.providers.weather.mode}</div>
                </div>
                <div className="p-3.5 rounded-lg bg-[#F5F7F3]">
                  <div className="text-[#14231B]/60">Market Adapter</div>
                  <div className="font-semibold text-[#183B2B] mt-1">{analytics.providers.market.mode}</div>
                </div>
              </div>
            </div>
          </>
        )}

        {/* RAG Document Ingestion + Knowledge Table */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          <div className="lg:col-span-5 bg-white rounded-xl border border-[#183B2B]/10 p-6">
            <h2 className="font-display text-lg font-semibold text-[#183B2B]">Upload Agricultural Knowledge (RAG)</h2>
            <form onSubmit={uploadKnowledge} className="mt-4 space-y-3">
              <div>
                <label htmlFor="kb-title" className="block text-xs font-medium mb-1">
                  Document Title
                </label>
                <input
                  id="kb-title"
                  type="text"
                  required
                  value={docTitle}
                  onChange={(e) => setDocTitle(e.target.value)}
                  placeholder="e.g., TNAU Drip Fertigation Schedule"
                  className="w-full px-3 py-2 rounded-lg border border-[#183B2B]/20 text-sm"
                />
              </div>
              <div>
                <label htmlFor="kb-source" className="block text-xs font-medium mb-1">
                  Official Source Agency
                </label>
                <input
                  id="kb-source"
                  type="text"
                  required
                  value={docSource}
                  onChange={(e) => setDocSource(e.target.value)}
                  className="w-full px-3 py-2 rounded-lg border border-[#183B2B]/20 text-sm"
                />
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label htmlFor="kb-type" className="block text-xs font-medium mb-1">
                    Document Type
                  </label>
                  <select
                    id="kb-type"
                    value={docType}
                    onChange={(e) => setDocType(e.target.value)}
                    className="w-full px-3 py-2 rounded-lg border border-[#183B2B]/20 text-sm bg-white"
                  >
                    <option>Government Advisory</option>
                    <option>Crop Guideline</option>
                    <option>Soil Health Standard</option>
                    <option>Pest Management</option>
                  </select>
                </div>
                <div>
                  <label htmlFor="kb-crop" className="block text-xs font-medium mb-1">
                    Target Crop
                  </label>
                  <input
                    id="kb-crop"
                    type="text"
                    value={docCrop}
                    onChange={(e) => setDocCrop(e.target.value)}
                    className="w-full px-3 py-2 rounded-lg border border-[#183B2B]/20 text-sm"
                  />
                </div>
              </div>
              <div>
                <label htmlFor="kb-file" className="block text-xs font-medium mb-1">
                  Upload File (PDF / DOCX / TXT)
                </label>
                <input
                  id="kb-file"
                  type="file"
                  accept=".pdf,.docx,.txt,.md"
                  onChange={(e) => setDocFile(e.target.files?.[0] || null)}
                  className="w-full text-xs"
                />
              </div>
              <div>
                <label htmlFor="kb-text" className="block text-xs font-medium mb-1">
                  Or Paste Advisory Text
                </label>
                <textarea
                  id="kb-text"
                  rows={3}
                  value={docContent}
                  onChange={(e) => setDocContent(e.target.value)}
                  placeholder="Paste verified agricultural guidelines..."
                  className="w-full px-3 py-2 rounded-lg border border-[#183B2B]/20 text-sm"
                />
              </div>
              <button
                type="submit"
                className="w-full py-2.5 rounded-lg bg-[#183B2B] hover:bg-[#347653] text-white text-sm font-medium"
              >
                Ingest & Vectorize Document
              </button>
            </form>
          </div>

          <div className="lg:col-span-7 bg-white rounded-xl border border-[#183B2B]/10 p-6">
            <h2 className="font-display text-lg font-semibold text-[#183B2B] mb-4">Indexed RAG Knowledge Documents</h2>
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead>
                  <tr className="border-b border-[#183B2B]/10 text-left text-xs text-[#14231B]/60">
                    <th className="pb-2">Title</th>
                    <th className="pb-2">Source</th>
                    <th className="pb-2 text-right">Chunks</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#183B2B]/10 text-xs">
                  {docs.map((d) => (
                    <tr key={d.id} className="h-11">
                      <td className="font-medium text-[#183B2B] pr-3">{d.title}</td>
                      <td className="text-[#14231B]/70 pr-3">{d.source}</td>
                      <td className="text-right font-mono tabular-nums">{d.chunk_count}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </div>

        {/* Registered Farmers Table */}
        <div className="bg-white rounded-xl border border-[#183B2B]/10 p-6">
          <h2 className="font-display text-lg font-semibold text-[#183B2B] mb-4">Registered Farmer & Admin Accounts</h2>
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b border-[#183B2B]/10 text-left text-xs text-[#14231B]/60">
                  <th className="pb-2">Name</th>
                  <th className="pb-2">Email</th>
                  <th className="pb-2">Location</th>
                  <th className="pb-2">Role</th>
                  <th className="pb-2 text-right">Farms / Acres</th>
                  <th className="pb-2 text-right">Account Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#183B2B]/10 text-xs">
                {farmers.map((f) => (
                  <tr key={f.id} className="h-11">
                    <td className="font-medium text-[#183B2B]">{f.full_name}</td>
                    <td>{f.email}</td>
                    <td>
                      {f.district}, {f.state}
                    </td>
                    <td className="font-mono">{f.role}</td>
                    <td className="text-right font-mono tabular-nums">
                      {f.farm_count} ({f.total_acres} ac)
                    </td>
                    <td className="text-right">
                      {f.role !== 'admin' && (
                        <button
                          type="button"
                          onClick={() => toggleFarmerStatus(f.id, f.is_active)}
                          className="px-2.5 py-1 rounded border border-[#183B2B]/20 hover:bg-[#F5F7F3] text-xs"
                        >
                          {f.is_active === 1 ? 'Deactivate' : 'Activate'}
                        </button>
                      )}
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
