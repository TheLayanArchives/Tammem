/** true when any placeholder in a document is still waiting for confirmation */
export function hasPendingPlaceholders(placeholders = {}) {
  return Object.values(placeholders).some((item) => item?.pendingReview);
}
