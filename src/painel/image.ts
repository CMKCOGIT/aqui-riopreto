import { sb } from './sb';

/**
 * Reduz a imagem no navegador antes de subir: no máximo 1920 px de largura, WebP ~85%.
 * Uma foto de celular de 4 MB costuma virar 250–400 KB.
 */
export async function compressImage(file: File, maxW = 1920): Promise<Blob> {
  if (!/^image\/(jpeg|png|webp|avif)$/.test(file.type)) return file;
  try {
    const bmp = await createImageBitmap(file);
    const scale = Math.min(1, maxW / bmp.width);
    const w = Math.round(bmp.width * scale);
    const hgt = Math.round(bmp.height * scale);
    const canvas = document.createElement('canvas');
    canvas.width = w;
    canvas.height = hgt;
    canvas.getContext('2d')!.drawImage(bmp, 0, 0, w, hgt);
    bmp.close();
    const blob = await new Promise<Blob | null>((r) => canvas.toBlob(r, 'image/webp', 0.85));
    return blob && blob.size < file.size ? blob : file;
  } catch {
    return file;
  }
}

/** Sobe para o bucket "midia" e devolve a URL pública. */
export async function uploadImage(file: Blob, folder = 'capas'): Promise<string> {
  const now = new Date();
  const ext = file.type === 'image/webp' ? 'webp' : file.type === 'image/png' ? 'png' : file.type === 'image/avif' ? 'avif' : file.type === 'image/gif' ? 'gif' : 'jpg';
  const path = `${folder}/${now.getFullYear()}/${String(now.getMonth() + 1).padStart(2, '0')}/${crypto.randomUUID()}.${ext}`;
  const { error } = await sb().storage.from('midia').upload(path, file, { contentType: file.type || 'image/jpeg', cacheControl: '31536000', upsert: false });
  if (error) throw error;
  return sb().storage.from('midia').getPublicUrl(path).data.publicUrl;
}

export const MAX_UPLOAD = 5 * 1024 * 1024;
