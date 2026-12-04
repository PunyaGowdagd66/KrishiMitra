import crypto from 'node:crypto';
import { db } from './db.ts';

export interface RetrievedChunk {
  chunkId: number;
  documentId: number;
  title: string;
  source: string;
  documentType: string;
  crop: string;
  content: string;
  score: number;
}

export function cleanText(input: string): string {
  return input
    .replace(/\r\n/g, '\n')
    .replace(/[^\S\n]+/g, ' ')
    .replace(/\n{3,}/g, '\n\n')
    .trim();
}

export function chunkText(text: string, chunkSize = 420, overlap = 70): string[] {
  const cleaned = cleanText(text);
  if (!cleaned) return [];
  const sentences = cleaned.split(/(?<=[.!?])\s+|\n+/);
  const chunks: string[] = [];
  let current = '';

  for (const sentence of sentences) {
    const piece = sentence.trim();
    if (!piece) continue;

    if ((current + ' ' + piece).trim().length > chunkSize && current.length > 0) {
      chunks.push(current.trim());
      const tail = current.slice(-overlap).trim();
      current = tail ? `${tail} ${piece}` : piece;
    } else {
      current = current ? `${current} ${piece}` : piece;
    }
  }
  if (current.trim()) {
    chunks.push(current.trim());
  }
  return chunks;
}

const AGRI_SYNONYMS: Record<string, string[]> = {
  yellow: ['chlorosis', 'nitrogen', 'zinc', 'khaira', 'rust'],
  leaf: ['leaves', 'foliage', 'spot', 'blight', 'yellowing'],
  water: ['irrigation', 'moisture', 'drip', 'sprinkler', 'rainfall', 'cri'],
  fertilizer: ['urea', 'npk', 'nitrogen', 'phosphorus', 'potassium', 'manure'],
  pest: ['bollworm', 'borer', 'whitefly', 'neem', 'ipm', 'trap'],
  price: ['mandi', 'apmc', 'enam', 'market', 'quintal', 'revenue'],
  soil: ['ph', 'carbon', 'acidic', 'alkaline', 'gypsum', 'lime', 'fertility'],
  paddy: ['rice', 'kharif', 'panicle', 'tillering'],
};

export function computeEmbedding(text: string): number[] {
  const dims = 64;
  const vec = new Array<number>(dims).fill(0);
  const rawTokens = text
    .toLowerCase()
    .replace(/[^a-z0-9\s]/g, ' ')
    .split(/\s+/)
    .filter((t) => t.length > 2);

  const expanded: string[] = [...rawTokens];
  for (const t of rawTokens) {
    if (AGRI_SYNONYMS[t]) {
      expanded.push(...AGRI_SYNONYMS[t]);
    }
  }

  for (const token of expanded) {
    let h = 2166136261;
    for (let i = 0; i < token.length; i++) {
      h ^= token.charCodeAt(i);
      h = Math.imul(h, 16777619);
    }
    const idx = Math.abs(h) % dims;
    const sign = (h & 1) === 0 ? 1 : -1;
    vec[idx] += sign * (1 + Math.min(token.length, 10) / 10);
  }
  const norm = Math.sqrt(vec.reduce((acc, v) => acc + v * v, 0)) || 1;
  return vec.map((v) => Number((v / norm).toFixed(5)));
}

export function cosineSimilarity(a: number[], b: number[]): number {
  const len = Math.min(a.length, b.length);
  if (len === 0) return 0;
  let dot = 0;
  let normA = 0;
  let normB = 0;
  for (let i = 0; i < len; i++) {
    dot += a[i] * b[i];
    normA += a[i] * a[i];
    normB += b[i] * b[i];
  }
  const denom = Math.sqrt(normA) * Math.sqrt(normB);
  return denom === 0 ? 0 : dot / denom;
}

export function extractTextFromBuffer(buffer: Buffer, filename: string): string {
  const lower = filename.toLowerCase();
  if (lower.endsWith('.txt') || lower.endsWith('.md') || lower.endsWith('.csv')) {
    return cleanText(buffer.toString('utf8'));
  }

  // Extract readable ASCII/UTF-8 text segments from PDF or DOCX binary buffers safely
  const raw = buffer.toString('latin1');
  if (lower.endsWith('.pdf')) {
    const matches = raw.match(/\(([^()\\]{3,200})\)/g) || [];
    const extracted = matches
      .map((m) => m.slice(1, -1).replace(/\\[nrt]/g, ' '))
      .filter((s) => /[a-zA-Z]{2,}/.test(s))
      .join(' ');
    if (extracted.trim().length > 30) {
      return cleanText(extracted);
    }
    const fallbackText = buffer.toString('utf8').replace(/[^\x20-\x7E\n]/g, ' ');
    return cleanText(fallbackText).slice(0, 15000);
  }

  if (lower.endsWith('.docx')) {
    const xmlStr = buffer.toString('utf8');
    const textMatches = xmlStr.match(/<w:t[^>]*>([^<]+)<\/w:t>/g) || [];
    if (textMatches.length > 0) {
      return cleanText(textMatches.map((tag) => tag.replace(/<[^>]+>/g, '')).join(' '));
    }
    return cleanText(xmlStr.replace(/[^\x20-\x7E\n]/g, ' ')).slice(0, 15000);
  }

  return cleanText(buffer.toString('utf8')).slice(0, 15000);
}

