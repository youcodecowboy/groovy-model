/**
 * Verification Module
 *
 * Deterministic verification of ActionPlans against ContractDrafts.
 */

// Types
export type {
  SlotCheck,
  EntityCheck,
  AlignmentCheck,
  DeterministicVerificationResult,
  VerifyDeterministicallyInput,
} from './types';

export { CONTRACT_TYPE_TO_TOOLS, SLOT_TO_PARAMETER } from './types';

// Main verification
export {
  verifyDeterministically,
  planImplementsAllDrafts,
  getMissingImplementations,
} from './deterministicVerifier';
