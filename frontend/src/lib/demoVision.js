import { extractCodesFromText } from './visionMatcher.js';

let worker;
let nextId = 0;
const pending = new Map();

function getWorker() {
  if (worker) return worker;
  worker = new Worker(new URL('./demoVision.worker.js', import.meta.url), { type: 'module' });
  worker.onmessage = ({ data }) => {
    if (data.type === 'progress') {
      for (const job of pending.values()) job.onProgress?.({
        pct: Math.min(75, 20 + Math.round((data.progress || 0) * 0.55)),
        text: 'Loading browser vision model…',
      });
      return;
    }
    const job = pending.get(data.id);
    if (!job) return;
    clearTimeout(job.timer);
    pending.delete(data.id);
    if (data.error) job.reject(new Error(data.error));
    else job.resolve(data.parts);
  };
  worker.onerror = () => {
    for (const job of pending.values()) {
      clearTimeout(job.timer);
      job.reject(new Error('The browser vision model could not start.'));
    }
    pending.clear();
    worker?.terminate();
    worker = null;
  };
  return worker;
}

function detect(image, onProgress) {
  return new Promise((resolve, reject) => {
    const id = ++nextId;
    const timer = setTimeout(() => {
      pending.delete(id);
      reject(new Error('Browser vision took too long. Retry with a smaller photo.'));
      worker?.terminate();
      worker = null;
      for (const job of pending.values()) {
        clearTimeout(job.timer);
        job.reject(new Error('Browser vision was interrupted. Please retry.'));
      }
      pending.clear();
    }, 300000);
    pending.set(id, { resolve, reject, timer, onProgress });
    try { getWorker().postMessage({ id, image }); }
    catch (error) {
      clearTimeout(timer);
      pending.delete(id);
      reject(error);
    }
  });
}

async function readMarkings(image) {
  const { createWorker } = await import('tesseract.js');
  let ocr;
  let timedOut = false;
  let timer;
  const recognition = (async () => {
    ocr = await createWorker('eng');
    if (timedOut) { await ocr.terminate(); return ''; }
    const { data } = await ocr.recognize(image);
    return data.text || '';
  })();
  try {
    return await Promise.race([recognition, new Promise((_, reject) => {
      timer = setTimeout(() => { timedOut = true; reject(new Error('Text recognition timed out.')); }, 60000);
    })]);
  } finally {
    clearTimeout(timer);
    if (ocr) await ocr.terminate();
  }
}

export async function scanDemoPhoto({ image_base64, mime_type = 'image/jpeg' }, onProgress) {
  if (!image_base64) return { configured: false, error: 'Choose a photo to scan.' };
  const image = `data:${mime_type};base64,${image_base64}`;
  try {
    const parts = await detect(image, onProgress);
    onProgress?.({ pct: 85, text: 'Reading visible markings in your browser…' });
    let rawText = '';
    let warning = '';
    try { rawText = await readMarkings(image); }
    catch { warning = 'Text recognition was unavailable. Review part markings manually.'; }
    return {
      configured: true, model: 'Browser vision · demo', parts,
      raw_text: rawText, ocr_codes: extractCodesFromText(rawText),
      warning: warning || 'Browser estimates use synthetic demo records. Review detected parts and quantities.',
    };
  } catch (error) {
    return { configured: false, error: error.message || 'Browser photo analysis failed.', parts: [], ocr_codes: [] };
  }
}
