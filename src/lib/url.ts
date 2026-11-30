export function externalHttpUrl(value?: string): string | undefined {
  const input = value?.trim();
  if (!input || !/^https?:\/\//i.test(input)) return undefined;

  try {
    const url = new URL(input);
    if (!url.username && !url.password) return url.href;
  } catch {
    return undefined;
  }
}
