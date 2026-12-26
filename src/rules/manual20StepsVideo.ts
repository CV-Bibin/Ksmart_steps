export interface ManualVideoStep {
  stepNumber: number;
  code: string;
  phase: 'SETUP_SHEETS' | 'SITE_PLAN' | 'FLOOR_PLANS' | 'SECTION_UPLOAD';
  title: string;
  videoTimeLabel: string;
  youtubeSeconds: number;
  summary: string;
  beforeYouStart: string;
  layerHints: Array<{ name: string; entity: string; aci: number }>;
  autocadWalkthrough: Array<{
    actionTitle: string;
    cmd: string;
    exactSteps: string;
    verifyCheck: string;
  }>;
  checklistItems: string[];
  criticalTraps: string[];
}

export const YOUTUBE_TUTORIAL_ID = 'nozQC9l8aeM';

export function getYoutubeStepUrl(seconds: number): string {
  return `https://youtu.be/${YOUTUBE_TUTORIAL_ID}?t=${seconds}`;
}

export const MANUAL_20_VIDEO_STEPS: ManualVideoStep[] = [
  {
    stepNumber: 1,
    code: '01',
    phase: 'SETUP_SHEETS',
    title: 'Drawing Setup, 1:1 Meters, Cleanup, Sheet Frames & PLANINFO',
    videoTimeLabel: '02:07 – 21:37',
    youtubeSeconds: 127,
    summary:
      'Convert your normal architectural drawing (Ground, First, Elevation, Section, Site, Key, Service, Utility plans) into a clean 1:1 Meter AutoCAD 2018 DXF with official K-SMART sheets and all 38 PLANINFO values.',
    beforeYouStart:
      'Keep two files open side-by-side in AutoCAD: (1) Official K-SMART Layer Matrix DWG, and (2) a brand-new blank DWG where you paste your completed plans.',
    layerHints: [
      { name: 'KSMART', entity: 'All base drawing geometry & single-line text', aci: 7 },
      { name: 'PLANINFO', entity: 'Single-line TEXT (38 Ver 3.1 keys)', aci: 2 },
    ],
    autocadWalkthrough: [
      {
        actionTitle: 'Set File Units to Meters',
        cmd: 'UNITS',
        exactSteps: 'Open a new blank DWG -> type UNITS -> press Enter -> set Precision to 0.00 -> change Insertion Scale to Meters -> click OK.',
        verifyCheck: 'Units dialog shows Decimal, 0.00, Meters.',
      },
      {
        actionTitle: 'Paste Drawing & Switch ALL Dimensions to KSMART Style FIRST',
        cmd: 'QSE / MA',
        exactSteps: 'Paste your drawing (delete your old title block). Copy ONE dimension from the official Layer Matrix into your drawing. Run QSE (Quick Select) -> Object Type: Rotated Dimension -> Color != Yellow -> OK -> in Properties (Ctrl+1) change Dim Style to KSMART. Repeat for Aligned Dimension.',
        verifyCheck: 'Every dimension shows Dim Style = KSMART BEFORE you scale!',
      },
      {
        actionTitle: 'Scale 1:100 cm Drawing to 1:1 Meters',
        cmd: 'SC -> 0.01',
        exactSteps: 'Press Ctrl+A -> type SC -> Enter -> click any base point -> type 0.01 -> Enter.',
        verifyCheck: 'Measure a 3.00 m bedroom wall with DI — it must read 3.00 (not 300).',
      },
      {
        actionTitle: 'Explode Blocks, Hatches & MTEXT (Keep Dimensions Intact!)',
        cmd: 'X (Explode)',
        exactSteps: 'Select each view (Elevation, Section, Plans) -> hold Shift and click Dimensions to UNSELECT them -> type X -> Enter. Repeat until zero Blocks, Hatches, or MTEXT remain (confirm via QSE).',
        verifyCheck: 'QSE Object Type dropdown shows NO Block Reference, NO Hatch, NO MText, NO Spline.',
      },
      {
        actionTitle: 'Move Off Layer 0, Set ByLayer, Flatten Z=0 & Purge',
        cmd: 'CH -> P -> E -> 0 / PU',
        exactSteps: 'Press Ctrl+A -> switch Layer to KSMART -> set Lineweight to ByLayer. Type CH -> All -> Enter -> P -> Enter -> E -> Enter -> 0 -> Enter -> Esc. Then type PU -> click Purge All Checked Items twice.',
        verifyCheck: 'Layer dropdown shows ONLY 0, Defpoints, and KSMART; all objects have Z = 0.',
      },
      {
        actionTitle: 'Place Official Sheets, Fill PLANINFO & Save as 2018 DXF',
        cmd: 'SAVEAS -> 2018 DXF',
        exactSteps: 'Copy A2/A1/A0 sheet frames from Matrix over your views (keep the right-hand stamping box 100% empty; delete manual area tables). Copy PLANINFO block -> edit ONLY yellow values (never touch red keys, never leave SAMPLE or YES/NO). Save As -> AutoCAD 2018 DXF (*.dxf).',
        verifyCheck: 'File ends in .dxf, text height >= 0.30, and every PLANINFO line has a real answer.',
      },
    ],
    checklistItems: [
      'Units = Meters (0.00), scaled cm to 1:1 m (factor 0.01).',
      'All Aligned & Rotated Dimensions set to KSMART DimStyle BEFORE scaling.',
      'Zero Blocks, Hatches, Splines, or MTEXT remaining.',
      'Nothing on Layer 0; Lineweights = ByLayer; Z Elevation = 0; Purged.',
      'Right-hand stamping area inside every sheet frame is completely empty.',
      'All 38 PLANINFO yellow values filled (including Ver 3.1 EFFLUENT_PRODUCING).',
    ],
    criticalTraps: [
      'Scaling before changing DimStyle blows up dimension arrows/text across the whole drawing.',
      'Leaving even ONE "SAMPLE" or "YES/NO" placeholder in PLANINFO triggers automatic rejection.',
    ],
  },
  {
    stepNumber: 2,
    code: '02',
    phase: 'SETUP_SHEETS',
    title: 'Define PDF Print Sheets (Option 1 vs Option 2)',
    videoTimeLabel: '21:45 – 29:28',
    youtubeSeconds: 1305,
    summary:
      'Assign official K-SMART print layers to every sheet frame using Match Properties (MA). Use Option 2 for normal 1–2 storey houses; use Option 1 for large multi-building projects.',
    beforeYouStart:
      'Make sure your Site Plan, Service Plan, Utility Details (RWH/Septic/Waste), Ground Floor, First Floor, Elevation, and Section are neatly arranged inside their sheet frames.',
    layerHints: [
      { name: 'SITE_PLAN_PRINT', entity: 'Closed Sheet 1 boundary', aci: 7 },
      { name: 'SERVICE_PLAN_PRINT', entity: 'Closed Sheet 2 boundary', aci: 7 },
      { name: 'RWH / SEPTIC / WASTE PRINT', entity: 'Utility Sheet 3 boundaries', aci: 7 },
      { name: 'BLK_1_FLR_0/1 / ELEVATION / SECTION PRINT', entity: 'Building Sheet 4 boundaries', aci: 7 },
    ],
    autocadWalkthrough: [
      {
        actionTitle: 'Assign Site Plan & Service Plan Print Frames',
        cmd: 'MA',
        exactSteps: 'Type MA -> Enter -> click Site Plan Print frame in Matrix -> click your Site Plan boundary -> Enter. Repeat for Service Plan Print.',
        verifyCheck: 'Click each border -> Layer box shows SITE_PLAN_PRINT / SERVICE_PLAN_PRINT.',
      },
      {
        actionTitle: 'Assign Utility Plan Print Details (Sheet 3)',
        cmd: 'MA',
        exactSteps: 'Run MA separately for RWH Tank Print, Septic Tank Print, and Waste Disposal Print onto their matching detail views on the Utility Sheet.',
        verifyCheck: 'Each utility block shows its exact RWH/Septic/Waste print layer.',
      },
      {
        actionTitle: 'Assign Building Plan, Elevation & Section Prints (Sheet 4)',
        cmd: 'MA',
        exactSteps: 'Under Block 1, run MA for Floor 0 (Ground), Floor 1 (First), Elevation Print, and Section Print. Only add Excavation Details Print if cutting depth > 1.5 m.',
        verifyCheck: 'Every floor present in your house + Elevation + Section has a print layer assigned.',
      },
    ],
    checklistItems: [
      'Site Plan Print & Service Plan Print assigned.',
      'Utility Print layers (RWH, Septic, Waste Pit) assigned.',
      'Block 1 Floor 0, Floor 1, Elevation Print, and Section Print assigned.',
    ],
    criticalTraps: [
      'Forgetting ELEVATION_PLAN_PRINT or a floor print layer causes blank or rejected PDF sheets.',
    ],
  },
  {
    stepNumber: 3,
    code: '03',
    phase: 'SITE_PLAN',
    title: 'Plot Boundary, Building Footprint & Covered Area (Site Plan)',
    videoTimeLabel: '29:37 – 36:06',
    youtubeSeconds: 1777,
    summary:
      'Draw 3 strictly CLOSED polylines in the Site Plan: Plot Boundary, Building Footprint (outer union of all floors including cantilevered balconies), and Covered Area.',
    beforeYouStart:
      'Always start tracing every polyline from the TOP-LEFT corner clockwise so you never lose track of your start point.',
    layerHints: [
      { name: 'PLOT_BOUNDARY', entity: 'Closed LWPOLYLINE', aci: 7 },
      { name: 'BLK_1_LVL_0_BLDG_FOOT_PRINT', entity: 'Closed LWPOLYLINE', aci: 1 },
      { name: 'BLK_1_COVERED_AREA', entity: 'Closed LWPOLYLINE', aci: 3 },
    ],
    autocadWalkthrough: [
      {
        actionTitle: 'Draw & Assign Plot Boundary',
        cmd: 'PL -> C + Enter',
        exactSteps: 'Type PL -> click top-left plot corner -> zoom into every bend/corner -> at the last point type C and press Enter (NEVER just click back on the start point!). Run MA from Matrix -> PLOT_BOUNDARY.',
        verifyCheck: 'Ctrl+1 Properties shows Closed = Yes, Layer = PLOT_BOUNDARY, Area matches Land Tax Receipt.',
      },
      {
        actionTitle: 'Draw & Assign Building Footprint (Block 1)',
        cmd: 'PL -> C + Enter -> MA',
        exactSteps: 'Trace the outermost top-view boundary of ALL floors combined (include projecting upper balconies/cantilevers!) -> close with C + Enter -> run MA to BLK_1_LVL_0_BLDG_FOOT_PRINT.',
        verifyCheck: 'Closed = Yes; note the exact Vertex count (you must preserve this exact count in Step 19!).',
      },
      {
        actionTitle: 'Copy Footprint for Covered Area',
        cmd: 'CO -> MA',
        exactSteps: 'Copy Building Footprint in place (or slightly aside then move back) -> run MA to BLK_1_COVERED_AREA. Only add Covered Area Deduction for valid exclusions like open courtyard/nadumuttam or cantilevered car porch — NEVER deduct cantilevered balconies!',
        verifyCheck: 'Closed = Yes; Layer = BLK_1_COVERED_AREA.',
      },
    ],
    checklistItems: [
      'PLOT_BOUNDARY is Closed = Yes and matches deed/PLANINFO area.',
      'BLK_1_LVL_0_BLDG_FOOT_PRINT includes all upper-floor cantilevered projections.',
      'BLK_1_COVERED_AREA assigned (no invalid balcony deduction).',
    ],
    criticalTraps: [
      'RENOVATION TRAP: Never use "Existing Building Footprint (Not for Permit)" on a house being extended — use it ONLY for separate unrelated buildings already on the plot.',
    ],
  },
  {
    stepNumber: 4,
    code: '04',
    phase: 'SITE_PLAN',
    title: 'Setback Yards — Front, Rear, Side 1 & Side 2 (Site Plan)',
    videoTimeLabel: '36:06 – 40:05',
    youtubeSeconds: 2166,
    summary:
      'Trace 4 closed yard polygons cleanly inside PLOT_BOUNDARY and touching the outer edge of BLK_1_LVL_0_BLDG_FOOT_PRINT without crossing inside it.',
    beforeYouStart:
      'Type DS (Drafting Settings) -> turn ON Endpoint/Midpoint snaps AND turn ON Selection Cycling so picking overlapping edges is effortless.',
    layerHints: [
      { name: 'BLK_1_LVL_0_FRONT_YARD', entity: 'Closed LWPOLYLINE', aci: 4 },
      { name: 'BLK_1_LVL_0_REAR_YARD', entity: 'Closed LWPOLYLINE', aci: 5 },
      { name: 'BLK_1_LVL_0_SIDE_YARD1', entity: 'Closed LWPOLYLINE', aci: 6 },
      { name: 'BLK_1_LVL_0_SIDE_YARD2', entity: 'Closed LWPOLYLINE', aci: 30 },
    ],
    autocadWalkthrough: [
      {
        actionTitle: 'Enable Selection Cycling & Object Snaps',
        cmd: 'DS',
        exactSteps: 'Type DS -> Object Snap tab (enable Endpoint, Intersection, Midpoint) -> Selection Cycling tab -> tick Allow Selection Cycling -> OK.',
        verifyCheck: 'Hovering overlapping lines shows the dual-square cycling icon.',
      },
      {
        actionTitle: 'Draw All 4 Yard Polygons & Match Layers',
        cmd: 'PL -> C + Enter -> MA',
        exactSteps: 'Draw closed polylines for Front Yard (road side), Rear Yard (any non-front side with >= 1.5 m), Side Yard 1, and Side Yard 2. Apply MA from Matrix Block 1 Yards.',
        verifyCheck: 'All 4 yards show Closed = Yes, stay inside PLOT_BOUNDARY, and never cut inside Building Footprint.',
      },
    ],
    checklistItems: [
      'Front, Rear, Side 1, and Side 2 yards drawn as closed polylines.',
      'Zero spillover outside PLOT_BOUNDARY and zero crossing into Building Footprint.',
    ],
    criticalTraps: [
      'Even a 1 mm overlap of a Side/Rear yard inside Building Footprint causes scrutiny rejection.',
    ],
  },
  {
    stepNumber: 5,
    code: '05',
    phase: 'SITE_PLAN',
    title: 'Abutting Roads (2 Parallel Polylines)',
    videoTimeLabel: '40:06 – 41:52',
    youtubeSeconds: 2406,
    summary:
      'Define every abutting road using TWO parallel polylines matching the exact road type (Notified >6m, Unnotified <6m, Cul-de-sac <250m, or Private Lane).',
    beforeYouStart:
      'Confirm road width at plot gate and whether it is Notified (NH/SH/District/Municipal/Panchayat >=6m) or Unnotified (<6m).',
    layerHints: [
      { name: 'NOTIFIED_ROAD / UNNOTIFIED_ROAD / CUL_DE_SAC / LANE', entity: '2 Parallel Open Polylines', aci: 8 },
    ],
    autocadWalkthrough: [
      {
        actionTitle: 'Draw 2 Parallel Road Edges & Assign Road Type',
        cmd: 'PL -> CO -> MA',
        exactSteps: 'Draw one polyline along the near edge of the road -> copy/offset it to the opposite edge (2 parallel polylines). Run MA from Matrix -> Notified / Unnotified / Cul-de-sac / Lane (Road 1). Repeat for second road if corner plot.',
        verifyCheck: 'Exactly 2 parallel polylines exist per abutting road on the right layer.',
      },
    ],
    checklistItems: [
      'Two parallel polylines drawn for each abutting road.',
      'Road width matches ACCESS_WIDTH_M in PLANINFO.',
    ],
    criticalTraps: [
      'Drawing only 1 road line or closing it into a box prevents K-SMART from reading road width.',
    ],
  },
  {
    stepNumber: 6,
    code: '06',
    phase: 'SITE_PLAN',
    title: 'Building Line (MUST Extend Outside Plot!) & Splay',
    videoTimeLabel: '41:53 – 43:27',
    youtubeSeconds: 2513,
    summary:
      'Offset the road-side plot boundary inward by the required setback (2.0 m / 3.0 m) as a polyline and extend BOTH ends strictly outside PLOT_BOUNDARY.',
    beforeYouStart:
      'Check KMBR/KPBR 2019 Calculator: 3.0 m for Notified/6m+ roads; 2.0 m for Unnotified <6m roads.',
    layerHints: [
      { name: 'BUILDING_LINE_ROAD_1', entity: 'Open Polyline projecting PAST Plot Boundary', aci: 1 },
    ],
    autocadWalkthrough: [
      {
        actionTitle: 'Offset & Extend Both Ends Past Plot Boundary',
        cmd: 'O -> Stretch -> MA',
        exactSteps: 'Offset the front plot boundary inward by 2.0 m or 3.0 m -> trace as a polyline -> pull BOTH endpoints at least 0.5–1.0 m OUTSIDE PLOT_BOUNDARY -> run MA to Building Line (Road 1). Add junction Splay if road junction > 5 m wide.',
        verifyCheck: 'Visually confirm BOTH ends of Building Line stick out past the left & right plot edges.',
      },
    ],
    checklistItems: [
      'Building Line placed at exact 2.0 m / 3.0 m offset.',
      'Both endpoints extend cleanly outside PLOT_BOUNDARY.',
    ],
    criticalTraps: [
      'Trimming the Building Line flush to PLOT_BOUNDARY guarantees a K-SMART scrutiny rejection!',
    ],
  },
  {
    stepNumber: 7,
    code: '07',
    phase: 'SITE_PLAN',
    title: 'Rainwater Harvesting (Tank, Capacity Text & Percolation Pit)',
    videoTimeLabel: '43:28 – 45:55',
    youtubeSeconds: 2608,
    summary:
      'Draw closed polylines for RWH Tank + Percolation Pit and paste Capacity Text >= Covered Area × 25 Liters.',
    beforeYouStart:
      'Compute minimum storage = Covered Area (m²) × 25 Liters (e.g., 120 m² × 25 = 3000 L).',
    layerHints: [
      { name: 'RWH_TANK', entity: 'Closed LWPOLYLINE + Capacity TEXT', aci: 4 },
      { name: 'PERCOLATION_PIT', entity: 'Closed LWPOLYLINE', aci: 4 },
    ],
    autocadWalkthrough: [
      {
        actionTitle: 'Redraw RWH Tank & Percolation Pit as Closed Polylines',
        cmd: 'PL -> C + Enter -> MA',
        exactSteps: 'Because Step 1 exploded old rectangles into lines, draw fresh closed polylines (PL -> C) around both RWH Tank and Percolation Pit -> apply MA from Matrix.',
        verifyCheck: 'Both objects show LWPOLYLINE, Closed = Yes in Properties.',
      },
      {
        actionTitle: 'Paste & Edit Capacity Text',
        cmd: 'Ctrl+C / Ctrl+V',
        exactSteps: 'Copy the official RWH capacity text from Matrix -> paste near tank -> update L= value to >= (Covered Area × 25) -> adjust text height so it does not overlap lines.',
        verifyCheck: 'Provided liters >= Covered Area × 25 L.',
      },
    ],
    checklistItems: [
      'RWH Tank and Percolation Pit are closed polylines (not exploded lines).',
      'Capacity text L= is >= Covered Area × 25 Liters.',
      'Even on small plots (< 5 cents), Percolation Pit is included.',
    ],
    criticalTraps: [
      'Assigning RWH layer to exploded LINE segments instead of a closed polyline fails scrutiny.',
    ],
  },
  {
    stepNumber: 8,
    code: '08',
    phase: 'SITE_PLAN',
    title: 'Waste Treatment — Septic Tank & Waste / Soak Pit',
    videoTimeLabel: '45:56 – 47:07',
    youtubeSeconds: 2756,
    summary:
      'Draw closed polylines for Proposed/Existing Septic Tank and Waste Disposal / Soak Pit, respecting the mandatory 7.5 m radial well distance and 1.2 m boundary setback.',
    beforeYouStart:
      'Verify with DI that Septic Tank & Soak Pit are >= 7.5 m from ANY existing well (own or neighbour) and >= 1.2 m from plot boundary.',
    layerHints: [
      { name: 'SEPTIC_TANK_PROPOSED', entity: 'Closed LWPOLYLINE', aci: 3 },
      { name: 'WASTE_DISPOSAL_PROPOSED', entity: 'Closed LWPOLYLINE / CIRCLE', aci: 2 },
    ],
    autocadWalkthrough: [
      {
        actionTitle: 'Trace Septic Tank & Waste Pit -> Assign Proposed/Existing',
        cmd: 'PL / REC -> MA',
        exactSteps: 'Draw closed polyline around Septic Tank and closed polyline/circle around Waste Pit -> apply MA from Matrix (Proposed or Existing).',
        verifyCheck: 'Both show Closed = Yes, distance to well >= 7.5 m, distance to boundary >= 1.2 m.',
      },
    ],
    checklistItems: [
      'Septic Tank & Waste Disposal Pit drawn as closed polygons.',
      'Minimum 7.5 m from any drinking well & >= 1.2 m from plot boundary.',
    ],
    criticalTraps: [
      'Rule 75(2)(iv) 7.5 m radial clearance from any well (including neighbour’s well) cannot be relaxed.',
    ],
  },
  {
    stepNumber: 9,
    code: '09',
    phase: 'SITE_PLAN',
    title: 'Open Well & Biogas Plant (Optional — Skip if Not on Plot)',
    videoTimeLabel: '45:56 – 46:25',
    youtubeSeconds: 2756,
    summary:
      'If an Open Well (existing/proposed) or Biogas plant exists on the plot, assign its layer and mark clearance dimensions; otherwise mark Done/Skip.',
    beforeYouStart: 'Check site survey for any existing well on your plot or within 7.5 m across the boundary.',
    layerHints: [{ name: 'WELL / BIOGAS', entity: 'Closed Polygon / Circle + Clearance Dim', aci: 1 }],
    autocadWalkthrough: [
      {
        actionTitle: 'Assign Well / Biogas Layer & Clearance Dim',
        cmd: 'MA + DLI',
        exactSteps: 'Apply MA from Matrix Existing/Proposed Well layer -> place linear dimension showing >= 7.5 m clearance to Septic/Soak Pit and >= 1.2 m to boundary.',
        verifyCheck: 'Well polygon and clearance dimension clearly visible.',
      },
    ],
    checklistItems: ['Open Well & Biogas marked if present, or confirmed N/A.'],
    criticalTraps: ['Keep well >= 1.2 m from plot boundary and >= 7.5 m from septic/soak pit.'],
  },
  {
    stepNumber: 10,
    code: '10',
    phase: 'SITE_PLAN',
    title: 'Overhead Electric Line (OHEL) Horizontal Clearance (Optional)',
    videoTimeLabel: '47:07 – 47:40',
    youtubeSeconds: 2827,
    summary:
      'If an LT/HT overhead electric line crosses or runs beside your plot, mark the line, voltage text, and horizontal clearance dimension; otherwise skip.',
    beforeYouStart: 'Check Table 2 OHEL horizontal clearances: LT/MV = 1.2 m; 11–33 kV = 2.0 m.',
    layerHints: [{ name: 'OHEL_1 / VOLTAGE_1 / HORIZ_CLEAR_OHEL_1', entity: 'LINE + TEXT + DIM', aci: 1 }],
    autocadWalkthrough: [
      {
        actionTitle: 'Mark OHEL Line, Voltage & Horizontal Distance',
        cmd: 'MA + DLI',
        exactSteps: 'Assign OHEL line -> copy VOLTAGE_KV text and enter exact kV -> add horizontal clearance dimension to nearest building projection.',
        verifyCheck: 'Horizontal clearance meets Table 2 (1.2 m LT / 2.0 m up to 33 kV).',
      },
    ],
    checklistItems: ['OHEL line, voltage, and horizontal clearance marked (or N/A).'],
    criticalTraps: ['Whenever OHEL is marked in Site Plan, you MUST also mark vertical clearance in Step 20 (Section).'],
  },
  {
    stepNumber: 11,
    code: '11',
    phase: 'SITE_PLAN',
    title: 'Sunshades (0.60 m Offset), Open Stair & Inter-Building Distance',
    videoTimeLabel: '47:40 – 48:46',
    youtubeSeconds: 2860,
    summary:
      'Offset your Site Plan Building Footprint outward by sunshade width (e.g. 0.60 m) and assign the Block 1 Shades layer.',
    beforeYouStart: 'Confirm sunshade projection width (standard 0.60 m) stays within yard projection allowance.',
    layerHints: [{ name: 'BLK_1_SHADE_OVERHANG', entity: 'Closed LWPOLYLINE', aci: 3 }],
    autocadWalkthrough: [
      {
        actionTitle: 'Offset Footprint & Assign Shades Layer',
        cmd: 'O -> 0.60 -> MA',
        exactSteps: 'Type O -> type 0.60 -> click BLK_1_LVL_0_BLDG_FOOT_PRINT -> click outside -> run MA from Matrix Block 1 Shades.',
        verifyCheck: 'Closed polyline offset cleanly around building on BLK_1_SHADE_OVERHANG.',
      },
    ],
    checklistItems: ['Sunshade overhang closed polyline assigned to Block 1 Shades.'],
    criticalTraps: ['Ensure sunshades do not project past plot boundary or violate minimum yard clearance.'],
  },
  {
    stepNumber: 12,
    code: '12',
    phase: 'SITE_PLAN',
    title: 'Solar Assisted Heating & Lighting System (Optional)',
    videoTimeLabel: '48:47 – 49:02',
    youtubeSeconds: 2927,
    summary: 'Mark Solar system area in Site Plan where mandatory for large/commercial buildings; skip for standard houses if not applicable.',
    beforeYouStart: 'Check if your occupancy/area requires solar provision.',
    layerHints: [{ name: 'SOLAR_SYSTEM', entity: 'Closed LWPOLYLINE', aci: 2 }],
    autocadWalkthrough: [
      {
        actionTitle: 'Assign Solar Layer (If Applicable)',
        cmd: 'MA',
        exactSteps: 'Draw closed polygon -> apply MA from Matrix Solar layer.',
        verifyCheck: 'Assigned if required, else skip.',
      },
    ],
    checklistItems: ['Solar system marked if applicable, or confirmed N/A.'],
    criticalTraps: ['Only needed where mandated by occupancy rules.'],
  },
  {
    stepNumber: 13,
    code: '13',
    phase: 'SITE_PLAN',
    title: 'Accessory Blocks (Pump House / Security Cabin — Optional)',
    videoTimeLabel: '49:03 – 49:30',
    youtubeSeconds: 2943,
    summary: 'Mark detached pump house, electrical room, or security cabin if present; otherwise skip and move to Floor Plans!',
    beforeYouStart: 'This is the final Site Plan step — Step 14 starts Floor Plan layers.',
    layerHints: [{ name: 'ACCESSORY_BLK_1', entity: 'Closed LWPOLYLINE', aci: 5 }],
    autocadWalkthrough: [
      {
        actionTitle: 'Assign Accessory Block Layer (If Present)',
        cmd: 'PL -> C -> MA',
        exactSteps: 'Trace detached accessory structure as closed polyline -> apply MA from Matrix.',
        verifyCheck: 'Closed = Yes if present, else skip.',
      },
    ],
    checklistItems: ['All Site Plan steps (03–13) verified complete.'],
    criticalTraps: ['Do not put main house rooms on Accessory Block layer.'],
  },
  {
    stepNumber: 14,
    code: '14',
    phase: 'FLOOR_PLANS',
    title: 'Built-Up Area, Cut-Outs, Crossing Vertices & Floor Deductions',
    videoTimeLabel: '49:38 – 55:15',
    youtubeSeconds: 2978,
    summary:
      'Trace closed Built-Up Area polygons on Floor 0 & Floor 1 (ACI 25 for A1), add 50% Half Deductions (sit-out, balconies) & 100% Full Deductions (car porch), and ADD VERTICES on BLT_UP_AREA at every edge crossing!',
    beforeYouStart:
      'Verify whether your work is Proposed (new), Existing, or Regularization — pick the matching branch from the Layer Matrix.',
    layerHints: [
      { name: 'BLK_1_FLR_0_BLT_UP_AREA', entity: 'Closed LWPOLYLINE', aci: 25 },
      { name: 'BLK_1_FLR_1_BLT_UP_AREA', entity: 'Closed LWPOLYLINE', aci: 25 },
      { name: 'BLK_1_FLR_0/1_BLT_UP_AREA_DEDUCT', entity: 'Closed LWPOLYLINE (Half / Full)', aci: 25 },
    ],
    autocadWalkthrough: [
      {
        actionTitle: 'Trace Floor 0 & Floor 1 Built-Up Area Polylines',
        cmd: 'PL -> C + Enter -> MA',
        exactSteps: 'Trace outer walls of Ground Floor -> C + Enter -> MA to Block 1 Floor 0 Built-Up Area (Proposed). Repeat for First Floor -> Block 1 Floor 1 Built-Up Area.',
        verifyCheck: 'Both show Closed = Yes, ACI 25 (brown/orange for Group A1).',
      },
      {
        actionTitle: 'CRITICAL: Add Crossing Vertices ONLY on BLT_UP_AREA',
        cmd: 'Hover Grip -> ADD VERTEX',
        exactSteps: 'Overlap Floor 0 & Floor 1 (and after Step 19, inspect Floor Footprint over BLT_UP_AREA). At EVERY point where an edge meets or crosses another edge without a corner, click BLT_UP_AREA -> hover the nearest blue grip -> click ADD VERTEX -> snap directly to the exact intersection!',
        verifyCheck: 'Every crossing junction has an explicit blue vertex on BLT_UP_AREA (NEVER add vertices to Floor Footprint!).',
      },
      {
        actionTitle: 'Mark Cut-Outs & Floor Area Deductions (50% / 100%)',
        cmd: 'REC / PL -> C -> MA',
        exactSteps: 'Draw closed polygons over Sit-out (Floor 0) & Balconies (Floor 1) -> MA to Half Deduction (50%). Draw over Car Porch -> MA to Full Deduction (100%). Draw double-height voids on upper floor -> Cut-Out layer.',
        verifyCheck: 'Each deduction polygon sits cleanly inside its floor’s BLT_UP_AREA.',
      },
    ],
    checklistItems: [
      'Floor 0 & Floor 1 Built-Up Area closed polylines assigned (ACI 25 for A1).',
      'Explicit crossing vertices added on BLT_UP_AREA at every junction.',
      '50% Half Deductions (sit-out/balcony) & 100% Full Deductions (porch) assigned.',
    ],
    criticalTraps: [
      'Missing crossing vertex triggers: "Floor level Foot Print not crossing for block 1, floor 0/1 with built-up area".',
      'NEVER add vertices to Floor Footprint — always add them ONLY to BLT_UP_AREA!',
    ],
  },
  {
    stepNumber: 15,
    code: '15',
    phase: 'FLOOR_PLANS',
    title: 'Kitchen Unit / UNITFA (Avoid the Dual-Family Trap!)',
    videoTimeLabel: '55:16 – 56:20',
    youtubeSeconds: 3316,
    summary:
      'Draw ONE closed polyline for Kitchen (or Kitchen + Work Area combined) on BLK_1_FLR_0_UNITFA_1. Never assign Work Area to UNITFA_2 in a single-family house!',
    beforeYouStart:
      'Confirm this is a single-family residence (1 dwelling unit = UNITFA_1 only).',
    layerHints: [
      { name: 'BLK_1_FLR_0_UNITFA_1', entity: 'ONE Closed LWPOLYLINE (Single Family)', aci: 25 },
    ],
    autocadWalkthrough: [
      {
        actionTitle: 'Mark Single Combined Kitchen Polygon on UNITFA_1',
        cmd: 'REC / PL -> C -> MA',
        exactSteps: 'Draw ONE closed polygon covering your Kitchen (or Kitchen + Work Area merged together) -> apply MA from Matrix Block 1 -> Floor 0 -> First Kitchen (BLK_1_FLR_0_UNITFA_1).',
        verifyCheck: 'Only ONE UNITFA layer exists on Floor 0 for a single-family house.',
      },
    ],
    checklistItems: [
      'Single closed polyline on BLK_1_FLR_0_UNITFA_1.',
      'Work area / fire kitchen is NOT separately put on UNITFA_2.',
    ],
    criticalTraps: [
      'Putting Main Kitchen on UNITFA_1 and Work Area on UNITFA_2 passes scrutiny silently but misclassifies your home as "A1 Dual Single Family Unit"!',
    ],
  },
  {
    stepNumber: 16,
    code: '16',
    phase: 'FLOOR_PLANS',
    title: 'Stair Cabin Outer Boundary (Copy to Every Served Floor)',
    videoTimeLabel: '56:21 – 58:26',
    youtubeSeconds: 3381,
    summary:
      'Draw a closed polyline around the outer boundary of General Stair 1 on Floor 0, copy it onto Floor 1, and match each floor’s stair layer.',
    beforeYouStart: 'Check A1 stair minimums: width >= 0.90 m, tread >= 0.25 m, riser <= 0.18 m.',
    layerHints: [
      { name: 'BLK_1_FLR_0_STAIR_1', entity: 'Closed LWPOLYLINE', aci: 6 },
      { name: 'BLK_1_FLR_1_STAIR_1', entity: 'Closed LWPOLYLINE', aci: 6 },
    ],
    autocadWalkthrough: [
      {
        actionTitle: 'Trace Outer Stair Boundary & Copy to Upper Floor',
        cmd: 'PL -> C -> CO -> MA',
        exactSteps: 'Trace outer boundary of stair cabin on Floor 0 -> C + Enter -> copy to Floor 1. Run MA -> General Stair 1 Floor 0 and Floor 1.',
        verifyCheck: 'Closed = Yes on both Floor 0 and Floor 1.',
      },
    ],
    checklistItems: ['General Stair 1 closed polyline assigned on Floor 0 and Floor 1.'],
    criticalTraps: ['Include outer wall thickness of stair cabin consistently on all served floors.'],
  },
  {
    stepNumber: 17,
    code: '17',
    phase: 'FLOOR_PLANS',
    title: 'Sheet Roof on Open Terrace (Optional)',
    videoTimeLabel: '58:27 – 58:51',
    youtubeSeconds: 3507,
    summary: 'If you are covering an open terrace with a truss/sheet roof, trace its closed polygon and assign Sheet Roof; otherwise skip.',
    beforeYouStart: 'Skip if your terrace is open to sky.',
    layerHints: [{ name: 'BLK_1_SHEET_ROOF', entity: 'Closed LWPOLYLINE', aci: 8 }],
    autocadWalkthrough: [
      {
        actionTitle: 'Assign Sheet Roof Polygon (If Proposed)',
        cmd: 'PL -> C -> MA',
        exactSteps: 'Trace closed polygon over sheet-roofed terrace -> apply MA from Matrix.',
        verifyCheck: 'Closed = Yes if provided, else skip.',
      },
    ],
    checklistItems: ['Sheet roof marked if proposed, or confirmed N/A.'],
    criticalTraps: ['Match Proposed/Existing/Regularized branch accurately.'],
  },
  {
    stepNumber: 18,
    code: '18',
    phase: 'FLOOR_PLANS',
    title: 'Building Solutions / Service & Plumbing Duct',
    videoTimeLabel: '58:52 – 59:51',
    youtubeSeconds: 3532,
    summary:
      'Draw a closed rectangle for your plumbing/water service duct and assign Block 1 Building Solutions — skipping this causes an automatic scrutiny error.',
    beforeYouStart: 'Locate your toilet plumbing shaft / service duct in the plan.',
    layerHints: [{ name: 'BLK_1_BLDG_SOLUTION', entity: 'Closed LWPOLYLINE', aci: 3 }],
    autocadWalkthrough: [
      {
        actionTitle: 'Draw Service Duct Rectangle & Match Layer',
        cmd: 'REC -> MA',
        exactSteps: 'Draw a closed rectangle for the plumbing/service duct -> run MA from Matrix Block 1 Building Solutions.',
        verifyCheck: 'Properties shows Closed = Yes on Block 1 Building Solutions layer.',
      },
    ],
    checklistItems: ['Closed rectangle assigned to Block 1 Building Solutions.'],
    criticalTraps: ['Leaving this layer undefined triggers a portal error even on simple houses.'],
  },
  {
    stepNumber: 19,
    code: '19',
    phase: 'FLOOR_PLANS',
    title: 'Floor-Level Footprints (EXACT Copy of Site Plan Footprint!)',
    videoTimeLabel: '59:52 – 1:02:03',
    youtubeSeconds: 3592,
    summary:
      'Copy the EXACT Site Plan Building Footprint polyline (Ctrl+C -> Ctrl+V, rotate to match plan orientation) onto Floor 0 and Floor 1. Both Area AND Vertex Count MUST match identically!',
    beforeYouStart:
      'Check the exact Area and Vertex Count of BLK_1_LVL_0_BLDG_FOOT_PRINT in Site Plan (Ctrl+1).',
    layerHints: [
      { name: 'BLK_1_FLR_0_FOOT_PRINT', entity: 'EXACT Copy of Site Footprint', aci: 1 },
      { name: 'BLK_1_FLR_1_FOOT_PRINT', entity: 'EXACT Copy of Site Footprint', aci: 1 },
    ],
    autocadWalkthrough: [
      {
        actionTitle: 'Copy, Rotate & Assign onto Every Floor',
        cmd: 'Ctrl+C / Ctrl+V -> RO -> MA -> M',
        exactSteps: 'Select BLK_1_LVL_0_BLDG_FOOT_PRINT in Site Plan -> Ctrl+C -> Ctrl+V near Floor Plans -> RO (Rotate) to match plan orientation -> make 1 copy per floor -> run MA to Floor 0 Footprint & Floor 1 Footprint -> move precisely onto exact outer walls.',
        verifyCheck: 'Ctrl+1 confirms Floor 0 & Floor 1 Footprint Area AND Vertex Count === Site Plan Footprint!',
      },
      {
        actionTitle: 'Final Crossing Vertex Audit on BLT_UP_AREA',
        cmd: 'ADD VERTEX (on BLT_UP_AREA ONLY)',
        exactSteps: 'Zoom around where the white Floor Footprint meets brown BLT_UP_AREA. If a Footprint corner touches the middle of a BLT_UP_AREA edge, add a vertex on BLT_UP_AREA (never on Floor Footprint!).',
        verifyCheck: 'Zero un-vertexed crossings between Floor Footprint and BLT_UP_AREA.',
      },
    ],
    checklistItems: [
      'Floor 0 & Floor 1 Footprints are exact copies of Site Footprint.',
      'Exact Area AND exact Vertex Count match Site Footprint.',
    ],
    criticalTraps: [
      'Adding even 1 vertex to Floor Footprint triggers: "Floor level footprint vertex count not matching"!',
    ],
  },
  {
    stepNumber: 20,
    code: '20',
    phase: 'SECTION_UPLOAD',
    title: 'Section Height Levels (Plain LINE + 0° Slope) & Portal Scrutiny Upload',
    videoTimeLabel: '1:02:04 – 1:09:16',
    youtubeSeconds: 3724,
    summary:
      'In Section view, draw Proposed Average Ground Level and Roof Level using strictly horizontal (0.00°) plain LINEs (NEVER POLYLINE!), save as AutoCAD 2018 DXF, and run K-SMART Scrutiny.',
    beforeYouStart:
      'Height rule: Flat roof = slab top; Pitched roof = midpoint between eaves & ridge; Dome = dome top. Exclude stair cabin, OHT & parapet.',
    layerHints: [
      { name: 'BLK_1_AVG_GROUND_LVL', entity: 'PLAIN LINE ONLY (Slope = 0.00°)', aci: 3 },
      { name: 'BLK_1_ROOF_LVL', entity: 'PLAIN LINE ONLY (Slope = 0.00°)', aci: 1 },
    ],
    autocadWalkthrough: [
      {
        actionTitle: 'Draw Strictly Horizontal Plain LINEs (Ortho F8 ON!)',
        cmd: 'F8 + L -> MA',
        exactSteps: 'Press F8 (Ortho ON) -> type L (LINE — NEVER PL!) -> draw horizontal line across Section at Average Proposed Ground Level -> MA to BLK_1_AVG_GROUND_LVL. Repeat with L at Roof Level -> MA to BLK_1_ROOF_LVL.',
        verifyCheck: 'Select each line -> Ctrl+1 MUST show: Object = Line (NOT Polyline), Delta Y = 0.000, Angle = 0°.',
      },
      {
        actionTitle: 'Save as AutoCAD 2018 DXF & Test',
        cmd: 'SAVE (2018 DXF)',
        exactSteps: 'Save file as AutoCAD 2018 DXF (*.dxf). Test it in Option 02 (DXF Pre-Scrutiny Checker) first, then upload to K-SMART Licensee Portal -> Services -> Scrutinize Your Building Plan.',
        verifyCheck: 'Portal returns "Building Plan EDCR Scrutiny is Accepted" and all generated PDFs are sharp & legible.',
      },
    ],
    checklistItems: [
      'BLK_1_AVG_GROUND_LVL & BLK_1_ROOF_LVL are plain LINE entities (not POLYLINE).',
      'Both level lines have Delta Y = 0.000 (exact 0.00° slope).',
      'OHEL vertical clearance marked in Section if overhead line exists.',
      'Saved as ASCII AutoCAD 2018 DXF and ready for scrutiny upload.',
    ],
    criticalTraps: [
      'Using PL (Polyline) triggers: "Please define the Line in layer: BLK_1_AVG_GROUND_LVL not defined".',
      'Even a 1 mm tilt triggers: "Slope of BLK_1_ROOF_LVL and BLK_1_AVG_GROUND_LVL should be 0."',
    ],
  },
];
