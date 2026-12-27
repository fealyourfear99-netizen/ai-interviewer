/**
 * Gemini Provider Adapter with timeout, retry, backoff, and graceful fallback
 */

import { generateAdaptiveQuestion } from '../interview/questionBank.js';

const DEFAULT_GEMINI_MODEL = process.env.GEMINI_MODEL || 'gemini-3-flash-preview';
const FREE_MODEL_FALLBACK_CHAIN = Array.from(
  new Set(
    [
      DEFAULT_GEMINI_MODEL,
      'gemini-3-flash-preview',
      'gemini-3.5-flash-lite',
      'gemini-2.5-flash',
      'gemini-3.1-flash-lite',
      'gemini-4-hydrogen',
    ].filter(Boolean),
  ),
);

function geminiEndpointFor(model) {
  return `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent`;
}

export class GeminiProvider {
  constructor(apiKey = null, model = null) {
    this.apiKey = apiKey || process.env.GEMINI_API_KEY || '';
    this.primaryModel = model || process.env.GEMINI_MODEL || DEFAULT_GEMINI_MODEL;
  }

  _candidateModels() {
    return Array.from(new Set([this.primaryModel, ...FREE_MODEL_FALLBACK_CHAIN].filter(Boolean)));
  }

  /**
   * Validate key with a minimal ping test across supported free-tier models
   */
  async validateKey(testKey = null) {
    const key = testKey || this.apiKey;
    if (!key) return { valid: false, error: 'No API key provided' };

    let lastError = 'Key validation failed';
    for (const model of this._candidateModels()) {
      try {
        const response = await fetch(geminiEndpointFor(model), {
          method: 'POST',
          headers: { 'x-goog-api-key': key, 'Content-Type': 'application/json' },
          body: JSON.stringify({
            contents: [{ parts: [{ text: 'Hello, respond with {"status": "ok"}' }] }],
          }),
          signal: AbortSignal.timeout(10000),
        });

        if (response.ok) {
          return { valid: true, model };
        }
        const errorData = await response.json().catch(() => ({}));
        lastError = errorData.error?.message || `HTTP ${response.status}`;
        if (response.status === 401 || response.status === 403) {
          return { valid: false, error: lastError };
        }
      } catch (err) {
        lastError = err.message;
      }
    }
    return { valid: false, error: lastError };
  }

  /**
   * Unified generation with multi-model free-tier cascade, timeout, and retries
   */
  async generate({
    systemPrompt,
    messages,
    temperature = 0.4,
    timeoutMs = 20000,
    maxRetries = 3,
    context = {},
  }) {
    if (!this.apiKey) {
      return this._simulateResponse(systemPrompt, messages, context);
    }

    const models = this._candidateModels();
    let attempt = 0;
    let delay = 350;

    while (attempt <= maxRetries) {
      const model = models[attempt % models.length];
      try {
        const contents = [];
        for (const msg of messages) {
          contents.push({
            role: msg.role === 'ai' ? 'model' : 'user',
            parts: [{ text: msg.text }],
          });
        }

        const requestBody = {
          contents,
          generationConfig: {
            temperature,
            ...(context.support ? { maxOutputTokens: 1024 } : {}),
            responseMimeType: 'application/json',
          },
        };

        if (systemPrompt) {
          requestBody.systemInstruction = {
            parts: [{ text: systemPrompt }],
          };
        }

        const response = await fetch(geminiEndpointFor(model), {
          method: 'POST',
          headers: { 'x-goog-api-key': this.apiKey, 'Content-Type': 'application/json' },
          body: JSON.stringify(requestBody),
          signal: AbortSignal.timeout(timeoutMs),
        });

        if (!response.ok) {
          const errBody = await response.text();
          throw new Error(`Gemini API Error ${response.status} (${model}): ${errBody}`);
        }

        const data = await response.json();
        const text = data.candidates?.[0]?.content?.parts?.[0]?.text;
        const usage = data.usageMetadata || { promptTokenCount: 150, candidatesTokenCount: 60 };

        return {
          text: text ? text.trim() : '{}',
          inputTokens: usage.promptTokenCount || 0,
          outputTokens: usage.candidatesTokenCount || 0,
          model,
        };
      } catch (err) {
        attempt++;
        if (context.support && attempt > maxRetries)
          throw new Error('Support provider unavailable');
        if (!context.support)
          console.warn(`[GeminiProvider] Attempt ${attempt} (${model}) failed: ${err.message}`);
        if (attempt > maxRetries) {
          console.warn(
            '[GeminiProvider] Retries exhausted. Falling back to intelligent simulator.',
          );
          return this._simulateResponse(systemPrompt, messages, context);
        }
        await new Promise((res) => setTimeout(res, delay));
        delay *= 2;
      }
    }
  }

