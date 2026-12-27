"use client";

import Link from "next/link";
import CollegeSearch from "@/components/layout/CollegeSearch";
import styles from "./CampusLanding.module.css";

export default function CampusLanding() {
  return <>
    <section className={styles.hero} aria-labelledby="landing-heading" onPointerMove={event => {
      if (event.pointerType !== "mouse") return;
      const bounds = event.currentTarget.getBoundingClientRect();
      event.currentTarget.style.setProperty("--spot-x", `${event.clientX - bounds.left}px`);
      event.currentTarget.style.setProperty("--spot-y", `${event.clientY - bounds.top}px`);
    }}>
      <div className={styles.light} aria-hidden="true" />
      <div className={styles.copy}>
        <p className={styles.eyebrow}>Free tool for JEE Main &amp; Advanced</p>
        <h1 id="landing-heading">JEE College<br /><em>Predictor 2027</em></h1>
        <p>Enter your JEE Main rank for NITs, IIITs and GFTIs or your JEE Advanced rank for IITs. Compare your category, seat pool and state with JoSAA 2026 cutoffs to shortlist colleges for 2027.</p>
        <div className={styles.actions}>
          <a href="#rank-predictor">Predict my colleges ↓</a>
          <CollegeSearch />
        </div>
      </div>

    </section>
    <section className={styles.rail} aria-label="Explore admissions">
      <Link href="/colleges"><strong>Explore campuses ↗</strong><span>Find institute profiles, fees and placements</span></Link>
      <Link href="/cutoffs"><strong>Check JoSAA cutoffs ↗</strong><span>Look up opening and closing ranks</span></Link>
      <Link href="/compare"><strong>Compare colleges ↗</strong><span>Put your options side by side</span></Link>
    </section>
  </>;
}
