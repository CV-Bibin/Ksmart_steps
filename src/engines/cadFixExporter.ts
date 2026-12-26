import { AuditReport, ParsedDrawing, ProjectIntake, StoredSampleBlueprint } from '../types/ksmart';
import { KSMART_MATRIX_STEPS } from '../rules/matrixRules';
import { OFFICIAL_38_PLANINFO_FIELDS } from '../rules/planInfoSchema';

export function generateAutoLispPatch(
  intake: ProjectIntake,
  _report: AuditReport,
  activeSample?: StoredSampleBlueprint | null
): string {
  const layerCmds: string[] = [];
  const seen = new Set<string>();

  if (activeSample && activeSample.layers.length > 0) {
    for (const sl of activeSample.layers) {
      if (seen.has(sl.layerName)) continue;
      seen.add(sl.layerName);
      layerCmds.push(`    "_M" "${sl.layerName}" "_C" "${sl.aciColor}" ""`);
    }
  } else {
    for (const step of KSMART_MATRIX_STEPS) {
      if (intake.category === 'SFR' && step.categoryScope === 'GENERAL_ONLY') continue;
      for (const l of step.layers) {
        if (seen.has(l.canonicalLayer)) continue;
        seen.add(l.canonicalLayer);
        layerCmds.push(`    "_M" "${l.canonicalLayer}" "_C" "${l.expectedAci ?? 7}" ""`);
      }
    }
  }

  return `; ==========================================================================
; K-SMART e-DCR Studio Pro v3 — AutoCAD Layer & Cleanup Script (.LSP)
; Project: ${intake.projectName} (${intake.category})
; Commands:
;   KSMARTFIX  -> Creates all layers (from your Sample Vault or Ver 3.1), fixes Layer 0, ByLayer LW, Z=0, Purges
;   DUMPKSMART -> Exports all layer names/ACI + PLANINFO from any AutoCAD DWG
; ==========================================================================

(defun c:KSMARTFIX ( / ss0)
  (princ "\\n[K-SMART Studio v3] Creating K-SMART layers...")
  (command "_.-LAYER"
${layerCmds.join('\n')}
    "")
  (setq ss0 (ssget "_X" '((8 . "0"))))
  (if ss0 (command "_.CHPROP" ss0 "" "_LA" "KSMART" ""))
  (command "_.CHPROP" "_ALL" "" "_LW" "ByLayer" "")
  (command "_.CHANGE" "_ALL" "" "_P" "_E" "0" "")
  (command "_.-PURGE" "_A" "*" "_N")
  (command "_.-PURGE" "_A" "*" "_N")
  (princ "\\n[K-SMART Studio v3] Done! Now explode blocks/hatches/MTEXT (keeping Dimensions) and Save As AutoCAD 2018 DXF.")
  (princ)
)

(defun c:DUMPKSMART ( / outPath f ly lname lcol ltype ss i ent ed txt)
  (setq outPath (getfiled "Save K-SMART Dump" "ksmart_dump.txt" "txt" 1))
  (if outPath
    (progn
      (setq f (open outPath "w"))
      (write-line "=== LAYERS (Name|ACI|Linetype) ===" f)
      (setq ly (tblnext "LAYER" T))
      (while ly
        (setq lname (cdr (assoc 2 ly)))
        (setq lcol (abs (cdr (assoc 62 ly))))
        (setq ltype (cdr (assoc 6 ly)))
        (write-line (strcat lname "|" (itoa lcol) "|" (if ltype ltype "")) f)
        (setq ly (tblnext "LAYER"))
      )
      (close f)
      (princ (strcat "\\nSaved dump to: " outPath))
    )
  )
  (princ)
)
`;
}

