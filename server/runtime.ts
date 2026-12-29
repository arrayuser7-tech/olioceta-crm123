import { AsyncLocalStorage } from 'node:async_hooks';

export type RuntimeKind = 'node' | 'cloudflare';
type WaitUntilFn = (promise: Promise<unknown>) => void;

let runtimeKind: RuntimeKind = 'node';
let fallbackWaitUntil: WaitUntilFn | null = null;
const waitUntilStorage = new AsyncLocalStorage<WaitUntilFn>();

export function setRuntimeKind(kind: RuntimeKind): void {
  runtimeKind = kind;
}

export function isCloudflareRuntime(): boolean {
  return runtimeKind === 'cloudflare';
}

export function setWaitUntilFallback(fn: WaitUntilFn): void {
  fallbackWaitUntil = fn;
}

export function runWithWaitUntil<T>(fn: WaitUntilFn, cb: () => T): T {
  return waitUntilStorage.run(fn, cb);
}

export function scheduleBackground(promise: Promise<unknown>): void {
  const safe = promise.catch((err) => {
    console.error('[BackgroundTask] Unhandled error:', err);
  });
  const active = waitUntilStorage.getStore() ?? fallbackWaitUntil;
  if (active) {
    active(safe);
  }
}
