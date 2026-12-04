import { db } from './db.ts';
import { retrieveRelevantChunks, type RetrievedChunk } from './rag.ts';
import { getWeatherForLocation, getMarketPrices } from './integrations.ts';
import { generateWithIbmGranite, generateTextWithGemini, getProviderStatus } from './aiProvider.ts';

export interface AgentTrace {
  agentName: string;
  status: 'completed' | 'fallback' | 'timed_out';
  durationMs: number;
  summary: string;
}

export interface StructuredAdvisoryResponse {
  problemUnderstanding: string;
  possibleCauses: string[];
  recommendedActions: string[];
  precautions: string[];
  whenToContactExpert: string;
  conflictResolutionNote?: string;
  language: string;
  aiProvider: string;
  isDemoMode: boolean;
  agentsUsed: AgentTrace[];
  sources: RetrievedChunk[];
}

interface FarmerContext {
  userId: number;
  fullName: string;
  state: string;
  district: string;
  village: string;
  preferredLanguage: string;
  farms: Array<{
    id: number;
    farm_name: string;
    location: string;
    latitude: number | null;
    longitude: number | null;
    land_area: number;
    soil_type: string;
    irrigation_type: string;
    crop_name?: string;
    growth_stage?: string;
  }>;
  latestSoil?: {
    soil_ph: number;
    nitrogen: number;
    phosphorus: number;
    potassium: number;
    moisture: number;
    organic_carbon: number;
    source: string;
  };
}

function loadFarmerContext(userId: number, farmId?: number): FarmerContext {
  const user = db
    .prepare('SELECT id, full_name, state, district, village FROM users WHERE id = ?')
    .get(userId) as { id: number; full_name: string; state: string; district: string; village: string };

  const profile = db
    .prepare('SELECT preferred_language FROM farmer_profiles WHERE user_id = ?')
    .get(userId) as { preferred_language: string } | undefined;

  const farms = db
    .prepare(
      `SELECT f.*, c.crop_name, fc.growth_stage
       FROM farms f
       LEFT JOIN farm_crops fc ON fc.farm_id = f.id AND fc.status = 'Active'
       LEFT JOIN crops c ON c.id = fc.crop_id
       WHERE f.user_id = ? ${farmId ? 'AND f.id = ?' : ''}
       ORDER BY f.id ASC`
    )
    .all(...(farmId ? [userId, farmId] : [userId])) as FarmerContext['farms'];

  let latestSoil: FarmerContext['latestSoil'];
  if (farms.length > 0) {
    latestSoil = db
      .prepare(
        `SELECT soil_ph, nitrogen, phosphorus, potassium, moisture, organic_carbon, source
         FROM soil_reports WHERE farm_id = ? ORDER BY created_at DESC, id DESC LIMIT 1`
      )
      .get(farms[0].id) as FarmerContext['latestSoil'];
  }

  return {
    userId,
    fullName: user?.full_name || 'Farmer',
    state: user?.state || 'Maharashtra',
    district: user?.district || 'Pune',
    village: user?.village || 'Baramati',
    preferredLanguage: profile?.preferred_language || 'English',
    farms,
    latestSoil,
  };
}

export function selectAgentsForQuestion(question: string): string[] {
  const q = question.toLowerCase();
  const agents = new Set<string>(['Crop Advisory Agent']);

  if (/water|irrigat|rain|weather|humid|heat|drought|flood|drip|sprinkler|monsoon|yellow/.test(q)) {
    agents.add('Weather & Irrigation Agent');
  }
  if (/pest|disease|yellow|spot|rust|blight|worm|insect|fungus|leaf|leaves|curl|rot/.test(q)) {
    agents.add('Pest & Disease Agent');
  }
  if (/price|market|mandi|sell|profit|revenue|quintal|cost|harvest|income/.test(q)) {
    agents.add('Market Insights Agent');
  }
  if (agents.size === 1) {
    agents.add('Weather & Irrigation Agent');
  }
  return Array.from(agents);
}

