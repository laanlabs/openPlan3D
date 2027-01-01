import { translate, type Locale, type TranslationKey } from './index';

// Preserve provider-specific diagnostics; translate only app-owned messages.
export const aiRenderMessages: Record<string, TranslationKey> = {
  "Request cancelled. The provider may still finish and charge for work already started.": "aiRenderMessage.cancelled",
  "Browser storage is unavailable. This model will be used for this render only.": "aiRenderMessage.storage",
  "Rendering failed.": "aiRenderMessage.failed",
  "Please add your Gemini API key in Settings → AI first.": "aiRenderMessage.key",
  "No image returned. Try a different model or prompt.": "aiRenderMessage.noImage",
  // Gemini API refusals, src/lib/utils/viewer3d/aiRender.ts
  "This Gemini model is not available in the Google AI Studio free tier (limit 0). Enable billing or choose another model.": "aiRenderMessage.geminiFreeTier",
  "Gemini rate limit reached. Wait a moment and try again.": "aiRenderMessage.geminiRateLimit",
  "Gemini rejected the API key. Check it in Settings → AI.": "aiRenderMessage.geminiKey",
  "The selected Gemini model is not available for this key. Choose another model.": "aiRenderMessage.geminiModel",
  "Gemini is unavailable right now. Try again in a few minutes.": "aiRenderMessage.geminiUnavailable",
  "Nano Banana Pro is not available in the Google AI Studio free tier (limit 0), and Nano Banana (2.5 Flash) could not render either. Enable billing or try again later.": "aiRenderMessage.geminiFallback",
  // src/lib/utils/openaiClient.ts
  "Enter an absolute provider URL, such as https://api.openai.com/v1.": "providerError.url",
  "Use HTTPS for remote providers. HTTP is allowed only for localhost, 127.0.0.1, or [::1].": "providerError.https",
  "The provider URL must not contain credentials, a query, or a fragment. Enter the key separately.": "providerError.credentials",
  "Choose your AI provider URL. This app does not host an AI proxy.": "providerError.chooseUrl",
  "Add your OpenAI API key in Settings → AI first. Custom providers can be used without a key.": "providerError.key",
  "Choose a Responses model such as gpt-6-luna. GPT Image and DALL·E models cannot be used as the Responses model.": "providerError.responsesModel",
  "The provider returned an unsupported model list. Enter a model ID manually.": "providerError.modelList",
  "The provider response is too large. Try a smaller output.": "providerError.tooLarge",
  "The provider returned an empty response.": "providerError.empty",
  "The provider returned malformed JSON. Check its API compatibility.": "providerError.json",
  "The provider request timed out. It was not retried; check the provider before generating again.": "providerError.timeout",
  "Cannot connect directly to the provider. Check its URL, HTTPS and browser CORS/local-network permissions. No proxy or automatic retry was used.": "providerError.connect",
  "No image returned. This provider and model must support POST /responses with the image_generation tool. Try another model.": "providerError.noImage"
};

const providerHints: Record<string, TranslationKey> = {
  "Check the provider key and account access.": "providerError.hintKey",
  "The provider rate or spending limit was reached. Try again later.": "providerError.hintLimit",
  "Check the base URL and model. Rendering requires POST /responses with the image_generation tool.": "providerError.hintEndpoint",
  "Check the provider status and try again.": "providerError.hintStatus"
};

/** App-owned AI and provider errors in the interface language; what a provider itself said stays as written. */
export function aiRenderMessage(message: string, language: Locale): string {
  if (Object.hasOwn(aiRenderMessages, message)) return translate(language, aiRenderMessages[message]);
  const failed = /^Provider request failed \(HTTP (\d+)\)\. ([\s\S]+)$/.exec(message);
  if (failed && Object.hasOwn(providerHints, failed[2])) {
    return translate(language, 'providerError.http', { status: failed[1], hint: translate(language, providerHints[failed[2]]) });
  }
  const gemini = /^Gemini request failed \(HTTP (\d+)\)\. Check the API key and model in Settings → AI\.$/.exec(message);
  if (gemini) return translate(language, 'aiRenderMessage.geminiRequest', { status: gemini[1] });
  const api = /^API error: (\d+) — ([\s\S]*)$/.exec(message);
  if (api) return translate(language, 'aiRenderMessage.apiError', { status: api[1], detail: api[2] });
  return message;
}
