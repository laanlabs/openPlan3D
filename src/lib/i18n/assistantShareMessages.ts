import { translate, type Locale, type TranslationKey } from './index';

// src/lib/services/assistantShare.ts. A message the sharing server wrote itself is shown as written.
const messages: Record<string, TranslationKey> = {
  'This project is too large to share with an assistant: 64 MiB with photos, 16 MiB without.': 'assistantError.tooLarge',
  'This project could not be packaged for sharing.': 'assistantError.package',
  'Assistant sharing has reached its daily limit. Download the project package and attach it instead, or try again later.': 'assistantError.dailyLimit',
  'Assistant sharing is not available right now. Download the project package and attach it instead.': 'assistantError.unavailable',
  'The sharing server returned an invalid response. Download the project package and attach it instead.': 'assistantError.invalidResponse',
  'Invalid share code.': 'assistantError.invalidCode',
};

export function assistantShareMessage(message: string, language: Locale): string {
  if (Object.hasOwn(messages, message)) return translate(language, messages[message]);
  const failed = /^Sharing failed \(HTTP (\d+)\)\.$/.exec(message);
  return failed ? translate(language, 'assistantError.http', { status: failed[1] }) : message;
}
