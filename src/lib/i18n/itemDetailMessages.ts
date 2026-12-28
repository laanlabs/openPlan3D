import type { TranslationKey } from './index';

// Translate known UI messages while retaining unrecognized service diagnostics.
export const itemDetailMessages: Record<string, TranslationKey> = {
  "This attachment could not be downloaded. Export a JSON backup to retain the original saved data.": "itemDetailMessage.download",
  "Could not update item details.": "itemDetailMessage.update",
  "Enter a cost of zero or more, or clear the field.": "itemDetailMessage.cost",
  "Enter a positive ceiling height, or clear the field to use the default.": "itemDetailMessage.ceiling",
  "Enter a web address that starts with http:// or https://, or clear the field.": "itemDetailMessage.link",
  "Photo attached. Save the project to keep it in this browser.": "itemDetailMessage.attached",
  "Could not add the photo. The project has not changed.": "itemDetailMessage.add",
  "Existing attachment reused.": "itemDetailMessage.reused",
  "Could not attach the photo.": "itemDetailMessage.attach",
  "This file is still used by an item or tracing image. Remove those references first.": "itemDetailMessage.used",
  "Could not check attachment references.": "itemDetailMessage.references",
  "File removed from this project’s future exports. Save to keep this change.": "itemDetailMessage.deleted",
  "Could not delete the attachment.": "itemDetailMessage.delete",
  // src/lib/services/itemPhotos.ts
  "Choose a JPG or PNG photo under 8 MiB.": "itemDetailMessage.photoSize",
  "Choose a readable JPG or PNG photo up to 24 megapixels.": "itemDetailMessage.photoReadable",
  "This photo is too large to decode safely.": "itemDetailMessage.photoDecodeSize",
  "Photo resizing is unavailable. Choose a smaller photo.": "itemDetailMessage.photoResizeUnavailable",
  "This photo could not be resized. Try a different file.": "itemDetailMessage.photoResize",
  "The resized photo is still too large. Choose a smaller photo.": "itemDetailMessage.photoStillLarge",
  "This photo could not be decoded. Choose a different JPG or PNG.": "itemDetailMessage.photoDecode",
  "This item does not support photos.": "itemDetailMessage.photoUnsupported",
  "The selected item changed. Select it again before adding a photo.": "itemDetailMessage.photoItemChanged",
  "A different attachment has the same filename. Choose the photo again.": "itemDetailMessage.photoSameName",
  "This project already has the maximum number of attachments.": "customModelError.attachments",
  "This project and its saved versions would exceed the 64 MiB photo budget. Export a backup, then remove unused attachments or use smaller photos.": "itemDetailMessage.photoBudget",
  "Browser storage has too little space for this photo and its saved versions. Export a backup and free space, then try again.": "itemDetailMessage.photoQuota",
  "This attachment is still used by a custom model. Remove its model definition first.": "itemDetailMessage.usedByModel",
  "This attachment is still used by an item or tracing image. Remove those references first.": "itemDetailMessage.used",
  "This attachment is no longer available.": "itemDetailMessage.unavailable"
};
