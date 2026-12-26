import { CoordinateCheckResult, LocalBodyType } from '../types/ksmart';

// Approximate Kerala Arabian Sea coastline reference points (Lat, Lng) from Kasaragod to Poovar
const KERALA_COAST_POINTS: Array<[number, number]> = [
  [12.75, 74.88],
  [12.50, 74.98],
  [12.25, 75.11],
  [11.87, 75.35],
  [11.55, 75.58],
  [11.25, 75.77],
  [10.90, 75.88],
  [10.52, 76.02],
  [10.22, 76.16],
  [9.96, 76.24],
  [9.68, 76.29],
  [9.49, 76.32],
  [9.18, 76.43],
  [8.88, 76.58],
  [8.73, 76.70],
  [8.48, 76.92],
  [8.31, 77.08],
];

const KERALA_CORPORATIONS = [
  'thiruvananthapuram',
  'trivandrum',
  'kollam',
  'kochi',
  'ernakulam',
  'thrissur',
  'kozhikode',
  'calicut',
  'kannur',
];

function haversineKm(lat1: number, lon1: number, lat2: number, lon2: number): number {
  const R = 6371;
  const dLat = ((lat2 - lat1) * Math.PI) / 180;
  const dLon = ((lon2 - lon1) * Math.PI) / 180;
  const a =
    Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.cos((lat1 * Math.PI) / 180) *
      Math.cos((lat2 * Math.PI) / 180) *
      Math.sin(dLon / 2) *
      Math.sin(dLon / 2);
  return 2 * R * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
}

function minDistanceToKeralaCoastKm(lat: number, lng: number): number {
  let minD = Infinity;
  for (const [cLat, cLng] of KERALA_COAST_POINTS) {
    const d = haversineKm(lat, lng, cLat, cLng);
    if (d < minD) minD = d;
  }
  return Math.round(minD * 100) / 100;
}

/**
 * Accepts:
 * - "9.0005, 76.7832"
 * - "9.0005 76.7832"
 * - Google Maps URL: ".../@9.0005,76.7832,17z" or "...?q=9.0005,76.7832"
 */
export function parseCoordinateString(input: string): { lat: number; lng: number } | null {
  const trimmed = input.trim();
  if (!trimmed) return null;

  // Match Google Maps @lat,lng or q=lat,lng or plain lat,lng
  const m = trimmed.match(/(-?\d{1,2}\.\d+)\s*[,;\s]\s*(-?\d{1,3}\.\d+)/);
  if (!m) return null;
  const lat = parseFloat(m[1]);
  const lng = parseFloat(m[2]);
  if (isNaN(lat) || isNaN(lng) || lat < -90 || lat > 90 || lng < -180 || lng > 180) {
    return null;
  }
  return { lat, lng };
}

