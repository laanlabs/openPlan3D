import { expect, it, vi } from 'vitest';
import { AI_MODELS, GeminiApiError, LIGHTING_OPTIONS, MOOD_OPTIONS, STYLE_OPTIONS, buildAIPrompt, isGeminiProImageModel, runGeminiRender } from '$lib/utils/viewer3d/aiRender';

const signal = () => new AbortController().signal;
function browser(key: string | null, respond: () => Partial<Response>) {
  vi.stubGlobal('localStorage', { getItem: (name: string) => (name === 'o3d_gemini_key' ? key : null) });
  const fetched = vi.fn(async (_url: string, _init: RequestInit) => respond() as Response);
  vi.stubGlobal('fetch', fetched);
  return fetched;
}
const image = { candidates: [{ content: { parts: [{ text: 'thinking', thought: true }, { inlineData: { mimeType: 'image/png', data: 'UE5H' } }] } }] };
const freeTierBody = JSON.stringify({
  error: {
    code: 429,
    status: 'RESOURCE_EXHAUSTED',
    message: 'Quota exceeded, limit: 0, FreeTier',
    details: [{ retryDelay: '49770s' }],
  },
});
const render = (model = 'gemini-2.5-flash-image') => runGeminiRender(signal(), model, () => 'data:image/png;base64,AAAA', () => 'prompt');

it('writes the prompt from the chosen style, lighting and mood, adding trimmed extra wishes', () => {
  const plain = buildAIPrompt(STYLE_OPTIONS[0], LIGHTING_OPTIONS[0], MOOD_OPTIONS[0], '   ');
  expect(plain).toBe('Transform this interior 3D floor plan render into a photorealistic image. Lighting: natural daylight. Mood: warm and inviting. '
    + 'Keep the exact same room geometry, furniture placement, and camera angle. Add realistic materials, textures, shadows, and reflections. '
    + 'Make walls, floors, and furniture look like real materials (wood, fabric, metal, etc). Do NOT change the room layout, furniture positions, or camera perspective.');
  expect(buildAIPrompt('minimalist', 'golden hour', 'cozy', '  oak floor ')).toContain('(wood, fabric, metal, etc). oak floor Do NOT change');
});

it('asks for the key before capturing anything', async () => {
  const fetched = browser(null, () => ({})), capture = vi.fn(() => 'data:image/png;base64,AAAA');
  await expect(runGeminiRender(signal(), AI_MODELS[0].id, capture, () => 'prompt')).rejects.toThrow('Please add your Gemini API key');
  expect(capture).not.toHaveBeenCalled();
  expect(fetched).not.toHaveBeenCalled();
});

it('sends the 1024×576 capture and the prompt to the chosen model and returns the image', async () => {
  const fetched = browser('secret', () => ({ ok: true, json: async () => image })), capture = vi.fn(() => 'data:image/png;base64,AAAA');
  expect(await runGeminiRender(signal(), 'gemini-2.5-flash-image', capture, () => 'make it real')).toBe('data:image/png;base64,UE5H');
  expect(capture).toHaveBeenCalledWith(1024, 576);
  const [url, init] = fetched.mock.calls[0];
  expect(url).toBe('https://generativelanguage.googleapis.com/v1beta/models/gemini-2.5-flash-image:generateContent?key=secret');
  expect(init).toMatchObject({ method: 'POST', credentials: 'omit', referrerPolicy: 'no-referrer', redirect: 'error' });
  expect(JSON.parse(init.body as string)).toEqual({
    contents: [{ parts: [{ inlineData: { mimeType: 'image/png', data: 'AAAA' } }, { text: 'make it real' }] }],
    generationConfig: { responseModalities: ['TEXT', 'IMAGE'], imageConfig: { aspectRatio: '16:9' } },
  });
});

it('refuses in one short sentence, keeping the provider text only in the details', async () => {
  browser('secret', () => ({ ok: false, status: 429, text: async () => 'quota' }));
  const failure = await render(AI_MODELS[1].id).catch((error: unknown) => error);
  expect(failure).toBeInstanceOf(GeminiApiError);
  expect((failure as GeminiApiError).message).toBe('Gemini rate limit reached. Wait a moment and try again.');
  expect((failure as GeminiApiError).status).toBe(429);
  expect((failure as GeminiApiError).detail).toBe('quota');

  browser('secret', () => ({ ok: true, json: async () => ({ candidates: [{ content: { parts: [{ text: 'hidden', thought: true }, { text: 'Cannot draw this.' }] } }] }) }));
  await expect(render()).rejects.toThrow('Cannot draw this.');
  browser('secret', () => ({ ok: true, json: async () => ({}) }));
  await expect(render()).rejects.toThrow('No image returned. Try a different model or prompt.');
});

