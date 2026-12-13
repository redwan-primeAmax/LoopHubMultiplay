export const BASE_PATH = (process.env.NEXT_PUBLIC_BASE_PATH || '').replace(/\/+$/, '');

export function withBasePath(path: string): string {
  if (!path) return BASE_PATH ? `${BASE_PATH}/` : '/';
  if (/^(https?:|data:|blob:|mailto:|#)/i.test(path)) return path;
  const normalized = path.startsWith('/') ? path : `/${path}`;
  if (!BASE_PATH) return normalized;
  if (
    normalized === BASE_PATH ||
    normalized.startsWith(`${BASE_PATH}/`) ||
    normalized.startsWith(`${BASE_PATH}?`)
  ) {
    return normalized;
  }
  if (normalized === '/') return `${BASE_PATH}/`;
  return `${BASE_PATH}${normalized}`;
}
