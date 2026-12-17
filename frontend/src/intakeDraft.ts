import {maxWorkloads} from './workloadDraft';
import type {Suggestion} from './workloadDraft';

const key = 'tokenwise-intake-draft';
export const maxDescriptionLength = 3000;
const empty: IntakeDraft = {description: '', suggestions: []};

export type IntakeDraft = {description: string; suggestions: Suggestion[]};

export function restoreIntake(): IntakeDraft {
  try {
    const draft: Partial<IntakeDraft> | null = JSON.parse(sessionStorage.getItem(key) ?? 'null');
    if (draft && typeof draft.description === 'string' && draft.description.length <= maxDescriptionLength
      && Array.isArray(draft.suggestions) && draft.suggestions.length <= maxWorkloads
      && draft.suggestions.every(row => row && typeof row === 'object' && Array.isArray(row.inferred))) {
      return {description: draft.description, suggestions: draft.suggestions};
    }
  } catch {
    // The intake form can still work when tab storage is unavailable.
  }
  return empty;
}

export function saveIntake(draft: IntakeDraft) {
  try {
    sessionStorage.setItem(key, JSON.stringify(draft));
  } catch {
    // Keep the active draft in memory when tab storage is unavailable.
  }
}
