import { expect, it, vi } from 'vitest';
import { AI_MODELS, LIGHTING_OPTIONS, MOOD_OPTIONS, STYLE_OPTIONS, buildAIPrompt, runGeminiRender } from '$lib/utils/viewer3d/aiRender';

const signal = () => new AbortController().signal;
function browser(key: string | null, respond: () => Partial<Response>) {
  vi.stubGlobal('localStorage', { getItem: (name: string) => (name === 'o3d_gemini_key' ? key : null) });
  const fetched = vi.fn(async (_url: string, _init: RequestInit) => respond() as Response);
  vi.stubGlobal('fetch', fetched);
  return fetched;
}
const image = { candidates: [{ content: { parts: [{ text: 'thinking', thought: true }, { inlineData: { mimeType: 'image/png', data: 'UE5H' } }] } }] };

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

it('reports a refused request, and the model\'s words when it returns no image', async () => {
  const run = () => runGeminiRender(signal(), AI_MODELS[1].id, () => 'data:image/png;base64,AAAA', () => 'prompt');
  browser('secret', () => ({ ok: false, status: 429, text: async () => 'quota' }));
  await expect(run()).rejects.toThrow('API error: 429 — quota');
  browser('secret', () => ({ ok: true, json: async () => ({ candidates: [{ content: { parts: [{ text: 'hidden', thought: true }, { text: 'Cannot draw this.' }] } }] }) }));
  await expect(run()).rejects.toThrow('Cannot draw this.');
  browser('secret', () => ({ ok: true, json: async () => ({}) }));
  await expect(run()).rejects.toThrow('No image returned. Try a different model or prompt.');
});
