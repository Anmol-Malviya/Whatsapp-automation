import crypto from 'crypto';
import { QdrantClient } from '@qdrant/js-client-rest';
import { env } from '../../config/env';
import { logger } from '../../config/logger';
import { generateEmbedding } from './embedding.service';
import {
  IKnowledgeDocument,
  KnowledgeChunkModel,
  KnowledgeDocumentModel,
  RetrievalLogModel,
} from './rag.model';

let qdrantClient: QdrantClient | null = null;

function getQdrantClient(): QdrantClient {
  if (!qdrantClient) {
    qdrantClient = new QdrantClient({
      url: env.QDRANT_URL,
      apiKey: env.QDRANT_API_KEY || undefined,
    });
  }
  return qdrantClient;
}

export async function ensureQdrantCollection(): Promise<boolean> {
  try {
    const client = getQdrantClient();
    const collections = await client.getCollections();
    const exists = collections.collections.some((c) => c.name === env.QDRANT_COLLECTION);
    if (!exists) {
      await client.createCollection(env.QDRANT_COLLECTION, {
        vectors: { size: env.EMBEDDING_DIMENSIONS, distance: 'Cosine' },
      });
    }
    return true;
  } catch (err: any) {
    logger.warn({ err: err.message }, 'Qdrant unavailable; will use keyword search fallback');
    return false;
  }
}

export function chunkText(text: string, maxChars = 800, overlap = 120): string[] {
  const cleaned = text.replace(/\r\n/g, '\n').trim();
  if (!cleaned) return [];
  const chunks: string[] = [];
  let start = 0;
  while (start < cleaned.length) {
    const end = Math.min(start + maxChars, cleaned.length);
    chunks.push(cleaned.slice(start, end).trim());
    if (end === cleaned.length) break;
    start = Math.max(0, end - overlap);
  }
  return chunks.filter(Boolean);
}

export async function indexKnowledgeDocument(doc: IKnowledgeDocument): Promise<void> {
  try {
    doc.status = 'PROCESSING';
    await doc.save();

    // Clean old chunks for this document
    const oldChunks = await KnowledgeChunkModel.find({ documentId: doc._id });
    if (oldChunks.length > 0) {
      const qdrantOk = await ensureQdrantCollection();
      if (qdrantOk) {
        try {
          await getQdrantClient().delete(env.QDRANT_COLLECTION, {
            points: oldChunks.map((c) => c.qdrantPointId),
          });
        } catch (err: any) {
          logger.warn({ err: err.message }, 'Failed to delete old Qdrant points');
        }
      }
      await KnowledgeChunkModel.deleteMany({ documentId: doc._id });
    }

    const chunks = chunkText(doc.content);
    const qdrantOk = await ensureQdrantCollection();
    const points: Array<{ id: string; vector: number[]; payload: Record<string, unknown> }> = [];

    for (let i = 0; i < chunks.length; i++) {
      const pointId = crypto.randomUUID();
      const vector = await generateEmbedding(chunks[i]);

      await KnowledgeChunkModel.create({
        tenantId: doc.tenantId,
        documentId: doc._id,
        documentVersion: doc.version,
        category: doc.category,
        sourceName: doc.sourceName,
        chunkIndex: i,
        content: chunks[i],
        qdrantPointId: pointId,
        embeddingModel: env.EMBEDDING_MODEL,
      });

      points.push({
        id: pointId,
        vector,
        payload: {
          document_id: doc._id.toString(),
          document_version: doc.version,
          category: doc.category,
          source_name: doc.sourceName,
          chunk_index: i,
          tenant_id: doc.tenantId,
          content: chunks[i],
        },
      });
    }

    if (qdrantOk && points.length > 0) {
      await getQdrantClient().upsert(env.QDRANT_COLLECTION, {
        wait: true,
        points,
      });
    }

    doc.status = 'INDEXED';
    doc.chunkCount = chunks.length;
    doc.error = undefined;
    await doc.save();
  } catch (err: any) {
    logger.error({ err: err.message, docId: doc._id }, 'Document indexing failed');
    doc.status = 'FAILED';
    doc.error = err.message;
    await doc.save();
  }
}

