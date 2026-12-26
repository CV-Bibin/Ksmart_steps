import {
  AuthUserProfile,
  ParsedDrawing,
  SampleLayerBlueprint,
  SampleSlotKey,
  StoredSampleBlueprint,
} from '../types/ksmart';
import { saveSampleBlueprintToFirebase, loadAllSampleBlueprintsFromFirebase } from './firebase';

const LOCAL_VAULT_KEY = 'ksmart_studio_v3_sample_vault';

export function extractBlueprintFromSampleDxf(
  slot: SampleSlotKey,
  label: string,
  parsed: ParsedDrawing
): StoredSampleBlueprint {
  const layerMap: Record<
    string,
    { aci: number; types: Set<string>; hasClosed: boolean; count: number }
  > = {};

  for (const [name, meta] of Object.entries(parsed.layers)) {
    if (name === '0' || name.toLowerCase() === 'defpoints') continue;
    layerMap[name] = {
      aci: meta.color,
      types: new Set<string>(),
      hasClosed: false,
      count: 0,
    };
  }

  for (const ent of parsed.entities) {
    if (ent.layer === '0' || ent.layer.toLowerCase() === 'defpoints') continue;
    if (!layerMap[ent.layer]) {
      layerMap[ent.layer] = {
        aci: ent.effectiveAci,
        types: new Set<string>(),
        hasClosed: false,
        count: 0,
      };
    }
    const rec = layerMap[ent.layer];
    rec.types.add(ent.type);
    if (ent.closed) rec.hasClosed = true;
    rec.count += 1;
    // Prefer entity explicit color if layer default is white (7)
    if (ent.colorNumber && ent.colorNumber !== 256 && rec.aci === 7) {
      rec.aci = ent.colorNumber;
    }
  }

  const layers: SampleLayerBlueprint[] = Object.entries(layerMap)
    .map(([layerName, rec]) => ({
      layerName,
      aciColor: rec.aci,
      entityTypes: Array.from(rec.types),
      hasClosedPolylines: rec.hasClosed,
      entityCount: rec.count,
    }))
    .sort((a, b) => a.layerName.localeCompare(b.layerName));

  return {
    slot,
    label,
    fileName: parsed.fileName,
    uploadedAt: new Date().toISOString(),
    totalEntities: parsed.stats.totalEntities,
    layers,
    planInfoKeys: Array.from(new Set(parsed.planInfo.map((p) => p.key))),
  };
}

export function loadLocalSampleVault(): Partial<Record<SampleSlotKey, StoredSampleBlueprint>> {
  try {
    return JSON.parse(localStorage.getItem(LOCAL_VAULT_KEY) || '{}');
  } catch {
    return {};
  }
}

export async function loadSampleVault(
  user: AuthUserProfile
): Promise<Partial<Record<SampleSlotKey, StoredSampleBlueprint>>> {
  const local = loadLocalSampleVault();
  if (user.isGuest) return local;
  const cloud = await loadAllSampleBlueprintsFromFirebase(user);
  return { ...local, ...cloud };
}

export async function storeSampleBlueprint(
  user: AuthUserProfile,
  blueprint: StoredSampleBlueprint,
  rawDxfText?: string
): Promise<'FIREBASE' | 'LOCAL'> {
  const current = loadLocalSampleVault();
  current[blueprint.slot] = blueprint;
  localStorage.setItem(LOCAL_VAULT_KEY, JSON.stringify(current));
  return saveSampleBlueprintToFirebase(user, blueprint, rawDxfText);
}
