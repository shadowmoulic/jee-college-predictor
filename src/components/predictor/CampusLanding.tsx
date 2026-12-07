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
        <p className={styles.eyebrow}>JEE College Predictor 2027</p>
        <h1 id="landing-heading">Your rank.<br /><em>Your next campus.</em></h1>
        <p>Explore IITs, NITs, IIITs and GFTIs with historical JoSAA cutoffs. Start with your JEE Main or Advanced rank, or look up a college directly.</p>
        <div className={styles.actions}>
          <a href="#rank-predictor">Predict my colleges ↓</a>
          <CollegeSearch />
        </div>
      </div>
      <div className={styles.credit}>IIT Bombay · <a href="https://commons.wikimedia.org/wiki/File:Main_building_in_IIT_Bombay.jpg">Shishirdasika</a> · <a href="https://creativecommons.org/licenses/by-sa/4.0/">CC BY-SA 4.0</a></div>
    </section>
    <section className={styles.rail} aria-label="Explore admissions">
      <Link href="/colleges"><strong>Explore campuses ↗</strong><span>Find institute profiles, fees and placements</span></Link>
      <Link href="/cutoffs"><strong>Check JoSAA cutoffs ↗</strong><span>Look up opening and closing ranks</span></Link>
      <Link href="/compare"><strong>Compare colleges ↗</strong><span>Put your options side by side</span></Link>
    </section>
    <figure className={styles.campusFeature}>
      <figcaption>
        <strong>IIT Bombay after dark</strong>
        <small><a href="https://commons.wikimedia.org/wiki/File:Night_view_of_campus_buildings_at_IIT_Bombay.jpg">Rajan 6365</a> · <a href="https://creativecommons.org/licenses/by/4.0/">CC BY 4.0</a></small>
      </figcaption>
    </figure>
  </>;
}
