import type { Metadata } from "next";
import Link from "next/link";
import { notFound, permanentRedirect } from "next/navigation";
import { AdmissionGuide } from "@/components/seo/AdmissionGuide";
import { Breadcrumbs, JsonLd } from "@/components/seo/JsonLd";
import CollegeCutoffTable from "@/components/college/CollegeCutoffTable";
import CompareFAQs from "@/components/compare/CompareFAQs";
import BookCallButton from "@/components/layout/BookCallButton";
import { getCampusCutoffLinks } from "@/lib/cutoff-guides";
import { getCollegeDetail } from "@/lib/college-detail";
import { getPopularCompareSlugs } from "@/lib/josaa-data";
import { resolveComparisonSlug } from "@/lib/college-comparisons";
import { collegeEntity, siteUrl } from "@/lib/site";
import styles from "@/app/cutoffs/cutoffs.module.css";

type Props = { params: Promise<{ slug: string }> };
type College = NonNullable<ReturnType<typeof getCollegeDetail>>;

export const dynamic = "force-static";

export function generateStaticParams() {
  return getPopularCompareSlugs().filter(slug => resolveComparisonSlug(slug)?.canonical === slug).map(slug => ({ slug }));
}

function getComparison(slug: string) {
  const pair = resolveComparisonSlug(slug);
  if (!pair) notFound();
  if (slug !== pair.canonical) permanentRedirect(`/compare/${pair.canonical}`);
  const first = getCollegeDetail(pair.id1);
  const second = getCollegeDetail(pair.id2);
  if (!first || !second) notFound();
  return { first, second };
}

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { slug } = await params;
  const { first, second } = getComparison(slug);
  const title = `${first.shortName || first.name} vs ${second.shortName || second.name}: Cutoffs, Fees & Placements`;
  const description = `Compare JoSAA branch cutoffs, fees, and available placement figures for ${first.name} and ${second.name}.`;
  const url = siteUrl(`/compare/${slug}`);
  return { title, description, alternates: { canonical: url }, openGraph: { title, description, url } };
}

const rank = new Intl.NumberFormat("en-IN");
const bachelorOfTechnology = /^(4 years?,\s*)?bachelor of technology$/i;

function branchCutoffs(college: College) {
  const quota = college.instituteType === "NIT" ? "OS" : "AI";
  return college.cutoffs.filter(row => row.quota === quota && row.seatType === "OPEN" &&
    row.gender === "Gender-Neutral" && bachelorOfTechnology.test(row.degree.trim()) &&
    row.openingRank > 0 && row.closingRank >= row.openingRank);
}

function cutoffContext(college: College) {
  const exam = college.instituteType === "IIT" ? "JEE Advanced" : "JEE Main";
  const quota = college.instituteType === "NIT" ? "Other State" : "All India";
  return `${exam}, ${quota}, ${college.dataYear} Round ${college.dataRound}`;
}

function annualFee(college: College) {
  return college.placement?.annualFee?.match(/^\d/) ? college.placement.annualFee : undefined;
}

