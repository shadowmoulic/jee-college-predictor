/**
 * Centralized JoSAA data loader.
 *
 * Loads data in this priority order:
 * 1. 2025 round CSVs  — data/2025_round*.csv  (raw JoSAA export, all rounds)
 * 2. Main CSV         — data/josaa_data.csv    (scraped full dataset, 2020–2024)
 * 3. Fallback JSON    — public/josaa_data.json (curated sample data)
 *
 * All sources are merged. Module-level cache — loaded once per server boot.
 */

import { readFileSync, existsSync, readdirSync } from "fs";
import { join } from "path";
import { JoSAARecord } from "@/app/data";
import { parseJosaaCSV, parse2025RoundCSV } from "./csv-parser";
import { clearJosaa2026Cache, getJosaa2026Data } from "./josaa-2026";

let _cache: JoSAARecord[] | null = null;
let _branchCutoffs: JoSAARecord[] | null = null;
let _dataSource = "unknown";

/** Load and merge all 2025_round*.csv files from the data directory */
function load2025RoundFiles(): JoSAARecord[] {
  const dataDir = join(process.cwd(), "data");
  if (!existsSync(dataDir)) return [];

  const roundFiles = readdirSync(dataDir)
    .filter((f) => /^2025_round\d+.*\.csv$/i.test(f))
    .sort(); // sort so round1 < round2 < ... < round6

  const recordsMap = new Map<string, JoSAARecord>();

  for (const file of roundFiles) {
    const match = file.match(/round(\d+)/i);
    const round = match ? parseInt(match[1], 10) : 0;
    if (isNaN(round) || round === 0) continue;

    try {
      const raw = readFileSync(join(dataDir, file), "utf-8");
      const parsed = parse2025RoundCSV(raw, round);
      
      for (const r of parsed) {
        const key = `${r.year}|${r.round}|${r.institute}|${r.program}|${r.degree}|${r.quota}|${r.seatType}|${r.gender}`;
        recordsMap.set(key, r);
      }
      console.log(`[JoSAA] Loaded ${parsed.length} records from ${file}`);
    } catch (err) {
      console.warn(`[JoSAA] Failed to load ${file}:`, err);
    }
  }

  return Array.from(recordsMap.values());
}

export function getJosaaData(): JoSAARecord[] {
  if (_cache) return _cache;

  const all: JoSAARecord[] = [];

  // ── 1. Load 2025 round CSVs ─────────────────────────────────────────────
  const records2025 = load2025RoundFiles();
  if (records2025.length > 0) {
    all.push(...records2025);
    console.log(`[JoSAA] 2025 data: ${records2025.length} records total`);
  }

  // ── 2. Load main josaa_data.csv (2020–2024) ─────────────────────────────
  const csvPath = join(process.cwd(), "data", "josaa_data.csv");
  if (existsSync(csvPath)) {
    try {
      const raw = readFileSync(csvPath, "utf-8");
      const parsed = parseJosaaCSV(raw);
      if (parsed.length > 0) {
        // Chunked push — push.apply also overflows stack with 288k records
        const CHUNK = 10_000;
        for (let i = 0; i < parsed.length; i += CHUNK) {
          Array.prototype.push.apply(all, parsed.slice(i, i + CHUNK));
        }
        console.log(`[JoSAA] Main CSV: ${parsed.length} records`);
      }
    } catch (err) {
      console.warn("[JoSAA] Main CSV load failed:", err);
    }
  }

  // ── 3. Fallback JSON (only if no data at all) ────────────────────────────
  if (all.length === 0) {
    const jsonPath = join(process.cwd(), "public", "josaa_data.json");
    try {
      const raw = readFileSync(jsonPath, "utf-8");
      const parsed = JSON.parse(raw) as JoSAARecord[];
      all.push(...parsed);
      console.log(`[JoSAA] Fallback JSON: ${parsed.length} records`);
    } catch (err) {
      console.error("[JoSAA] Failed to load fallback JSON:", err);
    }
  }

  if (all.length === 0) {
    // Don't cache an empty result — let the next request retry the data sources
    // rather than permanently poisoning the module-level cache with [].
    console.error("[JoSAA] No records loaded from any source. Cache not set; will retry on next request.");
    return [];
  }

  _cache = all;
  _dataSource = `JoSAA merged (${all.length} records — ${records2025.length} from 2025)`;
  console.log(`[JoSAA] Total cached: ${all.length} records`);
  return _cache;
}

