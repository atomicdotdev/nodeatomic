export const requiredReviewMethods = Object.freeze([
  'GenerateReview', 'RenderReview', 'PrepareSourceReview', 'FindSourceReviews', 'OpenReview',
  'GetReview', 'ApproveReview', 'InspectReviews', 'CancelReviewJob',
]);

/** Select reflected producer types; never copy or hand-author their schemas. */
export function visitReviewService(root, visit) {
  let review;
  try { review = root.lookupService('atomic.ReviewService'); }
  catch { throw new Error('The supplied libatomic addon has no ReviewService; supply a current Node-enabled review runtime.'); }
  for (const name of requiredReviewMethods) {
    if (!review.methods[name]) {
      throw new Error(`The supplied libatomic addon is missing ReviewService/${name}; supply the complete review-enabled producer, not a generation-only runtime.`);
    }
  }
  for (const method of review.methodsArray) {
    method.resolve();
    visit(method.resolvedRequestType);
    visit(method.resolvedResponseType);
  }
}