export async function analyzePlotCoordinates(rawInput: string): Promise<CoordinateCheckResult> {
  const coords = parseCoordinateString(rawInput);
  if (!coords) {
    throw new Error(
      'Invalid coordinate format. Paste like "9.0005, 76.7832" or paste a Google Maps link containing @lat,lng.'
    );
  }

  const { lat, lng } = coords;
  let formattedAddress = `${lat.toFixed(5)}, ${lng.toFixed(5)}`;
  let district = 'Kerala';
  let villageOrTown = '';
  let osmType = '';

  const gmapsKey = import.meta.env.VITE_GOOGLE_MAPS_API_KEY || '';

  try {
    if (gmapsKey) {
      const res = await fetch(
        `https://maps.googleapis.com/maps/api/geocode/json?latlng=${lat},${lng}&key=${gmapsKey}`
      );
      const data = await res.json();
      const first = data?.results?.[0];
      if (first) {
        formattedAddress = first.formatted_address || formattedAddress;
        for (const comp of first.address_components || []) {
          if (comp.types.includes('administrative_area_level_3') || comp.types.includes('administrative_area_level_2')) {
            district = comp.long_name;
          }
          if (comp.types.includes('locality') || comp.types.includes('sublocality_level_1')) {
            villageOrTown = comp.long_name;
          }
        }
      }
    } else {
      // Free OpenStreetMap Nominatim reverse geocode (works with zero API keys!)
      const res = await fetch(
        `https://nominatim.openstreetmap.org/reverse?format=jsonv2&lat=${lat}&lon=${lng}&zoom=16&addressdetails=1`,
        { headers: { Accept: 'application/json' } }
      );
      if (res.ok) {
        const data = await res.json();
        formattedAddress = data.display_name || formattedAddress;
        const addr = data.address || {};
        district = addr.state_district || addr.county || district;
        villageOrTown =
          addr.village || addr.town || addr.suburb || addr.city_district || addr.city || '';
        osmType = String(data.addresstype || data.type || '').toLowerCase();
      }
    }
  } catch {
    // Offline fallback still computes distance & coordinates cleanly
  }

  const lowerAll = `${district} ${villageOrTown} ${formattedAddress}`.toLowerCase();
  const distCoast = minDistanceToKeralaCoastKm(lat, lng);

  // Detect Local Body & Area Type heuristic
  const isCorp = KERALA_CORPORATIONS.some((c) => lowerAll.includes(c));
  const isTown = /municipality|town|city|suburb|urban/.test(lowerAll) || osmType === 'town' || osmType === 'city';
  const localBodyGuess: LocalBodyType = isCorp
    ? 'CORPORATION'
    : isTown
    ? 'MUNICIPALITY'
    : 'GRAMA_PANCHAYAT';

  const areaTypeGuess = isCorp
    ? 'URBAN_COMMERCIAL_CHECK'
    : isTown
    ? 'MUNICIPAL_RESIDENTIAL'
    : 'RURAL_PANCHAYAT';

  const isWayanad = lowerAll.includes('wayanad');
  const isIdukki = lowerAll.includes('idukki');
  const nearCoast = distCoast <= 1.2;

  const warnings: string[] = [];
  if (nearCoast) {
    warnings.push(
      `Plot is ~${distCoast} km from Kerala's open coastline — verify CRZ I/II/III on K-SMART Know Your Land & KCZMA!`
    );
  } else {
    warnings.push(
      `~${distCoast} km from open sea (likely CRZ=NO), but still check tidal backwaters/rivers on K-SMART Know Your Land.`
    );
  }
  if (isWayanad) {
    warnings.push('Wayanad district detected -> verify WAYANAD_LANDSLIDE_PRONE_ZONE on K-Map!');
  }
  if (isIdukki) {
    warnings.push('Idukki district detected -> verify DDMA_IDUKKI_ZONE restriction category!');
  }
  if (isCorp) {
    warnings.push(
      'Corporation urban area detected -> check Master Plan TOD_ZONE, CBD_ZONE & PLOT_IN_COMMERCIAL_ZONE on Know Your Land.'
    );
  }

  return {
    lat,
    lng,
    formattedAddress,
    district: district.replace(/\s*District$/i, '').trim(),
    villageOrTown: villageOrTown.toUpperCase() || 'VERIFY_VILLAGE',
    localBodyGuess,
    areaTypeGuess,
    distanceToCoastKm: distCoast,
    suggestedPlanInfo: {
      VILLAGE: villageOrTown.toUpperCase() || 'VERIFY_VILLAGE',
      DESAM: villageOrTown.toUpperCase() || 'VERIFY_DESAM',
      CRZ: nearCoast ? 'YES' : 'NO',
      WAYANAD_LANDSLIDE_PRONE_ZONE: isWayanad ? 'YES' : 'NO',
      DDMA_IDUKKI_ZONE: isIdukki ? 'VERIFY_ZONE' : 'NA',
      SECURITY_ZONE: 'NO',
      TOD_ZONE: 'NO',
      CBD_ZONE: 'NO',
      PLOT_IN_COMMERCIAL_ZONE: 'NO',
    },
    warnings,
    checkedAt: new Date().toISOString(),
  };
}
