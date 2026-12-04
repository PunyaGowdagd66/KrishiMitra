import { GoogleGenAI, ThinkingLevel, Type } from '@google/genai';

export interface ProviderStatus {
  ibmGranite: {
    configured: boolean;
    mode: 'LIVE' | 'DEMO MODE';
    modelId: string;
    endpoint: string;
  };
  geminiVision: {
    configured: boolean;
    mode: 'LIVE' | 'UNAVAILABLE';
    modelId: string;
  };
  weather: {
    openWeatherConfigured: boolean;
    mode: string;
  };
  market: {
    enamConfigured: boolean;
    mode: string;
  };
}

let cachedIamToken: { token: string; expiresAt: number } | null = null;

export function getProviderStatus(): ProviderStatus {
  const hasWatsonx = Boolean(process.env.WATSONX_API_KEY && process.env.WATSONX_PROJECT_ID);
  const hasGemini = Boolean(
    process.env.GEMINI_API_KEY &&
      process.env.GEMINI_API_KEY !== 'MY_GEMINI_API_KEY' &&
      process.env.GEMINI_API_KEY.trim().length > 10
  );

  return {
    ibmGranite: {
      configured: hasWatsonx,
      mode: hasWatsonx ? 'LIVE' : 'DEMO MODE',
      modelId: process.env.WATSONX_MODEL_ID || 'ibm/granite-3-8b-instruct',
      endpoint: process.env.WATSONX_URL || 'https://us-south.ml.cloud.ibm.com',
    },
    geminiVision: {
      configured: hasGemini,
      mode: hasGemini ? 'LIVE' : 'UNAVAILABLE',
      modelId: 'gemini-3.1-flash-lite',
    },
    weather: {
      openWeatherConfigured: Boolean(process.env.OPENWEATHER_API_KEY),
      mode: process.env.OPENWEATHER_API_KEY ? 'OpenWeather Live Adapter' : 'Open-Meteo + Sample Fallback',
    },
    market: {
      enamConfigured: Boolean(process.env.ENAM_API_KEY),
      mode: process.env.ENAM_API_KEY ? 'eNAM / Agmarknet Live Adapter' : 'Sample Mandi Reference Data',
    },
  };
}

async function getWatsonxIamToken(apiKey: string): Promise<string> {
  if (cachedIamToken && Date.now() < cachedIamToken.expiresAt - 60_000) {
    return cachedIamToken.token;
  }

  const resp = await fetch('https://iam.cloud.ibm.com/identity/token', {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded', Accept: 'application/json' },
    body: new URLSearchParams({
      grant_type: 'urn:ibm:params:oauth:grant-type:apikey',
      apikey: apiKey,
    }),
    signal: AbortSignal.timeout(10_000),
  });

  if (!resp.ok) {
    throw new Error(`IBM IAM token exchange failed with status ${resp.status}`);
  }
  const data = (await resp.json()) as { access_token: string; expires_in?: number };
  cachedIamToken = {
    token: data.access_token,
    expiresAt: Date.now() + (data.expires_in ?? 3600) * 1000,
  };
  return data.access_token;
}

