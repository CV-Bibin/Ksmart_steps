import {
  AuditReport,
  BuildingRuleMetrics,
  MissingDrawingItem,
  NormalizedEntity,
  ParsedDrawing,
  ProjectIntake,
  SampleDiffIssue,
  StepValidationResult,
  StoredSampleBlueprint,
  ValidationIssue,
} from '../types/ksmart';
import { KSMART_MATRIX_STEPS } from '../rules/matrixRules';
import { OFFICIAL_38_PLANINFO_KEYS } from '../rules/planInfoSchema';
import {
  findBuiltUpMissingCrossingVertices,
  minPolygonEdgeDistance,
  pointInPolygon,
} from './dxfAnalyzer';

function matchEntitiesByPattern(
  entities: NormalizedEntity[],
  pattern: string
): NormalizedEntity[] {
  const rx = new RegExp(pattern, 'i');
  return entities.filter((e) => rx.test(e.layer));
}

function getRequiredSetbacks(intake: ProjectIntake) {
  if (intake.category === 'GENERAL') return { front: 3.0, rear: 1.5, side: 1.2 };
  const plotSqm = intake.deedPlotAreaSqm ?? 250;
  if (plotSqm <= 125) return { front: 1.8, rear: 1.0, side: 0.6 };
  const front =
    intake.roadType === 'NOTIFIED_6M_PLUS' || intake.roadWidthM >= 6 ? 3.0 : 2.0;
  return { front, rear: 1.5, side: 1.0 };
}