export function getDataSource(): string {
  return _dataSource;
}

/** Clear cache — used after a fresh scrape so new data is loaded on next request */
export function clearDataCache(): void {
  _cache = null;
  _branchCutoffs = null;
  clearJosaa2026Cache();
  _dataSource = "unknown";
}

/**
 * Returns one record per branch slot for the prediction engine.
 *
 * Uses the earliest available opening rank and latest available closing rank
 * for each slot. Falls back to historical data when 2026 files are unavailable.
 */
export function getPredictionBranchCutoffs(): readonly JoSAARecord[] {
  if (_branchCutoffs) return _branchCutoffs;
  const records2026 = getJosaa2026Data();
  const all = records2026.length ? records2026 : getJosaaData();
  if (all.length === 0) return [];

  const roundRecords = records2026.length ? records2026 : all.filter(r => r.year === 2025);

  // No 2025 round data — fall back to whatever year is available
  if (roundRecords.length === 0) {
    const latestYear = all.reduce((max, r) => (r.year > max ? r.year : max), 0);
    const inYear = all.filter(r => r.year === latestYear);
    const latestRound = inYear.reduce((max, r) => (r.round > max ? r.round : max), 0);
    const seen = new Set<string>();
    const deduped: JoSAARecord[] = [];
    for (const r of inYear) {
      if (r.round !== latestRound) continue;
      const key = `${r.institute}|${r.program}|${r.degree}|${r.quota}|${r.seatType}|${r.gender}`;
      if (!seen.has(key)) { seen.add(key); deduped.push(r); }
    }
    _branchCutoffs = deduped;
    return _branchCutoffs;
  }

  // Group records by branch slot
  const slotMap = new Map<string, JoSAARecord[]>();
  for (const r of roundRecords) {
    const key = `${r.institute}|${r.program}|${r.degree}|${r.quota}|${r.seatType}|${r.gender}`;
    const bucket = slotMap.get(key);
    if (bucket) bucket.push(r);
    else slotMap.set(key, [r]);
  }

  // For each slot: OR from the earliest round, CR from the latest round
  const result: JoSAARecord[] = [];
  for (const recs of slotMap.values()) {
    let round1Rec = recs[0];
    let roundFinalRec = recs[0];
    for (const r of recs) {
      if (r.round < round1Rec.round) round1Rec = r;
      if (r.round > roundFinalRec.round) roundFinalRec = r;
    }
    result.push({
      ...roundFinalRec,
      openingRank: round1Rec.openingRank,
      closingRank: roundFinalRec.closingRank,
    });
  }

  _branchCutoffs = result;
  return _branchCutoffs;
}

/**
 * Returns deduplicated records for the latest year's final round only.
 * Used by the college detail page (/api/colleges/[id]) to show the
 * current cutoff table. Not used for prediction.
 */
export function getLatestCutoffData(): JoSAARecord[] {
  const all = getJosaaData();
  if (all.length === 0) return [];

  const latestYear = all.reduce((max, r) => (r.year > max ? r.year : max), 0);
  const inYear     = all.filter((r) => r.year === latestYear);
  const latestRound = inYear.reduce((max, r) => (r.round > max ? r.round : max), 0);

  const seen    = new Set<string>();
  const deduped: JoSAARecord[] = [];
  for (const r of inYear) {
    if (r.round !== latestRound) continue;
    const key = `${r.institute}|${r.program}|${r.degree}|${r.quota}|${r.seatType}|${r.gender}`;
    if (!seen.has(key)) {
      seen.add(key);
      deduped.push(r);
    }
  }
  return deduped;
}

/**
 * Returns all years present in the dataset, sorted descending.
 */
export function getAvailableYears(): number[] {
  const all = getJosaaData();
  const yearSet = new Set<number>();
  for (const r of all) yearSet.add(r.year);
  return [...yearSet].sort((a, b) => b - a);
}

/**
 * Returns pre-defined popular comparison slugs (e.g. iit-bombay-vs-iit-delhi) 
 * for programmatic SEO and sitemap generation.
 */