async function runWithTimeout<T>(
  userId: number,
  agentName: string,
  fn: () => Promise<T>,
  fallbackValue: T,
  timeoutMs = 5000
): Promise<{ result: T; trace: AgentTrace }> {
  const start = Date.now();
  try {
    const result = await Promise.race([
      fn(),
      new Promise<never>((_, reject) => setTimeout(() => reject(new Error('AGENT_TIMEOUT')), timeoutMs)),
    ]);
    const duration = Date.now() - start;
    db.prepare(
      `INSERT INTO agent_execution_logs (user_id, agent_name, execution_status, execution_time) VALUES (?, ?, 'completed', ?)`
    ).run(userId, agentName, duration);
    return {
      result,
      trace: { agentName, status: 'completed', durationMs: duration, summary: 'Executed successfully' },
    };
  } catch (err) {
    const duration = Date.now() - start;
    const isTimeout = err instanceof Error && err.message === 'AGENT_TIMEOUT';
    const status = isTimeout ? 'timed_out' : 'fallback';
    db.prepare(
      `INSERT INTO agent_execution_logs (user_id, agent_name, execution_status, execution_time) VALUES (?, ?, ?, ?)`
    ).run(userId, agentName, status, duration);
    return {
      result: fallbackValue,
      trace: { agentName, status, durationMs: duration, summary: 'Used resilient fallback context' },
    };
  }
}