export function applySafeDxfAutoFixes(
  drawing: ParsedDrawing,
  planInfoOverrides: Record<string, string>
): { patchedDxf: string; actionsApplied: string[] } {
  let dxf = drawing.rawDxfText;
  const actions: string[] = [];

  if (drawing.insUnits !== 6) {
    dxf = dxf.replace(/(\$INSUNITS\r?\n\s*70\r?\n\s*)-?\d+/g, '$16');
    actions.push('Units -> Meters ($INSUNITS=6)');
  }

  if (drawing.stats.layer0Count > 0) {
    dxf = dxf.replace(/(\r?\n8\r?\n)0(\r?\n)/g, '$1KSMART$2');
    actions.push(`Moved ${drawing.stats.layer0Count} Layer 0 object(s) -> KSMART`);
  }

  // Fix Step 20 LWPOLYLINE -> horizontal LINE & level Slope != 0
  const levelLayerRx = /(AVG_GROUND_LVL|GROUND_LVL|ROOF_LVL|ROOF_LEVEL)/i;
  const lines = dxf.split(/\r?\n/);
  const out: string[] = [];
  let i = 0;
  let fixedLevelCount = 0;

  while (i < lines.length) {
    if (
      lines[i].trim() === '0' &&
      i + 1 < lines.length &&
      (lines[i + 1].trim() === 'LWPOLYLINE' || lines[i + 1].trim() === 'LINE')
    ) {
      const entLines: string[] = [lines[i], lines[i + 1]];
      let j = i + 2;
      while (j < lines.length && lines[j].trim() !== '0') {
        entLines.push(lines[j]);
        j++;
      }
      let layerName = '', handleVal = 'AA01', aciVal = '';
      const xs: number[] = [], ys: number[] = [];
      for (let k = 0; k < entLines.length - 1; k += 2) {
        const code = entLines[k].trim();
        const val = entLines[k + 1].trim();
        if (code === '8') layerName = val;
        if (code === '5') handleVal = val;
        if (code === '62') aciVal = val;
        if (code === '10' || code === '11') xs.push(parseFloat(val));
        if (code === '20' || code === '21') ys.push(parseFloat(val));
      }
      if (levelLayerRx.test(layerName) && xs.length >= 2 && ys.length >= 2) {
        const yLevel = ys[0];
        if (entLines[1].trim() === 'LWPOLYLINE' || Math.abs(ys[1] - ys[0]) > 1e-4) {
          out.push(
            '0', 'LINE', '5', handleVal, '8', layerName,
            ...(aciVal ? ['62', aciVal] : []),
            '10', xs[0].toFixed(3), '20', yLevel.toFixed(3), '30', '0.0',
            '11', xs[xs.length - 1].toFixed(3), '21', yLevel.toFixed(3), '31', '0.0'
          );
          fixedLevelCount++;
          i = j;
          continue;
        }
      }
      out.push(...entLines);
      i = j;
      continue;
    }
    out.push(lines[i]);
    i++;
  }
  dxf = out.join('\n');
  if (fixedLevelCount > 0) actions.push(`Leveled/converted ${fixedLevelCount} Section Level line(s) to 0° LINE`);

  // Update existing PLANINFO keys + inject any missing official 38 keys!
  const missingStubs: string[] = [];
  let updatedCount = 0;
  let seq = 9000;

  for (const field of OFFICIAL_38_PLANINFO_FIELDS) {
    const val = planInfoOverrides[field.key];
    const escapedKey = field.key.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    const rx = new RegExp(`(${escapedKey}\\s*=)[^\\r\\n]*`, 'gi');
    if (rx.test(dxf)) {
      if (val !== undefined) {
        dxf = dxf.replace(rx, `$1${val}`);
        updatedCount++;
      }
    } else {
      const insertVal = val ?? field.sampleDefault;
      missingStubs.push(
        [
          '0', 'TEXT', '5', (seq++).toString(16).toUpperCase(),
          '8', 'PLANINFO',
          '10', '0.0', '20', (-20 - missingStubs.length * 0.6).toFixed(2), '30', '0.0',
          '40', '0.35', '1', `${field.key}=${insertVal}`,
        ].join('\n')
      );
    }
  }

  if (missingStubs.length > 0) {
    dxf = dxf.replace(/\r?\n0\r?\nENDSEC\r?\n0\r?\nEOF/, `\n${missingStubs.join('\n')}\n0\nENDSEC\n0\nEOF`);
    actions.push(`Injected ${missingStubs.length} missing Ver 3.1 PLANINFO key(s)`);
  }
  if (updatedCount > 0) actions.push(`Updated ${updatedCount} PLANINFO value(s)`);

  return { patchedDxf: dxf, actionsApplied: actions };
}

