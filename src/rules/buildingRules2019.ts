export type RuleCodebook = 'KMBR_2019' | 'KPBR_2019_CAT1' | 'KPBR_2019_CAT2';
export type RuleOccupancy = 'A1_RESIDENTIAL' | 'A2_APARTMENT' | 'F_COMMERCIAL';
export type RuleRoadClass =
  | 'NH_SH_DISTRICT_NOTIFIED'
  | 'UNNOTIFIED_GE_6M'
  | 'UNNOTIFIED_LT_6M'
  | 'CUL_DE_SAC_OR_LANE'
  | 'SHORT_LANE';
export type OhelVoltageClass = 'NONE' | 'LT_MV_650V' | 'HV_11_TO_33KV' | 'EHV_ABOVE_33KV';

export interface PlotLocationConditions {
  nearSeaOrBackwater: boolean;
  seaDistanceM: number;
  nearForestOrWildlife: boolean;
  nearRailwayTrack: boolean;
  railwayDistanceM: number;
  inPaddyWetlandDataBank: boolean;
  inWayanadOrIdukkiHazard: boolean;
  ohelVoltage: OhelVoltageClass;
  hasExistingWellNearby: boolean;
  wellToSepticDistanceM: number;
  septicToBoundaryDistanceM: number;
}

export interface BuildingRulesInput {
  codebook: RuleCodebook;
  occupancy: RuleOccupancy;
  plotAreaValue: number;
  plotAreaUnit: 'SQM' | 'CENT' | 'ARE';
  proposedCoveredSqm: number;
  proposedTotalBuiltUpSqm: number;
  deductibleVerandahBalconySqm: number;
  fullDeductionPorchEtcSqm: number;
  storeys: number;
  buildingHeightM: number;
  roadClass: RuleRoadClass;
  roadWidthM: number;
  excavationMoreThan15m: boolean;
  ownerHasNoOtherLand: boolean;
  location: PlotLocationConditions;
}

export interface LocationAlert {
  id: string;
  severity: 'BLOCKER' | 'WARNING' | 'PASS';
  category: string;
  title: string;
  ruleRef: string;
  detail: string;
}

export interface BuildingRulesCalculation {
  plotAreaSqm: number;
  plotAreaCents: number;
  plotAreaAres: number;
  isSmallPlot: boolean;
  isTinyPlot81: boolean;
  heightIncrementM: number;
  setbacks: {
    frontAvgM: number;
    frontMinM: number;
    rearAvgM: number;
    rearMinM: number;
    side1MinM: number;
    side2MinM: number;
    blankWallNote: string;
  };
  maxCoveragePct: number;
  maxAllowedCoveredSqm: number;
  actualCoveragePct: number;
  coveragePass: boolean;
  netFloorAreaSqm: number;
  baseFsiMax: number;
  additionalFeeFsiMax: number;
  actualFsi: number;
  fsiStatus: 'WITHIN_FREE_FSI' | 'NEEDS_ADDITIONAL_FSI_FEE' | 'EXCEEDS_MAX_FSI';
  rwhRequiredLiters: number;
  openSpacePermeableMinSqm: number;
  urbanForestryTreesRequired: number;
  ohelRequiredClearance: { verticalM: string; horizontalM: string } | null;
  locationAlerts: LocationAlert[];
  selfCertEligible: boolean;
  selfCertNotes: string[];
}

