import { reviewStates } from "./account.js";

export const decisionStates = Object.freeze(["approved", "changes_requested"] as const);

export const profileReviewConstants = Object.freeze({
  reviewStates,
  decisionStates,
  maxReasonLength: 500,
});

export type ReviewDecisionStatus = (typeof decisionStates)[number];
