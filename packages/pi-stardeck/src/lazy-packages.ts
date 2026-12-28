export const LAZY_PACKAGES_STATUS_KEY = 'lazy-packages';

export type LazyPackagesState = 'loading' | 'loaded' | 'errors';

export type LazyPackagesEvent =
  | { type: 'session_start'; configured: boolean }
  | { type: 'resources_discover' }
  | { type: 'status'; text: string | undefined };

export function lazyPackagesConfigured(settings: unknown): boolean {
  const { lazyPackages } = (settings ?? {}) as { lazyPackages?: unknown };
  return Array.isArray(lazyPackages) && lazyPackages.length > 0;
}

export function lazyPackagesStatus(
  text: string | undefined,
): 'loading' | 'errors' | undefined {
  if (text === undefined) return undefined;
  if (/^[1-9]\d* failed\b/u.test(text)) return 'errors';
  if (/^loading\b/u.test(text)) return 'loading';
  return undefined;
}

export function reduceLazyPackages(
  state: LazyPackagesState | undefined,
  event: LazyPackagesEvent,
): LazyPackagesState | undefined {
  switch (event.type) {
    case 'session_start':
      return event.configured ? 'loading' : undefined;
    case 'resources_discover':
      return state === 'loading' ? 'loaded' : state;
    case 'status':
      return lazyPackagesStatus(event.text) ?? state;
  }
}
