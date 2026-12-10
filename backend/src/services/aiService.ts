import { GoogleGenAI } from '@google/genai';
import { env } from '../config/env.js';
import { ServiceUnavailableError } from '../utils/errors.js';

export interface GeneratedRagJson {
  answer: string;
  insufficientEvidence: boolean;
  citedChunkIds: string[];
}

export interface AiProvider {
  embedDocuments(texts: string[], title?: string): Promise<number[][]>;
  embedQuery(text: string): Promise<number[]>;
  generateGroundedAnswer(params: {
    systemInstruction: string;
    userPrompt: string;
  }): Promise<GeneratedRagJson>;
  isConfigured(): boolean;
}

const EMBEDDING_BATCH_SIZE = 32;

async function withRetry<T>(fn: () => Promise<T>, maxRetries = 2): Promise<T> {
  let lastError: unknown;
  for (let attempt = 0; attempt <= maxRetries; attempt++) {
    try {
      return await fn();
    } catch (err) {
      lastError = err;
      const msg = err instanceof Error ? err.message.toLowerCase() : '';
      const isTransient =
        msg.includes('429') ||
        msg.includes('rate') ||
        msg.includes('timeout') ||
        msg.includes('503') ||
        msg.includes('unavailable') ||
        msg.includes('econnreset');
      if (!isTransient || attempt === maxRetries) {
        throw err;
      }
      await new Promise((r) => setTimeout(r, 600 * (attempt + 1)));
    }
  }
  throw lastError;
}

class GeminiAiService implements AiProvider {
  private client: GoogleGenAI | null = null;

  private getClient(): GoogleGenAI {
    if (!env.GEMINI_API_KEY) {
      throw new ServiceUnavailableError(
        'GEMINI_API_KEY is not configured. Add GEMINI_API_KEY to backend/.env to enable embeddings and AI Q&A.',
        'AI_NOT_CONFIGURED'
      );
    }
    if (!this.client) {
      this.client = new GoogleGenAI({ apiKey: env.GEMINI_API_KEY });
    }
    return this.client;
  }

  isConfigured(): boolean {
    return Boolean(env.GEMINI_API_KEY && env.GEMINI_API_KEY.trim().length > 0);
  }

  async embedDocuments(texts: string[], title?: string): Promise<number[][]> {
    if (texts.length === 0) return [];
    const client = this.getClient();
    const allVectors: number[][] = [];

    for (let i = 0; i < texts.length; i += EMBEDDING_BATCH_SIZE) {
      const batch = texts.slice(i, i + EMBEDDING_BATCH_SIZE);
      try {
        const response = await withRetry(() =>
          client.models.embedContent({
            model: env.GEMINI_EMBEDDING_MODEL,
            contents: batch,
            config: {
              taskType: 'RETRIEVAL_DOCUMENT',
              outputDimensionality: env.EMBEDDING_DIMENSIONS,
              ...(title ? { title: title.slice(0, 100) } : {}),
            },
          })
        );

        const embeddings = response.embeddings || [];
        if (embeddings.length !== batch.length) {
          throw new Error(
            `Expected ${batch.length} embeddings from Gemini, received ${embeddings.length}`
          );
        }

        for (const emb of embeddings) {
          if (!emb.values || emb.values.length === 0) {
            throw new Error('Received empty embedding vector from Gemini');
          }
          allVectors.push(emb.values);
        }
      } catch (err) {
        if (err instanceof ServiceUnavailableError) throw err;
        const msg = err instanceof Error ? err.message : 'Unknown embedding error';
        throw new ServiceUnavailableError(
          `Failed to generate document embeddings via Gemini: ${msg}`,
          'EMBEDDING_API_ERROR'
        );
      }
    }

    return allVectors;
  }

  async embedQuery(text: string): Promise<number[]> {
    const client = this.getClient();
    try {
      const response = await withRetry(() =>
        client.models.embedContent({
          model: env.GEMINI_EMBEDDING_MODEL,
          contents: [text],
          config: {
            taskType: 'RETRIEVAL_QUERY',
            outputDimensionality: env.EMBEDDING_DIMENSIONS,
          },
        })
      );

      const vector = response.embeddings?.[0]?.values;
      if (!vector || vector.length === 0) {
        throw new Error('Received empty query embedding vector from Gemini');
      }
      return vector;
    } catch (err) {
      if (err instanceof ServiceUnavailableError) throw err;
      const msg = err instanceof Error ? err.message : 'Unknown embedding error';
      throw new ServiceUnavailableError(
        `Failed to generate query embedding via Gemini: ${msg}`,
        'EMBEDDING_API_ERROR'
      );
    }
  }

  async generateGroundedAnswer(params: {
    systemInstruction: string;
    userPrompt: string;
  }): Promise<GeneratedRagJson> {
    const client = this.getClient();
    try {
      const response = await withRetry(() =>
        client.models.generateContent({
          model: env.GEMINI_CHAT_MODEL,
          contents: params.userPrompt,
          config: {
            systemInstruction: params.systemInstruction,
            temperature: 0.1,
            responseMimeType: 'application/json',
          },
        })
      );

      const rawText = response.text?.trim();
      if (!rawText) {
        throw new Error('Empty response returned from Gemini');
      }

      const cleaned = rawText
        .replace(/^```json\s*/i, '')
        .replace(/^```\s*/i, '')
        .replace(/\s*```$/i, '')
        .trim();

      const parsed = JSON.parse(cleaned) as Partial<GeneratedRagJson>;
      return {
        answer:
          typeof parsed.answer === 'string' && parsed.answer.trim().length > 0
            ? parsed.answer.trim()
            : 'I could not find enough reliable information in your uploaded documents to answer that question.',
        insufficientEvidence: Boolean(parsed.insufficientEvidence),
        citedChunkIds: Array.isArray(parsed.citedChunkIds)
          ? parsed.citedChunkIds.filter((id): id is string => typeof id === 'string')
          : [],
      };
    } catch (err) {
      if (err instanceof ServiceUnavailableError) throw err;
      const msg = err instanceof Error ? err.message : 'Unknown LLM generation error';
      throw new ServiceUnavailableError(
        `Failed to generate answer via Gemini: ${msg}`,
        'LLM_API_ERROR'
      );
    }
  }
}

let activeAiProvider: AiProvider = new GeminiAiService();

export function getAiProvider(): AiProvider {
  return activeAiProvider;
}

export function setAiProviderForTesting(provider: AiProvider): void {
  activeAiProvider = provider;
}

export function resetAiProvider(): void {
  activeAiProvider = new GeminiAiService();
}
