import Link from "next/link";
import { Breadcrumbs } from "@/components/seo/JsonLd";
import { getCutoffGuides } from "@/lib/cutoff-guides";
import { siteUrl } from "@/lib/site";
import styles from "../cutoffs/cutoffs.module.css";

const path = "/colleges-by-rank";
const title = "JEE Main and Advanced colleges by rank";
const description = "Check example NIT, IIIT and IIT branches near your rank using 2026 JoSAA closing ranks. Compare the same quota and seat pool before shortlisting.";
export const metadata = { title, description, alternates: { canonical: siteUrl(path) },
  openGraph: { title, description, url: siteUrl(path) } };

export default function Page() {
  const examples = [...getCutoffGuides().values()]
    .filter(g => g.year === 2026 && g.kind === "comparison")
    .flatMap(g => g.rows.map(row => ({ ...row, branch: g.branch, href: g.path, type: g.groupType })))
    .sort((a,b) => a.closingRank - b.closingRank);
  const number = (n: number) => n.toLocaleString("en-IN");
  return <main className={styles.main}>
    <Breadcrumbs items={[["Home", "/"], [title, path]]} />
    <h1>Which colleges can I get with my JEE rank?</h1>
    <p>Use your JEE Main CRL for the NIT and IIIT examples, or your JEE Advanced CRL for IITs. For each rank below we show up to three BTech options with the nearest 2026 closing ranks equal to or numerically above the example rank.</p>
    <p>All examples use OPEN, gender-neutral seats. NIT examples use Other State quota. IIT and IIIT examples use All India quota. A past cutoff cannot guarantee a 2027 seat.</p>
    <p><Link href="/#rank-predictor">Check your own rank, category and state</Link></p>
    {([["Main", 10000], ["Main", 20000], ["Main", 30000], ["Main", 50000], ["Main", 75000], ["Advanced", 5000], ["Advanced", 10000]] as const).map(([exam, rank]) => {
      const options = examples.filter(r => r.closingRank >= rank &&
        (exam === "Advanced" ? r.type === "IIT" : r.type === "NIT" || r.type === "IIIT")).slice(0, 3);
      return <section key={exam + rank}>
        <h2>JEE {exam} rank {number(rank)}</h2>
        {options.length ? <ul className={styles.grid}>{options.map(r =>
          <li key={r.href + r.collegeId}>
            <Link href={r.href}>{r.college} · {r.branch}
              <small>2026 round {r.round} · Closing rank {number(r.closingRank)}</small>
            </Link>
          </li>)}</ul> : <p>No matching example in the branches and quotas sampled. Check the complete JoSAA tables for other options.</p>}
      </section>;
    })}
    <h2>What changes if I have a category rank?</h2>
    <p>Compare a category rank with the matching category table. For example, if your CRL is 30,000 and your OBC-NCL rank is 8,000, use 30,000 for OPEN and 8,000 for OBC-NCL. Check the quota and seat pool on both results.</p>
    <p>Verify the exact programme and round in <a href="https://josaa.admissions.nic.in/applicant/seatallotmentresult/currentorcr.aspx">JoSAA’s official opening and closing ranks</a>. See <Link href="/cutoffs/2026">all 2026 branch tables</Link> and <Link href="/cutoffs/2025-vs-2026">compare 2025 with 2026</Link>.</p>
  </main>;
}
