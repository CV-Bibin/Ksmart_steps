import React, { useState } from 'react';
import { X, Upload, Layers, CheckCircle2, Home, Building2, FolderKanban } from 'lucide-react';
import { AuthUserProfile, SampleSlotKey, StoredSampleBlueprint } from '../types/ksmart';
import { parseDxfFile } from '../engines/dxfAnalyzer';
import { extractBlueprintFromSampleDxf, storeSampleBlueprint } from '../services/sampleVault';

interface SampleVaultModalProps {
  user: AuthUserProfile;
  vault: Partial<Record<SampleSlotKey, StoredSampleBlueprint>>;
  onVaultUpdated: (next: Partial<Record<SampleSlotKey, StoredSampleBlueprint>>) => void;
  onClose: () => void;
  onToast: (msg: string) => void;
}

const SLOTS: Array<{ key: SampleSlotKey; title: string; desc: string; icon: React.ReactNode }> = [
  {
    key: 'RESIDENTIAL_SFR',
    title: 'Residential (SFR) Sample .DXF',
    desc: 'Official K-SMART Single Family Residential sample drawing',
    icon: <Home className="w-4 h-4 text-cyan-400" />,
  },
  {
    key: 'COMMERCIAL_GENERAL',
    title: 'Commercial / Apartment (General) .DXF',
    desc: 'Official K-SMART General / Commercial cum Apartment sample',
    icon: <Building2 className="w-4 h-4 text-champagne" />,
  },
  {
    key: 'OTHER_CUSTOM',
    title: 'Other / Custom Category .DXF',
    desc: 'Hospital, Industrial, Subdivision, or office template',
    icon: <FolderKanban className="w-4 h-4 text-violet-400" />,
  },
];

const ACI_DOT: Record<number, string> = {
  1: '#f43f5e', 2: '#facc15', 3: '#34d399', 4: '#22d3ee', 5: '#60a5fa',
  6: '#e879f9', 7: '#e2e8f0', 8: '#94a3b8', 25: '#fb923c', 30: '#f59e0b',
};

