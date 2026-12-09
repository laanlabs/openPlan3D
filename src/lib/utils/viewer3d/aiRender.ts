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

  const response = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${aiModel}:generateContent?key=${geminiKey}`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(requestBody),
    signal: AbortSignal.any([signal, AbortSignal.timeout(180_000)]),
    credentials: 'omit', referrerPolicy: 'no-referrer', redirect: 'error',
  });

  if (!response.ok) {
    const err = await response.text();
    throw new Error(`API error: ${response.status} — ${err}`);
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
