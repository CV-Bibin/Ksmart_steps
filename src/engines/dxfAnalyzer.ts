import DxfParser from 'dxf-parser';
import {
  LayerMeta,
  NormalizedEntity,
  ParsedDrawing,
  PlanInfoEntry,
  Point2D,
} from '../types/ksmart';

export function shoelaceArea(pts: Point2D[]): number {
  if (pts.length < 3) return 0;
  let sum = 0;
  for (let i = 0; i < pts.length; i++) {
    const a = pts[i];
    const b = pts[(i + 1) % pts.length];
    sum += a.x * b.y - b.x * a.y;
  }
  return Math.abs(sum) / 2;
}

export function dist2D(a: Point2D, b: Point2D): number {
  return Math.hypot(a.x - b.x, a.y - b.y);
}

export function countUniqueVertices(pts: Point2D[]): number {
  if (pts.length === 0) return 0;
  const cleaned: Point2D[] = [];
  for (const p of pts) {
    if (cleaned.length === 0 || dist2D(cleaned[cleaned.length - 1], p) > 1e-4) {
      cleaned.push(p);
    }
  }
  if (cleaned.length > 1 && dist2D(cleaned[0], cleaned[cleaned.length - 1]) < 1e-4) {
    cleaned.pop();
  }
  return cleaned.length;
}

export function pointInPolygon(pt: Point2D, poly: Point2D[]): boolean {
  if (poly.length < 3) return false;
  let inside = false;
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const xi = poly[i].x;
    const yi = poly[i].y;
    const xj = poly[j].x;
    const yj = poly[j].y;
    const intersect =
      yi > pt.y !== yj > pt.y &&
      pt.x < ((xj - xi) * (pt.y - yi)) / (yj - yi + 1e-12) + xi;
    if (intersect) inside = !inside;
  }
  return inside;
}

export function segmentsProperlyIntersect(
  a1: Point2D,
  a2: Point2D,
  b1: Point2D,
  b2: Point2D
): Point2D | null {
  const denom = (a1.x - a2.x) * (b1.y - b2.y) - (a1.y - a2.y) * (b1.x - b2.x);
  if (Math.abs(denom) < 1e-9) return null;
  const t = ((a1.x - b1.x) * (b1.y - b2.y) - (a1.y - b1.y) * (b1.x - b2.x)) / denom;
  const u = -((a1.x - a2.x) * (a1.y - b1.y) - (a1.y - a2.y) * (a1.x - b1.x)) / denom;
  const eps = 1e-4;
  if (t > eps && t < 1 - eps && u > eps && u < 1 - eps) {
    return { x: a1.x + t * (a2.x - a1.x), y: a1.y + t * (a2.y - a1.y) };
  }
  return null;
}

export function pointToSegmentDist(p: Point2D, a: Point2D, b: Point2D): number {
  const dx = b.x - a.x;
  const dy = b.y - a.y;
  const lenSq = dx * dx + dy * dy;
  if (lenSq < 1e-12) return dist2D(p, a);
  const t = Math.max(0, Math.min(1, ((p.x - a.x) * dx + (p.y - a.y) * dy) / lenSq));
  return Math.hypot(p.x - (a.x + t * dx), p.y - (a.y + t * dy));
}

export function minPolygonEdgeDistance(polyA: Point2D[], polyB: Point2D[]): number {
  if (polyA.length < 2 || polyB.length < 2) return Infinity;
  let minD = Infinity;
  for (const p of polyA) {
    for (let i = 0; i < polyB.length; i++) {
      const d = pointToSegmentDist(p, polyB[i], polyB[(i + 1) % polyB.length]);
      if (d < minD) minD = d;
    }
  }
  for (const p of polyB) {
    for (let i = 0; i < polyA.length; i++) {
      const d = pointToSegmentDist(p, polyA[i], polyA[(i + 1) % polyA.length]);
      if (d < minD) minD = d;
    }
  }
  return minD;
}