export function runFullKsmartAudit(
  drawing: ParsedDrawing,
  intake: ProjectIntake,
  activeSample?: StoredSampleBlueprint | null,
  waivers: Record<number, string> = {}
): AuditReport {
  const steps: StepValidationResult[] = [];
  const radarIssues: ValidationIssue[] = [];
  let blockerCount = 0;
  let warningCount = 0;

  // Key polygons
  const plotEnt = matchEntitiesByPattern(drawing.entities, '^PLOT_BOUNDARY$').find((e) => e.vertices.length >= 3);
  const footprintEnt = matchEntitiesByPattern(drawing.entities, '^BLK_\\d+_LVL_0_BLDG_FOOT_PRINT$').find((e) => e.vertices.length >= 3);
  const coveredEnt = matchEntitiesByPattern(drawing.entities, '^BLK_\\d+_COVERED_AREA$').find((e) => e.vertices.length >= 3);
  const flr0BltEnt = matchEntitiesByPattern(drawing.entities, '^BLK_\\d+_FLR_0_BLT_UP_AREA$').find((e) => e.vertices.length >= 3);
  const flr1BltEnt = matchEntitiesByPattern(drawing.entities, '^BLK_\\d+_FLR_1_BLT_UP_AREA$').find((e) => e.vertices.length >= 3);
  const flr0FootEnt = matchEntitiesByPattern(drawing.entities, '^BLK_\\d+_FLR_0_(FLR_)?FOOT_?PRINT$').find((e) => e.vertices.length >= 3);
  const flr1FootEnt = matchEntitiesByPattern(drawing.entities, '^BLK_\\d+_FLR_1_(FLR_)?FOOT_?PRINT$').find((e) => e.vertices.length >= 3);

  // Build explicit "What Drawings / Sheets Are Missing?" checklist
  const hasSitePrint = matchEntitiesByPattern(drawing.entities, 'SITE.*PLAN.*PRINT').length > 0;
  const hasServicePrint = matchEntitiesByPattern(drawing.entities, 'SERVICE.*PLAN.*PRINT').length > 0;
  const hasElevPrint = matchEntitiesByPattern(drawing.entities, 'ELEVATION.*PRINT').length > 0;
  const hasSecPrint = matchEntitiesByPattern(drawing.entities, 'SECTION.*PRINT').length > 0;
  const hasRwh = matchEntitiesByPattern(drawing.entities, '(RWH|RAIN_WATER|PERCOLATION)').length > 0;
  const hasSeptic = matchEntitiesByPattern(drawing.entities, 'SEPTIC_TANK').length > 0;
  const hasGl = matchEntitiesByPattern(drawing.entities, '(AVG_GROUND_LVL|GROUND_LVL|PROP_GL)').length > 0;
  const hasRl = matchEntitiesByPattern(drawing.entities, '(ROOF_LVL|ROOF_LEVEL|PROP_RL|HT_OF_BLDG)').length > 0;

  const missingDrawings: MissingDrawingItem[] = [
    {
      id: 'DWG-SITE',
      name: 'Site Plan (Plot Boundary + Footprint + Yards + Print Sheet)',
      status: plotEnt && footprintEnt && hasSitePrint ? 'PRESENT' : plotEnt || footprintEnt ? 'PARTIAL' : 'MISSING',
      detail: !plotEnt
        ? 'PLOT_BOUNDARY closed polyline missing.'
        : !footprintEnt
        ? 'BLK_1_LVL_0_BLDG_FOOT_PRINT missing.'
        : !hasSitePrint
        ? 'SITE_PLAN_PRINT sheet frame missing.'
        : 'Site Plan core layers detected.',
      requiredLayerHint: 'PLOT_BOUNDARY, BLK_1_LVL_0_BLDG_FOOT_PRINT, SITE_PLAN_PRINT',
    },
    {
      id: 'DWG-SERVICE',
      name: 'Service & Utility Plan (RWH Tank, Septic Tank, Waste Pit)',
      status: hasRwh && hasSeptic && hasServicePrint ? 'PRESENT' : hasRwh || hasSeptic ? 'PARTIAL' : 'MISSING',
      detail:
        !hasRwh || !hasSeptic
          ? 'Missing RWH Tank / Percolation Pit or Septic Tank closed polygons.'
          : !hasServicePrint
          ? 'SERVICE_PLAN_PRINT frame missing.'
          : 'Service & Utility layers detected.',
      requiredLayerHint: 'SERVICE_PLAN_PRINT, RWH_TANK, SEPTIC_TANK_PROPOSED',
    },
    {
      id: 'DWG-FLR0',
      name: 'Ground Floor Plan (Floor 0 Built-Up + Footprint + Stair)',
      status: flr0BltEnt && flr0FootEnt ? 'PRESENT' : flr0BltEnt || flr0FootEnt ? 'PARTIAL' : 'MISSING',
      detail: !flr0BltEnt
        ? 'Floor 0 Built-Up Area polygon missing.'
        : !flr0FootEnt
        ? 'Floor 0 Footprint copy missing (Step 19).'
        : 'Ground Floor layers detected.',
      requiredLayerHint: 'BLK_1_FLR_0_BLT_UP_AREA, BLK_1_FLR_0_FOOT_PRINT',
    },
    ...(intake.storeys >= 2
      ? [
          {
            id: 'DWG-FLR1',
            name: 'First Floor Plan (Floor 1 Built-Up + Footprint)',
            status: (flr1BltEnt && flr1FootEnt ? 'PRESENT' : flr1BltEnt || flr1FootEnt ? 'PARTIAL' : 'MISSING') as MissingDrawingItem['status'],
            detail: !flr1BltEnt
              ? 'Floor 1 Built-Up Area polygon missing for 2-storey house.'
              : !flr1FootEnt
              ? 'Floor 1 Footprint copy missing (Step 19).'
              : 'First Floor layers detected.',
            requiredLayerHint: 'BLK_1_FLR_1_BLT_UP_AREA, BLK_1_FLR_1_FOOT_PRINT',
          },
        ]
      : []),
    {
      id: 'DWG-SECTION',
      name: 'Building Section (0° Horizontal Ground & Roof Level LINEs)',
      status: hasGl && hasRl && hasSecPrint ? 'PRESENT' : hasGl || hasRl ? 'PARTIAL' : 'MISSING',
      detail:
        !hasGl || !hasRl
          ? 'BLK_1_AVG_GROUND_LVL or BLK_1_ROOF_LVL LINE missing in Section.'
          : !hasSecPrint
          ? 'SECTION_PLAN_PRINT frame missing.'
          : 'Section level lines & frame detected.',
      requiredLayerHint: 'BLK_1_AVG_GROUND_LVL, BLK_1_ROOF_LVL, SECTION_PLAN_PRINT',
    },
    {
      id: 'DWG-ELEV',
      name: 'Building Elevation (Print Sheet Frame)',
      status: hasElevPrint ? 'PRESENT' : 'MISSING',
      detail: hasElevPrint ? 'Elevation print frame detected.' : 'ELEVATION_PLAN_PRINT frame missing.',
      requiredLayerHint: 'ELEVATION_PLAN_PRINT',
    },
    {
      id: 'DWG-PLANINFO',
      name: 'PLANINFO Metadata Block (Official 38 Ver 3.1 Keys)',
      status:
        drawing.planInfo.length >= 30
          ? 'PRESENT'
          : drawing.planInfo.length > 0
          ? 'PARTIAL'
          : 'MISSING',
      detail: `Found ${drawing.planInfo.length} of 38 official Ver 3.1 PLANINFO keys.`,
      requiredLayerHint: 'PLANINFO (38 Red Keys / Yellow Values)',
    },
  ];

  // Compare uploaded DXF directly against User's Stored Official Sample Blueprint (if saved in Vault!)
  const sampleDiffs: SampleDiffIssue[] = [];
  const sampleLayerLookup: Record<string, { aciColor: number; entityTypes: string[] }> = {};
  if (activeSample) {
    for (const sl of activeSample.layers) {
      sampleLayerLookup[sl.layerName.toUpperCase()] = {
        aciColor: sl.aciColor,
        entityTypes: sl.entityTypes,
      };
      const userMatches = drawing.entities.filter(
        (e) => e.layer.toUpperCase() === sl.layerName.toUpperCase()
      );
      if (userMatches.length === 0) {
        sampleDiffs.push({
          layerName: sl.layerName,
          problem: 'MISSING_LAYER',
          expected: `ACI ${sl.aciColor} (${sl.entityTypes.join('/') || 'geometry'})`,
          found: 'Not present in your drawing',
        });
      } else {
        const badCol = userMatches.find((u) => u.effectiveAci !== sl.aciColor);
        if (badCol) {
          sampleDiffs.push({
            layerName: sl.layerName,
            problem: 'COLOR_MISMATCH',
            expected: `ACI ${sl.aciColor}`,
            found: `ACI ${badCol.effectiveAci}`,
          });
        }
        if (sl.entityTypes.length > 0) {
          const badType = userMatches.find((u) => !sl.entityTypes.includes(u.type));
          if (badType) {
            sampleDiffs.push({
              layerName: sl.layerName,
              problem: 'ENTITY_TYPE_MISMATCH',
              expected: sl.entityTypes.join('/'),
              found: badType.type,
            });
          }
        }
      }
    }
  }

  const activeStepDefs = KSMART_MATRIX_STEPS.filter((s) => {
    if (s.categoryScope === 'BOTH') return true;
    return intake.category === 'SFR'
      ? s.categoryScope === 'SFR_ONLY'
      : s.categoryScope === 'GENERAL_ONLY';
  });

  const unitfaEnts = matchEntitiesByPattern(
    drawing.entities,
    '(^BLK_\\d+_FLR_\\d+_UNITFA_?\\d*$)|KITCHEN'
  );
  const distinctUnitfaLayers = new Set(unitfaEnts.map((e) => e.layer.toUpperCase()));
  const detectedKitchenUnits = distinctUnitfaLayers.size;

  const treeEnts = matchEntitiesByPattern(drawing.entities, '(^TREES$|URBAN_FOREST|TREE_PLANTING)');
  const effectivePlotAreaForTrees = plotEnt?.areaSqm || intake.deedPlotAreaSqm || 0;
  const treesRequiredCount =
    intake.category === 'GENERAL' && effectivePlotAreaForTrees > 0
      ? Math.max(1, Math.ceil(effectivePlotAreaForTrees / 450))
      : 0;
  let treesUndersizedCount = 0;

  for (const stepDef of activeStepDefs) {
    const issues: ValidationIssue[] = [];
    const matchedHandles: string[] = [];

    if (waivers[stepDef.stepNumber]) {
      steps.push({
        step: stepDef,
        status: 'NOT_APPLICABLE',
        issues: [],
        matchedEntityHandles: [],
        waiverNote: waivers[stepDef.stepNumber],
      });
      continue;
    }

    if (stepDef.optionalFlag && !intake[stepDef.optionalFlag]) {
      steps.push({
        step: stepDef,
        status: 'NOT_APPLICABLE',
        issues: [],
        matchedEntityHandles: [],
        waiverNote: 'Skipped per Project Settings.',
      });
      continue;
    }

    // === STEP 1: Setup, Hygiene & All 38 PLANINFO Keys ===
    if (stepDef.stepNumber === 1) {
      if (drawing.insUnits !== 6) {
        issues.push({
          id: 'S01-UNITS',
          stepNumber: 1,
          title: 'Units not set to Meters ($INSUNITS != 6)',
          ksmartErrorText: 'Drawing must be in Meters at 1:1 scale.',
          detail: `Found $INSUNITS=${drawing.insUnits ?? 'unset'}. Run UNITS -> Meters (0.00) and scale cm drawings by 0.01.`,
          severity: 'BLOCKER',
          solver: 'AUTO_CODE',
          entityHandles: [],
          autoFixable: true,
        });
      }
      if (drawing.stats.layer0Count > 0) {
        issues.push({
          id: 'S01-LAYER0',
          stepNumber: 1,
          title: `${drawing.stats.layer0Count} entity(ies) on Layer 0`,
          ksmartErrorText: 'Objects found on default Layer 0.',
          detail: 'Move all objects from Layer 0 onto the base KSMART layer.',
          severity: 'BLOCKER',
          solver: 'AUTO_CODE',
          entityHandles: drawing.entities.filter((e) => e.layer === '0').map((e) => e.handle),
          autoFixable: true,
        });
      }
      if (drawing.stats.blockCount > 0) {
        issues.push({
          id: 'S01-BLOCKS',
          stepNumber: 1,
          title: `${drawing.stats.blockCount} Block(s) (INSERT) found`,
          ksmartErrorText: 'Block references are not allowed in K-SMART DXF.',
          detail: 'Run X (Explode) on blocks while holding Shift to keep Dimensions intact.',
          severity: 'BLOCKER',
          solver: 'MANUAL',
          entityHandles: drawing.entities.filter((e) => e.type === 'INSERT').map((e) => e.handle),
        });
      }
      if (drawing.stats.hatchCount > 0) {
        issues.push({
          id: 'S01-HATCH',
          stepNumber: 1,
          title: `${drawing.stats.hatchCount} Hatch(es) found`,
          ksmartErrorText: 'Interconnected hatches are not allowed.',
          detail: 'Explode all HATCH entities before exporting DXF.',
          severity: 'BLOCKER',
          solver: 'MANUAL',
          entityHandles: drawing.entities.filter((e) => e.type === 'HATCH').map((e) => e.handle),
        });
      }
      if (drawing.stats.splineCount > 0) {
        issues.push({
          id: 'S01-SPLINE',
          stepNumber: 1,
          title: `${drawing.stats.splineCount} SPLINE entity(ies) found`,
          ksmartErrorText: 'SPLINE entities are not supported by e-DCR.',
          detail: 'Convert splines to polyline segments.',
          severity: 'BLOCKER',
          solver: 'MANUAL',
          entityHandles: drawing.entities.filter((e) => e.type === 'SPLINE').map((e) => e.handle),
        });
      }
      if (drawing.stats.mtextCount > 0) {
        issues.push({
          id: 'S01-MTEXT',
          stepNumber: 1,
          title: `${drawing.stats.mtextCount} Multiline Text (MTEXT) found`,
          ksmartErrorText: 'Multiline text (MTEXT) is not allowed.',
          detail: 'Explode all MTEXT into single-line TEXT (verify via QSELECT).',
          severity: 'BLOCKER',
          solver: 'AI_ASSIST',
          entityHandles: drawing.entities.filter((e) => e.type === 'MTEXT').map((e) => e.handle),
        });
      }
      if (drawing.stats.nonZeroZCount > 0) {
        issues.push({
          id: 'S01-ELEV',
          stepNumber: 1,
          title: `${drawing.stats.nonZeroZCount} entity(ies) have Z elevation != 0`,
          ksmartErrorText: 'Non-zero Z elevation detected.',
          detail: 'Run CHANGE -> All -> P -> ELEV -> 0 in AutoCAD.',
          severity: 'BLOCKER',
          solver: 'AUTO_CODE',
          entityHandles: drawing.entities.filter((e) => Math.abs(e.elevationZ) > 1e-4).map((e) => e.handle),
          autoFixable: true,
        });
      }

      const presentKeys = new Set(drawing.planInfo.map((p) => p.key));
      const reqKeys =
        activeSample && activeSample.planInfoKeys.length > 10
          ? activeSample.planInfoKeys
          : OFFICIAL_38_PLANINFO_KEYS;
      const missingKeys = reqKeys.filter((k) => !presentKeys.has(k));
      if (missingKeys.length > 0) {
        issues.push({
          id: 'S01-PLANINFO-MISS',
          stepNumber: 1,
          radarTag: 'PLANINFO_MISSING_KEYS',
          ksmartErrorText: `Missing ${missingKeys.length} official Ver 3.1 PLANINFO keys`,
          title: `Missing ${missingKeys.length} of ${reqKeys.length} Ver 3.1 PLANINFO keys`,
          detail: `Missing: ${missingKeys.slice(0, 8).join(', ')}${missingKeys.length > 8 ? ` (+${missingKeys.length - 8} more)` : ''}. Go to Step 3 (Rules & PlanInfo) to auto-fill & inject all 38 keys!`,
          severity: 'BLOCKER',
          solver: 'AUTO_CODE',
          entityHandles: [],
          autoFixable: true,
        });
      }

      const unresolved = drawing.planInfo.filter((p) => p.isUnresolvedPlaceholder);
      if (unresolved.length > 0) {
        issues.push({
          id: 'S01-PLANINFO-PLACEHOLDER',
          stepNumber: 1,
          radarTag: 'PLANINFO_PLACEHOLDER',
          ksmartErrorText: 'Unresolved SAMPLE or YES/NO placeholder in PLANINFO',
          title: `${unresolved.length} unresolved PLANINFO value(s) (SAMPLE / YES/NO)`,
          detail: `Replace placeholder values for: ${unresolved.map((u) => `${u.key}=${u.value}`).join(', ')}.`,
          severity: 'BLOCKER',
          solver: 'AUTO_CODE',
          entityHandles: unresolved.map((u) => u.handle),
          autoFixable: true,
        });
      }
    }

    // === STEPS 2..26 LAYER / ENTITY / CLOSED CHECKS ===
    if (stepDef.stepNumber >= 2) {
      for (const spec of stepDef.layers) {
        const isConditionallyRequired =
          spec.required ||
          (intake.storeys >= 2 && (spec.id === 'flr1_blt_up' || spec.id === 'flr1_footprint'));

        const matches = matchEntitiesByPattern(drawing.entities, spec.layerPattern);
        matchedHandles.push(...matches.map((m) => m.handle));

        if (matches.length === 0) {
          if (isConditionallyRequired) {
            issues.push({
              id: `S${stepDef.code}-MISS-${spec.id}`,
              stepNumber: stepDef.stepNumber,
              radarTag: stepDef.stepNumber === 21 ? 'URBAN_FORESTRY_TREES' : undefined,
              ksmartErrorText:
                stepDef.stepNumber === 21
                  ? 'Trees are not defined in the plan.'
                  : stepDef.stepNumber === 20
                  ? `Please define the Line in layer: ${spec.canonicalLayer} not defined in the plan.`
                  : `${spec.canonicalLayer} not defined in the plan.`,
              title: `Missing ${spec.label}`,
              detail: `No entity found on ${spec.canonicalLayer}. Expected ${spec.entityTypes.join('/')}.`,
              severity: 'BLOCKER',
              solver: stepDef.defaultSolver,
              entityHandles: [],
              suggestedLayer: spec.canonicalLayer,
            });
          }
          continue;
        }

        const wrongType = matches.filter((m) => !spec.entityTypes.includes(m.type));
        if (wrongType.length > 0) {
          const isStep20 = stepDef.stepNumber === 20;
          issues.push({
            id: `S${stepDef.code}-TYPE-${spec.id}`,
            stepNumber: stepDef.stepNumber,
            radarTag: isStep20 ? 'LEVEL_POLYLINE_BUG' : undefined,
            ksmartErrorText: isStep20
              ? `Please define the Line in layer: ${wrongType[0].layer} not defined in the plan. / Block 1 building height not defined.`
              : `Wrong entity type on ${wrongType[0].layer}`,
            title: isStep20
              ? `${wrongType[0].layer} drawn as ${wrongType[0].type} (MUST be plain LINE!)`
              : `Wrong entity type on ${spec.label}`,
            detail: isStep20
              ? 'K-SMART ignores POLYLINE on ground/roof level layers! Click Auto-Fix Safe Errors to convert to plain horizontal LINE.'
              : `Expected ${spec.entityTypes.join('/')}, found ${wrongType[0].type}.`,
            severity: 'BLOCKER',
            solver: isStep20 ? 'AUTO_CODE' : 'MANUAL',
            entityHandles: wrongType.map((w) => w.handle),
            autoFixable: isStep20,
          });
        }

        if (spec.closedRequired) {
          const openEnts = matches.filter((m) => (m.type === 'LWPOLYLINE' || m.type === 'POLYLINE') && !m.closed);
          if (openEnts.length > 0) {
            const maxGap = Math.max(...openEnts.map((o) => o.closureGapMm));
            issues.push({
              id: `S${stepDef.code}-OPEN-${spec.id}`,
              stepNumber: stepDef.stepNumber,
              ksmartErrorText: `Polyline on ${openEnts[0].layer} is not closed.`,
              title: `Unclosed polyline on ${spec.label}`,
              detail: `Open gap ~${maxGap} mm. Close using C + Enter or PEDIT -> Close in AutoCAD.`,
              severity: 'BLOCKER',
              solver: 'MANUAL',
              entityHandles: openEnts.map((o) => o.handle),
            });
          }
        }
      }
    }

    // === SPECIAL K-SMART ERROR RADAR CHECKS ===
    if (stepDef.stepNumber === 4 && plotEnt && footprintEnt) {
      const yardEnts = matchEntitiesByPattern(drawing.entities, '^BLK_\\d+_LVL_0_(FRONT|REAR|SIDE)_YARD');
      for (const yEnt of yardEnts) {
        const crosses = yEnt.vertices.some(
          (v) => minPolygonEdgeDistance([v], footprintEnt.vertices) >= 0.02 && pointInPolygon(v, footprintEnt.vertices)
        );
        if (crosses) {
          issues.push({
            id: `S04-CROSS-${yEnt.handle}`,
            stepNumber: 4,
            ksmartErrorText: `${yEnt.layer} crosses Building Footprint`,
            title: `${yEnt.layer} overlaps inside Building Footprint`,
            detail: 'Snap yard corners cleanly to outer footprint edges.',
            severity: 'BLOCKER',
            solver: 'MANUAL',
            entityHandles: [yEnt.handle, footprintEnt.handle],
          });
        }
      }
    }

    if (stepDef.stepNumber === 6 && plotEnt) {
      const blEnts = matchEntitiesByPattern(drawing.entities, '(BUILDING_LINE|BLDG_LINE|SET_BACK)');
      for (const bl of blEnts) {
        if (bl.vertices.length >= 2) {
          if (pointInPolygon(bl.vertices[0], plotEnt.vertices) || pointInPolygon(bl.vertices[bl.vertices.length - 1], plotEnt.vertices)) {
            issues.push({
              id: `S06-OVERHANG-${bl.handle}`,
              stepNumber: 6,
              radarTag: 'BUILDING_LINE_OVERHANG',
              ksmartErrorText: 'Building line does not cross plot boundary',
              title: 'Building Line trimmed inside PLOT_BOUNDARY',
              detail: 'Extend BOTH ends of the Building Line at least 0.5m outside PLOT_BOUNDARY.',
              severity: 'BLOCKER',
              solver: 'MANUAL',
              entityHandles: [bl.handle, plotEnt.handle],
            });
          }
        }
      }
    }

    if (stepDef.stepNumber === 14) {
      const pairs = [
        { floor: 'floor 0', blt: flr0BltEnt, foot: flr0FootEnt },
        { floor: 'floor 1', blt: flr1BltEnt, foot: flr1FootEnt },
      ];
      for (const p of pairs) {
        if (p.blt && p.foot) {
          const missingCross = findBuiltUpMissingCrossingVertices(p.blt.vertices, p.foot.vertices);
          if (missingCross.length > 0) {
            issues.push({
              id: `S14-NOT-CROSSING-${p.floor}`,
              stepNumber: 14,
              radarTag: 'FOOTPRINT_NOT_CROSSING',
              ksmartErrorText: `Floor level Foot Print not crossing for block 1, ${p.floor} with built-up area`,
              title: `${p.floor.toUpperCase()} Built-Up Area missing ${missingCross.length} crossing vertex(es)`,
              detail: 'Hover grip on BLT_UP_AREA -> click ADD VERTEX at every junction where Floor Footprint crosses it. NEVER add vertices to Floor Footprint!',
              severity: 'BLOCKER',
              solver: 'MANUAL',
              entityHandles: [p.blt.handle, p.foot.handle],
            });
          }
        }
      }
    }

    if (stepDef.stepNumber === 15 && intake.category === 'SFR') {
      const hasUnit2 = Array.from(distinctUnitfaLayers).some((l) => /UNITFA_?2|KITCHEN_?2/i.test(l));
      if (hasUnit2 || detectedKitchenUnits > 1) {
        issues.push({
          id: 'S15-DUAL-FAMILY-TRAP',
          stepNumber: 15,
          radarTag: 'KITCHEN_DUAL_FAMILY_TRAP',
          ksmartErrorText: 'Occupancy misread as A1 Dual Single Family Unit instead of A1 Single Family',
          title: 'Kitchen Trap: Multiple UNITFA layers in Single Family House!',
          detail: `Found ${Array.from(distinctUnitfaLayers).join(' + ')}. Merge kitchen + work area into ONE polyline on BLK_1_FLR_0_UNITFA_1.`,
          severity: 'WARNING',
          solver: 'MANUAL',
          entityHandles: unitfaEnts.map((e) => e.handle),
        });
      }
    }

    if (stepDef.stepNumber === 19 && footprintEnt) {
      for (const f of [{ label: 'floor 0', ent: flr0FootEnt }, { label: 'floor 1', ent: flr1FootEnt }]) {
        if (!f.ent) continue;
        if (Math.abs(f.ent.areaSqm - footprintEnt.areaSqm) > 0.05) {
          issues.push({
            id: `S19-AREA-${f.label}`,
            stepNumber: 19,
            radarTag: 'FOOTPRINT_AREA_MISMATCH',
            ksmartErrorText: `Floor level Foot Print Area not matching for block 1 ${f.label}: ${f.ent.areaSqm.toFixed(4)} with building foot print area: ${footprintEnt.areaSqm.toFixed(4)}`,
            title: `${f.ent.layer} area does not match Site Building Footprint`,
            detail: `Copy the exact Site Plan footprint (${footprintEnt.areaSqm.toFixed(2)} m²) onto ${f.label}.`,
            severity: 'BLOCKER',
            solver: 'MANUAL',
            entityHandles: [f.ent.handle, footprintEnt.handle],
          });
        }
        if (f.ent.uniqueVertexCount !== footprintEnt.uniqueVertexCount) {
          issues.push({
            id: `S19-VERTEX-${f.label}`,
            stepNumber: 19,
            radarTag: 'FOOTPRINT_VERTEX_MISMATCH',
            ksmartErrorText: `Floor level footprint vertex count not matching for block 1, ${f.label}: ${f.ent.uniqueVertexCount} with building footprint vertex: ${footprintEnt.uniqueVertexCount}`,
            title: `${f.ent.layer} vertex count (${f.ent.uniqueVertexCount}) != Site Footprint (${footprintEnt.uniqueVertexCount})`,
            detail: 'Delete this floor footprint, re-copy Site Building Footprint, and only add crossing vertices on BLT_UP_AREA.',
            severity: 'BLOCKER',
            solver: 'MANUAL',
            entityHandles: [f.ent.handle, footprintEnt.handle],
          });
        }
      }
    }

    if (stepDef.stepNumber === 20) {
      const levelEnts = matchEntitiesByPattern(drawing.entities, '(AVG_GROUND_LVL|GROUND_LVL|ROOF_LVL|ROOF_LEVEL|PROP_GL|PROP_RL)');
      for (const lv of levelEnts) {
        if (lv.vertices.length >= 2) {
          const dy = Math.abs(lv.vertices[lv.vertices.length - 1].y - lv.vertices[0].y);
          if (dy > 1e-4) {
            issues.push({
              id: `S20-SLOPE-${lv.handle}`,
              stepNumber: 20,
              radarTag: 'SLOPE_NON_ZERO',
              ksmartErrorText: 'Slope of BLK_1_ROOF_LVL and BLK_1_AVG_GROUND_LVL should be 0.',
              title: `${lv.layer} is tilted (${lv.slopeDegrees}°, ΔY=${(dy * 1000).toFixed(1)} mm)`,
              detail: 'Level lines must be 0.00° horizontal. Click Auto-Fix Safe Errors to level automatically!',
              severity: 'BLOCKER',
              solver: 'AUTO_CODE',
              entityHandles: [lv.handle],
              autoFixable: true,
            });
          }
        }
      }
    }

    if (stepDef.stepNumber === 21 && intake.category === 'GENERAL') {
      if (treeEnts.length > 0 && treeEnts.length < treesRequiredCount) {
        issues.push({
          id: 'G21-TREE-COUNT',
          stepNumber: 21,
          radarTag: 'URBAN_FORESTRY_TREES',
          ksmartErrorText: 'Insufficient trees per Rule 76(3) Urban Forestry.',
          title: `Found ${treeEnts.length} tree(s), requires >= ${treesRequiredCount} (1 per 450 m²)`,
          detail: 'Draw closed 1.0m × 1.5m rectangles on TREES layer in the Site Plan.',
          severity: 'BLOCKER',
          solver: 'MANUAL',
          entityHandles: treeEnts.map((t) => t.handle),
        });
      }
      for (const tr of treeEnts) {
        const w = tr.bbox.maxX - tr.bbox.minX;
        const h = tr.bbox.maxY - tr.bbox.minY;
        if (Math.min(w, h) < 0.98 || Math.max(w, h) < 1.48) {
          treesUndersizedCount += 1;
          issues.push({
            id: `G21-TREE-SIZE-${tr.handle}`,
            stepNumber: 21,
            radarTag: 'URBAN_FORESTRY_TREES',
            ksmartErrorText: 'Tree space rectangle < 1.0m × 1.5m minimum.',
            title: `Tree box ${tr.handle} undersized (${Math.min(w, h).toFixed(2)}m × ${Math.max(w, h).toFixed(2)}m)`,
            detail: 'Resize tree rectangle to >= 1.0m × 1.5m.',
            severity: 'BLOCKER',
            solver: 'MANUAL',
            entityHandles: [tr.handle],
          });
        }
      }
    }

    if (stepDef.stepNumber === 22 && intake.category === 'GENERAL') {
      const expectedAci = intake.isFullySprinklered ? 1 : 2;
      const badTd = matchEntitiesByPattern(drawing.entities, 'MAX_TRAVEL_DISTANCE').filter((t) => t.effectiveAci !== expectedAci);
      if (badTd.length > 0) {
        issues.push({
          id: 'G22-TRAVEL-ACI',
          stepNumber: 22,
          radarTag: 'TRAVEL_DISTANCE_ACI',
          ksmartErrorText: 'Wrong Index Color on MAX_TRAVEL_DISTANCE (Ver 3.1).',
          title: `MAX_TRAVEL_DISTANCE uses ACI ${badTd[0].effectiveAci} (expected ACI ${expectedAci})`,
          detail: 'Ver 3.1: ACI 1 = Fully Sprinklered, ACI 2 = Non-Sprinklered.',
          severity: 'BLOCKER',
          solver: 'AUTO_CODE',
          entityHandles: badTd.map((b) => b.handle),
        });
      }
    }

    for (const iss of issues) {
      if (iss.radarTag) radarIssues.push(iss);
    }

    const hasBlocker = issues.some((i) => i.severity === 'BLOCKER');
    const hasWarning = issues.some((i) => i.severity === 'WARNING');
    blockerCount += issues.filter((i) => i.severity === 'BLOCKER').length;
    warningCount += issues.filter((i) => i.severity === 'WARNING').length;

    steps.push({
      step: stepDef,
      status: hasBlocker ? 'FAIL' : hasWarning ? 'WARNING' : 'PASS',
      issues,
      matchedEntityHandles: matchedHandles,
    });
  }

  // Metrics
  const plotAreaCadSqm = plotEnt ? plotEnt.areaSqm : null;
  const effectivePlotArea = plotAreaCadSqm || intake.deedPlotAreaSqm;
  const footprintAreaSqm = footprintEnt ? footprintEnt.areaSqm : null;
  const coveredAreaSqm = coveredEnt ? coveredEnt.areaSqm : footprintAreaSqm;
  const coveragePct = coveredAreaSqm && effectivePlotArea ? (coveredAreaSqm / effectivePlotArea) * 100 : null;
  const maxAllowedCoveragePct = intake.category === 'GENERAL' ? 65 : intake.localBodyType === 'GRAMA_PANCHAYAT' ? 60 : 65;
  const maxAllowedFsi = intake.category === 'GENERAL' ? 3.0 : intake.localBodyType === 'GRAMA_PANCHAYAT' ? 2.5 : 3.0;
  const floor0BuiltUpSqm = flr0BltEnt ? flr0BltEnt.areaSqm : 0;
  const floor1BuiltUpSqm = flr1BltEnt ? flr1BltEnt.areaSqm : 0;
  const deductEnts = matchEntitiesByPattern(drawing.entities, '^BLK_\\d+_FLR_-?\\d+_BLT_UP_AREA_DEDUCT');
  const totalDeductionsSqm = deductEnts.reduce((acc, e) => acc + e.areaSqm * 0.5, 0);
  const netBuiltUpAreaSqm = Math.max(0, floor0BuiltUpSqm + floor1BuiltUpSqm - totalDeductionsSqm);
  const fsi = effectivePlotArea && netBuiltUpAreaSqm > 0 ? netBuiltUpAreaSqm / effectivePlotArea : null;
  const rwhRequiredLiters = coveredAreaSqm ? Math.round(coveredAreaSqm * 25) : null;
  let rwhProvidedLiters: number | null = null;
  for (const ent of drawing.entities) {
    if (ent.text && /RWH|CAPACITY|L=|LITERS/i.test(ent.text)) {
      const m = ent.text.match(/(?:L\s*=\s*|PROVIDED\s*=\s*)(\d{3,6})/i);
      if (m) {
        rwhProvidedLiters = parseInt(m[1], 10);
        break;
      }
    }
  }

  const glLine = matchEntitiesByPattern(drawing.entities, '(AVG_GROUND_LVL|GROUND_LVL|PROP_GL)').find((e) => e.vertices.length >= 2);
  const rlLine = matchEntitiesByPattern(drawing.entities, '(ROOF_LVL|ROOF_LEVEL|PROP_RL|HT_OF_BLDG)').find((e) => e.vertices.length >= 2);
  const buildingHeightM = glLine && rlLine ? Math.abs(rlLine.vertices[0].y - glLine.vertices[0].y) : null;

  const getYardMinDim = (pattern: string) => {
    const ent = matchEntitiesByPattern(drawing.entities, pattern)[0];
    if (!ent) return null;
    return Math.round(Math.min(ent.bbox.maxX - ent.bbox.minX, ent.bbox.maxY - ent.bbox.minY) * 100) / 100;
  };

  const selfCertReasons: string[] = [];
  if (intake.category !== 'SFR') selfCertReasons.push('General permits use standard scrutiny.');
  if (netBuiltUpAreaSqm >= 300) selfCertReasons.push('Built-up >= 300 m².');
  if (intake.storeys > 2) selfCertReasons.push('More than 2 storeys.');
  if (intake.excavationMoreThan15m) selfCertReasons.push('Excavation > 1.5 m.');
  if (intake.gis.crz || intake.gis.dataBank || intake.gis.railway30m) selfCertReasons.push('GIS restriction flagged.');

  const applicableSteps = steps.filter((s) => s.status !== 'NOT_APPLICABLE');
  const passedSteps = applicableSteps.filter((s) => s.status === 'PASS');
  const completionPct = applicableSteps.length > 0 ? Math.round((passedSteps.length / applicableSteps.length) * 100) : 0;

  const metrics: BuildingRuleMetrics = {
    plotAreaCadSqm,
    plotAreaDeedSqm: intake.deedPlotAreaSqm,
    footprintAreaSqm,
    footprintVertexCount: footprintEnt ? footprintEnt.uniqueVertexCount : null,
    coveredAreaSqm,
    coveragePct,
    maxAllowedCoveragePct,
    floor0BuiltUpSqm,
    floor1BuiltUpSqm,
    totalDeductionsSqm,
    netBuiltUpAreaSqm,
    fsi,
    maxAllowedFsi,
    rwhRequiredLiters,
    rwhProvidedLiters,
    rwhPass: rwhRequiredLiters !== null && rwhProvidedLiters !== null ? rwhProvidedLiters >= rwhRequiredLiters : null,
    treesRequiredCount,
    treesFoundCount: treeEnts.length,
    treesUndersizedCount,
    detectedKitchenUnits,
    detectedOccupancyLabel:
      intake.category === 'GENERAL'
        ? 'GENERAL / COMMERCIAL'
        : detectedKitchenUnits > 1
        ? 'A1 DUAL SINGLE FAMILY (TRAP!)'
        : 'A1 SINGLE FAMILY DWELLING',
    selfCertEligible: selfCertReasons.length === 0,
    selfCertReasons,
    buildingHeightM,
    setbacksMinM: {
      front: getYardMinDim('^BLK_\\d+_LVL_0_FRONT_YARD$'),
      rear: getYardMinDim('^BLK_\\d+_LVL_0_REAR_YARD$'),
      side1: getYardMinDim('^BLK_\\d+_LVL_0_SIDE_YARD_?1$'),
      side2: getYardMinDim('^BLK_\\d+_LVL_0_SIDE_YARD_?2$'),
    },
    requiredSetbacksM: getRequiredSetbacks(intake),
  };

  return {
    rulePackVersion: activeSample ? `Sample: ${activeSample.fileName}` : 'EDCR_v3.1_12-03-2026',
    category: intake.category,
    auditedAt: new Date().toISOString(),
    completionPct,
    blockerCount,
    warningCount,
    radarHitCount: radarIssues.length,
    canExportFinal: blockerCount === 0,
    steps,
    radarIssues,
    missingDrawings,
    sampleDiffs,
    comparedSampleName: activeSample?.fileName,
    metrics,
  };
}
