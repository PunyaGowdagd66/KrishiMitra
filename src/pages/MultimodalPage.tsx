import { useEffect, useState } from 'react';
import { FileUp, FileText, Image as ImageIcon, Mic } from 'lucide-react';
import { DashboardLayout } from '../layouts/DashboardLayout';
import { apiRequest } from '../services/api';
import { useToast } from '../context/ToastContext';

interface MultimodalResult {
  available: boolean;
  provider: string;
  summary: string;
  recommendations: string[];
  nextSteps: string[];
}

export function MultimodalPage() {
  const { showToast } = useToast();
  const [modality, setModality] = useState<'document' | 'image' | 'voice'>('document');
  const [textQuestion, setTextQuestion] = useState('');
  const [language, setLanguage] = useState('English');
  const [file, setFile] = useState<File | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [result, setResult] = useState<MultimodalResult | null>(null);
  const [providerFlags, setProviderFlags] = useState<{ granite: string; vision: string } | null>(null);

  useEffect(() => {
    apiRequest<{ providers: { ibmGranite: { mode: string }; geminiVision: { mode: string } } }>('/api/health')
      .then((res) =>
        setProviderFlags({ granite: res.providers.ibmGranite.mode, vision: res.providers.geminiVision.mode })
      )
      .catch(() => {});
  }, []);

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const picked = e.target.files?.[0] || null;
    if (picked && picked.size > 5 * 1024 * 1024) {
      showToast('File size exceeds 5 MB limit.', 'error');
      return;
    }
    setFile(picked);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!file && textQuestion.trim().length < 3) {
      showToast('Attach a file or enter a text prompt.', 'error');
      return;
    }

    setSubmitting(true);
    try {
      const form = new FormData();
      form.append('modality', modality);
      form.append('language', language);
      if (textQuestion.trim()) form.append('text_question', textQuestion.trim());
      if (file) form.append('file', file);

      const res = await apiRequest<MultimodalResult>('/api/multimodal/analyze', {
        method: 'POST',
        body: form,
      });
      setResult(res);
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Multimodal processing failed', 'error');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <DashboardLayout title="Multimodal Input Hub">
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <div className="lg:col-span-6 bg-white rounded-xl border border-[#183B2B]/10 p-6">
          <h2 className="font-display text-lg font-semibold text-[#183B2B]">
            Submit Documents, Photos, Voice, or Notes
          </h2>
          <p className="text-xs text-[#14231B]/65 mt-1">
            Supports PDF, DOCX, TXT soil cards, crop/soil images (JPG/PNG/WebP), and WAV/MP3/WebM audio up to 5 MB.
          </p>
          {providerFlags && (providerFlags.granite !== 'LIVE' || providerFlags.vision !== 'LIVE') && (
            <div className="mt-3 bg-amber-50 border border-amber-200 rounded-lg px-3 py-2 text-[11px] text-amber-900">
              DEMO MODE active ({providerFlags.granite !== 'LIVE' ? 'IBM Granite unconfigured' : 'IBM Granite live'}
              {providerFlags.vision !== 'LIVE' ? ' · Gemini Vision/Audio unconfigured' : ''}). Local text extraction remains enabled.
            </div>
          )}

          <div className="mt-4 flex gap-2 p-1 bg-[#F5F7F3] rounded-lg">
            {[
              { id: 'document', label: 'Document / PDF', icon: FileText },
              { id: 'image', label: 'Crop / Soil Photo', icon: ImageIcon },
              { id: 'voice', label: 'Voice Audio', icon: Mic },
            ].map((tab) => {
              const Icon = tab.icon;
              return (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => {
                    setModality(tab.id as 'document' | 'image' | 'voice');
                    setFile(null);
                  }}
                  className={`flex-1 flex items-center justify-center gap-1.5 py-2 px-3 rounded-md text-xs font-medium transition-colors whitespace-nowrap ${
                    modality === tab.id ? 'bg-white text-[#183B2B] shadow-sm' : 'text-[#14231B]/65 hover:text-[#183B2B]'
                  }`}
                >
                  <Icon className="w-3.5 h-3.5" />
                  <span>{tab.label}</span>
                </button>
              );
            })}
          </div>

          <form onSubmit={handleSubmit} className="mt-5 space-y-4">
            <div>
              <label htmlFor="mm-file" className="block text-xs font-medium mb-1.5">
                Upload File ({modality === 'document' ? 'PDF, DOCX, TXT' : modality === 'image' ? 'JPG, PNG, WebP' : 'WAV, MP3, WebM'})
              </label>
              <input
                id="mm-file"
                type="file"
                accept={
                  modality === 'document'
                    ? '.pdf,.docx,.txt,.md'
                    : modality === 'image'
                      ? 'image/jpeg,image/png,image/webp'
                      : 'audio/wav,audio/mpeg,audio/webm,audio/ogg'
                }
                onChange={handleFileChange}
                className="w-full text-xs file:mr-3 file:py-2 file:px-4 file:rounded-lg file:border-0 file:bg-[#E8F3E5] file:text-[#183B2B] file:font-medium"
              />
            </div>

            <div>
              <label htmlFor="mm-notes" className="block text-xs font-medium mb-1.5">
                Additional Question or Context
              </label>
              <textarea
                id="mm-notes"
                rows={3}
                value={textQuestion}
                onChange={(e) => setTextQuestion(e.target.value)}
                placeholder="Describe what you need extracted or explained from this upload..."
                className="w-full px-3.5 py-2.5 rounded-lg border border-[#183B2B]/20 text-sm"
              />
            </div>

            <div>
              <label htmlFor="mm-lang" className="block text-xs font-medium mb-1.5">
                Output Language
              </label>
              <select
                id="mm-lang"
                value={language}
                onChange={(e) => setLanguage(e.target.value)}
                className="w-full px-3.5 py-2 rounded-lg border border-[#183B2B]/20 text-sm bg-white"
              >
                {['English', 'Hindi', 'Kannada', 'Tamil', 'Telugu', 'Marathi'].map((l) => (
                  <option key={l} value={l}>
                    {l}
                  </option>
                ))}
              </select>
            </div>

            <button
              type="submit"
              disabled={submitting}
              className="w-full py-2.5 px-4 rounded-lg bg-[#183B2B] hover:bg-[#347653] text-white text-sm font-medium inline-flex items-center justify-center gap-2"
            >
              <FileUp className="w-4 h-4" />
              <span>{submitting ? 'Processing...' : 'Analyze Multimodal Input'}</span>
            </button>
          </form>
        </div>

        <div className="lg:col-span-6 bg-white rounded-xl border border-[#183B2B]/10 p-6">
          <h2 className="font-display text-lg font-semibold text-[#183B2B]">Analysis & Next Steps</h2>
          {!result ? (
            <p className="text-sm text-[#14231B]/60 mt-4">
              Upload a soil report, agricultural PDF, crop image, or voice recording on the left to view extracted summaries and recommendations.
            </p>
          ) : (
            <div className="mt-4 space-y-4 text-sm">
              <div className="text-xs font-mono text-[#347653]">Provider: {result.provider}</div>
              <div>
                <h3 className="font-semibold text-[#183B2B]">Summary</h3>
                <p className="mt-1 text-[#14231B]/80 leading-relaxed">{result.summary}</p>
              </div>
              <div>
                <h3 className="font-semibold text-[#183B2B]">Agricultural Recommendations</h3>
                <ul className="mt-1 list-disc list-inside space-y-1 text-[#14231B]/80">
                  {result.recommendations.map((r, i) => (
                    <li key={i}>{r}</li>
                  ))}
                </ul>
              </div>
              <div>
                <h3 className="font-semibold text-[#183B2B]">Actionable Next Steps</h3>
                <ul className="mt-1 list-disc list-inside space-y-1 text-[#14231B]/80">
                  {result.nextSteps.map((s, i) => (
                    <li key={i}>{s}</li>
                  ))}
                </ul>
              </div>
            </div>
          )}
        </div>
      </div>
    </DashboardLayout>
  );
}
