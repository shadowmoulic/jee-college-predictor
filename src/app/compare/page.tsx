import { getComparisonSlug, getCurrentComparisonColleges } from "@/lib/college-comparisons";
import { Metadata } from "next";
import Link from "next/link";
import { Breadcrumbs, JsonLd } from "@/components/seo/JsonLd";
import { siteUrl } from "@/lib/site";
import CompareSelector from "@/components/compare/CompareSelector";
import { getInstituteId, TOP_10_IITS } from "@/app/data";
import BookCallButton from "@/components/layout/BookCallButton";

export const metadata: Metadata = {
  title: "Compare JoSAA Colleges by Cutoffs, Fees & Placements",
  description: "Compare historical JoSAA cutoff ranks and available placement and fee figures for two engineering colleges.",
  openGraph: {
    url: siteUrl("/compare"),
    title: "Compare JoSAA Colleges by Cutoffs, Fees & Placements",
    description: "Side-by-side comparisons of IITs, NITs, IIITs, and GFTIs.",
  },
  alternates: {
    canonical: siteUrl("/compare"),
  },
};

export default function ComparePage() {
  const colleges = getCurrentComparisonColleges().sort((a, b) => a.name.localeCompare(b.name));

  const topIitNames = Array.from(TOP_10_IITS).slice(0, 5); // Top 5 IITs
  const topIits = topIitNames.map(name => ({ id: getInstituteId(name), name }));
  
  const popularComparisons = [];
  for (let i = 0; i < topIits.length; i++) {
    for (let j = i + 1; j < topIits.length; j++) {
      popularComparisons.push({
        c1: topIits[i],
        c2: topIits[j],
        slug: getComparisonSlug(topIits[i].id, topIits[j].id)
      });
    }
  }

  return (
    <div style={{ minHeight: "100vh", background: "var(--surface-2)" }}>
      <Breadcrumbs items={[["Home", "/"], ["All Comparisons", "/compare"]]} />
      <JsonLd data={{
        "@type": "CollectionPage",
        url: siteUrl("/compare"),
        name: "Compare JoSAA Colleges",
      }} />
      <style>{`
        .compare-card-hover:hover {
          transform: translateY(-3px) !important;
          box-shadow: var(--shadow-md) !important;
        }
      `}</style>
      
      <div style={{
        background: "linear-gradient(135deg, #104332 0%, #176044 50%, #1a7350 100%)",
        padding: "clamp(3rem, 6vw, 5rem) clamp(1rem, 5vw, 2.5rem)",
        color: "#fff",
        textAlign: "center",
      }}>
        <h1 style={{ fontSize: "clamp(2rem, 5vw, 3.5rem)", fontWeight: 800, margin: "0 0 1rem", lineHeight: 1.2 }}>
          Compare JoSAA Colleges
        </h1>
        <p style={{ color: "rgba(255,255,255,0.8)", fontSize: "1.1rem", maxWidth: "600px", margin: "0 auto 0" }}>
          Choose any two of the {colleges.length} institutes in our 2026 JoSAA data. Compare branch cutoffs, fees, and available placement figures.
        </p>
      </div>

      <main style={{ maxWidth: 1200, margin: "-3rem auto 5rem", padding: "0 1.5rem", position: "relative", zIndex: 10 }}>
        <CompareSelector colleges={colleges} />

        <div style={{ marginTop: "4rem" }}>
          <h2 style={{ fontSize: "1.5rem", fontWeight: 800, marginBottom: "1.5rem", color: "var(--text)", textAlign: "center" }}>
            Popular Comparisons
          </h2>
          <div style={{
            display: "grid",
            gridTemplateColumns: "repeat(auto-fill, minmax(320px, 1fr))",
            gap: "1rem",
          }}>
            {popularComparisons.map(comp => (
              <Link 
                key={comp.slug} 
                href={`/compare/${comp.slug}`}
                className="compare-card-hover"
                style={{
                  background: "#fff",
                  border: "1px solid var(--border)",
                  borderRadius: "12px",
                  padding: "1.25rem",
                  textDecoration: "none",
                  color: "inherit",
                  display: "flex",
                  alignItems: "center",
                  justifyContent: "space-between",
                  boxShadow: "var(--shadow-sm)",
                  transition: "transform 0.2s, box-shadow 0.2s"
                }}
              >
                <div style={{ flex: 1, fontWeight: 700, fontSize: "0.9rem", color: "var(--brand)", textAlign: "right" }}>
                  {comp.c1.name.replace("Indian Institute of Technology", "IIT")}
                </div>
                <div style={{ padding: "0 1rem", fontSize: "0.8rem", fontWeight: 800, color: "var(--text-muted)" }}>VS</div>
                <div style={{ flex: 1, fontWeight: 700, fontSize: "0.9rem", color: "var(--text)", textAlign: "left" }}>
                  {comp.c2.name.replace("Indian Institute of Technology", "IIT")}
                </div>
              </Link>
            ))}
          </div>
        </div>
        <section style={{ marginTop: "3rem" }}>
          <h2>Build your JoSAA choice list with Sayak</h2>
          <p>Bring your rank, seat category, and preferred branches for personalized one-on-one counselling.</p>
          <BookCallButton inline label="Book a one-on-one call with Sayak" />
        </section>
        <p style={{ marginTop: "2rem" }}><Link href="/predictor-comparisons">Compare JEE predictor tools, including Shiksha and Careers360</Link></p>
      </main>
    </div>
  );
}