export function getVerticesBbox(pts: Point2D[]) {
  if (!pts.length) return { minX: 0, minY: 0, maxX: 0, maxY: 0 };
  let minX = Infinity,
    minY = Infinity,
    maxX = -Infinity,
    maxY = -Infinity;
  for (const p of pts) {
    if (p.x < minX) minX = p.x;
    if (p.y < minY) minY = p.y;
    if (p.x > maxX) maxX = p.x;
    if (p.y > maxY) maxY = p.y;
  }
  return { minX, minY, maxX, maxY };
}

export function findBuiltUpMissingCrossingVertices(
  builtUpPoly: Point2D[],
  floorFootprintPoly: Point2D[]
): Point2D[] {
  const missing: Point2D[] = [];
  const tol = 0.02;

  for (let i = 0; i < builtUpPoly.length; i++) {
    const a1 = builtUpPoly[i];
    const a2 = builtUpPoly[(i + 1) % builtUpPoly.length];
    for (let j = 0; j < floorFootprintPoly.length; j++) {
      const b1 = floorFootprintPoly[j];
      const b2 = floorFootprintPoly[(j + 1) % floorFootprintPoly.length];

      const dEnd = pointToSegmentDist(b1, a1, a2);
      if (dEnd < tol && dist2D(b1, a1) > tol && dist2D(b1, a2) > tol) {
        const alreadyHas = builtUpPoly.some((v) => dist2D(v, b1) < tol);
        if (!alreadyHas) missing.push(b1);
      }

      const cross = segmentsProperlyIntersect(a1, a2, b1, b2);
      if (cross) {
        const hasVertOnBuiltUp = builtUpPoly.some((v) => dist2D(v, cross) < tol);
        if (!hasVertOnBuiltUp) missing.push(cross);
      }
    }
  }
  return missing;
}