export function calculateBuildingRules2019(input: BuildingRulesInput): BuildingRulesCalculation {
  // 1. Exact Area Conversions (1 Cent = 40.4685642 m², 1 Are = 100 m²)
  const plotAreaSqm =
    input.plotAreaUnit === 'SQM'
      ? input.plotAreaValue
      : input.plotAreaUnit === 'ARE'
      ? input.plotAreaValue * 100
      : input.plotAreaValue * 40.4685642;

  const safePlot = Math.max(0.1, plotAreaSqm);
  const plotAreaCents = Math.round((safePlot / 40.4685642) * 100) / 100;
  const plotAreaAres = Math.round((safePlot / 100) * 100) / 100;

  // 2. Small Plot & Tiny Plot Checks
  const isSmallPlot =
    safePlot <= 125 &&
    input.proposedTotalBuiltUpSqm <= 200 &&
    input.buildingHeightM <= 10 &&
    (input.occupancy === 'A1_RESIDENTIAL' || input.occupancy === 'F_COMMERCIAL');

  const isTinyPlot81 =
    input.codebook === 'KMBR_2019' &&
    input.occupancy === 'A1_RESIDENTIAL' &&
    safePlot <= 81 &&
    input.proposedTotalBuiltUpSqm <= 100 &&
    input.buildingHeightM <= 8 &&
    input.roadWidthM <= 3.0 &&
    input.ownerHasNoOtherLand;

  // 3. Height Modifier — Rule 26(6): +0.5 m per 3 m (or fraction) above 10 m
  const heightIncrementM =
    input.buildingHeightM > 10 ? Math.ceil((input.buildingHeightM - 10) / 3) * 0.5 : 0;

  // 4. Table 4 Setbacks + Rule 23 Road Margin
  let frontAvgM = 3.0;
  let frontMinM = 1.8;
  let rearAvgM = 1.5;
  let rearMinM = 1.0;
  let side1MinM = 1.0;
  let side2MinM = 1.0;

  if (isTinyPlot81) {
    frontAvgM = 1.0;
    frontMinM = 1.0;
    rearAvgM = 1.0;
    rearMinM = 0.5;
    side1MinM = 0.6;
    side2MinM = 0.6;
  } else if (isSmallPlot) {
    frontAvgM = 1.8;
    frontMinM = 1.2;
    rearAvgM = 1.0;
    rearMinM = 0.5;
    side1MinM = 0.6;
    side2MinM = 0.6;
  } else if (input.occupancy === 'F_COMMERCIAL') {
    frontAvgM = 3.0;
    frontMinM = 3.0;
    rearAvgM = 1.5;
    rearMinM = 1.0;
    side1MinM = 1.2;
    side2MinM = 1.0;
  }

  let roadMarginMin = 2.0;
  if (input.roadClass === 'NH_SH_DISTRICT_NOTIFIED' || input.roadClass === 'UNNOTIFIED_GE_6M') {
    roadMarginMin = 3.0;
  } else if (input.roadClass === 'UNNOTIFIED_LT_6M' || input.roadClass === 'CUL_DE_SAC_OR_LANE') {
    roadMarginMin = isSmallPlot || isTinyPlot81 ? frontMinM : 2.0;
  } else if (input.roadClass === 'SHORT_LANE') {
    roadMarginMin = isTinyPlot81 ? 1.0 : 1.5;
  }

  frontAvgM = Math.max(frontAvgM, roadMarginMin) + heightIncrementM;
  frontMinM = Math.max(frontMinM, roadMarginMin) + heightIncrementM;
  rearAvgM += heightIncrementM;
  rearMinM += heightIncrementM;
  side1MinM += heightIncrementM;
  side2MinM += heightIncrementM;

  const blankWallNote =
    input.codebook !== 'KMBR_2019' && input.occupancy === 'A1_RESIDENTIAL'
      ? 'KPBR Aug 2026 Amendment (S.R.O. 682/2026): Any ONE non-front yard can be reduced down to 0.50 m if that wall has NO openings (no windows/doors/ventilators).'
      : 'Reducing side/rear yard below 1.0 m on standard plots needs blank wall / written neighbour consent (NOC_TO_ABUT_SIDE / REAR) per Rule 26.';

  // 5. Coverage & FSI
  let maxCoveragePct = 65;
  let baseFsiMax = 3.0;
  let additionalFeeFsiMax = 4.0;

  if (input.codebook === 'KPBR_2019_CAT2') {
    maxCoveragePct = 60;
    baseFsiMax = 2.5;
    additionalFeeFsiMax = 3.5;
  } else if (input.occupancy === 'F_COMMERCIAL') {
    maxCoveragePct = 65;
    baseFsiMax = 2.75;
    additionalFeeFsiMax = 4.0;
  }

  const maxAllowedCoveredSqm = (safePlot * maxCoveragePct) / 100;
  const actualCoveragePct = (input.proposedCoveredSqm / safePlot) * 100;
  const coveragePass = actualCoveragePct <= maxCoveragePct + 0.01;

  const netFloorAreaSqm = Math.max(
    0,
    input.proposedTotalBuiltUpSqm -
      input.deductibleVerandahBalconySqm * 0.5 -
      input.fullDeductionPorchEtcSqm
  );
  const actualFsi = netFloorAreaSqm / safePlot;
  const fsiStatus =
    actualFsi <= baseFsiMax + 0.001
      ? 'WITHIN_FREE_FSI'
      : actualFsi <= additionalFeeFsiMax + 0.001
      ? 'NEEDS_ADDITIONAL_FSI_FEE'
      : 'EXCEEDS_MAX_FSI';

  // 6. RWH, Permeability & Urban Forestry
  const rwhRequiredLiters = Math.round(Math.max(0, input.proposedCoveredSqm) * 25);
  const openSpacePermeableMinSqm = Math.max(0, (safePlot - input.proposedCoveredSqm) * 0.5);
  const urbanForestryTreesRequired =
    input.occupancy === 'A1_RESIDENTIAL' ? 0 : Math.max(1, Math.ceil(safePlot / 450));

  // 7. Overhead Electric Line (Table 2)
  let ohelRequiredClearance: { verticalM: string; horizontalM: string } | null = null;
  if (input.location.ohelVoltage === 'LT_MV_650V') {
    ohelRequiredClearance = { verticalM: '2.5 m', horizontalM: '1.2 m' };
  } else if (input.location.ohelVoltage === 'HV_11_TO_33KV') {
    ohelRequiredClearance = { verticalM: '3.7 m', horizontalM: '2.0 m' };
  } else if (input.location.ohelVoltage === 'EHV_ABOVE_33KV') {
    ohelRequiredClearance = {
      verticalM: '3.7 m + 0.3 m per extra 33 kV',
      horizontalM: '2.0 m + 0.3 m per extra 33 kV',
    };
  }

  // 8. Plot Location, Sanitation & Environmental Alerts
  const locationAlerts: LocationAlert[] = [];
  const loc = input.location;

  // Well to Septic Tank / Soak Pit (Rule 75(2)(iv) — strict 7.5 m!)
  if (loc.hasExistingWellNearby) {
    if (loc.wellToSepticDistanceM < 7.5) {
      locationAlerts.push({
        id: 'LOC-WELL-SEPTIC',
        severity: 'BLOCKER',
        category: 'Sanitation',
        title: `Well to Septic / Soak Pit is ${loc.wellToSepticDistanceM} m (MUST be ≥ 7.5 m!)`,
        ruleRef: 'Rule 75(2)(iv) KPBR / KMBR 2019',
        detail:
          'No septic tank, soak pit, leach pit, or waste pit is permitted within 7.5 m radial distance of ANY existing drinking water well (own or neighbour’s). Local bodies cannot relax this limit.',
      });
    } else {
      locationAlerts.push({
        id: 'LOC-WELL-OK',
        severity: 'PASS',
        category: 'Sanitation',
        title: `Well to Septic / Soak Pit (${loc.wellToSepticDistanceM} m ≥ 7.5 m) — Compliant`,
        ruleRef: 'Rule 75(2)(iv)',
        detail: 'Meets statutory 7.5 m radial groundwater buffer.',
      });
    }
  }

  if (loc.septicToBoundaryDistanceM < 1.2) {
    locationAlerts.push({
      id: 'LOC-SEPTIC-BND',
      severity: 'BLOCKER',
      category: 'Sanitation',
      title: `Septic / Soak Pit to Plot Boundary is ${loc.septicToBoundaryDistanceM} m (MUST be ≥ 1.20 m)`,
      ruleRef: 'Rule 75 KPBR / KMBR 2019',
      detail: 'Maintain at least 1.20 m clear distance between septic tank/soak pit and adjoining property boundary.',
    });
  }

  // Sea / Backwater CRZ (CZMP 2019)
  if (loc.nearSeaOrBackwater) {
    const isNdz = loc.seaDistanceM <= 200;
    locationAlerts.push({
      id: 'LOC-CRZ',
      severity: isNdz ? 'BLOCKER' : 'WARNING',
      category: 'Sea / CRZ',
      title: isNdz
        ? `Within ${loc.seaDistanceM} m of Coast / Tidal Water — High CRZ / NDZ Restriction!`
        : `Within ${loc.seaDistanceM} m of Coast — Verify CRZ Boundary (500 m Sea / 50 m Tidal Creek)`,
      ruleRef: 'CRZ Notification 2019 / Kerala CZMP',
      detail:
        'Set CRZ=YES in PLANINFO and check Kerala CZMP map: 500 m CRZ from open sea HTL (200 m NDZ in CRZ-IIIB, 50 m in CRZ-IIIA), 50 m along tidal rivers/backwaters & mangroves, 20 m on backwater islands. KCZMA NOC required.',
    });
  }

  // Forest / Wildlife Sanctuary / ESZ
  if (loc.nearForestOrWildlife) {
    locationAlerts.push({
      id: 'LOC-FOREST',
      severity: 'WARNING',
      category: 'Forest / ESZ',
      title: 'Plot Near Reserved Forest / Wildlife Sanctuary / ESZ',
      ruleRef: 'Kerala Forest / Wildlife ESZ Norms',
      detail:
        'Obtain Forest Department NOC / verify Eco-Sensitive Zone (ESZ) boundary via K-SMART Know Your Land before filing. Tree felling requires Forest permission where notified.',
    });
  }

  // Railway Track 30 m rule
  if (loc.nearRailwayTrack) {
    locationAlerts.push({
      id: 'LOC-RAIL',
      severity: loc.railwayDistanceM <= 30 ? 'BLOCKER' : 'WARNING',
      category: 'Railway',
      title:
        loc.railwayDistanceM <= 30
          ? `Within ${loc.railwayDistanceM} m of Railway Track — Railway NOC Mandatory!`
          : `Railway track ${loc.railwayDistanceM} m away (NOC mandatory within 30 m)`,
      ruleRef: 'KMBR / KPBR 2019 Rule 5(4)',
      detail:
        'Any proposed building within 30 m from Railway track boundary (100 m for telecom towers) requires prior NOC from the Railway Authority.',
    });
  }

  // Paddy / Wetland Data Bank
  if (loc.inPaddyWetlandDataBank) {
    locationAlerts.push({
      id: 'LOC-PADDY',
      severity: 'BLOCKER',
      category: 'Land Type',
      title: 'Paddy / Wetland (Nilam / Data Bank) Conversion Needed',
      ruleRef: 'Kerala Conservation of Paddy Land & Wetland Act, 2008',
      detail:
        'Permit cannot be issued on Nilam/Wetland entries without RDO Form 5 (removal from Data Bank) and Form 6 (land conversion order) + updated BTR/Tax Receipt.',
    });
  }

  // Wayanad / Idukki Hazard
  if (loc.inWayanadOrIdukkiHazard) {
    locationAlerts.push({
      id: 'LOC-HAZARD',
      severity: 'WARNING',
      category: 'Hazard Zone',
      title: 'Wayanad Landslide / Idukki DDMA Zone Restrictions Apply',
      ruleRef: 'PLANINFO Ver 3.1 Hazard Rules',
      detail:
        'Set WAYANAD_LANDSLIDE_PRONE_ZONE or DDMA_IDUKKI_ZONE accurately in PLANINFO and verify storey/cutting restrictions on K-Map.',
    });
  }

  // OHEL
  if (ohelRequiredClearance) {
    locationAlerts.push({
      id: 'LOC-OHEL',
      severity: 'WARNING',
      category: 'Electric Line',
      title: `OHEL Clearance Required: Vertical ≥ ${ohelRequiredClearance.verticalM} | Horizontal ≥ ${ohelRequiredClearance.horizontalM}`,
      ruleRef: 'KMBR / KPBR 2019 Table 2',
      detail:
        'Mark OHEL line, VOLTAGE_KV, and horizontal clearance in Site Plan (Step 10) AND vertical clearance in Section (Step 20).',
    });
  }

  // 9. Self-Certification Check (Rules 19A-19F, Oct 2025 Amendment)
  const selfCertNotes: string[] = [];
  if (input.occupancy !== 'A1_RESIDENTIAL') {
    selfCertNotes.push('Only Group A1 Single Family Residential (or Green G1 <= 200 m²) qualifies.');
  }
  if (input.proposedTotalBuiltUpSqm >= 300) {
    selfCertNotes.push(`Built-up area (${input.proposedTotalBuiltUpSqm} m²) must be strictly < 300 m².`);
  }
  if (input.storeys > 2) {
    selfCertNotes.push(`Storeys (${input.storeys}) exceeds the 2-storey limit (excluding basement).`);
  }
  if (input.excavationMoreThan15m) {
    selfCertNotes.push('Excavation depth > 1.5 m disqualifies self-certification (Rule 19A(5)).');
  }
  if (loc.nearSeaOrBackwater || loc.nearForestOrWildlife || loc.inPaddyWetlandDataBank || (loc.nearRailwayTrack && loc.railwayDistanceM <= 30)) {
    selfCertNotes.push('Environmental / Statutory NOC triggered (CRZ, Forest, Data Bank, or Railway ≤ 30 m).');
  }

  return {
    plotAreaSqm: Math.round(safePlot * 100) / 100,
    plotAreaCents,
    plotAreaAres,
    isSmallPlot,
    isTinyPlot81,
    heightIncrementM,
    setbacks: {
      frontAvgM: Math.round(frontAvgM * 100) / 100,
      frontMinM: Math.round(frontMinM * 100) / 100,
      rearAvgM: Math.round(rearAvgM * 100) / 100,
      rearMinM: Math.round(rearMinM * 100) / 100,
      side1MinM: Math.round(side1MinM * 100) / 100,
      side2MinM: Math.round(side2MinM * 100) / 100,
      blankWallNote,
    },
    maxCoveragePct,
    maxAllowedCoveredSqm: Math.round(maxAllowedCoveredSqm * 100) / 100,
    actualCoveragePct: Math.round(actualCoveragePct * 100) / 100,
    coveragePass,
    netFloorAreaSqm: Math.round(netFloorAreaSqm * 100) / 100,
    baseFsiMax,
    additionalFeeFsiMax,
    actualFsi: Math.round(actualFsi * 100) / 100,
    fsiStatus,
    rwhRequiredLiters,
    openSpacePermeableMinSqm: Math.round(openSpacePermeableMinSqm * 100) / 100,
    urbanForestryTreesRequired,
    ohelRequiredClearance,
    locationAlerts,
    selfCertEligible: selfCertNotes.length === 0,
    selfCertNotes,
  };
}

