import { useRef, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { toast } from 'sonner';
import { FileText, ImagePlus, Trash2, Download } from 'lucide-react';
import { supabase, must } from '@/lib/supabase';
import { deleteDocument, signedUrl, signedUrls, uploadDocument } from '@/lib/storage';
import type { DocumentRow, DocumentType } from '@/lib/types';
import { Button, EmptyState, Select, Spinner } from './ui';
import { DOC_TYPE_LABEL } from '@/lib/constants';
import { formatDate } from '@/lib/utils';

/** Galeri gambar & dokumen. Fail dipaparkan melalui signed URL bertempoh 5 minit. */
export default function DocumentGallery({ unitId, reportId, studentId, types, canEdit = true, compact }: {
  unitId: string; reportId?: string; studentId?: string; types?: DocumentType[]; canEdit?: boolean; compact?: boolean;
}) {
  const fileRef = useRef<HTMLInputElement>(null);
  const [docType, setDocType] = useState<DocumentType>(types?.[0] ?? 'gambar_aktiviti');
  const [busy, setBusy] = useState(false);

  const q = useQuery({
    queryKey: ['documents', unitId, reportId ?? null, studentId ?? null],
    queryFn: async () => {
      let qq = supabase.from('documents').select('*').eq('unit_id', unitId).order('created_at', { ascending: false });
      if (reportId) qq = qq.eq('report_id', reportId);
      if (studentId) qq = qq.eq('student_id', studentId);
      let rows = must(await qq) as DocumentRow[];
      if (types) rows = rows.filter((r) => types.includes(r.doc_type));
      const urls = await signedUrls(rows.filter((r) => r.mime_type?.startsWith('image/')).map((r) => r.storage_path));
      return { rows, urls };
    },
    staleTime: 4 * 60_000,
  });

  const upload = async (files: FileList | null) => {
    if (!files?.length) return;
    setBusy(true);
    let ok = 0;
    for (const f of Array.from(files)) {
      try {
        await uploadDocument(f, { unitId, reportId, studentId, docType });
        ok++;
      } catch (e) { toast.error(`${f.name}: ${(e as Error).message}`); }
    }
    setBusy(false);
    if (fileRef.current) fileRef.current.value = '';
    if (ok) { toast.success(`${ok} fail dimuat naik`); q.refetch(); }
  };

  const open = async (d: DocumentRow) => {
    try { window.open(await signedUrl(d.storage_path, d.file_name), '_blank', 'noopener'); } catch (e) { toast.error((e as Error).message); }
  };
  const remove = async (d: DocumentRow) => {
    if (!confirm(`Padam ${d.file_name}?`)) return;
    try { await deleteDocument(d); q.refetch(); } catch (e) { toast.error((e as Error).message); }
  };

  return (
    <div>
      {canEdit && (
        <div className="mb-4 flex flex-wrap items-center gap-2">
          {(!types || types.length > 1) && (
            <Select value={docType} onChange={(e) => setDocType(e.target.value as DocumentType)} className="w-48">
              {(types ?? (['gambar_aktiviti', 'dokumen', 'sijil'] as DocumentType[])).filter((t) => t !== 'sijil' || studentId).map((t) => <option key={t} value={t}>{DOC_TYPE_LABEL[t]}</option>)}
            </Select>
          )}
          <input ref={fileRef} type="file" multiple accept="image/jpeg,image/png,image/webp,application/pdf" className="hidden" onChange={(e) => upload(e.target.files)} />
          <Button variant="gold" loading={busy} icon={<ImagePlus className="h-4 w-4" />} onClick={() => fileRef.current?.click()}>Muat Naik</Button>
          <span className="text-xs text-slate-500">JPG/PNG/WEBP/PDF, maks 10MB. Gambar besar dikecilkan automatik.</span>
        </div>
      )}
      {q.isLoading ? <Spinner /> : !q.data?.rows.length ? (
        <EmptyState title="Tiada fail" description={canEdit ? 'Muat naik gambar aktiviti atau dokumen.' : undefined} />
      ) : (
        <div className={compact ? 'grid grid-cols-3 gap-2 sm:grid-cols-4' : 'grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4'}>
          {q.data.rows.map((d) => (
            <div key={d.id} className="group relative overflow-hidden rounded-lg border border-slate-200 bg-slate-50">
              {d.mime_type?.startsWith('image/') && q.data.urls[d.storage_path] ? (
                <img src={q.data.urls[d.storage_path]} alt={d.caption ?? d.file_name} className="aspect-[4/3] w-full cursor-pointer object-cover" onClick={() => open(d)} loading="lazy" />
              ) : (
                <button onClick={() => open(d)} className="flex aspect-[4/3] w-full flex-col items-center justify-center gap-2 text-pitch-700">
                  <FileText className="h-8 w-8" /><span className="px-2 text-center text-xs">{d.file_name}</span>
                </button>
              )}
              <div className="flex items-center justify-between px-2 py-1.5 text-[11px] text-slate-500">
                <span>{DOC_TYPE_LABEL[d.doc_type]} · {formatDate(d.created_at)}</span>
                <span className="flex gap-1">
                  <button onClick={() => open(d)} title="Muat turun"><Download className="h-3.5 w-3.5" /></button>
                  {canEdit && <button onClick={() => remove(d)} title="Padam" className="text-rose-600"><Trash2 className="h-3.5 w-3.5" /></button>}
                </span>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