function cleanMtextFormatting(raw: string): string {
  return raw
    .replace(/\\P/gi, '\n')
    .replace(/\{\\[^;]+;/g, '')
    .replace(/[{}]/g, '')
    .trim();
}

/**
 * Fallback raw ASCII DXF scanner — ensures real AutoCAD 2018-2024 DXF files
 * STILL load cleanly even if dxf-parser chokes on exotic AC1032 XDATA / tables!
 */
function fallbackRawAsciiScan(rawDxfText: string): {
  insUnits: number | null;
  layers: Record<string, any>;
  entities: any[];
} {
  const lines = rawDxfText.split(/\r?\n/);
  let insUnits: number | null = null;
  const layers: Record<string, any> = {};
  const entities: any[] = [];

  let inEntities = false;
  let inLayerTable = false;
  let i = 0;

  while (i < lines.length - 1) {
    const code = lines[i].trim();
    const val = lines[i + 1].trim();

    if (code === '9' && val === '$INSUNITS') {
      // Look ahead for code 70
      for (let k = i + 2; k < Math.min(lines.length - 1, i + 10); k += 2) {
        if (lines[k].trim() === '70') {
          insUnits = parseInt(lines[k + 1].trim(), 10);
          break;
        }
      }
    }

    if (code === '2' && val === 'LAYER') {
      inLayerTable = true;
    } else if (code === '0' && val === 'ENDTAB') {
      inLayerTable = false;
    } else if (inLayerTable && code === '0' && val === 'LAYER') {
      let lname = '';
      let lcol = 7;
      let j = i + 2;
      while (j < lines.length - 1 && lines[j].trim() !== '0') {
        const c = lines[j].trim();
        const v = lines[j + 1].trim();
        if (c === '2') lname = v;
        if (c === '62') lcol = Math.abs(parseInt(v, 10) || 7);
        j += 2;
      }
      if (lname) layers[lname] = { name: lname, colorIndex: lcol };
      i = j;
      continue;
    }

    if (code === '2' && val === 'ENTITIES') {
      inEntities = true;
      i += 2;
      continue;
    }
    if (inEntities && code === '0' && val === 'ENDSEC') {
      inEntities = false;
      i += 2;
      continue;
    }

    if (inEntities && code === '0') {
      const entType = val.toUpperCase();
      const ent: any = { type: entType, layer: '0', vertices: [] as any[] };
      let curX: number | null = null;
      let startX: number | null = null,
        startY: number | null = null,
        startZ = 0;
      let endX: number | null = null,
        endY: number | null = null,
        endZ = 0;
      let textBuf = '';

      let j = i + 2;
      while (j < lines.length - 1 && lines[j].trim() !== '0') {
        const c = lines[j].trim();
        const v = lines[j + 1].trim();

        if (c === '5') ent.handle = v;
        else if (c === '8') ent.layer = v;
        else if (c === '62') ent.colorIndex = Math.abs(parseInt(v, 10) || 7);
        else if (c === '370') ent.lineweight = parseInt(v, 10);
        else if (c === '38') ent.elevation = parseFloat(v) || 0;
        else if (c === '70' && entType === 'LWPOLYLINE') {
          ent.shape = (parseInt(v, 10) & 1) === 1;
        } else if (c === '3' && entType === 'MTEXT') {
          textBuf += v;
        } else if (c === '1') {
          textBuf += v;
        } else if (c === '3' && entType === 'DIMENSION') {
          ent.styleName = v;
        } else if (c === '10') {
          const num = parseFloat(v);
          if (entType === 'LWPOLYLINE') {
            curX = num;
          } else {
            startX = num;
          }
        } else if (c === '20') {
          const num = parseFloat(v);
          if (entType === 'LWPOLYLINE' && curX !== null) {
            ent.vertices.push({ x: curX, y: num });
            curX = null;
          } else {
            startY = num;
          }
        } else if (c === '30') {
          startZ = parseFloat(v) || 0;
        } else if (c === '11') {
          endX = parseFloat(v);
        } else if (c === '21') {
          endY = parseFloat(v);
        } else if (c === '31') {
          endZ = parseFloat(v) || 0;
        } else if (c === '40' && entType === 'CIRCLE') {
          ent.radius = parseFloat(v) || 0;
        }

        j += 2;
      }

      if (textBuf) ent.text = textBuf;
      if (entType === 'LINE' && startX !== null && startY !== null && endX !== null && endY !== null) {
        ent.start = { x: startX, y: startY, z: startZ };
        ent.end = { x: endX, y: endY, z: endZ };
      } else if (entType === 'CIRCLE' && startX !== null && startY !== null) {
        ent.center = { x: startX, y: startY, z: startZ };
      } else if (startX !== null && startY !== null && ent.vertices.length === 0) {
        ent.position = { x: startX, y: startY, z: startZ };
      }

      entities.push(ent);
      i = j;
      continue;
    }

    i += 2;
  }

  return { insUnits, layers, entities };
}

export function parseDxfFile(fileName: string, rawDxfText: string): ParsedDrawing {
  // Detect accidental binary DWG / binary DXF content cleanly
  if (rawDxfText.startsWith('AC10') && !rawDxfText.includes('SECTION')) {
    throw new Error(
      'This is a binary AutoCAD .DWG file. Open it in AutoCAD -> Save As -> AutoCAD 2018 DXF (*.dxf) -> upload that .dxf file here.'
    );
  }
  if (rawDxfText.startsWith('AutoCAD Binary DXF')) {
    throw new Error(
      'This is a Binary DXF file. In AutoCAD Save As -> DXF Options -> choose ASCII format (not Binary) and re-save.'
    );
  }

  let insUnits: number | null = null;
  let rawLayers: Record<string, any> = {};
  let rawEntities: any[] = [];

  try {
    const parser = new DxfParser();
    const dxf: any = parser.parseSync(rawDxfText);
    if (dxf && Array.isArray(dxf.entities) && dxf.entities.length > 0) {
      insUnits = typeof dxf.header?.['$INSUNITS'] === 'number' ? dxf.header['$INSUNITS'] : null;
      rawLayers = dxf.tables?.layer?.layers || {};
      rawEntities = dxf.entities;
    } else {
      const fb = fallbackRawAsciiScan(rawDxfText);
      insUnits = fb.insUnits;
      rawLayers = fb.layers;
      rawEntities = fb.entities;
    }
  } catch {
    // Seamless fallback if dxf-parser fails on modern AutoCAD 2018-2024 XDATA
    const fb = fallbackRawAsciiScan(rawDxfText);
    insUnits = fb.insUnits;
    rawLayers = fb.layers;
    rawEntities = fb.entities;
  }

  if (rawEntities.length === 0) {
    throw new Error(
      'No CAD entities were found in this file. Make sure it is a valid ASCII .DXF exported from AutoCAD (not empty and not binary .DWG).'
    );
  }

  const layers: Record<string, LayerMeta> = {};
  for (const [name, meta] of Object.entries<any>(rawLayers)) {
    layers[name] = {
      name,
      color: Math.abs(typeof meta.colorIndex === 'number' ? meta.colorIndex : meta.color ?? 7),
      lineweight: meta.lineweight,
      entityCount: 0,
    };
  }

  const entities: NormalizedEntity[] = [];
  const planInfo: PlanInfoEntry[] = [];

  let layer0Count = 0;
  let blockCount = 0;
  let hatchCount = 0;
  let splineCount = 0;
  let mtextCount = 0;
  let nonZeroZCount = 0;
  let nonByLayerLineweightCount = 0;
  let dimensionCount = 0;
  let nonKsmartDimStyleCount = 0;

  let gMinX = Infinity,
    gMinY = Infinity,
    gMaxX = -Infinity,
    gMaxY = -Infinity;

  rawEntities.forEach((ent, idx) => {
    const handle = String(ent.handle || `E${idx + 1}`);
    const type = String(ent.type || 'UNKNOWN').toUpperCase();
    const layer = String(ent.layer || '0');

    if (!layers[layer]) {
      layers[layer] = { name: layer, color: 7, entityCount: 0 };
    }
    layers[layer].entityCount += 1;

    if (layer === '0') layer0Count += 1;
    if (type === 'INSERT') blockCount += 1;
    if (type === 'HATCH') hatchCount += 1;
    if (type === 'SPLINE') splineCount += 1;
    if (type === 'MTEXT') mtextCount += 1;

    if (typeof ent.lineweight === 'number' && ent.lineweight >= 0) {
      nonByLayerLineweightCount += 1;
    }

    if (type === 'DIMENSION') {
      dimensionCount += 1;
      const ds = String(ent.styleName || ent.dimStyle || '').toUpperCase();
      if (ds && !ds.includes('KSMART') && !ds.includes('K-SMART')) {
        nonKsmartDimStyleCount += 1;
      }
    }

    const vertices: Point2D[] = [];
    let elevationZ = typeof ent.elevation === 'number' ? ent.elevation : 0;
    let closed = Boolean(ent.shape || ent.closed);
    let center: Point2D | undefined;
    let radius: number | undefined;
    let text: string | undefined;

    if (Array.isArray(ent.vertices) && ent.vertices.length > 0) {
      for (const v of ent.vertices) {
        if (typeof v.x === 'number' && typeof v.y === 'number') {
          vertices.push({ x: v.x, y: v.y });
          if (typeof v.z === 'number' && Math.abs(v.z) > 1e-4) {
            elevationZ = v.z;
          }
        }
      }
    } else if (ent.start && ent.end) {
      vertices.push({ x: ent.start.x, y: ent.start.y }, { x: ent.end.x, y: ent.end.y });
      if (Math.abs(ent.start.z || 0) > 1e-4 || Math.abs(ent.end.z || 0) > 1e-4) {
        elevationZ = ent.start.z || ent.end.z || 0;
      }
    } else if (ent.center && typeof ent.radius === 'number') {
      center = { x: ent.center.x, y: ent.center.y };
      radius = ent.radius;
      if (Math.abs(ent.center.z || 0) > 1e-4) elevationZ = ent.center.z;
      for (let a = 0; a < 24; a++) {
        const theta = (a / 24) * Math.PI * 2;
        vertices.push({
          x: center.x + radius * Math.cos(theta),
          y: center.y + radius * Math.sin(theta),
        });
      }
      closed = true;
    } else if (ent.position || ent.startPoint) {
      const p = ent.position || ent.startPoint;
      if (typeof p.x === 'number' && typeof p.y === 'number') {
        vertices.push({ x: p.x, y: p.y });
        if (Math.abs(p.z || 0) > 1e-4) elevationZ = p.z;
      }
    }

    if (Math.abs(elevationZ) > 1e-4) nonZeroZCount += 1;

    if (type === 'TEXT' || type === 'MTEXT') {
      text = cleanMtextFormatting(String(ent.text || ''));
      if (layer.toUpperCase().includes('PLANINFO') && text) {
        const lines = text.split(/\r?\n/).map((l) => l.trim()).filter(Boolean);
        for (const line of lines) {
          const eqIdx = line.indexOf('=');
          if (eqIdx > 0) {
            const key = line.slice(0, eqIdx).trim().toUpperCase();
            const value = line.slice(eqIdx + 1).trim();
            const isUnresolved =
              !value ||
              /^(SAMPLE|YES\/NO|YES\/NO\/NA|XXXX|XXX|<.*>|\?+)$/i.test(value);
            planInfo.push({
              key,
              value,
              handle,
              rawText: line,
              isUnresolvedPlaceholder: isUnresolved,
            });
          }
        }
      }
    }

    let slopeDegrees = 0;
    if (vertices.length >= 2) {
      const dx = Math.abs(vertices[vertices.length - 1].x - vertices[0].x);
      const dy = Math.abs(vertices[vertices.length - 1].y - vertices[0].y);
      if (dx > 1e-6 || dy > 1e-6) {
        slopeDegrees = Math.round(((Math.atan2(dy, dx) * 180) / Math.PI) * 1000) / 1000;
      }
    }

    let closureGapMm = 0;
    if ((type === 'LWPOLYLINE' || type === 'POLYLINE') && vertices.length >= 3) {
      const first = vertices[0];
      const last = vertices[vertices.length - 1];
      const d = dist2D(first, last);
      if (d < 1e-4) {
        closed = true;
      } else if (!closed) {
        closureGapMm = Math.round(d * 1000 * 10) / 10;
      }
    }

    const areaSqm =
      type === 'CIRCLE' && radius
        ? Math.PI * radius * radius
        : closed && vertices.length >= 3
        ? shoelaceArea(vertices)
        : 0;

    const bbox = getVerticesBbox(vertices);
    if (vertices.length > 0 && isFinite(bbox.minX) && isFinite(bbox.maxX)) {
      if (bbox.minX < gMinX) gMinX = bbox.minX;
      if (bbox.minY < gMinY) gMinY = bbox.minY;
      if (bbox.maxX > gMaxX) gMaxX = bbox.maxX;
      if (bbox.maxY > gMaxY) gMaxY = bbox.maxY;
    }

    const explicitColor =
      typeof ent.colorIndex === 'number'
        ? Math.abs(ent.colorIndex)
        : typeof ent.color === 'number' && ent.color <= 255
        ? Math.abs(ent.color)
        : undefined;
    const effectiveAci =
      explicitColor && explicitColor !== 256 ? explicitColor : layers[layer]?.color ?? 7;

    entities.push({
      handle,
      type,
      layer,
      colorNumber: explicitColor,
      effectiveAci,
      lineweight: ent.lineweight,
      elevationZ,
      closed,
      vertices,
      uniqueVertexCount: countUniqueVertices(vertices),
      slopeDegrees,
      center,
      radius,
      text,
      dimStyle: ent.styleName || ent.dimStyle,
      areaSqm,
      closureGapMm,
      bbox,
    });
  });

  if (!isFinite(gMinX)) {
    gMinX = 0;
    gMinY = 0;
    gMaxX = 30;
    gMaxY = 20;
  }

  return {
    fileName,
    rawDxfText,
    insUnits,
    layers,
    entities,
    planInfo,
    bbox: { minX: gMinX, minY: gMinY, maxX: gMaxX, maxY: gMaxY },
    stats: {
      totalEntities: entities.length,
      layer0Count,
      blockCount,
      hatchCount,
      splineCount,
      mtextCount,
      nonZeroZCount,
      nonByLayerLineweightCount,
      dimensionCount,
      nonKsmartDimStyleCount,
    },
  };
}
