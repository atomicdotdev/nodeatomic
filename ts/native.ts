import protocol from './generated/proto.cjs';
import { consumerMethods, alternateMethodContracts } from './generated/runtime-contract.js';
import { createRuntimeClient } from './runtime/compatibility.mjs';

/** Codecs/types generated from the installed addon, not a separate schema. */
export const proto = protocol.atomic;

// Importing codecs/the public API does not require an Atomic installation.
// The client verifies and parses a runtime once, then gates each method closure.
const runtime = createRuntimeClient({ methods: consumerMethods, alternatives: alternateMethodContracts });

/** Invoke a compatible local unary method without sockets or subprocesses. */
export const call = runtime.call;

/** Validate the complete native review lifecycle without issuing any RPC. */
export const requireReviewSupport = runtime.requireReviewSupport;