export async function deleteKnowledgeDocument(docId: string): Promise<void> {
  const chunks = await KnowledgeChunkModel.find({ documentId: docId });
  if (chunks.length > 0) {
    const qdrantOk = await ensureQdrantCollection();
    if (qdrantOk) {
      try {
        await getQdrantClient().delete(env.QDRANT_COLLECTION, {
          points: chunks.map((c) => c.qdrantPointId),
        });
      } catch (err: any) {
        logger.warn({ err: err.message }, 'Failed to delete Qdrant points');
      }
    }
    await KnowledgeChunkModel.deleteMany({ documentId: docId });
  }
  await KnowledgeDocumentModel.findByIdAndDelete(docId);
}

export interface RetrievedChunk {
  content: string;
  sourceName: string;
  category: string;
  score: number;
}

export async function hybridRetrieve(
  query: string,
  options?: { topK?: number; threshold?: number; conversationId?: string }
): Promise<{ chunks: RetrievedChunk[]; contextText: string; latencyMs: number }> {
  const start = Date.now();
  const topK = options?.topK ?? 5;
  const threshold = options?.threshold ?? 0.35;
  const normalizedQuery = query.trim();

  const candidateMap = new Map<string, RetrievedChunk>();

  // 1. Semantic search via Qdrant
  try {
    const qdrantOk = await ensureQdrantCollection();
    if (qdrantOk) {
      const queryVec = await generateEmbedding(normalizedQuery);
      const results = await getQdrantClient().query(env.QDRANT_COLLECTION, {
        query: queryVec,
        limit: topK,
        with_payload: true,
      });

      for (const hit of results.points) {
        const content = String(hit.payload?.content || '');
        if (!content) continue;
        candidateMap.set(content, {
          content,
          sourceName: String(hit.payload?.source_name || 'knowledge'),
          category: String(hit.payload?.category || 'General'),
          score: hit.score,
        });
      }
    }
  } catch (err: any) {
    logger.warn({ err: err.message }, 'Qdrant search failed; falling back to keyword search');
  }

  // 2. Keyword search via MongoDB text index
  try {
    const keywordHits = await KnowledgeChunkModel.find(
      { $text: { $search: normalizedQuery } },
      { score: { $meta: 'textScore' } }
    )
      .sort({ score: { $meta: 'textScore' } })
      .limit(topK);

    for (const hit of keywordHits) {
      const existing = candidateMap.get(hit.content);
      const kwScore = Math.min(0.95, 0.4 + ((hit as any)._doc?.score || 1) * 0.2);
      if (existing) {
        existing.score = Math.min(1, existing.score * 0.7 + kwScore * 0.3 + 0.1);
      } else {
        candidateMap.set(hit.content, {
          content: hit.content,
          sourceName: hit.sourceName,
          category: hit.category,
          score: kwScore,
        });
      }
    }
  } catch (err: any) {
    logger.warn({ err: err.message }, 'Keyword search failed');
  }

  const ranked = Array.from(candidateMap.values())
    .filter((c) => c.score >= threshold)
    .sort((a, b) => b.score - a.score)
    .slice(0, topK);

  const latencyMs = Date.now() - start;

  await RetrievalLogModel.create({
    conversationId: options?.conversationId,
    originalQuery: query,
    rewrittenQuery: normalizedQuery,
    retrievedCount: ranked.length,
    topScore: ranked[0]?.score ?? 0,
    latencyMs,
    sources: Array.from(new Set(ranked.map((r) => r.sourceName))),
  });

  const contextText = ranked
    .map((r, idx) => `[Source ${idx + 1}: ${r.sourceName} | ${r.category}]\n${r.content}`)
    .join('\n\n');

  return { chunks: ranked, contextText, latencyMs };
}
