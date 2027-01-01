// AI render of the interior camera's picture: the choices offered, the prompt, and the Gemini
// request. Moved out of ThreeViewer.svelte unchanged; the chosen values and the capture are parameters.
import type { TranslationKey } from '$lib/i18n';

export const STYLE_OPTIONS = ['photorealistic', 'architectural visualization', 'interior design magazine', 'minimalist', 'scandinavian', 'industrial', 'mid-century modern', 'luxury'];
export const LIGHTING_OPTIONS = ['natural daylight', 'warm afternoon', 'golden hour', 'soft ambient', 'dramatic shadows', 'bright and airy', 'moody evening', 'studio lighting'];
export const MOOD_OPTIONS = ['warm and inviting', 'clean and modern', 'cozy', 'elegant', 'rustic charm', 'sophisticated', 'relaxed', 'vibrant'];
export const AI_MODELS = [
  { id: 'gemini-2.5-flash-image', name: 'Nano Banana (2.5 Flash)', desc: 'viewerAI.modelFast' as TranslationKey },
  { id: 'gemini-3-pro-image-preview', name: 'Nano Banana Pro (3 Pro)', desc: 'viewerAI.modelBest' as TranslationKey },
];

/** The instruction sent with the picture, from the chosen style, lighting, mood and extra wishes. */
export function buildAIPrompt(aiRenderStyle: string, aiRenderLighting: string, aiRenderMood: string, aiRenderExtra: string): string {
  let prompt = `Transform this interior 3D floor plan render into a ${aiRenderStyle} image. `;
  prompt += `Lighting: ${aiRenderLighting}. Mood: ${aiRenderMood}. `;
  prompt += `Keep the exact same room geometry, furniture placement, and camera angle. `;
  prompt += `Add realistic materials, textures, shadows, and reflections. `;
  prompt += `Make walls, floors, and furniture look like real materials (wood, fabric, metal, etc). `;
  if (aiRenderExtra.trim()) prompt += aiRenderExtra.trim() + ' ';
  prompt += `Do NOT change the room layout, furniture positions, or camera perspective.`;
  return prompt;
}

type GeminiErrorBody = {
  error?: { status?: string; message?: string; details?: Array<{ retryDelay?: string }> };
};

/** A refused Gemini request: a short app-owned message for the panel, Google's wording kept for the details. */
export class GeminiApiError extends Error {
  readonly status: number;
  readonly providerStatus: string | null;
  readonly detail: string;

  constructor(status: number, providerStatus: string | null, detail: string, message: string) {
    super(message);
    this.name = 'GeminiApiError';
    this.status = status;
    this.providerStatus = providerStatus;
    this.detail = detail;
  }
}

const FALLBACK_IMAGE_MODEL = 'gemini-2.5-flash-image';
// Google names a free-tier zero quota in different ways: "FreeTier", "limit: 0" in the message, or a
// QuotaFailure detail whose quotaValue is 0.
const FREE_TIER_ZERO_QUOTA = /FreeTier|limit:\s*0\b|"quotaValue"\s*:\s*(?:"0"|0\b)/i;

/** The models the "Pro" line of the picker can send: gemini-3-pro-image and its preview. */
export const isGeminiProImageModel = (model: string): boolean => /^gemini-3-pro-image/.test(model);

function parseGeminiError(rawBody: string): { providerStatus: string | null; providerMessage: string; retryDelay: string | null; json: boolean } {
  let body: GeminiErrorBody | null = null;
  try { body = JSON.parse(rawBody) as GeminiErrorBody; } catch { /* Not JSON: the text itself is the detail. */ }
  const error = body?.error;
  const details = Array.isArray(error?.details) ? error.details : [];
  const retryDelay = details.find(item => typeof item?.retryDelay === 'string')?.retryDelay ?? null;
  return {
    providerStatus: typeof error?.status === 'string' ? error.status : null,
    providerMessage: typeof error?.message === 'string' ? error.message : rawBody,
    retryDelay,
    json: !!error,
  };
}

function isFreeTierZeroQuota(status: number, rawBody: string): boolean {
  return status === 429 && FREE_TIER_ZERO_QUOTA.test(rawBody);
}

/** What the collapsed "technical details" show: the provider's own words, never the main message. */
function geminiErrorDetail(status: number, rawBody: string): string {
  const { providerStatus, providerMessage, retryDelay, json } = parseGeminiError(rawBody);
  if (!json) return rawBody || `HTTP ${status}`;
  const lines = [`HTTP ${status}`];
  if (providerStatus) lines.push(`Google status: ${providerStatus}`);
  if (providerMessage) lines.push(providerMessage);
  if (retryDelay) lines.push(`Retry after: ${retryDelay}`);
  return lines.join('\n');
}

