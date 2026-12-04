import test from 'node:test';
import assert from 'node:assert/strict';
import { initDatabase } from './db.ts';
import { cleanText, chunkText, computeEmbedding, cosineSimilarity, retrieveRelevantChunks } from './rag.ts';
import { selectAgentsForQuestion } from './agents.ts';
import { calculateRevenueEstimate } from './integrations.ts';
import { hashPassword, verifyPassword, signAccessToken, verifyToken } from './security.ts';

initDatabase();

test('RAG text cleaning and chunking preserves agricultural content cleanly', () => {
  const dirty = 'Rice   leaf   yellowing.\r\n\r\n\r\nUse Leaf Colour Chart before urea top-dressing.   Keep 2-5 cm water.';
  const cleaned = cleanText(dirty);
  assert.equal(cleaned.includes('\r'), false);
  const chunks = chunkText(cleaned.repeat(6), 180, 30);
  assert.ok(chunks.length >= 2);
});

test('Semantic embeddings yield higher similarity for related agricultural terms', () => {
  const paddyVec = computeEmbedding('rice paddy leaf yellowing nitrogen deficiency');
  const relatedVec = computeEmbedding('paddy leaves yellow chlorosis urea');
  const unrelatedVec = computeEmbedding('cotton market price quintal auction');

  const simRelated = cosineSimilarity(paddyVec, relatedVec);
  const simUnrelated = cosineSimilarity(paddyVec, unrelatedVec);
  assert.ok(simRelated > simUnrelated, `Expected ${simRelated} > ${simUnrelated}`);
});

test('RAG retrieval returns ICAR seeded documents with source attribution', () => {
  const results = retrieveRelevantChunks('Why are rice paddy leaves turning yellow?', { cropFilter: 'Paddy', topK: 3 });
  assert.ok(results.length > 0);
  assert.ok(results[0].source.includes('ICAR') || results[0].title.includes('Rice'));
});

test('Multi-agent router selects appropriate specialist agents by query intent', () => {
  const irrAgents = selectAgentsForQuestion('When should I irrigate if heavy rainfall is expected?');
  assert.ok(irrAgents.includes('Crop Advisory Agent'));
  assert.ok(irrAgents.includes('Weather & Irrigation Agent'));

  const mktAgents = selectAgentsForQuestion('What is the wheat mandi price and expected harvest revenue?');
  assert.ok(mktAgents.includes('Market Insights Agent'));

  const pestAgents = selectAgentsForQuestion('Why are there brown spots on my leaves?');
  assert.ok(pestAgents.includes('Pest & Disease Agent'));
});

test('Mandi revenue calculator computes yield, gross, net profit, and ROI accurately', () => {
  const res = calculateRevenueEstimate({
    landAreaAcres: 4,
    expectedYieldQuintalsPerAcre: 20,
    pricePerQuintalInr: 2500,
    inputCostPerAcreInr: 18000,
  });
  assert.equal(res.totalYieldQuintals, 80);
  assert.equal(res.grossRevenueInr, 200000);
  assert.equal(res.totalInputCostInr, 72000);
  assert.equal(res.netProfitInr, 128000);
  assert.equal(res.roiPct, 177.8);
});

test('Security password hashing and JWT sign/verify roundtrip', () => {
  const hash = hashPassword('KisanSecure@2026');
  assert.equal(verifyPassword('KisanSecure@2026', hash), true);
  assert.equal(verifyPassword('WrongPass', hash), false);

  const token = signAccessToken({ id: 42, email: 'farmer@test.in', role: 'farmer' });
  const decoded = verifyToken(token);
  assert.equal(decoded.sub, 42);
  assert.equal(decoded.role, 'farmer');
  assert.equal(decoded.type, 'access');
});