export function ingestKnowledgeDocument(params: {
  title: string;
  source: string;
  documentType: string;
  crop?: string;
  content: string;
}): { duplicate: boolean; documentId: number; chunkCount: number } {
  const cleaned = cleanText(params.content);
  if (cleaned.length < 20) {
    throw new Error('Document content is too short or unreadable after text extraction.');
  }

  const contentHash = crypto.createHash('sha256').update(cleaned).digest('hex');
  const existing = db
    .prepare('SELECT id FROM knowledge_documents WHERE content_hash = ?')
    .get(contentHash) as { id: number } | undefined;

  if (existing) {
    const count = db
      .prepare('SELECT COUNT(*) as c FROM knowledge_chunks WHERE document_id = ?')
      .get(existing.id) as { c: number };
    return { duplicate: true, documentId: existing.id, chunkCount: count.c };
  }

  const docRes = db
    .prepare(
      `INSERT INTO knowledge_documents (title, source, document_type, content, content_hash)
       VALUES (?, ?, ?, ?, ?)`
    )
    .run(params.title, params.source, params.documentType, cleaned, contentHash);

  const documentId = Number(docRes.lastInsertRowid);
  const chunks = chunkText(cleaned);
  const insertChunk = db.prepare(
    `INSERT INTO knowledge_chunks (document_id, content, embedding, metadata) VALUES (?, ?, ?, ?)`
  );

  for (const chunk of chunks) {
    const embedding = computeEmbedding(chunk);
    insertChunk.run(
      documentId,
      chunk,
      JSON.stringify(embedding),
      JSON.stringify({
        title: params.title,
        source: params.source,
        document_type: params.documentType,
        crop: params.crop || 'General',
      })
    );
  }

  return { duplicate: false, documentId, chunkCount: chunks.length };
}

export function retrieveRelevantChunks(
  query: string,
  options?: { cropFilter?: string; topK?: number }
): RetrievedChunk[] {
  const topK = options?.topK ?? 4;
  const queryVec = computeEmbedding(query);
  const queryTerms = query
    .toLowerCase()
    .replace(/[^a-z0-9\s]/g, ' ')
    .split(/\s+/)
    .filter((t) => t.length > 2);

  const rows = db
    .prepare(
      `SELECT kc.id as chunk_id, kc.document_id, kc.content, kc.embedding, kc.metadata,
              kd.title, kd.source, kd.document_type
       FROM knowledge_chunks kc
       JOIN knowledge_documents kd ON kd.id = kc.document_id`
    )
    .all() as Array<{
    chunk_id: number;
    document_id: number;
    content: string;
    embedding: string;
    metadata: string;
    title: string;
    source: string;
    document_type: string;
  }>;

  const scored: RetrievedChunk[] = [];
  for (const r of rows) {
    let meta: { crop?: string } = {};
    let emb: number[] = [];
    try {
      meta = JSON.parse(r.metadata);
      emb = JSON.parse(r.embedding);
    } catch {
      continue;
    }

    const cropName = meta.crop || 'General';
    if (
      options?.cropFilter &&
      cropName !== 'General' &&
      !cropName.toLowerCase().includes(options.cropFilter.toLowerCase())
    ) {
      // Soft penalty rather than hard exclusion if crop differs
    }

    const sim = cosineSimilarity(queryVec, emb);
    const lowerContent = `${r.title} ${r.content}`.toLowerCase();
    const lexicalHits = queryTerms.reduce((acc, term) => acc + (lowerContent.includes(term) ? 1 : 0), 0);
    const cropBonus =
      options?.cropFilter && cropName.toLowerCase().includes(options.cropFilter.toLowerCase()) ? 0.12 : 0;

    const finalScore = Number((sim * 0.65 + Math.min(lexicalHits, 5) * 0.08 + cropBonus).toFixed(4));
    scored.push({
      chunkId: r.chunk_id,
      documentId: r.document_id,
      title: r.title,
      source: r.source,
      documentType: r.document_type,
      crop: cropName,
      content: r.content,
      score: finalScore,
    });
  }

  return scored.sort((a, b) => b.score - a.score).slice(0, topK);
}
