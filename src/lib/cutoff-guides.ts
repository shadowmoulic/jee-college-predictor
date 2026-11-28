import { getJosaa2026Data } from "@/lib/josaa-2026";
import { getInstituteId, type JoSAARecord } from "@/app/data";
import { getJosaaData } from "@/lib/josaa-data";

const branches = new Map([
  ["computer-science-and-engineering", "Computer Science and Engineering"],
  ["electronics-and-communication-engineering", "Electronics and Communication Engineering"],
  ["electrical-engineering", "Electrical Engineering"],
  ["mechanical-engineering", "Mechanical Engineering"],
  ["civil-engineering", "Civil Engineering"],
  ["chemical-engineering", "Chemical Engineering"],
  ["engineering-physics", "Engineering Physics"],
  ["mathematics-and-computing", "Mathematics and Computing"],
  ["artificial-intelligence", "Artificial Intelligence"],
  ["information-technology", "Information Technology"],
]);

type CutoffRow = {
  collegeId: string;
  college: string;
  year: number;
  round: number;
  openingRank: number;
  closingRank: number;
};

export type CutoffGuide = {
  path: string;
  title: string;
  branch: string;
  group: string;
  kind: "comparison" | "history" | "rounds";
  year?: 2026;
  groupType?: JoSAARecord["instituteType"];
  quota: "AI" | "OS";
  rows: CutoffRow[];
};

let cached: Map<string, CutoffGuide> | undefined;
let historicalCampusIds: Set<string> | undefined;

function normalize(text: string) {
  return text.toLowerCase().replace(/&/g, " and ").replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");
}

function baselineQuota(type: JoSAARecord["instituteType"]) {
  if (type === "NIT") return "OS";
  if (type === "IIT" || type === "IIIT" || type === "GFTI") return "AI";
}

function buildCutoffGuides(records: JoSAARecord[], year?: 2026) {
  const base = year ? "/cutoffs/2026" : "/cutoffs";

  const comparisons = new Map<string, CutoffGuide>();
  const histories = new Map<string, CutoffGuide>();
  const latestByCollege = new Map<string, number>();
  const latestByGroup = new Map<string, { year: number; round: number }>();

  for (const record of records) {
    const quota = baselineQuota(record.instituteType);
    if (!quota || record.quota !== quota || record.seatType !== "OPEN" || record.gender !== "Gender-Neutral") continue;
    const key = `${record.institute}|${record.year}`;
    latestByCollege.set(key, Math.max(latestByCollege.get(key) ?? 0, record.round));
    const group = latestByGroup.get(record.instituteType);
    if (!group || record.year > group.year || (record.year === group.year && record.round > group.round)) {
      latestByGroup.set(record.instituteType, { year: record.year, round: record.round });
    }
  }

  for (const record of records) {
    const quota = baselineQuota(record.instituteType);
    if (!quota || record.quota !== quota || record.seatType !== "OPEN" || record.gender !== "Gender-Neutral") continue;
    if (!/^(4 years?,\s*)?bachelor of technology$/i.test(record.degree.trim())) continue;
    if (record.openingRank < 1 || record.closingRank < record.openingRank) continue;

    const slug = normalize(record.program);
    const branch = branches.get(slug);
    if (!branch) continue;

    const collegeId = getInstituteId(record.institute);
    const college = record.instituteShort || record.institute;
    const row = { collegeId, college, year: record.year, round: record.round, openingRank: record.openingRank, closingRank: record.closingRank };

    if (year || record.round === latestByCollege.get(`${record.institute}|${record.year}`)) {
      const path = `${base}/${collegeId}/${slug}`;
      const history = histories.get(path) ?? {
        path, title: year ? `${college} ${branch} JoSAA 2026 Cutoff by Round` : `${college} ${branch} Cutoff History`, branch, group: college, groupType: record.instituteType, year, kind: year ? "rounds" : "history", quota, rows: [],
      };
      if (!history.rows.some(previous => previous.year === row.year && previous.round === row.round)) history.rows.push(row);
      histories.set(path, history);
    }

    const group = latestByGroup.get(record.instituteType);
    if (record.year === group?.year && record.round === group.round) {
      const groupName = `${record.instituteType}s`;
      const path = `${base}/${record.instituteType.toLowerCase()}/${slug}`;
      const comparison = comparisons.get(path) ?? {
        path, title: `${branch} ${year ? "2026 " : ""}Cutoffs Across ${groupName}`, branch, group: groupName, groupType: record.instituteType, year, kind: "comparison", quota, rows: [],
      };
      if (!comparison.rows.some(previous => previous.collegeId === collegeId)) comparison.rows.push(row);
      comparisons.set(path, comparison);
    }
  }

  const guides = new Map<string, CutoffGuide>();
  for (const guide of comparisons.values()) {
    if (guide.rows.length < 3) continue;
    guide.rows.sort((a, b) => a.closingRank - b.closingRank || a.college.localeCompare(b.college));
    guides.set(guide.path, guide);
  }
  const comparisonColleges = new Set([...guides.values()].flatMap(guide =>
    guide.rows.map(row => `${base}/${row.collegeId}/${guide.path.split("/").at(-1)}`),
  ));
  for (const guide of histories.values()) {
    if (guide.rows.length < 2 || !comparisonColleges.has(guide.path)) continue;
    guide.rows.sort((a, b) => b.year - a.year || b.round - a.round);
    guides.set(guide.path, guide);
  }

  return guides;
}

export function getCutoffGuides() {
  if (!cached) {
    const historical = buildCutoffGuides(getJosaaData());
    const current = buildCutoffGuides(getJosaa2026Data(), 2026);
    cached = new Map([...historical, ...current]);
  }
  return cached;
}

export function hasHistoricalCollege(id: string) {
  if (!historicalCampusIds) {
    const names = new Set(getJosaaData().map(record => record.institute));
    historicalCampusIds = new Set([...names].map(getInstituteId));
  }
  return historicalCampusIds.has(id);
}

export function getCutoffGuideParams(year?: 2026) {
  return Array.from(getCutoffGuides().values())
    .filter(guide => guide.year === year)
    .map(guide => {
      const segments = guide.path.split("/");
      return { group: segments[segments.length - 2], program: segments[segments.length - 1] };
    });
}

export function getCampusCutoffLinks(id: string) {
  return [...getCutoffGuides().values()].filter(guide =>
    guide.kind !== "comparison" && guide.rows[0].collegeId === id
  );
}
