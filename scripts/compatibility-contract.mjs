import { createHash } from 'node:crypto';
import { ContractIndex, methodContracts, readContract } from '../ts/runtime/contract.mjs';
import { publishedBaseline, publishedPrepareReviewBaseline } from './compatibility-baseline.mjs';

export { methodContracts };

const insert = '/atomic.RepositoryMutationService/InsertChanges';
const prepareSource = '/atomic.ReviewService/PrepareSourceReview';

/** The only accepted legacy shape is the published 0.22.0 insertion response.
 * Its request is unchanged. Two new optional evidence outputs are absent, not
 * interpreted as approval. Never generalize this exception to arbitrary fields,
 * requests, or methods (in particular GetWorkflowSnapshot.review_document).
 * The pinned method closure authenticates all retained fields and RPC fences;
 * a second installed baseline runtime is neither needed nor consulted.
 */
export function baselineInsertionContract(current, reference = publishedBaseline) {
  const projected = structuredClone(current);
  const response = projected.types['.atomic.InsertChangesResponse']?.descriptor;
  const expected = [
    [13, 'review_decision', '.atomic.NativeReviewDecisionEvidence'],
    [14, 'review_approval', '.atomic.NativeReviewApprovalEvidence'],
  ];
  const omitted = response?.field.filter((field) => field.number === 13 || field.number === 14);
  if (!omitted || omitted.length !== expected.length || omitted.some((field, index) =>
    field.number !== expected[index][0] || field.name !== expected[index][1] ||
    field.typeName !== expected[index][2] || field.type !== 11 || field.label !== 1 ||
    field.proto3Optional !== true || !Number.isInteger(field.oneofIndex) ||
    response.oneofDecl[field.oneofIndex]?.name !== `_${field.name}`)) {
    throw new Error('The reviewed InsertChanges evidence-only legacy projection no longer applies');
  }
  const oneofs = new Set(omitted.map((field) => field.oneofIndex));
  // Both synthetic oneofs must remain trailing; deleting them cannot renumber
  // any retained field or change a real oneof's exclusivity.
  if (Math.min(...oneofs) !== response.oneofDecl.length - oneofs.size) {
    throw new Error('Legacy insertion projection would renumber retained oneofs');
  }
  response.field = response.field.filter((field) => !omitted.includes(field));
  response.oneofDecl = response.oneofDecl.filter((_, index) => !oneofs.has(index));
  projected.types['.atomic.InsertChangesResponse'].references = [...new Set([
    ...response.field.filter((field) => field.type === 10 || field.type === 11 || field.type === 14).map((field) => field.typeName),
    ...projected.types['.atomic.InsertChangesResponse'].references.filter((reference) => reference.startsWith('@')),
  ])];
  const wanted = new ContractIndex(projected).method(insert)?.fingerprint;
  if (!wanted || wanted !== reference.insertionFingerprint) {
    throw new Error('Published baseline insertion differs beyond the reviewed optional response evidence');
  }
  return { [insert]: [reference.insertionFingerprint] };
}

/** The audited legacy source-preparation shape is published Atomic 0.24.0: only the
 * additive `fresh` request flag (5) and optional `existing_review` response output (5)
 * are absent. Omitting `fresh` in the current client preserves default reuse of
 * retained reviews; omitting `existing_review` from a newer codec decode loses only
 * that extra retained-review pointer, never review authority or approval fields.
 * A newer retained-review lookup RPC is gated separately per method.
 */
export function prepareSourceLegacyContract(current, reference = publishedPrepareReviewBaseline) {
  const projected = structuredClone(current);
  const method = projected.methods[prepareSource];
  if (!method) return {};
  const request = projected.types[method.request]?.descriptor;
  const response = projected.types[method.response]?.descriptor;
  if (!request?.field.some((field) => field.name === 'fresh')) return {}; // Built from a legacy producer already.
  const fresh = request.field.filter((field) => field.number === 5 || field.name === 'fresh');
  const existing = response.field.filter((field) => field.number === 5 || field.name === 'existing_review');
  if (fresh.length !== 1 || fresh[0].name !== 'fresh' || fresh[0].number !== 5 || fresh[0].type !== 8 ||
      fresh[0].label !== 1 || fresh[0].proto3Optional || fresh[0].oneofIndex !== undefined ||
      existing.length !== 1 || existing[0].name !== 'existing_review' || existing[0].number !== 5 ||
      existing[0].type !== 11 || existing[0].typeName !== '.atomic.VersionedBytes' || existing[0].label !== 1 ||
      existing[0].proto3Optional !== true || !Number.isInteger(existing[0].oneofIndex) ||
      response.oneofDecl[existing[0].oneofIndex]?.name !== '_existing_review' ||
      existing[0].oneofIndex !== response.oneofDecl.length - 1) {
    throw new Error('The reviewed 0.24.0 PrepareSourceReview additive-fields projection no longer applies');
  }
  const oneofIndex = existing[0].oneofIndex;
  request.field = request.field.filter((field) => field !== fresh[0]);
  response.field = response.field.filter((field) => field !== existing[0]);
  response.oneofDecl = response.oneofDecl.filter((_, index) => index !== oneofIndex);
  for (const key of [method.request, method.response]) {
    const type = projected.types[key];
    type.references = [...new Set([
      ...type.descriptor.field.filter((field) => field.type === 10 || field.type === 11 || field.type === 14).map((field) => field.typeName),
      ...type.references.filter((item) => item.startsWith('@')),
    ])];
  }
  const wanted = new ContractIndex(projected).method(prepareSource)?.fingerprint;
  if (!wanted || wanted !== reference.prepareSourceFingerprint) {
    throw new Error('Published 0.24.0 PrepareSourceReview differs beyond fresh and existing_review');
  }
  return { [prepareSource]: [reference.prepareSourceFingerprint] };
}

/** Compile runtime metadata from the same verified bytes used by codec codegen. */
export function generateContract(currentRuntime, reference = publishedBaseline, prepareReference = publishedPrepareReviewBaseline) {
  const current = readContract(currentRuntime.descriptor);
  const alternatives = { ...baselineInsertionContract(current, reference), ...prepareSourceLegacyContract(current, prepareReference) };
  const digest = createHash('sha256').update(currentRuntime.descriptor).digest('hex');
  return '// Generated by scripts/generate-proto.mjs from the verified producer descriptor.\n' +
    '// Strict per-method closures; only the audited 0.22.0 insertion response and 0.24.0 source preparation are alternates.\n' +
    `export const descriptorSha256 = ${JSON.stringify(digest)};\n` +
    `export const baselineDescriptorSha256 = ${JSON.stringify(reference.descriptorSha256)};\n` +
    `export const consumerMethods = ${JSON.stringify(methodContracts(current), null, 2)};\n` +
    `export const alternateMethodContracts = ${JSON.stringify(alternatives, null, 2)};\n`;
}
