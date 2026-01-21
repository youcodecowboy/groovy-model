/**
 * Validator Module
 *
 * Provides deterministic contract validation without LLM calls.
 */

export * from './types';
export {
  // Primary API (new)
  validateDraft,
  validateMultipleDrafts,
  isDraftReadyForPlanning,
  // Utilities
  hasAllRequiredSlots,
  getRequiredSlotNames,
  getAllSlotNames,
  // Legacy API (deprecated)
  validateContractDraft,
  extractSlotsFromIntentSpec,
} from './contractValidator';