export function getPopularCompareSlugs(): string[] {
  const allRecords = getJosaaData();
  const iitNames = Array.from(new Set(allRecords.filter(r => r.instituteType === 'IIT').map(r => r.institute)));
  const nitNames = Array.from(new Set(allRecords.filter(r => r.instituteType === 'NIT').map(r => r.institute)));
  const iiitNames = Array.from(new Set(allRecords.filter(r => r.instituteType === 'IIIT').map(r => r.institute)));

  const findByName = (list: string[], key: string) => list.find(n => n.toLowerCase().includes(key.toLowerCase()));

  const topIits = [
    findByName(iitNames, 'bombay'),
    findByName(iitNames, 'delhi'),
    findByName(iitNames, 'madras'),
    findByName(iitNames, 'kanpur'),
    findByName(iitNames, 'kharagpur'),
    findByName(iitNames, 'roorkee'),
    findByName(iitNames, 'guwahati'),
    findByName(iitNames, 'hyderabad'),
    findByName(iitNames, 'varanasi'), // IIT BHU
    findByName(iitNames, 'indore'),
    findByName(iitNames, 'gandhinagar'),
    findByName(iitNames, 'ropar'),
  ].filter(Boolean) as string[];

  const topNits = [
    findByName(nitNames, 'tiruchirappalli'),
    findByName(nitNames, 'surathkal'),
    findByName(nitNames, 'rourkela'),
    findByName(nitNames, 'warangal'),
    findByName(nitNames, 'calicut'),
    findByName(nitNames, 'nagpur'),
    findByName(nitNames, 'jaipur'),
    findByName(nitNames, 'allahabad'),
    findByName(nitNames, 'kurukshetra'),
    findByName(nitNames, 'surat'),
    findByName(nitNames, 'bhopal'),
    findByName(nitNames, 'delhi'),
  ].filter(Boolean) as string[];

  const topIiits = [
    findByName(iiitNames, 'allahabad'),
    findByName(iiitNames, 'gwalior'),
    findByName(iiitNames, 'jabalpur'),
    findByName(iiitNames, 'kancheepuram'),
    findByName(iiitNames, 'lucknow'),
    findByName(iiitNames, 'pune'),
  ].filter(Boolean) as string[];

  // Helper to get institute id
  const getInstituteId = (name: string): string => {
    return name
      .toLowerCase()
      .replace(/[^a-z0-9\s]/g, '')
      .replace(/\s+/g, '-')
      .replace(/-+/g, '-')
      .trim();
  };

  const slugs: string[] = [];

  // 1. IIT vs IIT (Top 12) -> 66 combinations
  const topIitIds = topIits.map(getInstituteId);
  for (let i = 0; i < topIitIds.length; i++) {
    for (let j = i + 1; j < topIitIds.length; j++) {
      slugs.push(`${topIitIds[i]}-vs-${topIitIds[j]}`);
    }
  }

  // 2. NIT vs NIT (Top 12) -> 66 combinations
  const topNitIds = topNits.map(getInstituteId);
  for (let i = 0; i < topNitIds.length; i++) {
    for (let j = i + 1; j < topNitIds.length; j++) {
      slugs.push(`${topNitIds[i]}-vs-${topNitIds[j]}`);
    }
  }

  // 3. IIIT vs IIIT (Top 6) -> 15 combinations
  const topIiitIds = topIiits.map(getInstituteId);
  for (let i = 0; i < topIiitIds.length; i++) {
    for (let j = i + 1; j < topIiitIds.length; j++) {
      slugs.push(`${topIiitIds[i]}-vs-${topIiitIds[j]}`);
    }
  }

  // 4. Top 6 IIT vs Top 6 NIT -> 36 combinations
  for (let i = 0; i < Math.min(topIitIds.length, 6); i++) {
    for (let j = 0; j < Math.min(topNitIds.length, 6); j++) {
      slugs.push(`${topIitIds[i]}-vs-${topNitIds[j]}`);
    }
  }

  // 5. Top 6 NIT vs Top 6 IIIT -> 36 combinations
  for (let i = 0; i < Math.min(topNitIds.length, 6); i++) {
    for (let j = 0; j < Math.min(topIiitIds.length, 6); j++) {
      slugs.push(`${topNitIds[i]}-vs-${topIiitIds[j]}`);
    }
  }

  return Array.from(new Set(slugs));
}


