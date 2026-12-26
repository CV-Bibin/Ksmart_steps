import React, { useEffect, useRef, useState } from 'react';
import { Eye, EyeOff, Maximize2, ZoomIn, ZoomOut, Layers, Crosshair } from 'lucide-react';
import { ParsedDrawing } from '../types/ksmart';

interface CadCanvasViewerProps {
  drawing: ParsedDrawing | null;
  highlightedHandles: string[];
  onDropFile?: (file: File) => void;
}

const ACI_HEX: Record<number, string> = {
  1: '#f43f5e',
  2: '#facc15',
  3: '#34d399',
  4: '#22d3ee',
  5: '#60a5fa',
  6: '#e879f9',
  7: '#e2e8f0',
  8: '#94a3b8',
  25: '#fb923c',
  30: '#f59e0b',
};

export const CadCanvasViewer: React.FC<CadCanvasViewerProps> = ({
  drawing,
  highlightedHandles,
  onDropFile,
}) => {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const containerRef = useRef<HTMLDivElement | null>(null);
  const [zoom, setZoom] = useState(1);
  const [pan, setPan] = useState({ x: 0, y: 0 });
  const [dragging, setDragging] = useState(false);
  const [dragStart, setDragStart] = useState({ x: 0, y: 0 });
  const [hiddenLayers, setHiddenLayers] = useState<Set<string>>(new Set());
  const [showLayerDrawer, setShowLayerDrawer] = useState(false);
  const [showVertices, setShowVertices] = useState(true);
  const [isDragOver, setIsDragOver] = useState(false);

  const resetView = () => {
    setZoom(1);
    setPan({ x: 0, y: 0 });
  };

  useEffect(() => {
    resetView();
    setHiddenLayers(new Set());
  }, [drawing?.fileName]);

  // Native non-passive wheel listener -> eliminates Chrome "passive event listener" error!
  useEffect(() => {
    const el = containerRef.current;
    if (!el) return;
    const handleWheel = (e: WheelEvent) => {
      e.preventDefault();
      const factor = e.deltaY < 0 ? 1.15 : 0.87;
      setZoom((z) => Math.max(0.15, Math.min(30, z * factor)));
    };
    el.addEventListener('wheel', handleWheel, { passive: false });
    return () => el.removeEventListener('wheel', handleWheel);
  }, []);

  useEffect(() => {
    const canvas = canvasRef.current;
    const container = containerRef.current;
    if (!canvas || !container) return;

    const dpr = window.devicePixelRatio || 1;
    const width = container.clientWidth;
    const height = container.clientHeight;
    canvas.width = width * dpr;
    canvas.height = height * dpr;
    canvas.style.width = `${width}px`;
    canvas.style.height = `${height}px`;

    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.fillStyle = '#05080f';
    ctx.fillRect(0, 0, width, height);

    const gridStep = 28;
    ctx.strokeStyle = 'rgba(30, 45, 72, 0.30)';
    ctx.lineWidth = 1;
    for (let gx = pan.x % gridStep; gx < width; gx += gridStep) {
      ctx.beginPath();
      ctx.moveTo(gx, 0);
      ctx.lineTo(gx, height);
      ctx.stroke();
    }
    for (let gy = pan.y % gridStep; gy < height; gy += gridStep) {
      ctx.beginPath();
      ctx.moveTo(0, gy);
      ctx.lineTo(width, gy);
      ctx.stroke();
    }

    if (!drawing) return;

    const { minX, minY, maxX, maxY } = drawing.bbox;
    const dw = Math.max(1, maxX - minX);
    const dh = Math.max(1, maxY - minY);
    const pad = 48;
    const baseScale = Math.min((width - pad * 2) / dw, (height - pad * 2) / dh);
    const scale = baseScale * zoom;

    const cx = (minX + maxX) / 2;
    const cy = (minY + maxY) / 2;

    const toScreen = (x: number, y: number) => ({
      sx: width / 2 + (x - cx) * scale + pan.x,
      sy: height / 2 - (y - cy) * scale + pan.y,
    });

    const hlSet = new Set(highlightedHandles);
    const ordered = [
      ...drawing.entities.filter((e) => !hlSet.has(e.handle)),
      ...drawing.entities.filter((e) => hlSet.has(e.handle)),
    ];

    for (const ent of ordered) {
      if (hiddenLayers.has(ent.layer)) continue;
      const isHighlighted = hlSet.has(ent.handle);
      const strokeColor = isHighlighted
        ? '#ff2e63'
        : ACI_HEX[ent.effectiveAci] || '#cbd5e1';

      ctx.strokeStyle = strokeColor;
      ctx.fillStyle = strokeColor;
      ctx.lineWidth = isHighlighted ? 3.2 : 1.3;

      if (isHighlighted) {
        ctx.shadowColor = '#ff2e63';
        ctx.shadowBlur = 12;
      } else {
        ctx.shadowBlur = 0;
      }

      if ((ent.type === 'TEXT' || ent.type === 'MTEXT') && ent.vertices[0]) {
        const { sx, sy } = toScreen(ent.vertices[0].x, ent.vertices[0].y);
        ctx.font = `${Math.max(9, Math.min(13, scale * 0.4))}px "JetBrains Mono", monospace`;
        ctx.fillText(ent.text || '', sx, sy);
        continue;
      }

      if (ent.vertices.length >= 2) {
        ctx.beginPath();
        const p0 = toScreen(ent.vertices[0].x, ent.vertices[0].y);
        ctx.moveTo(p0.sx, p0.sy);
        for (let i = 1; i < ent.vertices.length; i++) {
          const pi = toScreen(ent.vertices[i].x, ent.vertices[i].y);
          ctx.lineTo(pi.sx, pi.sy);
        }
        if (ent.closed) ctx.closePath();
        ctx.stroke();

        if (isHighlighted && ent.closed) {
          ctx.fillStyle = 'rgba(255, 46, 99, 0.14)';
          ctx.fill();
        }

        if (isHighlighted && showVertices) {
          ctx.shadowBlur = 0;
          ctx.fillStyle = '#fde047';
          for (const v of ent.vertices) {
            const pv = toScreen(v.x, v.y);
            ctx.beginPath();
            ctx.arc(pv.sx, pv.sy, 3.6, 0, Math.PI * 2);
            ctx.fill();
          }
        }
      }
    }

    ctx.shadowBlur = 0;
  }, [drawing, zoom, pan, highlightedHandles, hiddenLayers, showVertices]);

  const toggleLayer = (layerName: string) => {
    setHiddenLayers((prev) => {
      const next = new Set(prev);
      if (next.has(layerName)) next.delete(layerName);
      else next.add(layerName);
      return next;
    });
  };

  return (
    <div
      ref={containerRef}
      className={`relative w-full h-full overflow-hidden bg-[#05080f] select-none transition ${
        isDragOver ? 'ring-2 ring-inset ring-cyan-400' : ''
      }`}
      onDragOver={(e) => {
        e.preventDefault();
        setIsDragOver(true);
      }}
      onDragLeave={() => setIsDragOver(false)}
      onDrop={(e) => {
        e.preventDefault();
        setIsDragOver(false);
        const file = e.dataTransfer.files?.[0];
        if (file && onDropFile) onDropFile(file);
      }}
      onMouseDown={(e) => {
        setDragging(true);
        setDragStart({ x: e.clientX - pan.x, y: e.clientY - pan.y });
      }}
      onMouseMove={(e) => {
        if (!dragging) return;
        setPan({ x: e.clientX - dragStart.x, y: e.clientY - dragStart.y });
      }}
      onMouseUp={() => setDragging(false)}
      onMouseLeave={() => setDragging(false)}
    >
      <canvas ref={canvasRef} className="block w-full h-full cursor-grab active:cursor-grabbing" />

      {drawing && (
        <div className="absolute top-3 left-3 flex items-center gap-2 bg-[#0b101d]/90 border border-slate-800 rounded-xl px-3 py-1.5 text-[11px] backdrop-blur-md">
          <span className="font-mono text-cyan-300 font-medium">{drawing.fileName}</span>
          <span className="text-slate-600">•</span>
          <span className="text-slate-400">{drawing.stats.totalEntities} entities</span>
          <span className="text-slate-600">•</span>
          <span className="font-mono text-slate-400">
            Units: {drawing.insUnits === 6 ? 'Meters (OK)' : drawing.insUnits === 5 ? 'cm (Fix to m)' : String(drawing.insUnits ?? 'Unset')}
          </span>
        </div>
      )}

      <div className="absolute top-3 right-3 flex items-center gap-1 bg-[#0b101d]/90 border border-slate-800 rounded-xl p-1 backdrop-blur-md">
        <button
          onClick={() => setZoom((z) => Math.min(30, z * 1.25))}
          title="Zoom In"
          className="p-1.5 rounded-lg hover:bg-slate-800 text-slate-300"
        >
          <ZoomIn className="w-4 h-4" />
        </button>
        <button
          onClick={() => setZoom((z) => Math.max(0.15, z * 0.8))}
          title="Zoom Out"
          className="p-1.5 rounded-lg hover:bg-slate-800 text-slate-300"
        >
          <ZoomOut className="w-4 h-4" />
        </button>
        <button
          onClick={resetView}
          title="Fit Drawing"
          className="p-1.5 rounded-lg hover:bg-slate-800 text-slate-300"
        >
          <Maximize2 className="w-4 h-4" />
        </button>
        <button
          onClick={() => setShowVertices((v) => !v)}
          title="Show Vertex Dots on Highlighted Polygons"
          className={`p-1.5 rounded-lg ${
            showVertices ? 'bg-amber-500/20 text-amber-300' : 'hover:bg-slate-800 text-slate-400'
          }`}
        >
          <Crosshair className="w-4 h-4" />
        </button>
        {drawing && (
          <button
            onClick={() => setShowLayerDrawer((v) => !v)}
            title="Layer Manager"
            className={`px-2 py-1.5 rounded-lg flex items-center gap-1 text-xs font-mono ${
              showLayerDrawer ? 'bg-cyan-500/20 text-cyan-300' : 'hover:bg-slate-800 text-slate-300'
            }`}
          >
            <Layers className="w-4 h-4" />
            <span>{Object.keys(drawing.layers).length}</span>
          </button>
        )}
      </div>

      {highlightedHandles.length > 0 && (
        <div className="absolute bottom-3 left-3 bg-rose-950/90 border border-rose-500/50 text-rose-200 text-xs px-3.5 py-1.5 rounded-full shadow-lg flex items-center gap-2">
          <span className="w-2 h-2 rounded-full bg-rose-400 animate-pulse" />
          Highlighting {highlightedHandles.length} entity handle(s) + yellow vertices
        </div>
      )}

      {showLayerDrawer && drawing && (
        <div className="absolute top-14 right-3 w-72 max-h-80 overflow-y-auto glass-panel border border-slate-700/80 rounded-xl p-3 shadow-2xl text-xs">
          <div className="font-semibold text-slate-200 mb-2 flex justify-between">
            <span>DXF Layers</span>
            <span className="text-slate-500 font-mono">ACI</span>
          </div>
          <div className="space-y-1">
            {Object.values(drawing.layers).map((ly) => {
              const hidden = hiddenLayers.has(ly.name);
              return (
                <button
                  key={ly.name}
                  onClick={() => toggleLayer(ly.name)}
                  className="w-full flex items-center justify-between px-2 py-1 rounded-lg hover:bg-slate-800/80 text-left"
                >
                  <span className="flex items-center gap-1.5 truncate">
                    {hidden ? (
                      <EyeOff className="w-3.5 h-3.5 text-slate-500 shrink-0" />
                    ) : (
                      <Eye className="w-3.5 h-3.5 text-cyan-400 shrink-0" />
                    )}
                    <span
                      className="w-2.5 h-2.5 rounded-sm shrink-0"
                      style={{ backgroundColor: ACI_HEX[ly.color] || '#cbd5e1' }}
                    />
                    <span
                      className={`truncate font-mono ${
                        hidden ? 'text-slate-500 line-through' : 'text-slate-200'
                      }`}
                    >
                      {ly.name}
                    </span>
                  </span>
                  <span className="text-slate-500 ml-2 font-mono">{ly.color}</span>
                </button>
              );
            })}
          </div>
        </div>
      )}
    </div>
  );
};
