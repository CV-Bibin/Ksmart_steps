import React, { useEffect, useState } from 'react';
import {
  X,
  Upload,
  FolderLock,
  Download,
  Trash2,
  Eye,
  Cloud,
  HardDrive,
  FileText,
} from 'lucide-react';
import {
  AuthUserProfile,
  ImportantFileCategory,
  ImportantFileRecord,
} from '../types/ksmart';
import {
  getImportantFileBlobUrl,
  listAllImportantFiles,
  removeImportantFile,
  saveImportantFile,
} from '../services/fileVault';

interface ImportantFilesModalProps {
  user: AuthUserProfile;
  onClose: () => void;
  onToast: (msg: string) => void;
  onCountChange?: (count: number) => void;
}

const CATEGORIES: Array<{ id: ImportantFileCategory; label: string }> = [
  { id: 'MATRIX_AND_TEMPLATES', label: 'Layer Matrix & Templates (PDF/XLSX/DWG/DXF)' },
  { id: 'REVENUE_AND_DEED', label: 'Land Tax, Possession & Deed Docs' },
  { id: 'PERMIT_AND_NOC', label: 'Owner Undertaking, GIS & NOCs' },
  { id: 'SCRUTINY_AND_APPROVALS', label: 'Scrutiny Reports & Approved Permits' },
  { id: 'OTHER', label: 'Other Important Files' },
];

