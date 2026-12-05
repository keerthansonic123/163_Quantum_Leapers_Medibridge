import { Language } from '../types';
import { EvaluatedHealthParam, SimpleExplanationContent } from '../types/addons';
import {
  buildExplanationCacheKey,
  loadSimpleExplanationCache,
  saveSimpleExplanationToCache,
} from './addonStorage';
import { getOfflineFallbackExplanation } from './referenceRanges';

export async function fetchSimpleExplanation(
  patientId: string,
  param: EvaluatedHealthParam,
  language: Language
): Promise<SimpleExplanationContent> {
  const cacheKey = buildExplanationCacheKey(
    patientId,
    param.key,
    param.displayValue,
    param.status,
    language
  );
  const cache = loadSimpleExplanationCache();
  if (cache[cacheKey]) {
    return cache[cacheKey];
  }

  if (typeof navigator !== 'undefined' && !navigator.onLine) {
    return getOfflineFallbackExplanation(param, language);
  }

  try {
    const res = await fetch('/api/ai/simple-explanation', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        medicalName: param.medicalName,
        displayValue: param.displayValue,
        status: param.status,
        plainNormalRange: param.range.plainNormalRange,
        targetLanguage: language,
      }),
    });
    const data = await res.json();
    if (!res.ok || !data.oneLiner) {
      return getOfflineFallbackExplanation(param, language);
    }
    const content: SimpleExplanationContent = {
      oneLiner: data.oneLiner,
      whatItMeans: data.whatItMeans,
      whatToDo: Array.isArray(data.whatToDo) ? data.whatToDo : [],
      fromAi: true,
    };
    saveSimpleExplanationToCache(cacheKey, content);
    return content;
  } catch {
    return getOfflineFallbackExplanation(param, language);
  }
}

export async function draftAlertWithGemini(params: {
  patientName: string;
  doctorName: string;
  reason: string;
  channel: string;
  targetLanguage: Language;
}): Promise<string> {
  const res = await fetch('/api/ai/draft-alert', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(params),
  });
  const data = await res.json();
  if (!res.ok || !data.messageText) {
    throw new Error(data.error || 'Unable to draft message right now.');
  }
  return data.messageText as string;
}
