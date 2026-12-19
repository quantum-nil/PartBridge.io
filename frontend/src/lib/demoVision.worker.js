import { pipeline } from '@huggingface/transformers';
import { PART_LABELS } from './visionLabels.js';
import { summarizeClassifications } from './demoVisionResults.js';

let classifierPromise;
let lastProgressTime = 0;

async function imageCrops(image) {
  const blob = await (await fetch(image)).blob();
  const bitmap = await createImageBitmap(blob);
  try {
    const crops = [blob];
    const canvas = new OffscreenCanvas(320, 320);
    const context = canvas.getContext('2d');
    for (const grid of [2, 3]) {
      for (let y = 0; y < grid; y++) {
        for (let x = 0; x < grid; x++) {
          const width = bitmap.width / grid;
          const height = bitmap.height / grid;
          const left = Math.max(0, (x - 0.12) * width);
          const top = Math.max(0, (y - 0.12) * height);
          const right = Math.min(bitmap.width, (x + 1.12) * width);
          const bottom = Math.min(bitmap.height, (y + 1.12) * height);
          context.drawImage(bitmap, left, top, right - left, bottom - top, 0, 0, 320, 320);
          crops.push(await canvas.convertToBlob({ type: 'image/jpeg', quality: 0.9 }));
        }
      }
    }
    return crops;
  } finally { bitmap.close(); }
}

self.onmessage = async ({ data }) => {
  try {
    if (!classifierPromise) {
      classifierPromise = pipeline('zero-shot-image-classification', 'Xenova/clip-vit-base-patch32', {
        dtype: 'q8', device: 'wasm',
        progress_callback: (progress) => {
          if (progress.status === 'progress' && Date.now() - lastProgressTime > 250) {
            lastProgressTime = Date.now();
            self.postMessage({ type: 'progress', progress: progress.progress });
          }
        },
      }).catch((error) => { classifierPromise = null; throw error; });
    }
    const classifier = await classifierPromise;
    const crops = await imageCrops(data.image);
    const labels = [...PART_LABELS.map((part) => part.prompt), 'empty workbench', 'unidentified object'];
    const classifications = [];
    for (const crop of crops) {
      classifications.push(await classifier(crop, labels, { top_k: 2, hypothesis_template: 'a photo of {}.' }));
    }
    self.postMessage({ id: data.id, parts: summarizeClassifications(classifications, PART_LABELS) });
  } catch (error) {
    self.postMessage({ id: data.id, error: import.meta.env.DEV
      ? `Browser vision failed: ${error.message || String(error)}`
      : 'The browser vision model could not load or run. Check your connection and available memory, then retry.' });
  }
};