export async function generateWithIbmGranite(prompt: string): Promise<{
  text: string;
  provider: string;
  modelId: string;
  isDemoMode: boolean;
}> {
  const apiKey = process.env.WATSONX_API_KEY?.trim();
  const projectId = process.env.WATSONX_PROJECT_ID?.trim();
  const baseUrl = (process.env.WATSONX_URL || 'https://us-south.ml.cloud.ibm.com').replace(/\/$/, '');
  const modelId = process.env.WATSONX_MODEL_ID || 'ibm/granite-3-8b-instruct';

  if (!apiKey || !projectId) {
    throw new Error('WATSONX_CREDENTIALS_MISSING');
  }

  let lastError: Error | null = null;
  for (let attempt = 0; attempt < 2; attempt++) {
    try {
      const token = await getWatsonxIamToken(apiKey);
      const response = await fetch(`${baseUrl}/ml/v1/text/generation?version=2024-05-31`, {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${token}`,
          'Content-Type': 'application/json',
          Accept: 'application/json',
        },
        body: JSON.stringify({
          model_id: modelId,
          input: prompt,
          project_id: projectId,
          parameters: {
            decoding_method: 'greedy',
            max_new_tokens: 900,
            min_new_tokens: 80,
            repetition_penalty: 1.05,
          },
        }),
        signal: AbortSignal.timeout(20_000),
      });

      if (response.status === 429 && attempt === 0) {
        await new Promise((r) => setTimeout(r, 1200));
        continue;
      }
      if (!response.ok) {
        throw new Error(`watsonx.ai returned HTTP ${response.status}`);
      }
      const json = (await response.json()) as { results?: Array<{ generated_text?: string }> };
      const generated = json.results?.[0]?.generated_text?.trim();
      if (!generated) {
        throw new Error('watsonx.ai returned empty output');
      }
      return {
        text: generated,
        provider: `IBM Granite (${modelId}) via watsonx.ai`,
        modelId,
        isDemoMode: false,
      };
    } catch (err) {
      lastError = err instanceof Error ? err : new Error(String(err));
    }
  }
  throw lastError || new Error('watsonx.ai invocation failed');
}

function getGeminiClient(): GoogleGenAI | null {
  const key = process.env.GEMINI_API_KEY?.trim();
  if (!key || key === 'MY_GEMINI_API_KEY') return null;
  return new GoogleGenAI({
    apiKey: key,
    httpOptions: { headers: { 'User-Agent': 'aistudio-build' } },
  });
}

async function callGeminiWithRetry<T>(
  fn: (model: string, abortSignal: AbortSignal) => Promise<T>,
  models: string[] = ['gemini-4-hydrogen', 'gemini-3.1-flash-lite'],
  timeoutMs = 15_000
): Promise<{ result: T; modelUsed: string }> {
  let lastErr: unknown;
  for (const model of models) {
    for (let attempt = 0; attempt < 2; attempt++) {
      try {
        const result = await fn(model, AbortSignal.timeout(timeoutMs));
        return { result, modelUsed: model };
      } catch (err) {
        lastErr = err;
        const msg = err instanceof Error ? err.message : String(err);
        const isTransient =
          msg.includes('503') ||
          msg.includes('429') ||
          msg.includes('UNAVAILABLE') ||
          msg.includes('RESOURCE_EXHAUSTED') ||
          msg.includes('TimeoutError') ||
          msg.includes('aborted');
        if (!isTransient) {
          throw err;
        }
        if (attempt === 0) {
          await new Promise((r) => setTimeout(r, 600));
        }
      }
    }
  }
  throw lastErr instanceof Error ? lastErr : new Error(String(lastErr));
}

export async function generateTextWithGemini(prompt: string, systemInstruction: string): Promise<string> {
  const ai = getGeminiClient();
  if (!ai) throw new Error('GEMINI_API_KEY_MISSING');

  const { result } = await callGeminiWithRetry((model, abortSignal) =>
    ai.models.generateContent({
      model,
      contents: prompt,
      config: {
        abortSignal,
        systemInstruction,
        ...(model === 'gemini-4-hydrogen' ? { thinkingConfig: { thinkingLevel: ThinkingLevel.LOW } } : {}),
      },
    })
  );
  return result.text || '';
}

export interface VisionPestResult {
  available: boolean;
  provider: string;
  possibleDisease: string;
  confidence: number;
  confirmationLevel: 'Possible Identification (Needs Field/KVK Verification)' | 'Vision Model Unavailable';
  visibleSymptoms: string[];
  safeNextSteps: string[];
  whenToConsultExpert: string;
  summary: string;
  upstreamError?: string;
}

export async function analyzeCropImageWithVision(params: {
  base64Data: string;
  mimeType: string;
  cropName?: string;
  farmerNotes?: string;
}): Promise<VisionPestResult> {
  const ai = getGeminiClient();
  if (!ai) {
    return {
      available: false,
      provider: 'Vision Service Unconfigured',
      possibleDisease: 'Pending Expert Review (Vision Model Unavailable)',
      confidence: 0,
      confirmationLevel: 'Vision Model Unavailable',
      visibleSymptoms: [
        'Automated image inspection requires a configured vision-capable AI service (GEMINI_API_KEY).',
      ],
      safeNextSteps: [
        'Your crop photograph has been safely archived for Krishi Vigyan Kendra (KVK) agronomist review.',
        'Isolate severely affected leaves manually and avoid blind broad-spectrum pesticide spraying until confirmed.',
        'Record whether spots appear on older lower leaves or new upper shoots, and note recent morning humidity or irrigation.',
      ],
      whenToConsultExpert:
        'Contact your district Krishi Vigyan Kendra (KVK) or State Agriculture Officer with this saved photograph and leaf sample.',
      summary:
        'Live vision analysis is unavailable because no vision model API key is configured. Do not rely on automated diagnosis; use the expert-review workflow below.',
    };
  }

  try {
    const { result: response, modelUsed } = await callGeminiWithRetry(
      (model, abortSignal) =>
        ai.models.generateContent({
          model,
          contents: {
            parts: [
              {
                inlineData: {
                  mimeType: params.mimeType,
                  data: params.base64Data,
                },
              },
              {
                text: `Inspect this crop photograph carefully. Crop context: ${params.cropName || 'Unknown crop'}. Farmer notes: ${params.farmerNotes || 'None'}.
Provide an honest agricultural symptom assessment. Never claim definitive laboratory confirmation from a photo alone; treat identification as possible/probable and include confidence between 0 and 1. Do not prescribe banned or unsafe chemical pesticide dosages; prioritize safe IPM and KVK verification.`,
              },
            ],
          },
          config: {
            abortSignal,
            ...(model === 'gemini-4-hydrogen' ? { thinkingConfig: { thinkingLevel: ThinkingLevel.LOW } } : {}),
            responseMimeType: 'application/json',
            responseSchema: {
              type: Type.OBJECT,
              properties: {
                possibleDisease: { type: Type.STRING },
                confidence: { type: Type.NUMBER },
                visibleSymptoms: { type: Type.ARRAY, items: { type: Type.STRING } },
                safeNextSteps: { type: Type.ARRAY, items: { type: Type.STRING } },
                whenToConsultExpert: { type: Type.STRING },
                summary: { type: Type.STRING },
              },
              required: ['possibleDisease', 'confidence', 'visibleSymptoms', 'safeNextSteps', 'whenToConsultExpert', 'summary'],
            },
          },
        }),
      ['gemini-3.1-flash-lite', 'gemini-4-hydrogen'],
      15_000
    );

    const parsed = JSON.parse(response.text || '{}') as {
      possibleDisease: string;
      confidence: number;
      visibleSymptoms: string[];
      safeNextSteps: string[];
      whenToConsultExpert: string;
      summary: string;
    };

    return {
      available: true,
      provider: `Gemini Vision (${modelUsed})`,
      possibleDisease: parsed.possibleDisease || 'Undetermined Leaf Symptom',
      confidence: Math.max(0, Math.min(1, Number(parsed.confidence || 0.5))),
      confirmationLevel: 'Possible Identification (Needs Field/KVK Verification)',
      visibleSymptoms: parsed.visibleSymptoms || [],
      safeNextSteps: parsed.safeNextSteps || [],
      whenToConsultExpert: parsed.whenToConsultExpert || 'Consult your local KVK plant protection specialist.',
      summary: parsed.summary || 'Image analyzed for visible crop stress and disease symptoms.',
    };
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err);
    const isTransient = msg.includes('503') || msg.includes('429') || msg.includes('UNAVAILABLE') || msg.includes('RESOURCE_EXHAUSTED');
    if (isTransient) {
      return {
        available: false,
        provider: 'Gemini Vision Temporarily Unavailable',
        possibleDisease: 'Pending Expert Review (Upstream Vision Service Busy)',
        confidence: 0,
        confirmationLevel: 'Vision Model Unavailable',
        visibleSymptoms: [
          'Upstream Gemini Vision service is temporarily experiencing high demand (503/429). No automated symptom identification was fabricated.',
        ],
        safeNextSteps: [
          'Your crop photograph has been safely archived and can be queued for Krishi Vigyan Kendra (KVK) expert review below.',
          'Retry automated vision inspection in a minute or submit directly to your district KVK agronomist.',
          'Avoid blind chemical sprays until symptoms are verified.',
        ],
        whenToConsultExpert:
          'Submit this archived case to your district Krishi Vigyan Kendra (KVK) specialist or retry automated inspection shortly.',
        summary:
          'Upstream vision AI returned a temporary availability error (high demand). Your photo was saved safely for KVK review without generating a fake diagnosis.',
        upstreamError: msg.slice(0, 220),
      };
    }
    throw err;
  }
}

export async function processMultimodalInput(params: {
  modality: 'document' | 'voice' | 'image';
  base64Data?: string;
  mimeType?: string;
  textContent?: string;
  language?: string;
}): Promise<{ available: boolean; provider: string; summary: string; recommendations: string[]; nextSteps: string[] }> {
  const ai = getGeminiClient();
  if (!ai) {
    if (params.modality === 'document' && params.textContent) {
      return {
        available: true,
        provider: 'Local Document Text Extractor (DEMO MODE)',
        summary: `Extracted ${params.textContent.length} characters from uploaded agricultural document: "${params.textContent.slice(0, 260)}..."`,
        recommendations: [
          'Compare extracted soil pH and NPK figures against Soil Health Card thresholds before basal fertilization.',
          'Configure IBM watsonx.ai or Gemini API keys for deeper multilingual document interpretation.',
        ],
        nextSteps: [
          'Save soil parameters in Weather & Soil Intelligence.',
          'Ask the AI Farming Advisor specific follow-up questions about your crop stage.',
        ],
      };
    }

    return {
      available: false,
      provider: 'Multimodal Model Unconfigured',
      summary: `${params.modality === 'voice' ? 'Server-side speech transcription' : 'Vision/PDF multimodal analysis'} requires an active AI model key (GEMINI_API_KEY).`,
      recommendations: [
        'For voice input without a cloud speech API key, use your browser microphone dictation or type your question in the AI Advisor.',
      ],
      nextSteps: ['Configure GEMINI_API_KEY or WATSONX_API_KEY in server environment variables.'],
    };
  }

  const parts: Array<{ text: string } | { inlineData: { mimeType: string; data: string } }> = [];
  if (params.base64Data && params.mimeType) {
    parts.push({ inlineData: { mimeType: params.mimeType, data: params.base64Data } });
  }
  parts.push({
    text: `Analyze this farmer ${params.modality} input (${params.textContent ? `Extracted text: ${params.textContent.slice(0, 4000)}` : 'attached media'}). Respond in ${params.language || 'English'} with a concise agricultural summary, 3 practical recommendations, and 3 actionable next steps.`,
  });

  try {
    const { result: response, modelUsed } = await callGeminiWithRetry(
      (model, abortSignal) =>
        ai.models.generateContent({
          model,
          contents: { parts },
          config: {
            abortSignal,
            ...(model === 'gemini-4-hydrogen' ? { thinkingConfig: { thinkingLevel: ThinkingLevel.LOW } } : {}),
            responseMimeType: 'application/json',
            responseSchema: {
              type: Type.OBJECT,
              properties: {
                summary: { type: Type.STRING },
                recommendations: { type: Type.ARRAY, items: { type: Type.STRING } },
                nextSteps: { type: Type.ARRAY, items: { type: Type.STRING } },
              },
              required: ['summary', 'recommendations', 'nextSteps'],
            },
          },
        }),
      ['gemini-3.1-flash-lite', 'gemini-4-hydrogen'],
      15_000
    );

    const parsed = JSON.parse(response.text || '{}') as {
      summary: string;
      recommendations: string[];
      nextSteps: string[];
    };

    return {
      available: true,
      provider: `Gemini Multimodal (${modelUsed})`,
      summary: parsed.summary,
      recommendations: parsed.recommendations || [],
      nextSteps: parsed.nextSteps || [],
    };
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err);
    return {
      available: false,
      provider: 'Multimodal Service Temporarily Unavailable',
      summary: `Upstream multimodal AI request failed (${msg.slice(0, 140)}). Please retry shortly.`,
      recommendations: [
        'Use the text-based AI Farming Advisor for immediate RAG-grounded crop guidance.',
      ],
      nextSteps: ['Retry document/media upload in a moment.'],
    };
  }
}
