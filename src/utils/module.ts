import { createRequire } from 'node:module';

export const requireModule = createRequire(__filename);

export function resolveModule(request: string, resolveRoot?: string): string {
  return resolveRoot
    ? requireModule.resolve(request, { paths: [resolveRoot] })
    : requireModule.resolve(request);
}
