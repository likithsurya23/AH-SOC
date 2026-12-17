export function isSkiaViewApiReady(): boolean {
  const skiaViewApi = (
    globalThis as { SkiaViewApi?: { allocateNativeId?: unknown } }
  ).SkiaViewApi;
  return typeof skiaViewApi?.allocateNativeId === 'function';
}