export default async function CompareSlugPage({ params }: Props) {
  const { slug } = await params;
  const { first, second } = getComparison(slug);
  const colleges = [first, second];
  const [name1, name2] = colleges.map(college => college.shortName || college.name);
  const heading = `${name1} vs ${name2}`;
  const path = `/compare/${slug}`;

  const secondByProgram = new Map(branchCutoffs(second).map(row => [row.program.trim().toLowerCase(), row]));
  const sharedPrograms = branchCutoffs(first).flatMap(left => {
    const right = secondByProgram.get(left.program.trim().toLowerCase());
    return right ? [{ left, right }] : [];
  });
  const contextsMatch = cutoffContext(first) === cutoffContext(second);

  const metrics: [string, (college: College) => string | number | undefined][] = [
    ["Institute type", college => college.instituteType],
    ["Location", college => college.state],
    ["Annual fee estimate", college => annualFee(college) ? `₹${annualFee(college)}` : undefined],
    ["Median package", college => college.placement?.medianPackage],
    ["Average package", college => college.placement?.avgPackage],
    ["Highest package", college => college.placement?.highestPackage],
    ["Placement rate", college => college.placement?.placementRate],
    ["Placement data year", college => college.placement?.dataYear],
    ["Placement data source", college => college.placement?.source],
  ];

  return (
    <main className={styles.main}>
      <Breadcrumbs items={[["Home", "/"], ["Compare JoSAA Colleges", "/compare"], [heading, path]]} />
      <JsonLd data={{
        "@type": "WebPage",
        url: siteUrl(path),
        name: heading,
        about: colleges.map(college => collegeEntity(college.id, college.name, college.shortName, college.state)),
      }} />
      <Link href="/compare">← Compare two other colleges</Link>
      <h1>{heading}</h1>
      <p>Compare JoSAA branch cutoffs, fees, and available placement figures for {first.name} and {second.name}.</p>
      <BookCallButton inline label="Book a one-on-one call with Sayak" />

      <h2>Fees, placements, and campus details</h2>
      <div className={styles.table} role="region" aria-label="Institute comparison" tabIndex={0}>
        <table>
          <thead>
            <tr>
              <th scope="col">Metric</th>
              {colleges.map(college => <th scope="col" key={college.id}>
                <Link href={`/college/${college.id}`}>{college.shortName || college.name}</Link>
              </th>)}
            </tr>
          </thead>
          <tbody>
            {metrics.map(([label, value]) => <tr key={label}>
              <th scope="row">{label}</th>
              {colleges.map(college => <td key={college.id}>{value(college) || "Unavailable"}</td>)}
            </tr>)}
          </tbody>
        </table>
      </div>
      <p>Confirm current fees with each institute. Placement figures can cover different years or student groups.</p>

      {sharedPrograms.length > 0 && (
        <section>
          <h2>Shared B.Tech branches at {name1} and {name2}</h2>
          <p>Closing ranks for OPEN, gender-neutral seats. {contextsMatch
            ? "Both columns use the same exam, quota, year, and round."
            : "Use each column with its own exam, quota, year, and round when checking your rank."}</p>
          <div className={styles.table} role="region" aria-label="Shared B.Tech branch closing ranks" tabIndex={0}>
            <table>
              <thead>
                <tr>
                  <th scope="col">Branch</th>
                  {colleges.map(college => <th scope="col" key={college.id}>
                    {college.shortName || college.name}<br /><small>{cutoffContext(college)}</small>
                  </th>)}
                  {contextsMatch && <th scope="col">Absolute rank gap</th>}
                </tr>
              </thead>
              <tbody>
                {sharedPrograms.map(({ left, right }) => (
                  <tr key={left.program}>
                    <th scope="row">{left.program}</th>
                    <td>{rank.format(left.closingRank)}</td>
                    <td>{rank.format(right.closingRank)}</td>
                    {contextsMatch && <td>{rank.format(Math.abs(left.closingRank - right.closingRank))}</td>}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      )}

      {colleges.map(college => <section key={college.id}>
        <h2>{college.shortName || college.name} JoSAA {college.dataYear} cutoffs (Round {college.dataRound})</h2>
        <p>Opening and closing ranks from {college.instituteType === "IIT" ? "JEE Advanced" : "JEE Main"}. Use the filters to find your branch, quota, and seat category.</p>
        <CollegeCutoffTable cutoffs={college.cutoffs} typeColor="var(--brand)" />
      </section>)}

      <CompareFAQs
        c1Short={name1}
        c2Short={name2}
        fee1={annualFee(first)}
        fee2={annualFee(second)}
        avgPackage1={first.placement?.avgPackage}
        avgPackage2={second.placement?.avgPackage}
        highestPackage1={first.placement?.highestPackage}
        highestPackage2={second.placement?.highestPackage}
        placementRate1={first.placement?.placementRate}
        placementRate2={second.placement?.placementRate}
      />
      <AdmissionGuide name={first.name} type={first.instituteType} mode="comparison"
        other={{ name: second.name, type: second.instituteType }}
        links={colleges.flatMap(college => [
          { path: `/college/${college.id}`, title: `All programs at ${college.shortName || college.name}` },
          ...getCampusCutoffLinks(college.id).filter(guide => guide.year).slice(0, 3),
        ])} />
      <section>
        <h2>Get help choosing between {name1} and {name2}</h2>
        <p>Share your JEE rank, seat category, branch preferences, and budget with Sayak. Use the one-on-one call to work through your options and build your JoSAA choice list.</p>
        <BookCallButton inline label="Book a one-on-one call with Sayak" />
      </section>
    </main>
  );
}
