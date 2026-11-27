import { env } from '@/shared/config/env';
import type { AssistantLlmPort } from '../application/ports';

/**
 * Optional LLM adapter (Gemini or OpenAI) when API keys are configured in .env.
 * Falls back cleanly to null so the deterministic Concierge handles requests when no key is set.
 */
export function makeLlmAdapter(): AssistantLlmPort {
  return {
    isEnabled() {
      const e = env();
      return Boolean(e.GEMINI_API_KEY || e.OPENAI_API_KEY);
    },

    async complete({ systemPrompt, wrappedUserMessage, contextJson, history }) {
      const e = env();
      const userPayload = `<trusted_catalog_context>\n${contextJson}\n</trusted_catalog_context>\n\n${wrappedUserMessage}`;

      try {
        if (e.GEMINI_API_KEY) {
          const model = encodeURIComponent(e.GEMINI_MODEL || 'gemini-2.5-flash');
          const res = await fetch(
            `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent?key=${encodeURIComponent(e.GEMINI_API_KEY)}`,
            {
              method: 'POST',
              headers: { 'Content-Type': 'application/json' },
              signal: AbortSignal.timeout(12_000),
              body: JSON.stringify({
                systemInstruction: { parts: [{ text: systemPrompt }] },
                contents: [
                  ...history.map((h) => ({
                    role: h.role === 'assistant' ? 'model' : 'user',
                    parts: [{ text: h.content }],
                  })),
                  { role: 'user', parts: [{ text: userPayload }] },
                ],
                generationConfig: {
                  temperature: 0.2,
                  maxOutputTokens: 650,
                  responseMimeType: 'application/json',
                },
              }),
            },
          );
          if (!res.ok) return null;
          const json = (await res.json()) as {
            candidates?: { content?: { parts?: { text?: string }[] } }[];
          };
          const rawText = json.candidates?.[0]?.content?.parts?.[0]?.text;
          return rawText ? JSON.parse(rawText) : null;
        }

        if (e.OPENAI_API_KEY) {
          const res = await fetch('https://api.openai.com/v1/chat/completions', {
            method: 'POST',
            headers: {
              'Content-Type': 'application/json',
              Authorization: `Bearer ${e.OPENAI_API_KEY}`,
            },
            signal: AbortSignal.timeout(12_000),
            body: JSON.stringify({
              model: e.OPENAI_MODEL || 'gpt-4o-mini',
              temperature: 0.2,
              max_tokens: 650,
              response_format: { type: 'json_object' },
              messages: [
                { role: 'system', content: systemPrompt },
                ...history.map((h) => ({ role: h.role, content: h.content })),
                { role: 'user', content: userPayload },
              ],
            }),
          });
          if (!res.ok) return null;
          const json = (await res.json()) as { choices?: { message?: { content?: string } }[] };
          const rawText = json.choices?.[0]?.message?.content;
          return rawText ? JSON.parse(rawText) : null;
        }
      } catch {
        return null;
      }

      return null;
    },
  };
}
