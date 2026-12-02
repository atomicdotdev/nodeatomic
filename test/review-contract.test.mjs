import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { test } from 'node:test';
import { requiredReviewMethods, visitReviewService } from '../scripts/review-contract.mjs';

const require = createRequire(import.meta.url);
const protobuf = require('protobufjs');

// Reflection-only control: no runtime, native loading or vendored producer schema.
function reflected(methods) {
  const nested = {
    SharedEvidence: { fields: { payload: { type: 'bytes', id: 1 } } },
    OutputFormat: { values: { TEXT: 0, HTML: 1 } },
    ReviewService: { methods: {} },
  };
  for (const method of methods) {
    nested[`${method}Request`] = { fields: { evidence: { type: 'SharedEvidence', id: 1 }, format: { type: 'OutputFormat', id: 2 } } };
    nested[`${method}Response`] = { fields: { evidence: { type: 'SharedEvidence', id: 1 } } };
    nested.ReviewService.methods[method] = { requestType: `${method}Request`, responseType: `${method}Response` };
  }
  return protobuf.Root.fromJSON({ nested: { atomic: { nested } } }).resolveAll();
}

test('review code generation imports the full reflected request/response and shared enum closure', () => {
  const methods = [...requiredReviewMethods, 'FutureReadOnlyProjection'];
  const root = reflected(methods);
  const selected = new Set();
  function visit(type) {
    if (selected.has(type.fullName)) return;
    selected.add(type.fullName);
    if (type instanceof protobuf.Type) {
      for (const field of type.fieldsArray) if (field.resolvedType) visit(field.resolvedType);
    }
  }
  visitReviewService(root, visit);
  for (const method of methods) {
    assert.ok(selected.has(`.atomic.${method}Request`));
    assert.ok(selected.has(`.atomic.${method}Response`));
  }
  assert.ok(selected.has('.atomic.SharedEvidence'));
  assert.ok(selected.has('.atomic.OutputFormat'));
  assert.equal(selected.size, methods.length * 2 + 2);
});

test('generation-only or incomplete producers fail before selecting a partial review surface', () => {
  for (const missing of requiredReviewMethods) {
    const root = reflected(requiredReviewMethods.filter((method) => method !== missing));
    const selected = [];
    assert.throws(() => visitReviewService(root, (type) => selected.push(type)), new RegExp(`ReviewService/${missing}`));
    assert.equal(selected.length, 0);
  }
  assert.throws(() => visitReviewService(new protobuf.Root(), () => {}), /no ReviewService/);
});
