export type LocalBodyType = 'GRAMA_PANCHAYAT' | 'MUNICIPALITY' | 'CORPORATION';
export type PermitCategory = 'SFR' | 'GENERAL';
export type SampleSlotKey = 'RESIDENTIAL_SFR' | 'COMMERCIAL_GENERAL' | 'OTHER_CUSTOM';
export type WorkBranch = 'PROPOSED' | 'EXISTING' | 'REGULARIZATION';
export type SheetOption = 'OPTION_1' | 'OPTION_2';
export type RoadType = 'NOTIFIED_6M_PLUS' | 'UNNOTIFIED_LT_6M' | 'CUL_DE_SAC' | 'LANE';
export type RoofType = 'FLAT' | 'PITCHED' | 'DOME';
export type StepStatus = 'PASS' | 'FAIL' | 'WARNING' | 'NOT_APPLICABLE';
export type SolverType = 'AUTO_CODE' | 'AI_ASSIST' | 'MANUAL';
export type IssueSeverity = 'BLOCKER' | 'WARNING' | 'INFO';

export interface GisChecks {
  crz: boolean;
  dataBank: boolean;
  railway30m: boolean;
  airportHeight: boolean;
  ksebHtLine: boolean;
  roadWidening: boolean;
}

export interface CoordinateCheckResult {
  lat: number;
  lng: number;
  formattedAddress: string;
  district: string;
  villageOrTown: string;
  localBodyGuess: LocalBodyType;
  areaTypeGuess: 'URBAN_COMMERCIAL_CHECK' | 'MUNICIPAL_RESIDENTIAL' | 'RURAL_PANCHAYAT';
  distanceToCoastKm: number;
  suggestedPlanInfo: {
    VILLAGE: string;
    DESAM: string;
    CRZ: 'YES' | 'NO';
    WAYANAD_LANDSLIDE_PRONE_ZONE: 'YES' | 'NO';
    DDMA_IDUKKI_ZONE: 'NA' | 'VERIFY_ZONE';
    SECURITY_ZONE: 'NO';
    TOD_ZONE: 'NO';
    CBD_ZONE: 'NO';
    PLOT_IN_COMMERCIAL_ZONE: 'YES' | 'NO';
  };
  warnings: string[];
  checkedAt: string;
}

export interface ProjectIntake {
  projectName: string;
  ownerName: string;
  district: string;
  localBodyName: string;
  localBodyType: LocalBodyType;
  category: PermitCategory;
  workBranch: WorkBranch;
  roofType: RoofType;
  storeys: number;
  roadType: RoadType;
  roadWidthM: number;
  excavationMoreThan15m: boolean;
  effluentProducing: boolean;
  isSubdivisionMoreThan10Plots: boolean;
  isFullySprinklered: boolean;
  deedPlotAreaSqm: number | null;
  surveyNo: string;
  village: string;
  desam: string;
  revenueWard: string;
  coordinatesInput: string;
  coordResult: CoordinateCheckResult | null;
  hasOpenWell: boolean;
  hasOhel: boolean;
  hasSheetRoof: boolean;
  hasSolar: boolean;
  hasAccessoryBlock: boolean;
  gis: GisChecks;
}

export interface Point2D {
  x: number;
  y: number;
}

export interface NormalizedEntity {
  handle: string;
  type: string;
  layer: string;
  colorNumber?: number;
  effectiveAci: number;
  lineweight?: number;
  elevationZ: number;
  closed: boolean;
  vertices: Point2D[];
  uniqueVertexCount: number;
  slopeDegrees: number;
  center?: Point2D;
  radius?: number;
  text?: string;
  dimStyle?: string;
  areaSqm: number;
  closureGapMm: number;
  bbox: { minX: number; minY: number; maxX: number; maxY: number };
}

export interface LayerMeta {
  name: string;
  color: number;
  lineweight?: number;
  entityCount: number;
}

export interface PlanInfoEntry {
  key: string;
  value: string;
  handle: string;
  rawText: string;
  isUnresolvedPlaceholder: boolean;
}

export interface ParsedDrawing {
  fileName: string;
  rawDxfText: string;
  insUnits: number | null;
  layers: Record<string, LayerMeta>;
  entities: NormalizedEntity[];
  planInfo: PlanInfoEntry[];
  bbox: { minX: number; minY: number; maxX: number; maxY: number };
  stats: {
    totalEntities: number;
    layer0Count: number;
    blockCount: number;
    hatchCount: number;
    splineCount: number;
    mtextCount: number;
    nonZeroZCount: number;
    nonByLayerLineweightCount: number;
    dimensionCount: number;
    nonKsmartDimStyleCount: number;
  };
}

export interface SampleLayerBlueprint {
  layerName: string;
  aciColor: number;
  entityTypes: string[];
  hasClosedPolylines: boolean;
  entityCount: number;
}

export interface StoredSampleBlueprint {
  slot: SampleSlotKey;
  label: string;
  fileName: string;
  uploadedAt: string;
  totalEntities: number;
  layers: SampleLayerBlueprint[];
  planInfoKeys: string[];
  dxfStorageUrl?: string;
}

