/** Largest side <= max, never upscales. */
export function fitSize(w, h, max = 1024) {
  if (!(w > 0) || !(h > 0)) return { w: 0, h: 0 };
  const k = Math.min(1, max / Math.max(w, h)); return { w: Math.round(w * k), h: Math.round(h * k) };
}
/** Browser only: resize a File to JPEG. Returns { dataUrl, base64, mimeType }. Nothing is stored. */
export async function resizeToJpeg(file, max = 1024, quality = 0.72) {
  if (!file || !/^image\//.test(file.type || '')) throw new Error('not_image');
  const url = URL.createObjectURL(file);
  try {
    const img = await new Promise((res, rej) => { const i = new Image(); i.onload = () => res(i); i.onerror = () => rej(new Error('decode')); i.src = url; });
    const { w, h } = fitSize(img.naturalWidth, img.naturalHeight, max); if (!w) throw new Error('decode');
    const c = document.createElement('canvas'); c.width = w; c.height = h; c.getContext('2d').drawImage(img, 0, 0, w, h);
    const dataUrl = c.toDataURL('image/jpeg', quality);
    return { dataUrl, base64: dataUrl.split(',')[1], mimeType: 'image/jpeg' };
  } finally { URL.revokeObjectURL(url); }
}