export async function coordinateMultiAgentAdvice(params: {
  userId: number;
  question: string;
  farmId?: number;
  language?: string;
}): Promise<StructuredAdvisoryResponse> {
  const ctx = loadFarmerContext(params.userId, params.farmId);
  const targetLang = params.language || ctx.preferredLanguage || 'English';
  const primaryFarm = ctx.farms[0];
  const primaryCrop = primaryFarm?.crop_name || 'General Field Crop';

  const requiredAgents = selectAgentsForQuestion(params.question);
  const ragChunks = retrieveRelevantChunks(`${params.question} ${primaryCrop}`, {
    cropFilter: primaryFarm?.crop_name,
    topK: 4,
  });

  const agentTasks: Array<Promise<{ key: string; text: string; trace: AgentTrace; meta?: Record<string, unknown> }>> = [];

  if (requiredAgents.includes('Crop Advisory Agent')) {
    agentTasks.push(
      runWithTimeout<{ text: string; meta: Record<string, unknown> }>(
        params.userId,
        'Crop Advisory Agent',
        async () => {
          const soilNote = ctx.latestSoil
            ? `Soil pH ${ctx.latestSoil.soil_ph}, N:${ctx.latestSoil.nitrogen} P:${ctx.latestSoil.phosphorus} K:${ctx.latestSoil.potassium}, OC:${ctx.latestSoil.organic_carbon}%.`
            : 'No soil test report uploaded yet; recommend Soil Health Card testing.';
          return {
            text: `Crop context: ${primaryCrop} (${primaryFarm?.growth_stage || 'Active stage'}) on ${primaryFarm?.soil_type || 'Regional soil'} (${primaryFarm?.land_area || 2} acres). ${soilNote}`,
            meta: { recommendFertilizer: /fertilizer|urea|yellow|yield|nutrient/i.test(params.question) },
          };
        },
        { text: 'General crop nutrition and stage-based agronomy check.', meta: {} }
      ).then((r) => ({ key: 'crop', text: r.result.text, trace: r.trace, meta: r.result.meta }))
    );
  }

  if (requiredAgents.includes('Weather & Irrigation Agent')) {
    agentTasks.push(
      runWithTimeout<{ text: string; meta: Record<string, unknown> }>(
        params.userId,
        'Weather & Irrigation Agent',
        async () => {
          const weather = await getWeatherForLocation({
            location: primaryFarm?.location || `${ctx.district}, ${ctx.state}`,
            latitude: primaryFarm?.latitude ?? undefined,
            longitude: primaryFarm?.longitude ?? undefined,
          });
          return {
            text: `Weather (${weather.isSampleData ? 'Sample Reference' : weather.source}): ${weather.temperatureC}°C, Humidity ${weather.humidityPct}%, Rain probability ${weather.rainfallProbabilityPct}%. Irrigation method: ${primaryFarm?.irrigation_type || 'Standard'}.`,
            meta: {
              rainProb: weather.rainfallProbabilityPct,
              humidity: weather.humidityPct,
              isSampleWeather: weather.isSampleData,
            },
          };
        },
        { text: 'Check 48-hour rainfall forecast before irrigating or broadcasting fertilizer.', meta: { rainProb: 20, humidity: 65 } }
      ).then((r) => ({ key: 'weather', text: r.result.text, trace: r.trace, meta: r.result.meta }))
    );
  }

  if (requiredAgents.includes('Pest & Disease Agent')) {
    agentTasks.push(
      runWithTimeout<{ text: string }>(
        params.userId,
        'Pest & Disease Agent',
        async () => {
          const recentPest = db
            .prepare('SELECT possible_disease, confidence FROM pest_analyses WHERE user_id = ? ORDER BY created_at DESC LIMIT 1')
            .get(params.userId) as { possible_disease: string; confidence: number } | undefined;
          return {
            text: recentPest
              ? `Recent scan noted "${recentPest.possible_disease}" (confidence ${Math.round(recentPest.confidence * 100)}%). Prioritize IPM scouting, neem-based botanical prevention, and KVK confirmation.`
              : 'Evaluate biotic (fungal leaf spot, sucking pests) vs abiotic (nutrient deficiency, waterlogging) symptoms before spraying.',
          };
        },
        { text: 'Scout 10 representative plants across field diagonals and verify with KVK.' }
      ).then((r) => ({ key: 'pest', text: r.result.text, trace: r.trace }))
    );
  }

  if (requiredAgents.includes('Market Insights Agent')) {
    agentTasks.push(
      runWithTimeout<{ text: string }>(
        params.userId,
        'Market Insights Agent',
        async () => {
          const mkt = getMarketPrices(primaryFarm?.crop_name);
          const top = mkt.records[0];
          return {
            text: top
              ? `Mandi reference (${mkt.isSampleData ? 'Sample Data' : 'Live'}): ${top.crop_name} at ${top.market_name} is ₹${top.price}/quintal (Demand: ${top.demand_level}).`
              : 'Compare nearby APMC/eNAM mandi rates and dry produce to safe moisture before sale.',
          };
        },
        { text: 'Compare at least two local APMC mandi quotes before dispatch.' }
      ).then((r) => ({ key: 'market', text: r.result.text, trace: r.trace }))
    );
  }

  const agentResults = await Promise.all(agentTasks);
  const traces = agentResults.map((a) => a.trace);
  const weatherMeta = agentResults.find((a) => a.key === 'weather')?.meta as { rainProb?: number; humidity?: number } | undefined;
  const cropMeta = agentResults.find((a) => a.key === 'crop')?.meta as { recommendFertilizer?: boolean } | undefined;

  let conflictResolutionNote: string | undefined;
  if ((weatherMeta?.rainProb ?? 0) >= 70 && cropMeta?.recommendFertilizer) {
    conflictResolutionNote =
      'Coordinator Conflict Check: Crop Advisory noted nutrient needs, but Weather Agent detected >=70% rainfall probability. Delay urea/foliar application by 48 hours to avoid nutrient runoff.';
  }

  const status = getProviderStatus();
  const ragContextText = ragChunks.map((c, idx) => `[Source ${idx + 1}: ${c.title} — ${c.source}]\n${c.content}`).join('\n\n');
  const agentContextText = agentResults.map((a) => `- ${a.trace.agentName}: ${a.text}`).join('\n');

  const prompt = `You are KrishiMitra, an expert Indian agricultural advisory assistant.
Respond strictly in ${targetLang} language.
Do not invent government citations or prescribe unsafe/banned chemical pesticides.

Farmer Profile: ${ctx.fullName} from ${ctx.village}, ${ctx.district}, ${ctx.state}.
Farm & Crop: ${primaryFarm ? `${primaryFarm.farm_name} (${primaryFarm.land_area} acres, ${primaryFarm.soil_type}, ${primaryFarm.irrigation_type}) growing ${primaryCrop}` : 'General farm context'}.
Specialist Agent Inputs:
${agentContextText}
${conflictResolutionNote ? `\n${conflictResolutionNote}` : ''}

Retrieved Agricultural Knowledge (RAG):
${ragContextText}

Farmer Question: "${params.question}"

Return valid JSON with exact keys:
{
  "problemUnderstanding": "string",
  "possibleCauses": ["string", ...],
  "recommendedActions": ["string", ...],
  "precautions": ["string", ...],
  "whenToContactExpert": "string"
}`;

  let structured: Omit<StructuredAdvisoryResponse, 'language' | 'aiProvider' | 'isDemoMode' | 'agentsUsed' | 'sources' | 'conflictResolutionNote'> | null = null;
  let aiProviderLabel = 'DEMO MODE — Structured Multi-Agent + RAG Advisory';
  let isDemoMode = true;

  // 1. Try IBM Granite via watsonx.ai if configured
  if (status.ibmGranite.configured) {
    try {
      const watsonRes = await generateWithIbmGranite(prompt);
      const jsonMatch = watsonRes.text.match(/\{[\s\S]*\}/);
      if (jsonMatch) {
        structured = JSON.parse(jsonMatch[0]);
      } else {
        structured = {
          problemUnderstanding: watsonRes.text.slice(0, 350),
          possibleCauses: ['See synthesized guidance above based on field & soil context.'],
          recommendedActions: [watsonRes.text],
          precautions: ['Follow recommended label doses and check 48-hour weather before field sprays.'],
          whenToContactExpert: 'Contact your district KVK agronomist if symptoms spread beyond 15% of the plot.',
        };
      }
      aiProviderLabel = watsonRes.provider;
      isDemoMode = false;
    } catch {
      // Fall through cleanly
    }
  }

  // 2. If IBM Granite isn't configured, try Gemini if configured (still labeled clearly that IBM Granite is in Demo/Fallback mode)
  if (!structured && status.geminiVision.configured) {
    try {
      const geminiOut = await generateTextWithGemini(
        prompt,
        'You are KrishiMitra, an Indian agricultural advisor. Output strictly valid JSON matching the requested schema.'
      );
      const jsonMatch = geminiOut.match(/\{[\s\S]*\}/);
      if (jsonMatch) {
        structured = JSON.parse(jsonMatch[0]);
        aiProviderLabel = 'Gemini 4 Hydrogen Fallback (IBM Granite credentials not configured — DEMO MODE for watsonx.ai)';
        isDemoMode = true;
      }
    } catch {
      // Fall through to deterministic RAG-grounded synthesis
    }
  }

  // 3. Deterministic RAG-grounded fallback when neither IBM watsonx.ai nor Gemini key is present
  if (!structured) {
    structured = buildDeterministicRagResponse(params.question, ctx, primaryCrop, ragChunks, weatherMeta, targetLang, conflictResolutionNote);
  }

  const formattedText = [
    `1. Problem Understanding: ${structured.problemUnderstanding}`,
    `2. Possible Causes: ${structured.possibleCauses.join('; ')}`,
    `3. Recommended Actions: ${structured.recommendedActions.join('; ')}`,
    `4. Precautions: ${structured.precautions.join('; ')}`,
    `5. When to Contact Expert: ${structured.whenToContactExpert}`,
  ].join('\n\n');

  db.prepare(
    `INSERT INTO advisory_records (user_id, farm_id, question, response, recommendation_type, ai_provider, language, sources_json, agents_json)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`
  ).run(
    params.userId,
    primaryFarm?.id ?? null,
    params.question,
    formattedText,
    requiredAgents[0] || 'Crop Advisory',
    aiProviderLabel,
    targetLang,
    JSON.stringify(ragChunks.map((c) => ({ title: c.title, source: c.source, score: c.score }))),
    JSON.stringify(traces)
  );

  return {
    ...structured,
    conflictResolutionNote,
    language: targetLang,
    aiProvider: aiProviderLabel,
    isDemoMode,
    agentsUsed: traces,
    sources: ragChunks,
  };
}