export interface LayerRuleSpec {
  id: string;
  label: string;
  layerPattern: string;
  canonicalLayer: string;
  expectedAci?: number;
  entityTypes: string[];
  closedRequired?: boolean;
  required: boolean;
}

export interface MatrixStepDefinition {
  stepNumber: number;
  code: string;
  title: string;
  categoryScope: 'BOTH' | 'SFR_ONLY' | 'GENERAL_ONLY';
  scope: 'SETUP' | 'SHEETS' | 'SITE_PLAN' | 'FLOOR_PLAN' | 'SECTION' | 'GENERAL_COMPLIANCE';
  videoTimestamp: string;
  defaultSolver: SolverType;
  whatToDo: string;
  autocadSteps: string[];
  predictedKsmartErrors: string[];
  optionalFlag?: keyof Pick<
    ProjectIntake,
    | 'hasOpenWell'
    | 'hasOhel'
    | 'hasSheetRoof'
    | 'hasSolar'
    | 'hasAccessoryBlock'
    | 'excavationMoreThan15m'
    | 'isSubdivisionMoreThan10Plots'
  >;
  layers: LayerRuleSpec[];
}

export interface ValidationIssue {
  id: string;
  stepNumber: number;
  radarTag?: string;
  title: string;
  ksmartErrorText?: string;
  detail: string;
  autocadFixHint?: string;
  severity: IssueSeverity;
  solver: SolverType;
  entityHandles: string[];
  suggestedLayer?: string;
  suggestedAci?: number;
  autoFixable?: boolean;
}

export interface MissingDrawingItem {
  id: string;
  name: string;
  status: 'PRESENT' | 'MISSING' | 'PARTIAL';
  detail: string;
  requiredLayerHint: string;
}

export interface SampleDiffIssue {
  layerName: string;
  problem: 'MISSING_LAYER' | 'COLOR_MISMATCH' | 'ENTITY_TYPE_MISMATCH';
  expected: string;
  found: string;
}

export interface StepValidationResult {
  step: MatrixStepDefinition;
  status: StepStatus;
  issues: ValidationIssue[];
  matchedEntityHandles: string[];
  waiverNote?: string;
}

export interface BuildingRuleMetrics {
  plotAreaCadSqm: number | null;
  plotAreaDeedSqm: number | null;
  footprintAreaSqm: number | null;
  footprintVertexCount: number | null;
  coveredAreaSqm: number | null;
  coveragePct: number | null;
  maxAllowedCoveragePct: number;
  floor0BuiltUpSqm: number;
  floor1BuiltUpSqm: number;
  totalDeductionsSqm: number;
  netBuiltUpAreaSqm: number;
  fsi: number | null;
  maxAllowedFsi: number;
  rwhRequiredLiters: number | null;
  rwhProvidedLiters: number | null;
  rwhPass: boolean | null;
  treesRequiredCount: number;
  treesFoundCount: number;
  treesUndersizedCount: number;
  detectedKitchenUnits: number;
  detectedOccupancyLabel: string;
  selfCertEligible: boolean;
  selfCertReasons: string[];
  buildingHeightM: number | null;
  setbacksMinM: {
    front: number | null;
    rear: number | null;
    side1: number | null;
    side2: number | null;
  };
  requiredSetbacksM: { front: number; rear: number; side: number };
}

export interface AuditReport {
  rulePackVersion: string;
  category: PermitCategory;
  auditedAt: string;
  completionPct: number;
  blockerCount: number;
  warningCount: number;
  radarHitCount: number;
  canExportFinal: boolean;
  steps: StepValidationResult[];
  radarIssues: ValidationIssue[];
  missingDrawings: MissingDrawingItem[];
  sampleDiffs: SampleDiffIssue[];
  comparedSampleName?: string;
  metrics: BuildingRuleMetrics;
}

export interface AiFixResponse {
  summary: string;
  malayalamSummary: string;
  autocadCommands: string[];
  lspSnippet: string;
  manualWarning: string;
  confidence: number;
  modelUsed: string;
}

export interface RevenueDocOcrResult {
  ownerName: string;
  surveyNo: string;
  village: string;
  desam: string;
  revenueWard: string;
  district: string;
  rawAreaValue: number | null;
  rawAreaUnit: 'SQM' | 'CENT' | 'ARE' | 'SQFT' | 'UNKNOWN';
  computedAreaSqm: number | null;
  notes: string;
  modelUsed: string;
}

export interface AuthUserProfile {
  uid: string;
  email: string | null;
  displayName: string | null;
  photoURL: string | null;
  isGuest: boolean;
}

export type ImportantFileCategory =
  | 'MATRIX_AND_TEMPLATES'
  | 'REVENUE_AND_DEED'
  | 'PERMIT_AND_NOC'
  | 'SCRUTINY_AND_APPROVALS'
  | 'OTHER';

export interface ImportantFileRecord {
  id: string;
  name: string;
  sizeBytes: number;
  mimeType: string;
  category: ImportantFileCategory;
  notes: string;
  uploadedAt: string;
  storageMode: 'INDEXEDDB' | 'FIREBASE_CLOUD';
  cloudUrl?: string;
}