export const MAJOR_KERALA_DISTANCE_TABLE = [
  { item: 'Existing Open Well ↔ Septic Tank / Soak Pit / Leach Pit', minValue: '7.50 m radial', rule: 'Rule 75(2)(iv) — Strictly Non-Relaxable' },
  { item: 'Septic Tank / Soak Pit / Waste Pit ↔ Plot Boundary', minValue: '1.20 m', rule: 'Rule 75 KPBR / KMBR 2019' },
  { item: 'Open Well ↔ Plot Boundary', minValue: '1.20 m (1.50 m road)', rule: 'KMBR / KPBR 2019' },
  { item: 'Overhead Electric Line — LT / MV (≤ 650 V)', minValue: '2.5 m Vert | 1.2 m Horiz', rule: 'Table 2 (OHEL Clearances)' },
  { item: 'Overhead Electric Line — HV (11 kV – 33 kV)', minValue: '3.7 m Vert | 2.0 m Horiz', rule: 'Table 2 (OHEL Clearances)' },
  { item: 'Overhead Electric Line — EHV (> 33 kV)', minValue: '+0.3 m per extra 33 kV', rule: 'Table 2 (Both Vert & Horiz)' },
  { item: 'Railway Track Boundary ↔ Proposed Building', minValue: '30.0 m (NOC inside)', rule: 'Rule 5(4) (100 m for towers)' },
  { item: 'Sea Coast HTL (CRZ) / Tidal Creek / Mangroves', minValue: '500 m Sea | 50 m Creek/Mangrove', rule: 'CRZ 2019 (200 m / 50 m NDZ)' },
  { item: 'Reserved Forest / Wildlife ESZ Boundary', minValue: 'Forest NOC / ESZ Check', rule: 'Verify on K-SMART Know Your Land' },
  { item: 'Post-Completion Setback Tolerance', minValue: '5% of min yard or 25 cm', rule: 'Rule 20 (whichever is less; excl. road)' },
];