function buildDeterministicRagResponse(
  question: string,
  ctx: FarmerContext,
  primaryCrop: string,
  ragChunks: RetrievedChunk[],
  weatherMeta: { rainProb?: number; humidity?: number } | undefined,
  language: string,
  conflictNote?: string
) {
  const q = question.toLowerCase();
  const topSnippet = ragChunks[0]?.content || 'Follow balanced Soil Health Card nutrition and timely irrigation schedules.';
  const secondSnippet = ragChunks[1]?.content || 'Inspect field drainage and monitor local weather forecasts before applying inputs.';

  const langPrefix =
    language === 'Hindi'
      ? '[हिंदी सारांश / Hindi Advisory] '
      : language === 'Kannada'
        ? '[ಕನ್ನಡ ಸಲಹೆ / Kannada Advisory] '
        : language === 'Tamil'
          ? '[தமிழ் ஆலோசனை / Tamil Advisory] '
          : language === 'Telugu'
            ? '[తెలుగు సలహా / Telugu Advisory] '
            : language === 'Marathi'
              ? '[मराठी सल्ला / Marathi Advisory] '
              : '';

  const causes: string[] = [];
  const actions: string[] = [];

  if (q.includes('yellow') || q.includes('leaf') || q.includes('leaves')) {
    causes.push(
      'Nitrogen deficiency on older lower leaves or Zinc (Khaira) deficiency in paddy soils.',
      'Temporary waterlogging or poor root aeration reducing nutrient uptake.',
      'Early fungal leaf spot or viral chlorosis triggered by high morning humidity.'
    );
    actions.push(
      `Check ${primaryCrop} leaf colour with a Leaf Colour Chart (LCC) before applying split Nitrogen.`,
      topSnippet,
      'Ensure excess standing water is drained if roots show discoloration.'
    );
  } else if (q.includes('irrigat') || q.includes('water') || q.includes('rain')) {
    causes.push(
      `Current soil moisture (${ctx.latestSoil?.moisture ?? 42}%) and ${weatherMeta?.rainProb ?? 25}% rainfall forecast govern irrigation timing.`,
      'Critical crop growth stages (CRI in wheat, panicle initiation in paddy) are highly sensitive to moisture stress.'
    );
    actions.push(
      conflictNote || 'Schedule light irrigation during early morning or evening to minimize evaporation loss.',
      secondSnippet,
      `Use your ${ctx.farms[0]?.irrigation_type || 'existing irrigation'} system with Alternate Wetting and Drying where applicable.`
    );
  } else if (q.includes('market') || q.includes('price') || q.includes('harvest') || q.includes('sell')) {
    causes.push(
      'Mandi price fluctuations depend on regional arrivals, grain moisture percentage, and grade quality.',
      'Harvesting before physiological maturity reduces test weight and market realization.'
    );
    actions.push(
      'Dry harvested grain to 12-14% moisture and clean foreign matter before APMC / eNAM auction.',
      topSnippet,
      'Compare modal rates across at least 2 nearby mandis using the KrishiMitra Market Intelligence estimator.'
    );
  } else {
    causes.push(
      `Crop response depends on your ${ctx.farms[0]?.soil_type || 'local'} soil status (pH ${ctx.latestSoil?.soil_ph ?? 6.8}) and ${primaryCrop} stage.`,
      'Seasonal weather shifts and nutrient balance directly influence yield potential.'
    );
    actions.push(topSnippet, secondSnippet, 'Log field operations in Activity Tracker so recommendations stay synced with crop growth.');
  }

  return {
    problemUnderstanding: `${langPrefix}Analyzed your query for ${primaryCrop} in ${ctx.district}, ${ctx.state} (${ctx.farms[0]?.land_area ?? 2.5} acres) using ${ragChunks.length} ICAR/government knowledge chunks in DEMO MODE (IBM watsonx.ai credentials not configured).`,
    possibleCauses: causes,
    recommendedActions: actions,
    precautions: [
      'Do not apply unverified chemical pesticides or exceed recommended fertilizer split doses.',
      'Always check 48-hour rainfall probability before broadcasting urea or spraying.',
      'Keep livestock and pollinators away from freshly treated plots.',
    ],
    whenToContactExpert: `Consult your nearest Krishi Vigyan Kendra (KVK) in ${ctx.district}, ${ctx.state} or call the Kisan Call Centre (1800-180-1551) if symptoms spread across more than 15% of plants or persist after 5 days.`,
  };
}
