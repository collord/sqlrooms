/**
 * Curated list of air-quality monitoring stations used by the demo.
 *
 * These are real urban monitoring sites chosen for narrative variety:
 * heavy industry, megacities, wildfire-prone regions, baseline-clean cities.
 * The demo seeds DuckDB with synthetic-but-physically-plausible measurements
 * around these coordinates (see seedSyntheticData.ts).
 *
 * If you point the loader at the live OpenAQ archive, the `openaqLocationId`
 * field is the OpenAQ v3 location ID for the equivalent real station.
 * Many of these IDs were taken from OpenAQ's docs / explore UI; if a station
 * goes offline upstream, just edit this file.
 */

export type Pollutant = 'pm25' | 'pm10' | 'o3' | 'no2' | 'so2' | 'co';

export const POLLUTANTS: readonly Pollutant[] = [
  'pm25',
  'pm10',
  'o3',
  'no2',
  'so2',
  'co',
] as const;

export const POLLUTANT_LABELS: Record<Pollutant, string> = {
  pm25: 'PM2.5',
  pm10: 'PM10',
  o3: 'Ozone',
  no2: 'NO₂',
  so2: 'SO₂',
  co: 'CO',
};

export const POLLUTANT_UNITS: Record<Pollutant, string> = {
  pm25: 'µg/m³',
  pm10: 'µg/m³',
  o3: 'ppb',
  no2: 'ppb',
  so2: 'ppb',
  co: 'ppm',
};

/**
 * EPA AQI breakpoints for PM2.5 (µg/m³, 24-hour average).
 * Used for the colorscale on the globe and the AQI band filter.
 */
export const AQI_BANDS_PM25 = [
  {label: 'Good', max: 12, color: '#00e400'},
  {label: 'Moderate', max: 35.4, color: '#ffff00'},
  {label: 'USG', max: 55.4, color: '#ff7e00'}, // Unhealthy for Sensitive Groups
  {label: 'Unhealthy', max: 150.4, color: '#ff0000'},
  {label: 'Very Unhealthy', max: 250.4, color: '#8f3f97'},
  {label: 'Hazardous', max: 500, color: '#7e0023'},
] as const;

export interface Station {
  id: number;
  name: string;
  city: string;
  country: string;
  region: string;
  lat: number;
  lon: number;
  /** Population scale 0–1, drives baseline pollutant levels in the synthetic seed */
  urbanity: number;
  /** Months 0–11 with seasonal pollution peaks (winter heating, wildfire season, etc.) */
  peakMonths: readonly number[];
  /** Optional OpenAQ v3 location ID for swap-in real data */
  openaqLocationId?: number;
}

