import { supabase, errorMessage } from './supabase';
import { ALLOWED_UPLOAD, MAX_UPLOAD_MB, STORAGE_BUCKET } from './constants';
import { safeFileName } from './utils';
import type { DocumentRow, DocumentType } from './types';

const SIGNED_URL_SECONDS = 300; // 5 minit

export function validateFile(file: File) {
  if (!ALLOWED_UPLOAD.includes(file.type)) throw new Error('Jenis fail tidak dibenarkan (JPG, PNG, WEBP atau PDF sahaja).');
  if (file.size > MAX_UPLOAD_MB * 1024 * 1024) throw new Error(`Saiz fail melebihi ${MAX_UPLOAD_MB}MB.`);
}

/** Kecilkan gambar besar sebelum muat naik (jimat storan & mempercepat PDF). */
async function compressImage(file: File, maxSide = 1600): Promise<File> {
  if (!file.type.startsWith('image/') || file.size < 600 * 1024) return file;
  try {
    const bmp = await createImageBitmap(file);
    const scale = Math.min(1, maxSide / Math.max(bmp.width, bmp.height));
    const canvas = document.createElement('canvas');
    canvas.width = Math.round(bmp.width * scale);
    canvas.height = Math.round(bmp.height * scale);
    canvas.getContext('2d')!.drawImage(bmp, 0, 0, canvas.width, canvas.height);
    const blob: Blob | null = await new Promise((r) => canvas.toBlob(r, 'image/jpeg', 0.82));
    if (!blob) return file;
    return new File([blob], file.name.replace(/\.\w+$/, '.jpg'), { type: 'image/jpeg' });
  } catch {
    return file;
  }
}

export interface UploadTarget {
  unitId?: string | null;
  reportId?: string | null;
  studentId?: string | null;
  achievementId?: string | null;
  docType: DocumentType;
  caption?: string;
}

/**
 * Laluan mengikut polisi Storage:
 *  units/{unit}/reports/{report}/...  |  units/{unit}/docs/...  |  students/{student}/{unit}/...
 */
function buildPath(t: UploadTarget, fileName: string) {
  const stamp = `${Date.now()}-${crypto.randomUUID().slice(0, 8)}-${safeFileName(fileName)}`;
  if (t.studentId) {
    if (!t.unitId) throw new Error('Unit diperlukan untuk sijil murid');
    return `students/${t.studentId}/${t.unitId}/${stamp}`;
  }
  if (!t.unitId) throw new Error('Unit diperlukan');
  if (t.reportId) return `units/${t.unitId}/reports/${t.reportId}/${stamp}`;
  return `units/${t.unitId}/docs/${stamp}`;
}

export async function uploadDocument(file: File, target: UploadTarget): Promise<DocumentRow> {
  validateFile(file);
  const f = await compressImage(file);
  const path = buildPath(target, f.name);
  const up = await supabase.storage.from(STORAGE_BUCKET).upload(path, f, { contentType: f.type, upsert: false });
  if (up.error) throw new Error(errorMessage(up.error));
  const { data, error } = await supabase.from('documents').insert({
    unit_id: target.unitId ?? null,
    report_id: target.reportId ?? null,
    student_id: target.studentId ?? null,
    achievement_id: target.achievementId ?? null,
    doc_type: target.docType,
    storage_path: path,
    file_name: file.name,
    mime_type: f.type,
    size_bytes: f.size,
    caption: target.caption ?? null,
  }).select().single();
  if (error) {
    await supabase.storage.from(STORAGE_BUCKET).remove([path]);
    throw new Error(errorMessage(error));
  }
  return data as DocumentRow;
}

export async function deleteDocument(doc: Pick<DocumentRow, 'id' | 'storage_path'>) {
  const { error } = await supabase.from('documents').delete().eq('id', doc.id);
  if (error) throw new Error(errorMessage(error));
  await supabase.storage.from(STORAGE_BUCKET).remove([doc.storage_path]);
}

/** Signed URL bertempoh terhad; kebenaran disemak oleh polisi Storage di server. */
export async function signedUrl(path: string, download?: string | boolean): Promise<string> {
  const { data, error } = await supabase.storage.from(STORAGE_BUCKET)
    .createSignedUrl(path, SIGNED_URL_SECONDS, download ? { download } : undefined);
  if (error || !data) throw new Error(errorMessage(error));
  return data.signedUrl;
}

export async function signedUrls(paths: string[]): Promise<Record<string, string>> {
  if (!paths.length) return {};
  const { data, error } = await supabase.storage.from(STORAGE_BUCKET).createSignedUrls(paths, SIGNED_URL_SECONDS);
  if (error) throw new Error(errorMessage(error));
  const out: Record<string, string> = {};
  data?.forEach((d) => { if (d.path && d.signedUrl) out[d.path] = d.signedUrl; });
  return out;
}

/** Muat turun gambar dari storan sebagai dataURL (untuk PDF). */
export async function imageDataUrl(path: string): Promise<string | null> {
  const { data, error } = await supabase.storage.from(STORAGE_BUCKET).download(path);
  if (error || !data) return null;
  return blobToDataUrl(data);
}

export function blobToDataUrl(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const r = new FileReader();
    r.onload = () => resolve(r.result as string);
    r.onerror = reject;
    r.readAsDataURL(blob);
  });
}
