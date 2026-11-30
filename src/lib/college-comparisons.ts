import { getJosaaColleges } from "@/lib/josaa-colleges";
import { getPopularCompareSlugs } from "@/lib/josaa-data";

let preferredSlugs: Map<string, string> | undefined;

function sortedSlug(first: string, second: string) {
  return first < second ? `${first}-vs-${second}` : `${second}-vs-${first}`;
}

export function getComparisonSlug(first: string, second: string) {
  if (!preferredSlugs) {
    preferredSlugs = new Map();
    for (const slug of getPopularCompareSlugs()) {
      const [left, right] = slug.split("-vs-");
      const key = sortedSlug(left, right);
      if (!preferredSlugs.has(key)) preferredSlugs.set(key, slug);
    }
  }
  const key = sortedSlug(first, second);
  return preferredSlugs.get(key) ?? key;
}

export function getCurrentComparisonColleges() {
  return [...getJosaaColleges()].flatMap(([id, records]) =>
    records[0].year === 2026 ? [{ id, name: records[0].institute }] : []);
}

export function getComparisonSlugs() {
  const colleges = getCurrentComparisonColleges();
  return colleges.flatMap(({ id }, index) =>
    colleges.slice(index + 1).map(other => getComparisonSlug(id, other.id)));
}

export function resolveComparisonSlug(slug: string) {
  const [first, second, extra] = slug.split("-vs-");
  if (!first || !second || extra !== undefined || first === second) return;
  const colleges = getJosaaColleges();
  const records1 = colleges.get(first);
  const records2 = colleges.get(second);
  if (!records1 || !records2) return;
  return { id1: first, id2: second, canonical: getComparisonSlug(first, second) };
}
