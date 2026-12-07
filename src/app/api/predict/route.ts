import { NextRequest, NextResponse } from "next/server";
import {
  JoSAARecord,
  College,
  Branch,
  CATEGORY_TO_SEAT_TYPE,
  TOP_5_IITS,
  TOP_10_IITS,
  PACKAGE_ESTIMATES,
  getInstituteId,
  isProgramCS,
  isProgramCore,
} from "../../data";
import { getPredictionBranchCutoffs } from "@/lib/josaa-data";
import { getPlacementForCollege } from "@/lib/placement-data";

/**
 * Three-tier admission probability using Round-1 Opening and Round-6 Closing rank.
 *
 * LOW    — rank > closingRank (outside the latest available cutoff entirely)
 * HIGH   — rank ≤ openingRank (better than Round-1 OR → virtually guaranteed)
 *          OR in the top 60 % of the OR→CR window (safety cushion ≥ 40 %)
 * MEDIUM — in the bottom 40 % of the OR→CR window (risky but still within cutoff)
 *
 * The 40 % threshold models admission probability roughly as:
 *   prob ≈ 50 % + 50 % × safetyMargin
 * so HIGH ≥ 70 % probability, MEDIUM ≥ 50 %, LOW < 50 %.
 */
const getProbLabel = (
  rank: number,
  openingRank: number,
  closingRank: number,
): "high" | "medium" | "low" => {
  if (rank > closingRank) return "low";
  if (rank <= openingRank) return "high";
  // Safety margin: fraction of the OR→CR window remaining below user's rank
  const window = closingRank - openingRank;
  const safetyMargin = window > 0 ? (closingRank - rank) / window : 1;
  return safetyMargin >= 0.40 ? "high" : "medium";
};

interface BranchWithProb extends Branch {
  prob: "high" | "medium" | "low";
}

interface CollegeWithFilteredBranches extends Omit<College, "branches"> {
  branches: BranchWithProb[];
}

// Single source of truth for probability tier ordering (lower = better)
const PROB_RANK: Record<string, number> = { high: 0, medium: 1, low: 2 };

/**
 * Degree type and duration are encoded in the program name, e.g.
 * "Computer Science and Engineering (5 Years, Bachelor and Master of Technology (Dual Degree))".
 * The `degree` field is not reliable here: the CSV parser falls back to "Bachelor of Technology"
 * whenever a cell doesn't match its pattern, which drops the dual-degree marker.
 */
function classifyProgram(name: string, degree: string) {
  const text = `${name} ${degree}`.toLowerCase();
  const isFiveYears = /\b5 years\b|dual degree|integrated/.test(text);
  const isBSc = /\b(bachelor|master)s? of science\b|\bb\.?sc\b/.test(text);
  const isBTechMTech =
    isFiveYears &&
    !isBSc &&
    /\btech/.test(text) &&
    !/\bmba\b/.test(text) &&
    /\bm\.?\s?tech\b|master(s)? (of|in) technology|dual degree/.test(text);
  const isBE =
    !isFiveYears &&
    !isBSc &&
    !/bachelor of design/.test(text) &&
    /\btech|engineering|\bb\.?e\b/.test(text);
  return { isFiveYears, isBSc, isBTechMTech, isBE };
}

