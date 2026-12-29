import { ContractIndex, readContract } from './contract.mjs';
import { AtomicRuntimeError, loadRuntime } from './loader.mjs';

const reviewPrefix = '/atomic.ReviewService/';
const reviewMethods = [
  'GenerateReview', 'RenderReview', 'PrepareSourceReview', 'FindSourceReviews', 'GetReview',
  'InspectReviews', 'OpenReview', 'ApproveReview', 'CancelReviewJob',
].map((name) => `${reviewPrefix}${name}`);

class MethodContractMismatch extends AtomicRuntimeError {
  constructor(method) {
    super('ATOMIC_RUNTIME_CONTRACT', `The installed Atomic runtime does not implement a compatible protobuf contract for ${method}. Update Atomic and fully restart the consuming process.`);
  }
}

function reviewUnsupported(version, cause) {
  const installed = version ? `Atomic ${version}` : 'unknown';
  const error = new Error(`Reviews require Atomic 0.23.0 or later. Installed runtime: ${installed}. Upgrade Atomic and fully restart the consuming process.`, { cause });
  error.code = 'ATOMIC_FEATURE_UNSUPPORTED';
  error.feature = 'reviews';
  error.minimumVersion = '0.23.0';
  if (version) error.installedVersion = version;
  return error;
}

/** One lazy consumer instance, using method contracts compiled at build time.
 * Successfully loaded libraries survive an unsupported optional feature.
 * No generated imports: the matcher can also be exercised without codegen.
 */
export function createRuntimeClient({ methods, alternatives = {}, load = loadRuntime }) {
  let loaded;
  let reviewFailure;
  let reviewsSupported = false;
  const supportedMethods = new Set();

  function runtime() {
    if (!loaded) {
      const result = load();
      const index = new ContractIndex(readContract(result.descriptor));
      loaded = { ...result, index };
    }
    return loaded;
  }

  function requireMethod(current, method) {
    if (supportedMethods.has(method)) return;
    const wanted = methods[method];
    const actual = wanted ? current.index.method(method) : undefined;
    if (!wanted?.unary || !actual?.unary || (wanted.fingerprint !== actual.fingerprint &&
      !alternatives[method]?.includes(actual.fingerprint))) {
      throw new MethodContractMismatch(method);
    }
    supportedMethods.add(method);
  }

  function requireReviewSupport() {
    const current = runtime(); // integrity/load/schema errors are never feature absence
    if (reviewsSupported) return;
    if (reviewFailure) throw reviewFailure;
    try {
      for (const method of reviewMethods) requireMethod(current, method);
    } catch (error) {
      if (!(error instanceof MethodContractMismatch)) throw error;
      reviewFailure = reviewUnsupported(current.manifest?.version, error);
      throw reviewFailure;
    }
    reviewsSupported = true;
  }

  async function call(method, request) {
    if (typeof method !== 'string' || !(request instanceof Uint8Array)) {
      throw new TypeError('call requires a method string and protobuf request bytes');
    }
    const current = runtime();
    // A caller bypassing AtomicRepository must still satisfy the complete review
    // lifecycle before even a read/preview can reach an incompatible backend.
    if (method.startsWith(reviewPrefix)) requireReviewSupport();
    requireMethod(current, method);
    const bytes = Buffer.isBuffer(request) ? request :
      Buffer.from(request.buffer, request.byteOffset, request.byteLength);
    return current.addon.call(method, bytes);
  }

  return { call, requireReviewSupport };
}
