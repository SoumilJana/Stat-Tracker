/** Loaded with CORS so the card can still be exported; anything that fails is left off. */
export function loadImage(url: string | null | undefined): Promise<HTMLImageElement | null> {
  if (!url) return Promise.resolve(null);
  return new Promise(resolve => {
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => resolve(img);
    img.onerror = () => resolve(null);
    img.src = url;
  });
}

/** A separate address, so a cached non-CORS copy of the avatar can't block the export. */
export const uncached = (url: string | null | undefined) =>
  url && !url.startsWith('data:') ? `${url}${url.includes('?') ? '&' : '?'}card=1` : url;

/** Opens the share sheet with the card image, or downloads it where files can't be shared. */
export async function shareCardImage(file: File): Promise<'shared' | 'cancelled' | 'downloaded'> {
  if (navigator.share && navigator.canShare?.({ files: [file] })) {
    try {
      await navigator.share({ files: [file] });
      return 'shared';
    } catch (err) {
      if (err instanceof DOMException && err.name === 'AbortError') return 'cancelled';
      console.error('Card share failed:', err);
    }
  }
  const url = URL.createObjectURL(file);
  const link = document.createElement('a');
  link.href = url;
  link.download = file.name;
  link.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
  return 'downloaded';
}