/** A short sentence that says what happened and what to do, whatever Google's response looked like. */
function geminiErrorMessage(status: number, rawBody: string): string {
  const { providerStatus, providerMessage } = parseGeminiError(rawBody);
  if (isFreeTierZeroQuota(status, rawBody)) {
    return 'This Gemini model is not available in the Google AI Studio free tier (limit 0). Enable billing or choose another model.';
  }
  if (status === 429 || providerStatus === 'RESOURCE_EXHAUSTED') return 'Gemini rate limit reached. Wait a moment and try again.';
  if (status === 401 || status === 403 || /API key not valid|API_KEY_INVALID|UNAUTHENTICATED/i.test(`${providerStatus ?? ''} ${providerMessage}`)) {
    return 'Gemini rejected the API key. Check it in Settings → AI.';
  }
  if (status === 404) return 'The selected Gemini model is not available for this key. Choose another model.';
  if (status >= 500) return 'Gemini is unavailable right now. Try again in a few minutes.';
  return `Gemini request failed (HTTP ${status}). Check the API key and model in Settings → AI.`;
}

function geminiError(status: number, rawBody: string): GeminiApiError {
  return new GeminiApiError(status, parseGeminiError(rawBody).providerStatus, geminiErrorDetail(status, rawBody), geminiErrorMessage(status, rawBody));
}

/** Sends the captured picture and the prompt to Gemini with the key saved in this browser and returns
 *  the rendered image as a data URL. The key is checked before anything is captured. */
export async function runGeminiRender(signal: AbortSignal, aiModel: string, captureSceneBase64: (width: number, height: number) => string, buildAIPrompt: () => string): Promise<string> {
  const geminiKey = localStorage.getItem('o3d_gemini_key');
  if (!geminiKey) {
    throw new Error('Please add your Gemini API key in Settings → AI first.');
  }

  const imageDataUrl = captureSceneBase64(1024, 576);
  const base64Image = imageDataUrl.split(',')[1];
  const prompt = buildAIPrompt();

  const requestBody: any = {
    contents: [{
      parts: [
        { inlineData: { mimeType: 'image/png', data: base64Image } },
        { text: prompt }
      ]
    }],
    generationConfig: {
      responseModalities: ['TEXT', 'IMAGE'],
    }
  };
  requestBody.generationConfig.imageConfig = { aspectRatio: '16:9' };

  const requestModel = (modelId: string) =>
    fetch(`https://generativelanguage.googleapis.com/v1beta/models/${modelId}:generateContent?key=${geminiKey}`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(requestBody),
      signal: AbortSignal.any([signal, AbortSignal.timeout(180_000)]),
      credentials: 'omit', referrerPolicy: 'no-referrer', redirect: 'error',
    });

  let activeModel = aiModel;
  let response = await requestModel(activeModel);
  if (!response.ok) {
    const err = await response.text();
    if (isGeminiProImageModel(aiModel) && isFreeTierZeroQuota(response.status, err)) {
      // Google's free tier refuses the Pro image model outright (limit 0); try the fast model once.
      const pro = geminiError(response.status, err);
      activeModel = FALLBACK_IMAGE_MODEL;
      response = await requestModel(activeModel);
      if (!response.ok) {
        const fallbackErr = await response.text();
        const fallback = geminiError(response.status, fallbackErr);
        const detail = `${pro.detail}\n\nFallback ${activeModel}:\n${fallback.detail}`;
        const rateLimited = response.status === 429 || fallback.providerStatus === 'RESOURCE_EXHAUSTED';
        throw new GeminiApiError(fallback.status, fallback.providerStatus, detail, rateLimited
          ? 'Nano Banana Pro is not available in the Google AI Studio free tier (limit 0), and Nano Banana (2.5 Flash) could not render either. Enable billing or try again later.'
          : fallback.message);
      }
    } else {
      throw geminiError(response.status, err);
    }
  }

  const data = await response.json();
  const parts = data.candidates?.[0]?.content?.parts ?? [];
  const imagePart = parts.find((p: any) => p.inlineData?.mimeType?.startsWith('image/'));
  if (imagePart) {
    return `data:${imagePart.inlineData.mimeType};base64,${imagePart.inlineData.data}`;
  } else {
    const textPart = parts.find((p: any) => p.text && !p.thought);
    throw new Error(textPart?.text || 'No image returned. Try a different model or prompt.');
  }
}
