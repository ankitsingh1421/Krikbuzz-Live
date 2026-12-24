import { config } from '../config.js';
import { createBudget } from './llmBudget.js';

/**
 * Tiny provider-agnostic LLM client (Gemini, Groq, OpenRouter). Nothing here is required:
 * if no key is configured, llmAvailable() is false and every caller uses its non-AI fallback.
 * A circuit breaker stops us hammering a provider that is rate-limiting or down.
 */
const c = config.llm;

function pickProvider() {
  if (c.provider === 'gemini' && c.geminiKey) return 'gemini';
  if (c.provider === 'groq' && c.groqKey) return 'groq';
  if (c.provider === 'openrouter' && c.openrouterKey) return 'openrouter';
  if (c.geminiKey) return 'gemini';
  if (c.groqKey) return 'groq';
  if (c.openrouterKey) return 'openrouter';
  return null;
}
const provider = pickProvider();

const budget = createBudget({ rpm: c.rpm });
let failures = 0;
let openUntil = 0;

export const llmProvider = () => provider;
export const llmAvailable = () => !!provider && Date.now() >= openUntil && !budget.isPaused();

async function post(url, headers, body, timeoutMs) {
  const ctrl = new AbortController();
  const t = setTimeout(() => ctrl.abort(), timeoutMs);
  try {
    const res = await fetch(url, { method: 'POST', headers: { 'Content-Type': 'application/json', ...headers }, body: JSON.stringify(body), signal: ctrl.signal });
    if (!res.ok) {
      const err = new Error(`LLM HTTP ${res.status}`);
      err.status = res.status;
      err.retryAfter = Number(res.headers.get('retry-after')) || 0;
      throw err;
    }
    return await res.json();
  } finally {
    clearTimeout(t);
  }
}

export async function complete({ system, user, maxTokens = 120, temperature = 0.2, timeoutMs = c.timeoutMs, minLeft = 1 }) {
  if (!llmAvailable()) throw new Error('llm_unavailable');
  // Stay inside the provider quota: if the budget is spent, callers fall back (templates, rules) without a request.
  if (!budget.tryAcquire(minLeft)) throw new Error('llm_budget');
  try {
    let text = '';
    if (provider === 'gemini') {
      const j = await post(
        `https://generativelanguage.googleapis.com/v1beta/models/${c.geminiModel}:generateContent`,
        { 'x-goog-api-key': c.geminiKey },
        {
          systemInstruction: { parts: [{ text: system }] },
          contents: [{ role: 'user', parts: [{ text: user }] }],
          generationConfig: { maxOutputTokens: maxTokens, temperature },
        },
        timeoutMs,
      );
      text = j?.candidates?.[0]?.content?.parts?.map((p) => p.text).join('') || '';
    } else {
      const isGroq = provider === 'groq';
      const j = await post(
        isGroq ? 'https://api.groq.com/openai/v1/chat/completions' : 'https://openrouter.ai/api/v1/chat/completions',
        { Authorization: `Bearer ${isGroq ? c.groqKey : c.openrouterKey}` },
        {
          model: isGroq ? c.groqModel : c.openrouterModel,
          max_tokens: maxTokens,
          temperature,
          messages: [{ role: 'system', content: system }, { role: 'user', content: user }],
        },
        timeoutMs,
      );
      text = j?.choices?.[0]?.message?.content || '';
    }
    failures = 0;
    return text.trim();
  } catch (e) {
    if (e.status === 429) {
      // Quota hit anyway: pause every LLM call for the time the provider asks (default 60s). Not a generic failure.
      budget.pause((e.retryAfter || 60) * 1000);
      console.warn(`[llm] rate limited (429), paused ${e.retryAfter || 60}s; using fallbacks`);
      throw e;
    }
    failures += 1;
    if (failures >= 3) { openUntil = Date.now() + 30_000; failures = 0; console.warn('[llm] circuit open for 30s:', e.message); }
    throw e;
  }
}