function formatSize(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

export const ImportantFilesModal: React.FC<ImportantFilesModalProps> = ({
  user,
  onClose,
  onToast,
  onCountChange,
}) => {
  const [records, setRecords] = useState<ImportantFileRecord[]>([]);
  const [category, setCategory] = useState<ImportantFileCategory>('MATRIX_AND_TEMPLATES');
  const [filterCat, setFilterCat] = useState<'ALL' | ImportantFileCategory>('ALL');
  const [notes, setNotes] = useState('');
  const [search, setSearch] = useState('');
  const [uploading, setUploading] = useState(false);

  const refresh = async () => {
    const list = await listAllImportantFiles(user);
    setRecords(list);
    onCountChange?.(list.length);
  };

  useEffect(() => {
    refresh();
  }, [user.uid]);

  const handleUploadFiles = async (fileList: FileList | null) => {
    if (!fileList || fileList.length === 0) return;
    setUploading(true);
    try {
      let cloudCount = 0;
      for (const f of Array.from(fileList)) {
        const saved = await saveImportantFile(user, f, category, notes);
        if (saved.storageMode === 'FIREBASE_CLOUD') cloudCount++;
      }
      setNotes('');
      await refresh();
      onToast(
        cloudCount > 0
          ? `Stored ${fileList.length} file(s) locally + synced to Firebase Cloud Storage!`
          : `Stored ${fileList.length} file(s) safely in Local Vault (IndexedDB).`
      );
    } catch (err: any) {
      onToast(`Upload error: ${err?.message || 'Failed to save file'}`);
    } finally {
      setUploading(false);
    }
  };

  const handleOpenOrDownload = async (rec: ImportantFileRecord, download: boolean) => {
    const url = await getImportantFileBlobUrl(rec);
    if (!url) {
      onToast('File data not found locally.');
      return;
    }
    if (download) {
      const a = document.createElement('a');
      a.href = url;
      a.download = rec.name;
      a.click();
    } else {
      window.open(url, '_blank', 'noopener,noreferrer');
    }
  };

  const handleDelete = async (rec: ImportantFileRecord) => {
    if (!window.confirm(`Delete "${rec.name}" from your Important Files Vault?`)) return;
    await removeImportantFile(user, rec.id);
    await refresh();
    onToast(`Deleted "${rec.name}".`);
  };

  const visible = records.filter((r) => {
    const catOk = filterCat === 'ALL' || r.category === filterCat;
    const textOk =
      !search ||
      r.name.toLowerCase().includes(search.toLowerCase()) ||
      r.notes.toLowerCase().includes(search.toLowerCase());
    return catOk && textOk;
  });

  return (
    <div className="fixed inset-0 z-50 bg-black/80 backdrop-blur-md flex items-center justify-center p-4">
      <div className="glass-panel border border-slate-700/80 rounded-2xl w-full max-w-5xl max-h-[88vh] flex flex-col overflow-hidden shadow-2xl">
        <div className="px-6 py-4 border-b border-slate-800 flex items-center justify-between">
          <div className="flex items-center gap-2.5">
            <FolderLock className="w-5 h-5 text-emerald-400" />
            <div>
              <h2 className="text-sm font-bold text-white">Important Permit Files Vault</h2>
              <p className="text-xs text-slate-400">
                Store PDFs, AutoCAD .DWG/.DXF, Excel Layer Matrices, Land Tax Receipts, Possession Certificates, Undertakings &amp; Scrutiny Reports. Works 100% free locally (IndexedDB) and auto-syncs to Firebase Storage when Blaze + Auth are enabled.
              </p>
            </div>
          </div>
          <button onClick={onClose} className="p-1 text-slate-400 hover:text-white">
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Upload Bar */}
        <div className="p-4 bg-slate-950/70 border-b border-slate-800 grid md:grid-cols-12 gap-3 items-end text-xs">
          <label className="md:col-span-4 space-y-1">
            <span className="text-slate-400 text-[11px]">Folder / Category</span>
            <select
              value={category}
              onChange={(e) => setCategory(e.target.value as ImportantFileCategory)}
              className="w-full bg-slate-900 border border-slate-700 rounded-xl px-2.5 py-2 text-white"
            >
              {CATEGORIES.map((c) => (
                <option key={c.id} value={c.id}>{c.label}</option>
              ))}
            </select>
          </label>

          <label className="md:col-span-5 space-y-1">
            <span className="text-slate-400 text-[11px]">Optional Note / Client Tag</span>
            <input
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              placeholder="e.g. Ver 3.1 SFR PDF, Plot 142/5 Tax Receipt..."
              className="w-full bg-slate-900 border border-slate-700 rounded-xl px-3 py-2 text-white focus:outline-none focus:border-emerald-400"
            />
          </label>

          <div className="md:col-span-3">
            <label className="w-full inline-flex items-center justify-center gap-1.5 px-3 py-2 bg-gradient-to-r from-emerald-500 to-cyan-500 hover:opacity-95 text-slate-950 font-bold rounded-xl cursor-pointer">
              <Upload className="w-4 h-4" />
              {uploading ? 'Saving...' : 'Upload Any Files'}
              <input
                type="file"
                multiple
                className="hidden"
                onChange={(e) => {
                  handleUploadFiles(e.target.files);
                  e.target.value = '';
                }}
              />
            </label>
          </div>
        </div>

        {/* Filter & Search Row */}
        <div className="px-4 py-2.5 border-b border-slate-800 flex flex-wrap items-center justify-between gap-2 text-[11px]">
          <div className="flex flex-wrap gap-1">
            <button
              onClick={() => setFilterCat('ALL')}
              className={`px-2.5 py-1 rounded-lg font-medium ${
                filterCat === 'ALL' ? 'bg-cyan-500/20 text-cyan-300 border border-cyan-500/40' : 'bg-slate-900 text-slate-400 border border-slate-800'
              }`}
            >
              All ({records.length})
            </button>
            {CATEGORIES.map((c) => (
              <button
                key={c.id}
                onClick={() => setFilterCat(c.id)}
                className={`px-2.5 py-1 rounded-lg font-medium ${
                  filterCat === c.id ? 'bg-cyan-500/20 text-cyan-300 border border-cyan-500/40' : 'bg-slate-900 text-slate-400 border border-slate-800'
                }`}
              >
                {c.label.split(' (')[0]}
              </button>
            ))}
          </div>

          <input
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search filename or note..."
            className="bg-slate-950 border border-slate-700 rounded-lg px-2.5 py-1 text-xs text-white w-52 focus:outline-none focus:border-cyan-400"
          />
        </div>

        {/* Stored Files List */}
        <div className="flex-1 overflow-y-auto p-4 space-y-2 text-xs">
          {visible.length === 0 ? (
            <div className="py-12 text-center text-slate-500">
              <FileText className="w-10 h-10 mx-auto mb-2 text-slate-700" />
              No files stored in this category yet. Click <strong>Upload Any Files</strong> above to save PDFs, DWGs, DXFs, Excel matrices, or photos.
            </div>
          ) : (
            visible.map((rec) => (
              <div
                key={rec.id}
                className="bg-slate-950 border border-slate-800 hover:border-slate-700 rounded-xl p-3 flex items-center justify-between gap-3"
              >
                <div className="min-w-0 flex-1">
                  <div className="flex items-center gap-2">
                    <span className="font-semibold text-white truncate">{rec.name}</span>
                    <span className="text-[10px] font-mono text-slate-400 shrink-0">
                      {formatSize(rec.sizeBytes)}
                    </span>
                    {rec.storageMode === 'FIREBASE_CLOUD' ? (
                      <span className="inline-flex items-center gap-1 text-[10px] px-1.5 py-0.5 rounded bg-emerald-500/15 text-emerald-300 border border-emerald-500/30">
                        <Cloud className="w-3 h-3" /> Cloud + Local
                      </span>
                    ) : (
                      <span className="inline-flex items-center gap-1 text-[10px] px-1.5 py-0.5 rounded bg-cyan-500/15 text-cyan-300 border border-cyan-500/30">
                        <HardDrive className="w-3 h-3" /> Local Vault
                      </span>
                    )}
                  </div>
                  <div className="text-[11px] text-slate-400 mt-0.5 flex flex-wrap gap-2">
                    <span>{CATEGORIES.find((c) => c.id === rec.category)?.label.split(' (')[0]}</span>
                    {rec.notes && <span className="text-champagne">• {rec.notes}</span>}
                    <span className="text-slate-600">• {new Date(rec.uploadedAt).toLocaleDateString()}</span>
                  </div>
                </div>

                <div className="flex items-center gap-1.5 shrink-0">
                  <button
                    onClick={() => handleOpenOrDownload(rec, false)}
                    className="p-2 bg-slate-900 hover:bg-slate-800 text-cyan-300 rounded-lg border border-slate-800"
                    title="Open / Preview"
                  >
                    <Eye className="w-4 h-4" />
                  </button>
                  <button
                    onClick={() => handleOpenOrDownload(rec, true)}
                    className="p-2 bg-slate-900 hover:bg-slate-800 text-emerald-300 rounded-lg border border-slate-800"
                    title="Download"
                  >
                    <Download className="w-4 h-4" />
                  </button>
                  <button
                    onClick={() => handleDelete(rec)}
                    className="p-2 bg-slate-900 hover:bg-rose-950/60 text-rose-400 rounded-lg border border-slate-800"
                    title="Delete"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                </div>
              </div>
            ))
          )}
        </div>
      </div>
    </div>
  );
};