  /**
   * High quality fallback generator when API key is missing or quota is depleted
   */
  _simulateResponse(systemPrompt = '', messages = [], context = {}) {
    const isReportPrompt =
      context.report ||
      (systemPrompt &&
        (systemPrompt.includes('Technical Hiring Evaluator') ||
          systemPrompt.includes('fair and rigorous technical hiring evaluator') ||
          systemPrompt.includes('STRICT SCORING') ||
          systemPrompt.includes('EVIDENCE-BACKED EVALUATION')));

    // Never infer a candidate's score from answer length when evidence is unavailable.
    if (isReportPrompt) throw new Error('Report evaluation requires a provider');

    // Role, Domain & Skill-Adaptive Question Generation
    const candidateAnswers = messages.filter(
      (m) => m.role === 'candidate' && !m.text.includes('just started'),
    );
    const candidateAnswersCount = candidateAnswers.length;
    const lastAnswer = candidateAnswers.pop()?.text || '';

    // Extract context details from systemPrompt if context was not explicitly passed
    const sPrompt = typeof systemPrompt === 'string' ? systemPrompt : '';
    const ctx = context || {};
    const role = ctx.role || sPrompt.match(/position of "([^"]+)"/)?.[1] || 'Software Engineer';
    const category =
      ctx.category || sPrompt.match(/in the "([^"]+)" domain/)?.[1] || 'Software & Tech';
    const skills = ctx.skills || sPrompt.match(/Required skills[^:]*:\s*([^.\n]+)/)?.[1] || '';
    const leetcode =
      ctx.leetcode || sPrompt.match(/challenge attached[^:]*:\s*([^.\n]+)/)?.[1] || '';

    const nextQ = generateAdaptiveQuestion({
      role,
      category,
      skills,
      leetcode,
      candidateTurnIndex: candidateAnswersCount,
      lastAnswer,
      resumeSummary: ctx.resumeSummary || '',
    });

    return {
      text: JSON.stringify(nextQ),
      inputTokens: 350,
      outputTokens: 60,
      model: 'adaptive-engine',
    };
  }

  /**
   * Universal Speech-to-Text: Transcribes candidate audio buffer (WebM / Ogg / WAV / MP4)
   * Runs natively via Gemini Multimodal Audio API across all browsers (Chrome, Safari, Firefox, Edge, iOS, Android)
   */
  async transcribeAudio(audioBuffer, mimeType = 'audio/webm') {
    if (!audioBuffer || audioBuffer.length === 0) {
      return '';
    }

    if (!this.apiKey) {
      throw Object.assign(new Error('Speech provider not configured'), { code: 'ENOKEY' });
    }

    const base64Audio = audioBuffer.toString('base64');
    let cleanMime = (mimeType || 'audio/webm').split(';')[0].trim().toLowerCase();
    if (cleanMime === 'audio/x-m4a' || cleanMime === 'audio/m4a') cleanMime = 'audio/mp4';
    if (
      !['audio/webm', 'audio/wav', 'audio/ogg', 'audio/mp4', 'audio/mpeg', 'audio/flac'].includes(
        cleanMime,
      )
    ) {
      cleanMime = 'audio/webm';
    }

    const response = await fetch(geminiEndpointFor(this.primaryModel), {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'x-goog-api-key': this.apiKey },
      body: JSON.stringify({
        contents: [
          {
            parts: [
              {
                inlineData: {
                  mimeType: cleanMime,
                  data: base64Audio,
                },
              },
              {
                text: 'You are a high-precision speech-to-text transcriber for technical interviews. Transcribe the spoken audio verbatim in English or Hinglish. Output ONLY the raw transcribed text with zero formatting, quotes, or conversation commentary. If there is no intelligible speech, return [inaudible]. Never substitute a skip or guess an answer.',
              },
            ],
          },
        ],
        generationConfig: {
          temperature: 0.1,
        },
      }),
      signal: AbortSignal.timeout(25000),
    });

    if (!response.ok) {
      throw Object.assign(new Error('Transcription provider rejected audio'), {
        code: 'EHTTP' + response.status,
      });
    }
    const data = await response.json();
    return data.candidates?.[0]?.content?.parts?.[0]?.text?.trim() || '';
  }
}
