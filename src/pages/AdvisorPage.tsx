import { useEffect, useState } from 'react';
import { Send, Mic, MicOff, BookOpen, Cpu } from 'lucide-react';
import { DashboardLayout } from '../layouts/DashboardLayout';
import { apiRequest } from '../services/api';
import { useToast } from '../context/ToastContext';
import type { Farm, StructuredAdvisory } from '../types';

const SUGGESTED_QUESTIONS = [
  'Why are my plant leaves turning yellow?',
  'When should I irrigate and apply urea if rain is forecast?',
  'Which crop should I grow on black cotton soil with drip irrigation?',
  'What should I do during heavy rainfall?',
  'When should I harvest my crop for best mandi price?',
];

const LANGUAGES = ['English', 'Hindi', 'Kannada', 'Tamil', 'Telugu', 'Marathi'];

interface ChatTurn {
  role: 'user' | 'assistant';
  text?: string;
  advisory?: StructuredAdvisory;
}

export function AdvisorPage() {
  const { showToast } = useToast();
  const [farms, setFarms] = useState<Farm[]>([]);
  const [selectedFarmId, setSelectedFarmId] = useState<string>('');
  const [language, setLanguage] = useState('English');
  const [question, setQuestion] = useState('');
  const [conversationId, setConversationId] = useState<number | null>(null);
  const [turns, setTurns] = useState<ChatTurn[]>([]);
  const [historyList, setHistoryList] = useState<Array<{ id: number; title: string; created_at: string }>>([]);
  const [loading, setLoading] = useState(false);
  const [listening, setListening] = useState(false);
  const [graniteMode, setGraniteMode] = useState<'LIVE' | 'DEMO MODE'>('DEMO MODE');

  useEffect(() => {
    apiRequest<{ farms: Farm[] }>('/api/farms')
      .then((res) => {
        setFarms(res.farms);
        if (res.farms.length > 0) setSelectedFarmId(String(res.farms[0].id));
      })
      .catch(() => {});

    apiRequest<{ providers: { ibmGranite: { mode: 'LIVE' | 'DEMO MODE' } } }>('/api/health')
      .then((res) => setGraniteMode(res.providers.ibmGranite.mode))
      .catch(() => {});

    loadHistory();
  }, []);

  const loadHistory = () => {
    apiRequest<{ conversations: Array<{ id: number; title: string; created_at: string }> }>('/api/advisor/history')
      .then((res) => setHistoryList(res.conversations))
      .catch(() => {});
  };

  const openConversation = async (id: number) => {
    try {
      const res = await apiRequest<{
        messages: Array<{ role: 'user' | 'assistant'; message: string; metadata_json?: string }>;
      }>(`/api/advisor/conversations/${id}`);
      setConversationId(id);
      setTurns(
        res.messages.map((m) => {
          if (m.role === 'assistant' && m.metadata_json) {
            try {
              return { role: 'assistant', advisory: JSON.parse(m.metadata_json) as StructuredAdvisory };
            } catch {
              return { role: 'assistant', text: m.message };
            }
          }
          return { role: m.role, text: m.message };
        })
      );
    } catch {
      showToast('Could not load conversation', 'error');
    }
  };

  const handleVoiceInput = () => {
    const SpeechRec =
      (window as unknown as { SpeechRecognition?: new () => unknown; webkitSpeechRecognition?: new () => unknown })
        .SpeechRecognition ||
      (window as unknown as { webkitSpeechRecognition?: new () => unknown }).webkitSpeechRecognition;

    if (!SpeechRec) {
      showToast('Browser speech recognition unavailable here. Use the Multimodal Hub for audio uploads or type your question.', 'info');
      return;
    }

    const rec = new (SpeechRec as new () => {
      lang: string;
      interimResults: boolean;
      start: () => void;
      onresult: (e: { results: ArrayLike<ArrayLike<{ transcript: string }>> }) => void;
      onerror: () => void;
      onend: () => void;
    })();
    rec.lang = language === 'Hindi' ? 'hi-IN' : language === 'Kannada' ? 'kn-IN' : language === 'Tamil' ? 'ta-IN' : language === 'Telugu' ? 'te-IN' : language === 'Marathi' ? 'mr-IN' : 'en-IN';
    rec.interimResults = false;
    setListening(true);
    rec.onresult = (e) => {
      const transcript = e.results?.[0]?.[0]?.transcript;
      if (transcript) setQuestion((prev) => (prev ? `${prev} ${transcript}` : transcript));
    };
    rec.onerror = () => {
      setListening(false);
      showToast('Microphone capture cancelled or unavailable.', 'info');
    };
    rec.onend = () => setListening(false);
    rec.start();
  };

  const sendQuestion = async (promptText?: string) => {
    const q = (promptText ?? question).trim();
    if (q.length < 3) {
      showToast('Please enter at least 3 characters.', 'error');
      return;
    }

    setTurns((prev) => [...prev, { role: 'user', text: q }]);
    if (!promptText) setQuestion('');
    setLoading(true);

    try {
      const res = await apiRequest<{ conversation_id: number; advisory: StructuredAdvisory }>('/api/advisor/chat', {
        method: 'POST',
        body: JSON.stringify({
          question: q,
          conversation_id: conversationId,
          farm_id: selectedFarmId ? Number(selectedFarmId) : undefined,
          language,
        }),
      });
      setConversationId(res.conversation_id);
      setTurns((prev) => [...prev, { role: 'assistant', advisory: res.advisory }]);
      loadHistory();
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Advisor request failed', 'error');
    } finally {
      setLoading(false);
    }
  };

  return (
    <DashboardLayout title="AI Farming Advisor">
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        {/* Left Sidebar: Context + History */}
        <div className="lg:col-span-4 space-y-4">
          <div className="bg-white rounded-xl border border-[#183B2B]/10 p-5 space-y-4">
            <h2 className="font-display text-base font-semibold text-[#183B2B]">Advisory Context</h2>
            <div>
              <label htmlFor="adv-farm" className="block text-xs font-medium text-[#14231B]/75 mb-1">
                Target Farm Plot
              </label>
              <select
                id="adv-farm"
                value={selectedFarmId}
                onChange={(e) => setSelectedFarmId(e.target.value)}
                className="w-full px-3 py-2 rounded-lg border border-[#183B2B]/20 text-sm bg-white"
              >
                <option value="">All Farms / General Profile</option>
                {farms.map((f) => (
                  <option key={f.id} value={f.id}>
                    {f.farm_name} ({f.active_crop || f.soil_type})
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label htmlFor="adv-lang" className="block text-xs font-medium text-[#14231B]/75 mb-1">
                Response Language
              </label>
              <select
                id="adv-lang"
                value={language}
                onChange={(e) => setLanguage(e.target.value)}
                className="w-full px-3 py-2 rounded-lg border border-[#183B2B]/20 text-sm bg-white"
              >
                {LANGUAGES.map((l) => (
                  <option key={l} value={l}>
                    {l}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div className="bg-white rounded-xl border border-[#183B2B]/10 p-5">
            <div className="flex items-center justify-between mb-3">
              <h3 className="font-display text-sm font-semibold text-[#183B2B]">Recent Conversations</h3>
              <button
                type="button"
                onClick={() => {
                  setConversationId(null);
                  setTurns([]);
                }}
                className="text-xs text-[#347653] hover:underline"
              >
                New Chat
              </button>
            </div>
            {historyList.length === 0 ? (
              <p className="text-xs text-[#14231B]/60">No prior chats yet.</p>
            ) : (
              <div className="space-y-1.5 max-h-56 overflow-y-auto">
                {historyList.map((c) => (
                  <button
                    key={c.id}
                    type="button"
                    onClick={() => openConversation(c.id)}
                    className={`w-full text-left px-3 py-2 rounded-lg text-xs transition-colors truncate ${
                      conversationId === c.id
                        ? 'bg-[#E8F3E5] text-[#183B2B] font-medium'
                        : 'hover:bg-[#F5F7F3] text-[#14231B]/80'
                    }`}
                  >
                    {c.title}
                  </button>
                ))}
              </div>
            )}
          </div>
        </div>

        {/* Chat Area */}
        <div className="lg:col-span-8 bg-white rounded-xl border border-[#183B2B]/10 flex flex-col min-h-[600px]">
          <div className="p-5 border-b border-[#183B2B]/10 flex flex-wrap items-start justify-between gap-3">
            <div>
              <h2 className="font-display text-base font-semibold text-[#183B2B]">
                Multi-Agent Agricultural Advisory (IBM Granite + RAG)
              </h2>
              <p className="text-xs text-[#14231B]/65 mt-0.5">
                Coordinates Crop Advisory, Weather & Irrigation, Pest & Disease, and Market Insights agents.
              </p>
            </div>
            {graniteMode !== 'LIVE' && (
              <span className="text-[11px] font-mono bg-amber-50 text-amber-900 border border-amber-200 px-2.5 py-1 rounded-md whitespace-nowrap">
                IBM Granite: DEMO MODE (Local RAG + Fallback)
              </span>
            )}
          </div>

          <div className="flex-1 p-5 space-y-5">
            {turns.length === 0 ? (
              <div className="space-y-4">
                <p className="text-sm text-[#14231B]/75">
                  Ask a farming question below or choose a common scenario:
                </p>
                <div className="flex flex-wrap gap-2">
                  {SUGGESTED_QUESTIONS.map((sq) => (
                    <button
                      key={sq}
                      type="button"
                      onClick={() => sendQuestion(sq)}
                      className="text-left px-3.5 py-2 rounded-lg bg-[#F5F7F3] hover:bg-[#E8F3E5] border border-[#183B2B]/10 text-xs text-[#183B2B] transition-colors"
                    >
                      {sq}
                    </button>
                  ))}
                </div>
              </div>
            ) : (
              turns.map((t, idx) =>
                t.role === 'user' ? (
                  <div key={idx} className="flex justify-end">
                    <div className="max-w-xl bg-[#183B2B] text-white rounded-xl px-4 py-3 text-sm">
                      {t.text}
                    </div>
                  </div>
                ) : t.advisory ? (
                  <div key={idx} className="bg-[#F5F7F3] rounded-xl border border-[#183B2B]/10 p-5 space-y-4 text-sm">
                    <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-[#14231B]/65 border-b border-[#183B2B]/10 pb-3">
                      <span className="font-medium text-[#183B2B]">{t.advisory.aiProvider}</span>
                      <span>Language: {t.advisory.language}</span>
                    </div>

                    {t.advisory.conflictResolutionNote && (
                      <div className="bg-[#E8F3E5] rounded-lg p-3 text-xs text-[#183B2B] font-medium">
                        {t.advisory.conflictResolutionNote}
                      </div>
                    )}

                    <div>
                      <h4 className="font-display font-semibold text-[#183B2B]">1. Problem Understanding</h4>
                      <p className="mt-1 text-[#14231B]/85 leading-relaxed">{t.advisory.problemUnderstanding}</p>
                    </div>

                    <div>
                      <h4 className="font-display font-semibold text-[#183B2B]">2. Possible Causes</h4>
                      <ul className="mt-1 list-disc list-inside space-y-1 text-[#14231B]/85">
                        {t.advisory.possibleCauses.map((c, i) => (
                          <li key={i}>{c}</li>
                        ))}
                      </ul>
                    </div>

                    <div>
                      <h4 className="font-display font-semibold text-[#183B2B]">3. Recommended Actions</h4>
                      <ul className="mt-1 list-disc list-inside space-y-1 text-[#14231B]/85">
                        {t.advisory.recommendedActions.map((a, i) => (
                          <li key={i}>{a}</li>
                        ))}
                      </ul>
                    </div>

                    <div>
                      <h4 className="font-display font-semibold text-[#183B2B]">4. Precautions</h4>
                      <ul className="mt-1 list-disc list-inside space-y-1 text-[#14231B]/85">
                        {t.advisory.precautions.map((p, i) => (
                          <li key={i}>{p}</li>
                        ))}
                      </ul>
                    </div>

                    <div>
                      <h4 className="font-display font-semibold text-[#183B2B]">
                        5. When to Contact an Agricultural Expert
                      </h4>
                      <p className="mt-1 text-[#14231B]/85">{t.advisory.whenToContactExpert}</p>
                    </div>

                    {/* Multi-Agent Trace & Cited RAG Sources */}
                    <div className="pt-3 border-t border-[#183B2B]/10 grid grid-cols-1 md:grid-cols-2 gap-4 text-xs">
                      <div>
                        <div className="flex items-center gap-1.5 font-semibold text-[#183B2B] mb-1.5">
                          <Cpu className="w-3.5 h-3.5 text-[#347653]" />
                          <span>Specialist Agents Executed</span>
                        </div>
                        <ul className="space-y-1 text-[#14231B]/75">
                          {t.advisory.agentsUsed.map((ag, i) => (
                            <li key={i}>
                              {ag.agentName} · {ag.status} · <span className="font-mono">{ag.durationMs}ms</span>
                            </li>
                          ))}
                        </ul>
                      </div>
                      <div>
                        <div className="flex items-center gap-1.5 font-semibold text-[#183B2B] mb-1.5">
                          <BookOpen className="w-3.5 h-3.5 text-[#347653]" />
                          <span>Retrieved RAG Knowledge Sources</span>
                        </div>
                        <ul className="space-y-1 text-[#14231B]/75">
                          {t.advisory.sources.map((src, i) => (
                            <li key={i}>
                              {src.title} ({src.source}) · <span className="font-mono">score {src.score}</span>
                            </li>
                          ))}
                        </ul>
                      </div>
                    </div>
                  </div>
                ) : (
                  <div key={idx} className="bg-[#F5F7F3] rounded-xl p-4 text-sm whitespace-pre-wrap">
                    {t.text}
                  </div>
                )
              )
            )}
            {loading && (
              <div className="text-xs text-[#347653] font-medium">
                Coordinating Crop, Weather, Pest & Market agents with ICAR knowledge retrieval...
              </div>
            )}
          </div>

          <form
            onSubmit={(e) => {
              e.preventDefault();
              sendQuestion();
            }}
            className="p-4 border-t border-[#183B2B]/10 flex items-center gap-2"
          >
            <button
              type="button"
              aria-label={listening ? 'Stop voice input' : 'Start voice input'}
              onClick={handleVoiceInput}
              className={`p-2.5 rounded-lg border transition-colors ${
                listening
                  ? 'bg-red-50 border-red-300 text-red-700'
                  : 'border-[#183B2B]/20 text-[#183B2B] hover:bg-[#F5F7F3]'
              }`}
            >
              {listening ? <MicOff className="w-4 h-4" /> : <Mic className="w-4 h-4" />}
            </button>
            <input
              type="text"
              aria-label="Ask an agricultural question"
              value={question}
              onChange={(e) => setQuestion(e.target.value)}
              placeholder={`Ask KrishiMitra in ${language}...`}
              className="flex-1 px-4 py-2.5 rounded-lg border border-[#183B2B]/20 text-sm focus:outline-none focus:ring-2 focus:ring-[#347653]"
            />
            <button
              type="submit"
              disabled={loading}
              className="px-4 py-2.5 rounded-lg bg-[#183B2B] hover:bg-[#347653] disabled:opacity-60 text-white text-sm font-medium inline-flex items-center gap-1.5 whitespace-nowrap"
            >
              <Send className="w-4 h-4" />
              <span>Ask</span>
            </button>
          </form>
        </div>
      </div>
    </DashboardLayout>
  );
}
