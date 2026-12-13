import { createRequire } from 'node:module';

export const requireModule = createRequire(import.meta.url);

export function resolveModule(request: string, resolveRoot?: string): string {
  return resolveRoot
    ? requireModule.resolve(request, { paths: [resolveRoot] })
    : requireModule.resolve(request);
}
