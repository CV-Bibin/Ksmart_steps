import {
  AiFixResponse,
  AuditReport,
  ProjectIntake,
  RevenueDocOcrResult,
  StepValidationResult,
} from '../types/ksmart';

const LOCAL_GROQ_KEY_STORAGE = 'ksmart_studio_groq_key_override';
const ENV_GROQ_KEY = import.meta.env.VITE_GROQ_API_KEY || '';
const GROQ_MODEL = import.meta.env.VITE_GROQ_MODEL || 'qwen/qwen3.8-27b';
const GROQ_FALLBACK_MODEL =
  import.meta.env.VITE_GROQ_FALLBACK_MODEL || 'openai/gpt-oss-120b';
const GROQ_REASONING_EFFORT = import.meta.env.VITE_GROQ_REASONING_EFFORT || 'medium';
const GROQ_PROXY_URL = (import.meta.env.VITE_GROQ_PROXY_URL || '').trim();

export function sanitizeApiKey(raw: string): string {
  return raw
    .trim()
    .replace(/^["']|["']$/g, '')
    .replace(/^Bearer\s+/i, '')
    .trim();
}

export function getActiveGroqApiKey(): string {
  const override = localStorage.getItem(LOCAL_GROQ_KEY_STORAGE);
  if (override && sanitizeApiKey(override)) {
    return sanitizeApiKey(override);
  }
  return sanitizeApiKey(ENV_GROQ_KEY);
}

export function setGroqApiKeyOverride(key: string): void {
  const clean = sanitizeApiKey(key);
  if (!clean) {
    localStorage.removeItem(LOCAL_GROQ_KEY_STORAGE);
  } else {
    localStorage.setItem(LOCAL_GROQ_KEY_STORAGE, clean);
  }
}

export function isGroqConfigured(): boolean {
  if (GROQ_PROXY_URL) return true;
  const key = getActiveGroqApiKey();
  return Boolean(
    key &&
      key.startsWith('gsk_') &&
      key.length > 20 &&
      !key.includes('your_groq_api_key')
  );
}

export async function testGroqConnection(customKey?: string): Promise<{
  ok: boolean;
  status: number;
  message: string;
}> {
  const key = sanitizeApiKey(customKey ?? getActiveGroqApiKey());
  if (!GROQ_PROXY_URL && !key) {
    return { ok: false, status: 0, message: 'No Groq API key entered yet.' };
  }
  if (!GROQ_PROXY_URL && !key.startsWith('gsk_')) {
    return {
      ok: false,
      status: 401,
      message: 'Invalid key format — Groq API keys always start with "gsk_".',
    };
  }

  try {
    const res = await fetch('https://api.groq.com/openai/v1/models', {
      method: 'GET',
      headers: { Authorization: `Bearer ${key}` },
    });
    if (res.ok) {
      return { ok: true, status: 200, message: 'Connected! Your Groq API key is valid and active.' };
    }
    if (res.status === 401) {
      return {
        ok: false,
        status: 401,
        message: 'HTTP 401 Unauthorized — Key is invalid or revoked. Generate a fresh key at console.groq.com/keys.',
      };
    }
    return { ok: false, status: res.status, message: `Groq returned HTTP ${res.status}.` };
  } catch (err: any) {
    return { ok: false, status: 0, message: err?.message || 'Network error reaching Groq.' };
  }
}

async function callGroqChat(
  messages: any[],
  options: {
    jsonSchema?: { name: string; schema: any };
    reasoningEffort?: string;
    temperature?: number;
  } = {}
): Promise<{ content: string; modelUsed: string }> {
  const endpoint =
    GROQ_PROXY_URL || 'https://api.groq.com/openai/v1/chat/completions';
  const apiKey = getActiveGroqApiKey();

  if (!GROQ_PROXY_URL && (!apiKey || apiKey.includes('your_groq_api_key'))) {
    throw new Error(
      'Groq API key not configured. Click "API Key" in the top bar and paste a valid gsk_... key.'
    );
  }

  const modelsToTry = [GROQ_MODEL, GROQ_FALLBACK_MODEL].filter(Boolean);
  let lastError = '';

  for (const model of modelsToTry) {
    try {
      const body: any = {
        model,
        messages,
        temperature: options.temperature ?? 0.15,
      };

      if (model.includes('qwen3.8')) {
        body.reasoning_effort = options.reasoningEffort ?? GROQ_REASONING_EFFORT;
        body.reasoning_format = 'hidden';
      }

      if (options.jsonSchema) {
        body.response_format = {
          type: 'json_schema',
          json_schema: {
            name: options.jsonSchema.name,
            strict: true,
            schema: options.jsonSchema.schema,
          },
        };
      }

      const headers: Record<string, string> = {
        'Content-Type': 'application/json',
      };
      if (!GROQ_PROXY_URL) {
        headers.Authorization = `Bearer ${apiKey}`;
      }

      const res = await fetch(endpoint, {
        method: 'POST',
        headers,
        body: JSON.stringify(body),
      });

      if (res.status === 401) {
        throw new Error(
          'Groq 401 Unauthorized: Your API key is missing, revoked, or mistyped. Click "API Key" in the top bar to paste & test a valid gsk_... key.'
        );
      }

      if (!res.ok) {
        const errText = await res.text();
        lastError = `${model} (${res.status}): ${errText.slice(0, 200)}`;
        continue;
      }

      const data = await res.json();
      const content = data?.choices?.[0]?.message?.content;
      if (content) return { content, modelUsed: model };
    } catch (e: any) {
      if (String(e?.message || '').includes('401 Unauthorized')) throw e;
      lastError = e?.message || String(e);
    }
  }

  throw new Error(lastError || 'Groq AI request failed. Check your API key.');
}

export async function generateStepAiFixGuide(
  stepResult: StepValidationResult,
  intake: ProjectIntake
): Promise<AiFixResponse> {
  if (!isGroqConfigured()) {
    return {
      summary: `Step ${stepResult.step.code} (${stepResult.step.title}): ${stepResult.issues.length} issue(s) found. Click "API Key" in the top bar to add a Groq gsk_... key for live Qwen 3.8 Malayalam & AutoCAD help.`,
      malayalamSummary: `Step ${stepResult.step.code}-ൽ ${stepResult.issues.length} പിശകുകൾ കണ്ടെത്തി. ലൈവ് AI സഹായത്തിന് "API Key" ബട്ടണിൽ Groq gsk_ കീ നൽകുക.`,
      autocadCommands: stepResult.issues.map((i) => `${i.title} — ${i.detail}`),
      lspSnippet: `; Download .LSP Fix in Step 4 and run KSMARTFIX in AutoCAD`,
      manualWarning:
        'Verify setbacks, polylines, and vertex intersections manually before uploading to K-SMART.',
      confidence: 0.92,
      modelUsed: 'offline-deterministic-guide',
    };
  }

  const schema = {
    type: 'object',
    additionalProperties: false,
    required: [
      'summary',
      'malayalamSummary',
      'autocadCommands',
      'lspSnippet',
      'manualWarning',
      'confidence',
    ],
    properties: {
      summary: { type: 'string' },
      malayalamSummary: { type: 'string' },
      autocadCommands: { type: 'array', items: { type: 'string' } },
      lspSnippet: { type: 'string' },
      manualWarning: { type: 'string' },
      confidence: { type: 'number' },
    },
  };

  const { content, modelUsed } = await callGroqChat(
    [
      {
        role: 'system',
        content:
          'You are a senior Kerala Civil Engineer & K-SMART EDCR Ver 3.1 specialist. ' +
          'Be ultra-precise, concise, and practical. Keep summary to 1-2 crisp sentences. ' +
          'Each autocadCommands item must start with the exact command in backticks like "`PL` -> ..." and state exactly what to click. ' +
          'Write malayalamSummary in natural, clear Kerala engineering Malayalam (2-3 sentences max).',
      },
      {
        role: 'user',
        content: JSON.stringify({
          step: stepResult.step,
          issues: stepResult.issues,
          category: intake.category,
          localBodyType: intake.localBodyType,
          storeys: intake.storeys,
        }),
      },
    ],
    { jsonSchema: { name: 'ksmart_step_fix_v42', schema }, reasoningEffort: 'medium' }
  );

  const parsed = JSON.parse(content);
  return { ...parsed, modelUsed };
}

export async function extractRevenueDocWithVision(
  imageDataUrl: string
): Promise<RevenueDocOcrResult> {
  if (!isGroqConfigured()) {
    throw new Error('Click "API Key" in the top bar and paste a valid Groq gsk_... key to run Vision OCR.');
  }

  const schema = {
    type: 'object',
    additionalProperties: false,
    required: [
      'ownerName',
      'surveyNo',
      'village',
      'desam',
      'revenueWard',
      'district',
      'rawAreaValue',
      'rawAreaUnit',
      'notes',
    ],
    properties: {
      ownerName: { type: 'string' },
      surveyNo: { type: 'string' },
      village: { type: 'string' },
      desam: { type: 'string' },
      revenueWard: { type: 'string' },
      district: { type: 'string' },
      rawAreaValue: { type: ['number', 'null'] },
      rawAreaUnit: { type: 'string', enum: ['SQM', 'CENT', 'ARE', 'SQFT', 'UNKNOWN'] },
      notes: { type: 'string' },
    },
  };

  const { content, modelUsed } = await callGroqChat(
    [
      {
        role: 'system',
        content:
          'Extract Kerala Land Tax Receipt / Possession Certificate / Title Deed fields cleanly. Return rawAreaValue and rawAreaUnit exactly as printed.',
      },
      {
        role: 'user',
        content: [
          { type: 'text', text: 'Read owner name, survey number, village, desam, revenue ward, district, and exact land area with unit.' },
          { type: 'image_url', image_url: { url: imageDataUrl } },
        ],
      },
    ],
    { jsonSchema: { name: 'kerala_revenue_ocr_v42', schema }, reasoningEffort: 'low' }
  );

  const parsed = JSON.parse(content);
  let computedAreaSqm: number | null = null;
  if (typeof parsed.rawAreaValue === 'number') {
    if (parsed.rawAreaUnit === 'SQM') computedAreaSqm = parsed.rawAreaValue;
    else if (parsed.rawAreaUnit === 'ARE') computedAreaSqm = parsed.rawAreaValue * 100;
    else if (parsed.rawAreaUnit === 'CENT') computedAreaSqm = parsed.rawAreaValue * 40.4685642;
    else if (parsed.rawAreaUnit === 'SQFT') computedAreaSqm = parsed.rawAreaValue * 0.092903;
  }

  return {
    ...parsed,
    computedAreaSqm: computedAreaSqm ? Math.round(computedAreaSqm * 100) / 100 : null,
    modelUsed,
  };
}

export async function askKsmartCopilot(
  question: string,
  report: AuditReport | null,
  intake: ProjectIntake
): Promise<{ reply: string; modelUsed: string }> {
  if (!isGroqConfigured()) {
    return {
      reply: [
        '### Direct Answer',
        'Groq AI is currently in **Offline Mode** because no active `gsk_...` API key is saved.',
        '',
        '### AutoCAD / App Steps',
        '1. Click **API Key** in the top bar.',
        '2. Paste your Groq key from `console.groq.com/keys` and click **Test & Save Key**.',
        '',
        '### Malayalam Note',
        'മുകളിലുള്ള **API Key** ബട്ടണിൽ ക്ലിക്ക് ചെയ്ത് നിങ്ങളുടെ Groq `gsk_...` കീ പേസ്റ്റ് ചെയ്ത് **Test & Save** ചെയ്യുക.',
      ].join('\n'),
      modelUsed: 'offline',
    };
  }

  const compactContext = report
    ? {
        category: report.category,
        completionPct: report.completionPct,
        blockers: report.blockerCount,
        radarHits: report.radarIssues.map((r) => r.ksmartErrorText || r.title),
      }
    : { note: 'Manual AutoCAD Guide / Pre-Drafting Mode' };

  const { content, modelUsed } = await callGroqChat(
    [
      {
        role: 'system',
        content:
          'You are a precision Kerala Civil Engineering & K-SMART EDCR Ver 3.1 specialist.\n' +
          'STRICT OUTPUT FORMAT — ALWAYS reply using ONLY these exact 4 clean Markdown sections (no intro fluff, no giant paragraphs, max 180 words total):\n\n' +
          '### Direct Answer\n' +
          '1–2 crystal-clear sentences stating the exact rule, layer, or solution.\n\n' +
          '### AutoCAD Steps\n' +
          '1. Put every AutoCAD command in backticks (e.g. `UNITS`, `MA`, `PL`, `CH`, `ADD VERTEX`).\n' +
          '2. Short, exact action per numbered step (max 5 steps).\n\n' +
          '### Malayalam Note\n' +
          '1–2 simple, clear sentences in Malayalam summarizing what to do.\n\n' +
          '### Watch Out\n' +
          '- 1–2 bullet points naming the exact K-SMART scrutiny rejection error if done wrong.',
      },
      {
        role: 'user',
        content: `Project: ${intake.category} | ${intake.localBodyType} | ${intake.storeys} storeys\nAudit Context: ${JSON.stringify(compactContext)}\n\nQuestion:\n${question}`,
      },
    ],
    { reasoningEffort: 'medium', temperature: 0.15 }
  );

  return { reply: content, modelUsed };
}