export const SampleVaultModal: React.FC<SampleVaultModalProps> = ({
  user,
  vault,
  onVaultUpdated,
  onClose,
  onToast,
}) => {
  const [activeSlot, setActiveSlot] = useState<SampleSlotKey>('RESIDENTIAL_SFR');
  const [search, setSearch] = useState('');
  const [err, setErr] = useState('');

  const selectedSample = vault[activeSlot];

  const handleUploadSample = (slot: SampleSlotKey, label: string, e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setErr('');

    if (file.name.toLowerCase().endsWith('.dwg')) {
      setErr('Please save the official sample as "AutoCAD 2018 DXF (*.dxf)" in AutoCAD first, then upload the .dxf here.');
      return;
    }

    const reader = new FileReader();
    reader.onload = async () => {
      try {
        const text = String(reader.result || '');
        const parsed = parseDxfFile(file.name, text);
        const bp = extractBlueprintFromSampleDxf(slot, label, parsed);
        const mode = await storeSampleBlueprint(user, bp, text);
        onVaultUpdated({ ...vault, [slot]: bp });
        setActiveSlot(slot);
        onToast(
          `Stored "${file.name}" in Sample Vault (${mode}) — extracted ${bp.layers.length} exact layers & ${bp.planInfoKeys.length} PLANINFO keys!`
        );
      } catch (ex: any) {
        setErr(ex?.message || 'Could not read sample DXF.');
      }
    };
    reader.readAsText(file);
  };

  const filteredLayers = (selectedSample?.layers || []).filter((l) =>
    l.layerName.toLowerCase().includes(search.toLowerCase())
  );

  return (
    <div className="fixed inset-0 z-50 bg-black/80 backdrop-blur-md flex items-center justify-center p-4">
      <div className="glass-panel border border-slate-700/80 rounded-2xl w-full max-w-5xl max-h-[88vh] flex flex-col overflow-hidden shadow-2xl">
        <div className="px-6 py-4 border-b border-slate-800 flex items-center justify-between">
          <div>
            <h2 className="text-sm font-bold text-white flex items-center gap-2">
              <Layers className="w-4 h-4 text-cyan-400" />
              Official K-SMART Sample Drawing Vault (Residential, Commercial &amp; Other)
            </h2>
            <p className="text-xs text-slate-400 mt-0.5">
              Upload your official K-SMART sample .DXF files once. The app automatically extracts every exact Layer Name, ACI Color, Entity Type, and PLANINFO key — and compares all future client drawings against them!
            </p>
          </div>
          <button onClick={onClose} className="p-1 text-slate-400 hover:text-white">
            <X className="w-5 h-5" />
          </button>
        </div>

        {err && (
          <div className="mx-6 mt-4 bg-rose-950/50 border border-rose-500/40 rounded-xl p-3 text-xs text-rose-200">
            {err}
          </div>
        )}

        <div className="flex-1 min-h-0 grid md:grid-cols-3 divide-x divide-slate-800 overflow-hidden">
          {/* Left: 3 Sample Slots */}
          <div className="p-4 space-y-3 overflow-y-auto">
            {SLOTS.map((sl) => {
              const saved = vault[sl.key];
              const isSelected = activeSlot === sl.key;
              return (
                <div
                  key={sl.key}
                  onClick={() => setActiveSlot(sl.key)}
                  className={`p-3.5 rounded-xl border cursor-pointer transition space-y-2 ${
                    isSelected
                      ? 'bg-cyan-950/35 border-cyan-500/60'
                      : 'bg-slate-950/80 border-slate-800 hover:border-slate-700'
                  }`}
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="flex items-center gap-2">
                      {sl.icon}
                      <span className="text-xs font-bold text-white">{sl.title}</span>
                    </div>
                    {saved && <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" />}
                  </div>
                  <p className="text-[11px] text-slate-400">{sl.desc}</p>
                  {saved ? (
                    <div className="text-[10px] font-mono text-emerald-300 bg-emerald-950/30 border border-emerald-500/25 rounded-lg p-2">
                      <div className="truncate">{saved.fileName}</div>
                      <div className="text-slate-400 mt-0.5">
                        {saved.layers.length} layers • {saved.planInfoKeys.length} PLANINFO keys
                      </div>
                    </div>
                  ) : (
                    <div className="text-[10px] text-slate-500 italic">No sample uploaded yet</div>
                  )}
                  <label
                    onClick={(e) => e.stopPropagation()}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-slate-800 hover:bg-slate-700 text-cyan-300 text-[11px] font-semibold rounded-lg cursor-pointer"
                  >
                    <Upload className="w-3.5 h-3.5" />
                    {saved ? 'Replace Sample .DXF' : 'Upload Sample .DXF'}
                    <input
                      type="file"
                      accept=".dxf,.dwg"
                      className="hidden"
                      onChange={(e) => handleUploadSample(sl.key, sl.title, e)}
                    />
                  </label>
                </div>
              );
            })}
          </div>

          {/* Right: Extracted Exact Layer Names, ACI Colors, Entity Types Table */}
          <div className="md:col-span-2 p-4 flex flex-col min-h-0">
            {!selectedSample ? (
              <div className="flex-1 flex flex-col items-center justify-center text-center p-6 text-xs text-slate-400">
                <Layers className="w-10 h-10 text-slate-700 mb-3" />
                <div className="font-semibold text-slate-200 mb-1">No Sample Stored in This Slot Yet</div>
                <p className="max-w-sm">
                  Upload your official K-SMART sample <span className="font-mono text-cyan-400">.dxf</span> on the left to inspect every exact layer name, AutoCAD Index Color (ACI), entity type (LINE vs LWPOLYLINE), and PLANINFO keys.
                </p>
              </div>
            ) : (
              <>
                <div className="flex items-center justify-between gap-3 mb-3">
                  <div>
                    <div className="text-xs font-bold text-white">{selectedSample.fileName}</div>
                    <div className="text-[11px] text-slate-400">
                      {selectedSample.layers.length} layers • {selectedSample.totalEntities} entities • {selectedSample.planInfoKeys.length} PLANINFO keys
                    </div>
                  </div>
                  <input
                    value={search}
                    onChange={(e) => setSearch(e.target.value)}
                    placeholder="Filter layer name..."
                    className="bg-slate-950 border border-slate-700 rounded-lg px-2.5 py-1.5 text-xs text-white w-52 focus:outline-none focus:border-cyan-400"
                  />
                </div>

                <div className="flex-1 overflow-y-auto border border-slate-800 rounded-xl bg-slate-950">
                  <table className="w-full text-left text-[11px]">
                    <thead className="sticky top-0 bg-slate-900 border-b border-slate-800 text-slate-400">
                      <tr>
                        <th className="py-2 px-3">Exact Layer Name</th>
                        <th className="py-2 px-2">ACI Color</th>
                        <th className="py-2 px-2">Entity Types</th>
                        <th className="py-2 px-2">Closed?</th>
                        <th className="py-2 px-2 text-right">Count</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-800/60 font-mono">
                      {filteredLayers.map((ly) => (
                        <tr key={ly.layerName} className="hover:bg-slate-900/60">
                          <td className="py-1.5 px-3 text-cyan-200">{ly.layerName}</td>
                          <td className="py-1.5 px-2">
                            <span className="inline-flex items-center gap-1.5">
                              <span
                                className="w-2.5 h-2.5 rounded-sm inline-block"
                                style={{ backgroundColor: ACI_DOT[ly.aciColor] || '#cbd5e1' }}
                              />
                              {ly.aciColor}
                            </span>
                          </td>
                          <td className="py-1.5 px-2 text-slate-300">
                            {ly.entityTypes.join(', ') || '—'}
                          </td>
                          <td className="py-1.5 px-2 text-emerald-400">
                            {ly.hasClosedPolylines ? 'Closed' : 'Open/Line'}
                          </td>
                          <td className="py-1.5 px-2 text-right text-slate-400">{ly.entityCount}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