it('names the Google AI Studio free tier and what to do about it', async () => {
  const fetched = browser('secret', () => ({ ok: false, status: 429, text: async () => freeTierBody }));
  const failure = await render(AI_MODELS[0].id).catch((error: unknown) => error);
  expect((failure as GeminiApiError).message).toBe('This Gemini model is not available in the Google AI Studio free tier (limit 0). Enable billing or choose another model.');
  expect((failure as GeminiApiError).status).toBe(429);
  expect((failure as GeminiApiError).detail).toContain('Google status: RESOURCE_EXHAUSTED');
  expect((failure as GeminiApiError).detail).toContain('Quota exceeded, limit: 0, FreeTier');
  expect((failure as GeminiApiError).detail).toContain('Retry after: 49770s');
  expect(fetched).toHaveBeenCalledTimes(1);
});

it('recognises a zero quota in Google\'s QuotaFailure details as the free tier', async () => {
  const quotaBody = JSON.stringify({ error: { code: 429, status: 'RESOURCE_EXHAUSTED', message: 'You exceeded your current quota.',
    details: [{ '@type': 'type.googleapis.com/google.rpc.QuotaFailure', violations: [{ quotaId: 'GenerateRequestsPerDayPerProjectPerModel', quotaValue: '0' }] }] } });
  const fetched = browser('secret', () => ({ ok: false, status: 429, text: async () => quotaBody }));
  const failure = await render(AI_MODELS[1].id).catch((error: unknown) => error);
  expect((failure as GeminiApiError).message).toBe('Nano Banana Pro is not available in the Google AI Studio free tier (limit 0), and Nano Banana (2.5 Flash) could not render either. Enable billing or try again later.');
  expect(fetched).toHaveBeenCalledTimes(2);
});

it('falls back to 2.5 Flash when the free tier refuses 3 Pro, and explains if both fail', async () => {
  expect(isGeminiProImageModel('gemini-3-pro-image-preview')).toBe(true);
  expect(isGeminiProImageModel('gemini-3-pro-image')).toBe(true);
  expect(isGeminiProImageModel('gemini-2.5-flash-image')).toBe(false);

  const fallbackFetch = vi.fn()
    .mockResolvedValueOnce({ ok: false, status: 429, text: async () => freeTierBody })
    .mockResolvedValueOnce({ ok: true, json: async () => image });
  vi.stubGlobal('localStorage', { getItem: (name: string) => (name === 'o3d_gemini_key' ? 'secret' : null) });
  vi.stubGlobal('fetch', fallbackFetch);
  expect(await render('gemini-3-pro-image-preview')).toBe('data:image/png;base64,UE5H');
  expect(fallbackFetch).toHaveBeenCalledTimes(2);
  expect(fallbackFetch.mock.calls[1][0]).toContain('/gemini-2.5-flash-image:generateContent');

  const bothFailFetch = vi.fn().mockResolvedValue({ ok: false, status: 429, text: async () => freeTierBody });
  vi.stubGlobal('fetch', bothFailFetch);
  const failure = await render('gemini-3-pro-image').catch((error: unknown) => error);
  expect(failure).toBeInstanceOf(GeminiApiError);
  expect((failure as GeminiApiError).message).toBe('Nano Banana Pro is not available in the Google AI Studio free tier (limit 0), and Nano Banana (2.5 Flash) could not render either. Enable billing or try again later.');
  expect((failure as GeminiApiError).status).toBe(429);
  expect((failure as GeminiApiError).detail).toContain('Fallback gemini-2.5-flash-image:');
  expect((failure as GeminiApiError).detail).toContain('Retry after: 49770s');
  expect(bothFailFetch).toHaveBeenCalledTimes(2);
});

it('maps auth, missing model and server failures to short sentences', async () => {
  const cases: [number, string, string][] = [
    [400, '{"error":{"status":"INVALID_ARGUMENT","message":"API key not valid. Please pass a valid API key."}}', 'Gemini rejected the API key. Check it in Settings → AI.'],
    [404, '{"error":{"status":"NOT_FOUND","message":"models/x is not found"}}', 'The selected Gemini model is not available for this key. Choose another model.'],
    [503, '{"error":{"status":"UNAVAILABLE","message":"overloaded"}}', 'Gemini is unavailable right now. Try again in a few minutes.'],
    [400, '{"error":{"status":"INVALID_ARGUMENT","message":"bad image"}}', 'Gemini request failed (HTTP 400). Check the API key and model in Settings → AI.'],
  ];
  for (const [status, body, message] of cases) {
    browser('secret', () => ({ ok: false, status, text: async () => body }));
    const failure = await render().catch((error: unknown) => error);
    expect((failure as GeminiApiError).message).toBe(message);
    expect((failure as GeminiApiError).detail).toContain(`HTTP ${status}`);
  }
});