export const BUILDING_RULES_2019_REFERENCE = [
  {
    title: 'Minimum Room Sizes & Ceiling Heights',
    badge: 'Habitability',
    items: [
      'Bathroom (separate): Min area 1.50 m², min width 1.10 m.',
      'Latrine / WC (separate): Min area 1.10 m², min width 1.00 m.',
      'Combined Bath + WC: Min area 2.20 m², min width 1.10 m.',
      'Ceiling Height: Min 2.75 m standard habitable room (2.40 m allowed for AC rooms under KPBR Aug 2026 amendment).',
    ],
  },
  {
    title: 'Staircase Dimensions (SFR vs General)',
    badge: 'Circulation',
    items: [
      'Single Family House (A1): Min width 0.90 m, min tread 0.25 m, max riser 0.18 m, handrail ≥ 0.90 m, headroom ≥ 2.20 m.',
      'General / Apartments / Commercial: Min width 1.20 m, min tread 0.30 m, max riser 0.15 m, handrail ≥ 0.90 m, headroom ≥ 2.20 m.',
      'Stair cabin on terrace is EXCLUDED from Building Height.',
    ],
  },
  {
    title: 'Covered Area vs. Floor Area Deductions',
    badge: 'Area Math',
    items: [
      'Covered Area (Coverage %): Includes covered parking & projecting cantilevered balconies (DO NOT deduct cantilevered balconies!). Excludes open steps/ramps, cantilevered car porch, sunshades, wells, uncovered pool & full basements.',
      '50% Floor Area Deduction (FSI): Sit-outs, verandahs & balconies open on at least ONE side.',
      '100% Floor Area Deduction (FSI): Open ground platforms, car porches, plinth offsets ≤ 5 cm, lofts, sun breakers, pump/generator/solar rooms.',
    ],
  },
  {
    title: 'Building Height & Average Ground Level',
    badge: 'Section Rules',
    items: [
      'Flat Roof: Vertical distance from Average Proposed Ground Level to highest top point of flat slab.',
      'Pitched / Sloped Roof: Measured to exact MIDPOINT between eaves and ridge.',
      'Dome Roof: Highest point of dome. Exclude stair cabin, OHT, parapet, lift/AC room & sloping-site support columns ≤ 3.0 m.',
      'Sloped Plots: Average Ground Level = average of lowest & highest proposed ground levels touching the building.',
    ],
  },
  {
    title: 'Permit Validity, OC & Parking (2025–2026)',
    badge: 'Latest Rules',
    items: [
      'Permit Validity: 5 years initial, extendable once by 5 years (10% fee), up to 15 years total via District Level Committee.',
      'Occupancy Certificate (Oct 2025): Single/dual-unit A1 homes up to 500 m² can get OC once structure, external doors, min sanitation & stair handrails are done.',
      'Open Space Permeability: Keep ≥ 50% of open area unpaved/permeable.',
      'Urban Forestry (Rule 76(3)): Non-SFR buildings need 1 tree box (≥ 1.0 m × 1.5 m) per 450 m² plot area on TREES layer in Site Plan.',
    ],
  },
];