export function generateDemoDxf(mode: 'SFR_ERRORS' | 'SFR_CLEAN' | 'GENERAL_COMMERCIAL'): string {
  let handleSeq = 200;
  const nextHandle = () => (handleSeq++).toString(16).toUpperCase();
  const lwpoly = (layer: string, pts: Array<[number, number]>, closed = true, aci = 256) => {
    const lines = ['0', 'LWPOLYLINE', '5', nextHandle(), '8', layer, ...(aci !== 256 ? ['62', String(aci)] : []), '90', String(pts.length), '70', closed ? '1' : '0'];
    for (const [x, y] of pts) lines.push('10', x.toFixed(3), '20', y.toFixed(3));
    return lines.join('\n');
  };
  const lineEnt = (layer: string, x1: number, y1: number, x2: number, y2: number, aci = 256) =>
    ['0', 'LINE', '5', nextHandle(), '8', layer, ...(aci !== 256 ? ['62', String(aci)] : []), '10', x1.toFixed(3), '20', y1.toFixed(3), '30', '0.0', '11', x2.toFixed(3), '21', y2.toFixed(3), '31', '0.0'].join('\n');
  const textEnt = (layer: string, x: number, y: number, value: string, type: 'TEXT' | 'MTEXT' = 'TEXT') =>
    ['0', type, '5', nextHandle(), '8', layer, '10', x.toFixed(3), '20', y.toFixed(3), '30', '0.0', '40', '0.35', '1', value].join('\n');

  const entities: string[] = [];
  const isGeneral = mode === 'GENERAL_COMMERCIAL';
  const hasErrors = mode === 'SFR_ERRORS';

  entities.push(lwpoly('SITE_PLAN_PRINT', [[-2, -4], [24, -4], [24, 24], [-2, 24]], true, 7));
  entities.push(lwpoly('SERVICE_PLAN_PRINT', [[25, -4], [46, -4], [46, 24], [25, 24]], true, 7));
  entities.push(lwpoly('ELEVATION_PLAN_PRINT', [[47, 10], [66, 10], [66, 24], [47, 24]], true, 7));
  entities.push(lwpoly('SECTION_PLAN_PRINT', [[47, -4], [66, -4], [66, 9], [47, 9]], true, 7));

  const plotW = isGeneral ? 22 : 14;
  const plotH = isGeneral ? 24 : 16;
  entities.push(lwpoly('PLOT_BOUNDARY', [[0, 0], [plotW, 0], [plotW, plotH], [0, plotH]], true, 7));

  const siteFootPts: Array<[number, number]> = [[2.5, 3.2], [11.5, 3.2], [11.5, 11.0], [9.0, 11.0], [9.0, 13.7], [2.5, 13.7]];
  entities.push(lwpoly('BLK_1_LVL_0_BLDG_FOOT_PRINT', siteFootPts, true, 1));
  entities.push(lwpoly('BLK_1_COVERED_AREA', siteFootPts, true, 3));
  entities.push(lwpoly('BLK_1_LVL_0_FRONT_YARD', [[0, 0], [plotW, 0], [plotW, 3.2], [0, 3.2]], true, 4));
  entities.push(lwpoly('BLK_1_LVL_0_REAR_YARD', [[0, 13.7], [plotW, 13.7], [plotW, plotH], [0, plotH]], true, 5));
  entities.push(lwpoly('BLK_1_LVL_0_SIDE_YARD1', [[0, 3.2], [2.5, 3.2], [2.5, 13.7], [0, 13.7]], true, 6));
  entities.push(lwpoly('BLK_1_LVL_0_SIDE_YARD2', [[11.5, 3.2], [plotW, 3.2], [plotW, 13.7], [11.5, 13.7]], true, 30));
  entities.push(lwpoly('NOTIFIED_ROAD', [[-1.5, -0.2], [plotW + 1.5, -0.2]], false, 8));
  entities.push(lwpoly('NOTIFIED_ROAD', [[-1.5, -3.5], [plotW + 1.5, -3.5]], false, 8));
  entities.push(lwpoly('BUILDING_LINE_ROAD_1', hasErrors ? [[0.6, 2.0], [13.4, 2.0]] : [[-1.2, 2.0], [plotW + 1.2, 2.0]], false, 1));
  entities.push(lwpoly('RWH_TANK', [[0.5, 0.5], [2.5, 0.5], [2.5, 2.0], [0.5, 2.0]], true, 4));
  entities.push(textEnt('RWH_TANK', 0.5, 2.3, 'RWH CAPACITY L=4000'));
  entities.push(lwpoly('SEPTIC_TANK_PROPOSED', [[11.8, 14.0], [13.5, 14.0], [13.5, 15.5], [11.8, 15.5]], true, 3));
  entities.push(lwpoly('WASTE_DISPOSAL_PROPOSED', [[0.5, 14.2], [1.7, 14.2], [1.7, 15.4], [0.5, 15.4]], true, 2));
  entities.push(lwpoly('BLK_1_SHADE_OVERHANG', [[1.9, 2.6], [12.1, 2.6], [12.1, 14.3], [1.9, 14.3]], true, 3));

  if (isGeneral) {
    entities.push(lwpoly('TREES', [[15.0, 1.0], [15.8, 1.0], [15.8, 2.2], [15.0, 2.2]], true, 3));
    entities.push(lwpoly('BLK_1_FLR_0_MAX_TRAVEL_DISTANCE', [[28, 5], [34, 5], [34, 10]], false, 5));
    entities.push(lwpoly('DA_PARKING', [[15, 5], [18.6, 5], [18.6, 10], [15, 10]], true, 5));
    entities.push(lwpoly('EV_CHARGING_UNIT', [[19, 5], [21.5, 5], [21.5, 8], [19, 8]], true, 3));
  }

  const sx = 26;
  const flrFootPts: Array<[number, number]> = siteFootPts.map(([x, y]) => [x + sx, y]);
  entities.push(lwpoly('BLK_1_FLR_0_BLT_UP_AREA', flrFootPts, true, 25));
  entities.push(lwpoly('BLK_1_FLR_0_BLT_UP_AREA_DEDUCT', [[2.5 + sx, 3.2], [5.5 + sx, 3.2], [5.5 + sx, 4.7], [2.5 + sx, 4.7]], true, 25));
  if (hasErrors) {
    entities.push(lwpoly('BLK_1_FLR_1_BLT_UP_AREA', [[2.5 + sx, 3.2], [11.5 + sx, 3.2], [11.5 + sx, 13.7], [2.5 + sx, 13.7]], true, 25));
    entities.push(lwpoly('BLK_1_FLR_1_FOOT_PRINT', [[2.5 + sx, 3.2], [7.0 + sx, 3.2], [11.5 + sx, 3.2], [11.5 + sx, 11.0], [9.0 + sx, 11.0], [9.0 + sx, 13.7], [5.5 + sx, 13.7], [2.5 + sx, 13.7]], true, 1));
  } else {
    entities.push(lwpoly('BLK_1_FLR_1_BLT_UP_AREA', flrFootPts, true, 25));
    entities.push(lwpoly('BLK_1_FLR_1_FOOT_PRINT', flrFootPts, true, 1));
  }
  entities.push(lwpoly('BLK_1_FLR_0_FOOT_PRINT', flrFootPts, true, 1));
  entities.push(lwpoly('BLK_1_FLR_0_UNITFA_1', [[6.0 + sx, 9.5], [9.0 + sx, 9.5], [9.0 + sx, 13.0], [6.0 + sx, 13.0]], true, 25));
  if (hasErrors) {
    entities.push(lwpoly('BLK_1_FLR_0_UNITFA_2', [[3.0 + sx, 10.0], [5.8 + sx, 10.0], [5.8 + sx, 13.0], [3.0 + sx, 13.0]], true, 25));
  }
  entities.push(lwpoly('BLK_1_FLR_0_STAIR_1', [[5.0 + sx, 6.0], [7.5 + sx, 6.0], [7.5 + sx, 9.2], [5.0 + sx, 9.2]], true, 6));
  entities.push(lwpoly('BLK_1_BLDG_SOLUTION', [[10.5 + sx, 5.0], [11.3 + sx, 5.0], [11.3 + sx, 6.0], [10.5 + sx, 6.0]], true, 3));

  if (hasErrors) {
    entities.push(lwpoly('BLK_1_AVG_GROUND_LVL', [[49, 0.0], [63, 0.0]], false, 3));
    entities.push(lineEnt('BLK_1_ROOF_LVL', 49, 6.65, 63, 6.695, 1));
    entities.push(lineEnt('0', 49, 12, 60, 12, 7));
    entities.push(textEnt('KSMART', 50, 14, 'ELEVATION (MTEXT)', 'MTEXT'));
  } else {
    entities.push(lineEnt('BLK_1_AVG_GROUND_LVL', 49, 0.0, 63, 0.0, 3));
    entities.push(lineEnt('BLK_1_ROOF_LVL', 49, 6.65, 63, 6.65, 1));
  }

  // Write all 38 official Ver 3.1 PLANINFO fields
  OFFICIAL_38_PLANINFO_FIELDS.forEach((f, idx) => {
    if (hasErrors && f.key === 'EFFLUENT_PRODUCING') return; // intentionally omit 1 Ver 3.1 key in error demo
    let val = f.sampleDefault;
    if (!hasErrors) {
      if (f.key === 'RS_NO') val = '142/5-2';
      if (f.key === 'REVENUE_WARD') val = 'WARD 08';
      if (f.key === 'VILLAGE') val = 'KOTTARAKKARA';
      if (f.key === 'DESAM') val = 'KOTTARAKKARA';
      if (f.key === 'PLOT_AREA_M2') val = String(plotW * plotH);
      if (f.key === 'PLOT_IN_COMMERCIAL_ZONE') val = isGeneral ? 'YES' : 'NO';
    }
    entities.push(textEnt('PLANINFO', 0, -5.2 - idx * 0.55, `${f.key}=${val}`, 'TEXT'));
  });

  return [
    '0', 'SECTION', '2', 'HEADER', '9', '$ACADVER', '1', 'AC1032', '9', '$INSUNITS', '70', hasErrors ? '5' : '6',
    '0', 'ENDSEC', '0', 'SECTION', '2', 'ENTITIES', ...entities, '0', 'ENDSEC', '0', 'EOF',
  ].join('\n');
}