export const STATIONS: readonly Station[] = [
  // ── East Asia ────────────────────────────────────────────────────────────
  {
    id: 1,
    name: 'US Embassy',
    city: 'Beijing',
    country: 'CN',
    region: 'East Asia',
    lat: 39.9526,
    lon: 116.4666,
    urbanity: 0.95,
    peakMonths: [10, 11, 0, 1],
    openaqLocationId: 8118,
  },
  {
    id: 2,
    name: 'Shanghai US Consulate',
    city: 'Shanghai',
    country: 'CN',
    region: 'East Asia',
    lat: 31.208,
    lon: 121.4361,
    urbanity: 0.92,
    peakMonths: [11, 0, 1],
  },
  {
    id: 3,
    name: 'Guangzhou',
    city: 'Guangzhou',
    country: 'CN',
    region: 'East Asia',
    lat: 23.1291,
    lon: 113.2644,
    urbanity: 0.85,
    peakMonths: [11, 0, 1],
  },
  {
    id: 4,
    name: 'Seoul Jung-gu',
    city: 'Seoul',
    country: 'KR',
    region: 'East Asia',
    lat: 37.564,
    lon: 126.9979,
    urbanity: 0.85,
    peakMonths: [2, 3, 11],
  },
  {
    id: 5,
    name: 'Tokyo Shinjuku',
    city: 'Tokyo',
    country: 'JP',
    region: 'East Asia',
    lat: 35.6938,
    lon: 139.7036,
    urbanity: 0.7,
    peakMonths: [11, 0],
  },

  // ── South Asia ───────────────────────────────────────────────────────────
  {
    id: 10,
    name: 'Anand Vihar',
    city: 'Delhi',
    country: 'IN',
    region: 'South Asia',
    lat: 28.6469,
    lon: 77.3151,
    urbanity: 0.99,
    peakMonths: [9, 10, 11, 0],
  },
  {
    id: 11,
    name: 'Lahore Township',
    city: 'Lahore',
    country: 'PK',
    region: 'South Asia',
    lat: 31.4504,
    lon: 74.3036,
    urbanity: 0.97,
    peakMonths: [10, 11, 0],
  },
  {
    id: 12,
    name: 'Dhaka Sangsad',
    city: 'Dhaka',
    country: 'BD',
    region: 'South Asia',
    lat: 23.7639,
    lon: 90.3776,
    urbanity: 0.93,
    peakMonths: [11, 0, 1],
  },
  {
    id: 13,
    name: 'Mumbai Bandra',
    city: 'Mumbai',
    country: 'IN',
    region: 'South Asia',
    lat: 19.0596,
    lon: 72.8295,
    urbanity: 0.88,
    peakMonths: [10, 11, 0, 1],
  },
  {
    id: 14,
    name: 'Kathmandu Ratnapark',
    city: 'Kathmandu',
    country: 'NP',
    region: 'South Asia',
    lat: 27.7041,
    lon: 85.3145,
    urbanity: 0.82,
    peakMonths: [11, 0, 1, 2],
  },

  // ── Southeast Asia ───────────────────────────────────────────────────────
  {
    id: 20,
    name: 'Hanoi US Embassy',
    city: 'Hanoi',
    country: 'VN',
    region: 'SE Asia',
    lat: 21.0214,
    lon: 105.819,
    urbanity: 0.85,
    peakMonths: [10, 11, 0, 1],
  },
  {
    id: 21,
    name: 'Jakarta Central',
    city: 'Jakarta',
    country: 'ID',
    region: 'SE Asia',
    lat: -6.1751,
    lon: 106.865,
    urbanity: 0.88,
    peakMonths: [6, 7, 8, 9],
  },
  {
    id: 22,
    name: 'Bangkok Pathumwan',
    city: 'Bangkok',
    country: 'TH',
    region: 'SE Asia',
    lat: 13.7458,
    lon: 100.534,
    urbanity: 0.84,
    peakMonths: [11, 0, 1, 2],
  },

  // ── Middle East ──────────────────────────────────────────────────────────
  {
    id: 30,
    name: 'Riyadh',
    city: 'Riyadh',
    country: 'SA',
    region: 'Middle East',
    lat: 24.7136,
    lon: 46.6753,
    urbanity: 0.85,
    peakMonths: [2, 3, 4],
  },
  {
    id: 31,
    name: 'Dubai Healthcare City',
    city: 'Dubai',
    country: 'AE',
    region: 'Middle East',
    lat: 25.2336,
    lon: 55.3225,
    urbanity: 0.78,
    peakMonths: [3, 4, 5],
  },
  {
    id: 32,
    name: 'Tehran Aqdasieh',
    city: 'Tehran',
    country: 'IR',
    region: 'Middle East',
    lat: 35.7867,
    lon: 51.4732,
    urbanity: 0.92,
    peakMonths: [10, 11, 0],
  },

  // ── Europe ───────────────────────────────────────────────────────────────
  {
    id: 40,
    name: 'London Marylebone',
    city: 'London',
    country: 'GB',
    region: 'Europe',
    lat: 51.5226,
    lon: -0.1547,
    urbanity: 0.65,
    peakMonths: [0, 1, 11],
  },
  {
    id: 41,
    name: 'Paris Châtelet',
    city: 'Paris',
    country: 'FR',
    region: 'Europe',
    lat: 48.8606,
    lon: 2.3475,
    urbanity: 0.62,
    peakMonths: [0, 1, 2, 11],
  },
  {
    id: 42,
    name: 'Berlin Mitte',
    city: 'Berlin',
    country: 'DE',
    region: 'Europe',
    lat: 52.5163,
    lon: 13.3777,
    urbanity: 0.58,
    peakMonths: [0, 1, 11],
  },
  {
    id: 43,
    name: 'Milan Marche',
    city: 'Milan',
    country: 'IT',
    region: 'Europe',
    lat: 45.4925,
    lon: 9.1936,
    urbanity: 0.78,
    peakMonths: [0, 1, 11],
  },
  {
    id: 44,
    name: 'Krakow Krasinskiego',
    city: 'Krakow',
    country: 'PL',
    region: 'Europe',
    lat: 50.0577,
    lon: 19.9263,
    urbanity: 0.85,
    peakMonths: [0, 1, 11],
  },
  {
    id: 45,
    name: 'Madrid Plaza España',
    city: 'Madrid',
    country: 'ES',
    region: 'Europe',
    lat: 40.4234,
    lon: -3.7124,
    urbanity: 0.55,
    peakMonths: [0, 1, 11],
  },

  // ── Africa ───────────────────────────────────────────────────────────────
  {
    id: 50,
    name: 'Cairo US Embassy',
    city: 'Cairo',
    country: 'EG',
    region: 'Africa',
    lat: 30.0808,
    lon: 31.2351,
    urbanity: 0.92,
    peakMonths: [9, 10, 11],
  },
  {
    id: 51,
    name: 'Lagos Surulere',
    city: 'Lagos',
    country: 'NG',
    region: 'Africa',
    lat: 6.4988,
    lon: 3.3578,
    urbanity: 0.88,
    peakMonths: [11, 0, 1, 2],
  },
  {
    id: 52,
    name: 'Nairobi US Embassy',
    city: 'Nairobi',
    country: 'KE',
    region: 'Africa',
    lat: -1.2876,
    lon: 36.8252,
    urbanity: 0.55,
    peakMonths: [0, 1, 2],
  },
  {
    id: 53,
    name: 'Cape Town',
    city: 'Cape Town',
    country: 'ZA',
    region: 'Africa',
    lat: -33.9249,
    lon: 18.4241,
    urbanity: 0.4,
    peakMonths: [5, 6, 7],
  },

  // ── Americas: North ──────────────────────────────────────────────────────
  {
    id: 60,
    name: 'LA - N. Main',
    city: 'Los Angeles',
    country: 'US',
    region: 'N. America',
    lat: 34.0668,
    lon: -118.2266,
    urbanity: 0.7,
    peakMonths: [7, 8, 9],
  },
  {
    id: 61,
    name: 'Sacramento',
    city: 'Sacramento',
    country: 'US',
    region: 'N. America',
    lat: 38.5816,
    lon: -121.4944,
    urbanity: 0.45,
    peakMonths: [7, 8, 9],
  },
  {
    id: 62,
    name: 'Salt Lake City',
    city: 'Salt Lake City',
    country: 'US',
    region: 'N. America',
    lat: 40.7608,
    lon: -111.891,
    urbanity: 0.55,
    peakMonths: [0, 1, 11],
  },
  {
    id: 63,
    name: 'NYC IS-52',
    city: 'New York',
    country: 'US',
    region: 'N. America',
    lat: 40.8163,
    lon: -73.902,
    urbanity: 0.55,
    peakMonths: [0, 1, 6, 7],
  },
  {
    id: 64,
    name: 'Mexico City UAM',
    city: 'Mexico City',
    country: 'MX',
    region: 'N. America',
    lat: 19.3068,
    lon: -99.1762,
    urbanity: 0.85,
    peakMonths: [11, 0, 1, 2, 3],
  },
  {
    id: 65,
    name: 'Vancouver Robson',
    city: 'Vancouver',
    country: 'CA',
    region: 'N. America',
    lat: 49.2827,
    lon: -123.1207,
    urbanity: 0.4,
    peakMonths: [7, 8],
  },

  // ── Americas: South ──────────────────────────────────────────────────────
  {
    id: 70,
    name: 'São Paulo Cerqueira',
    city: 'São Paulo',
    country: 'BR',
    region: 'S. America',
    lat: -23.5475,
    lon: -46.6361,
    urbanity: 0.7,
    peakMonths: [5, 6, 7, 8],
  },
  {
    id: 71,
    name: 'Santiago Parque OHiggins',
    city: 'Santiago',
    country: 'CL',
    region: 'S. America',
    lat: -33.4569,
    lon: -70.6483,
    urbanity: 0.78,
    peakMonths: [4, 5, 6, 7],
  },
  {
    id: 72,
    name: 'Lima Ate',
    city: 'Lima',
    country: 'PE',
    region: 'S. America',
    lat: -12.0263,
    lon: -76.918,
    urbanity: 0.72,
    peakMonths: [5, 6, 7],
  },

  // ── Oceania ──────────────────────────────────────────────────────────────
  {
    id: 80,
    name: 'Sydney CBD',
    city: 'Sydney',
    country: 'AU',
    region: 'Oceania',
    lat: -33.8688,
    lon: 151.2093,
    urbanity: 0.45,
    peakMonths: [11, 0, 1],
  },
  {
    id: 81,
    name: 'Auckland Queen St',
    city: 'Auckland',
    country: 'NZ',
    region: 'Oceania',
    lat: -36.8485,
    lon: 174.7633,
    urbanity: 0.3,
    peakMonths: [5, 6, 7],
  },
];

export const REGIONS = Array.from(
  new Set(STATIONS.map((s) => s.region)),
).sort();
export const COUNTRIES = Array.from(
  new Set(STATIONS.map((s) => s.country)),
).sort();