export async function GET(request: NextRequest) {
  try {
    const { searchParams } = request.nextUrl;

    // ─── Parse core parameters ─────────────────────────────────────────────
    const rankStr = searchParams.get("rank");
    const exam = searchParams.get("exam") || "JEE Advanced";
    const category = searchParams.get("category") || "General (CRL)";
    const domicileState = searchParams.get("domicileState") || "West Bengal";
    const gender = searchParams.get("gender") || "Male";

    // ─── Parse filters ─────────────────────────────────────────────────────
    const searchQuery = searchParams.get("searchQuery") || "";
    const activeProbFilter = searchParams.get("activeProbFilter");
    const durationFiltersStr = searchParams.get("durationFilters");
    const degreeFiltersStr = searchParams.get("degreeFilters");
    const branchSearch = searchParams.get("branchSearch") || "";
    const stateSearch = searchParams.get("stateSearch") || "";
    const quickFilter = searchParams.get("quickFilter") || "all";
    const instituteType = searchParams.get("instituteType") || "all";

    if (!rankStr) {
      return NextResponse.json(
        { error: "Missing required parameter: rank" },
        { status: 400 }
      );
    }

    const rank = parseInt(rankStr, 10);
    if (isNaN(rank) || rank <= 0) {
      return NextResponse.json(
        { error: "Invalid rank parameter: must be a positive integer" },
        { status: 400 }
      );
    }

    const durationFilters = durationFiltersStr ? durationFiltersStr.split(",") : [];
    const degreeFilters = degreeFiltersStr ? degreeFiltersStr.split(",") : [];

    // ─── Map category to JoSAA seat types ──────────────────────────────────
    const allowedSeatTypes = CATEGORY_TO_SEAT_TYPE[category] || ["OPEN"];

    // ─── Map gender to JoSAA gender field ──────────────────────────────────
    // Male candidates can apply to Gender-Neutral seats
    // Female candidates can apply to Gender-Neutral AND Female-only seats
    const allowedGenders =
      gender === "Female"
        ? ["Gender-Neutral", "Female-only"]
        : ["Gender-Neutral"];

    // ─── Determine valid quotas based on institute type and domicile ────────
    // IITs: only AI quota (all-India)
    // NITs/IIITs/GFTIs: AI + HS (if home state) + OS (if not home state)
    const getValidQuotas = (record: JoSAARecord): boolean => {
      if (record.instituteType === "IIT") {
        return record.quota === "AI";
      }
      // For NITs/IIITs/GFTIs - AI seats are open to all
      // HS seats only for home state students
      // OS seats for students outside state
      if (record.quota === "AI") return true;
      if (record.quota === "HS") return record.state === domicileState;
      if (record.quota === "OS") return record.state !== domicileState;
      return false;
    };

    // ─── Load cutoffs by seat pool ────────────────────
    const allRecords = getPredictionBranchCutoffs();

    // Step 1: Filter records that match category/gender/quota/exam (ignore rank for now)
    const validRecords = allRecords.filter((r: JoSAARecord) => {
      // Filter by Exam Type (IITs only accept JEE Advanced, others accept JEE Main)
      if (exam === "JEE Advanced" && r.instituteType !== "IIT") return false;
      if (exam === "JEE Main" && r.instituteType === "IIT") return false;

      // Category must match
      if (!allowedSeatTypes.includes(r.seatType)) return false;

      // Gender must match
      if (!allowedGenders.includes(r.gender)) return false;

      // Quota must be valid for domicile state
      if (!getValidQuotas(r)) return false;

      return true;
    });

    // Step 2: Group by institute
    const instituteMap = new Map<string, JoSAARecord[]>();
    for (const r of validRecords) {
      const key = r.institute;
      if (!instituteMap.has(key)) instituteMap.set(key, []);
      instituteMap.get(key)!.push(r);
    }

    // Step 3: Build colleges with filtered branches and apply UI filters
    let totalBranchesCount = 0;
    let totalCollegesCount = 0;

    const filtered: CollegeWithFilteredBranches[] = [];

    for (const [instituteName, records] of instituteMap) {
      // Institute type filter
      const instType = records[0].instituteType;
      if (instituteType !== "all" && instType !== instituteType) continue;

      // Quick filter by category
      if (quickFilter === "top5" && !TOP_5_IITS.has(instituteName)) continue;
      if (quickFilter === "top10" && !TOP_10_IITS.has(instituteName)) continue;

      // State filter
      const instState = records[0].state;
      if (quickFilter === "domicile" && instState !== domicileState) continue;
      if (stateSearch && !instState.toLowerCase().includes(stateSearch.toLowerCase())) continue;

      // Filter records by rank for this institute.
      // Eligible: rank ≤ CR × 1.15 (15% buffer for LOW-tier display)
      // Reach   : CR × 1.15 < rank ≤ CR × 1.5  (still plausible — show closest one as LOW)
      // Impossible: rank > CR × 1.5             (never shown)
      const eligibleBranchesForInst = records.filter(r => rank <= r.closingRank * 1.15);
      const reachCandidates = records.filter(
        r => rank > r.closingRank * 1.15 && rank <= r.closingRank * 1.5
      );

      // Only show this college if they have at least one eligible branch
      if (eligibleBranchesForInst.length === 0) continue;

      let reachBranch: JoSAARecord | null = null;
      if (reachCandidates.length > 0) {
        // Closest reach = ineligible branch with the HIGHEST closing rank
        // (higher CR = more inclusive = fewest ranks away from user's rank)
        reachBranch = reachCandidates.reduce((prev, current) =>
          prev.closingRank > current.closingRank ? prev : current
        );
      }

      const finalRecordsForInst = [...eligibleBranchesForInst];
      if (reachBranch) {
        finalRecordsForInst.push(reachBranch);
      }

      // Build branches with HIGH / MEDIUM / LOW label from the latest available closing rank
      let branches: BranchWithProb[] = finalRecordsForInst.map((r) => ({
        name: r.program,
        degree: r.degree,
        package: isProgramCS(r.program) ? (PACKAGE_ESTIMATES[records[0].instituteShort] ?? null) : null,
        opening: r.openingRank,
        closing: r.closingRank,
        isCS: isProgramCS(r.program),
        isCore: isProgramCore(r.program, r.degree),
        quota: r.quota,
        seatType: r.seatType,
        gender: r.gender,
        prob: getProbLabel(rank, r.openingRank, r.closingRank),
      }));

      // Probability filter
      if (activeProbFilter) {
        branches = branches.filter((b) => b.prob === activeProbFilter);
      }

      // Duration filter
      if (durationFilters.length > 0) {
        branches = branches.filter((b) => {
          const { isFiveYears } = classifyProgram(b.name, b.degree);
          if (durationFilters.includes("5 years") && isFiveYears) return true;
          if (durationFilters.includes("4 years") && !isFiveYears) return true;
          return false;
        });
      }

      // Degree type filter
      if (degreeFilters.length > 0) {
        branches = branches.filter((b) => {
          const kind = classifyProgram(b.name, b.degree);
          if (degreeFilters.includes("B.Tech + M.Tech") && kind.isBTechMTech) return true;
          if (degreeFilters.includes("B.Sc.") && kind.isBSc) return true;
          if (degreeFilters.includes("B.E.") && kind.isBE) return true;
          return false;
        });
      }

      // Branch search filter
      if (branchSearch) {
        branches = branches.filter((b) =>
          b.name.toLowerCase().includes(branchSearch.toLowerCase())
        );
      }

      // CS / Core quick filter
      if (quickFilter === "cs") {
        branches = branches.filter((b) => b.isCS);
      } else if (quickFilter === "core") {
        branches = branches.filter((b) => b.isCore);
      }

      // Search query (college name or branch name)
      if (searchQuery) {
        const q = searchQuery.toLowerCase();
        const collegeMatch = instituteName.toLowerCase().includes(q) ||
          records[0].instituteShort.toLowerCase().includes(q);
        branches = branches.filter(
          (b) => collegeMatch || b.name.toLowerCase().includes(q)
        );
      }

      if (branches.length === 0) continue;

      // Sort branches: HIGH first, then MEDIUM, then LOW; closing rank ascending within each tier
      branches.sort((a, b) => {
        const tierDiff = (PROB_RANK[a.prob] ?? 3) - (PROB_RANK[b.prob] ?? 3);
        return tierDiff !== 0 ? tierDiff : a.closing - b.closing;
      });

      const shortName = records[0].instituteShort;
      const pkgEstimate = PACKAGE_ESTIMATES[shortName] ?? undefined;
      const placement = getPlacementForCollege(instituteName);

      totalBranchesCount += branches.length;
      totalCollegesCount++;

      filtered.push({
        id: getInstituteId(instituteName),
        name: instituteName,
        logo: shortName.split(" ").slice(0, 2).join(" ").toUpperCase().substring(0, 8),
        state: instState,
        courseFee: placement?.annualFee ?? records[0].courseFee,
        annualFee: placement?.annualFee,
        medianPackage: placement?.medianPackage,
        avgPackage: placement?.avgPackage ?? pkgEstimate,
        highestPackage: placement?.highestPackage ?? pkgEstimate,
        placementRate: placement?.placementRate,
        totalOffers: placement?.totalOffers,
        placementYear: placement?.dataYear,
        top5: TOP_5_IITS.has(instituteName),
        top10: TOP_10_IITS.has(instituteName),
        instituteType: instType,
        branches,
      });
    }

    // Sort colleges:
    //   Primary   — institute type (IIT → NIT → IIIT → GFTI)
    //   Secondary — best probability tier available (college with any HIGH branch beats one with only MEDIUM)
    //   Tertiary  — closing rank of the best branch ascending (lower rank = more competitive = better)
    const typeOrder: Record<string, number> = { IIT: 0, NIT: 1, IIIT: 2, GFTI: 3 };

    const TOP_IIT_ORDER: Record<string, number> = {
      'Indian Institute of Technology Bombay': 1,
      'Indian Institute of Technology Madras': 2,
      'Indian Institute of Technology Delhi': 3,
      'Indian Institute of Technology Kanpur': 4,
      'Indian Institute of Technology Kharagpur': 5,
      'Indian Institute of Technology Roorkee': 6,
      'Indian Institute of Technology Guwahati': 7,
    };

    const bestTier = (branches: BranchWithProb[]): number =>
      branches.reduce((best, b) => Math.min(best, PROB_RANK[b.prob] ?? 3), 3);

    filtered.sort((a, b) => {
      const typeDiff = (typeOrder[a.instituteType] ?? 4) - (typeOrder[b.instituteType] ?? 4);
      if (typeDiff !== 0) return typeDiff;

      // Sort by specific Top IITs order
      if (a.instituteType === "IIT" && b.instituteType === "IIT") {
        const aOrder = TOP_IIT_ORDER[a.name] ?? 999;
        const bOrder = TOP_IIT_ORDER[b.name] ?? 999;
        if (aOrder !== bOrder) return aOrder - bOrder;
      }

      const tierDiff = bestTier(a.branches) - bestTier(b.branches);
      if (tierDiff !== 0) return tierDiff;
      // Within same tier: college whose best HIGH/MEDIUM branch has the lowest closing rank first
      return a.branches[0].closing - b.branches[0].closing;
    });

    return NextResponse.json({
      colleges: filtered,
      totalBranchesCount,
      totalCollegesCount,
      dataSource: allRecords.length > 0 ? `JoSAA ${allRecords[0].year}` : "JoSAA data unavailable",
    });
  } catch (error: unknown) {
    const message = error instanceof Error ? error.message : "Unknown error";
    console.error("Prediction API error:", error);
    return NextResponse.json(
      { error: `Internal server error: ${message}` },
      { status: 500 }
    );
  }
}
