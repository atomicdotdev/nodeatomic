import type { MethodContract } from './contract.mjs';
import type { LoadedRuntime } from './loader.mjs';

export interface RuntimeClientOptions {
  methods: Readonly<Record<string, Readonly<MethodContract>>>;
  alternatives?: Readonly<Record<string, readonly string[]>>;
  load?: () => LoadedRuntime;
}
export interface RuntimeClient {
  call(method: string, request: Uint8Array): Promise<Uint8Array>;
  requireReviewSupport(): void;
}
export function createRuntimeClient(options: RuntimeClientOptions): RuntimeClient;
