"use client";

import Link from "next/link";
import { createContext, useContext, useId, useRef, useState } from "react";
import styles from "./CollegeSearch.module.css";

type Campus = { id: string; name: string; short: string; state: string; type: string };
const CollegeSearchIndex = createContext<Campus[]>([]);

export function CollegeSearchProvider({ campuses, children }: { campuses: Campus[]; children: React.ReactNode }) {
  return <CollegeSearchIndex.Provider value={campuses}>{children}</CollegeSearchIndex.Provider>;
}
const normalize = (value: string) => value.toLowerCase().replace(/[^a-z0-9]+/g, " ").trim();

export default function CollegeSearch({ compact = false }: { compact?: boolean }) {
  const index = useContext(CollegeSearchIndex);
  const dialog = useRef<HTMLDialogElement>(null);
  const id = useId();
  const [query, setQuery] = useState("");
  const terms = normalize(query).split(" ").filter(Boolean);
  const results = terms.length ? index.filter(campus => {
    const searchable = normalize([campus.name, campus.short, campus.state, campus.type, campus.id].join(" "));
    return terms.every(term => searchable.includes(term));
  }) : [];

  return <>
    <button type="button" className={styles.trigger} onClick={() => dialog.current?.showModal()} aria-haspopup="dialog">
      <span aria-hidden="true">⌕</span> {compact ? "Search" : "Search colleges by name or state"}
    </button>
    <dialog ref={dialog} className={styles.dialog} aria-labelledby={id}>
      <div className={styles.header}><h2 id={id}>Find a college</h2><form method="dialog"><button aria-label="Close college search">×</button></form></div>
      <input type="search" autoFocus aria-label="College name or state" placeholder="Try IIT Bombay or NIT Trichy" value={query} onChange={e => setQuery(e.target.value)} />
      <p role="status">{terms.length ? (results.length ? `${results.length} matching colleges` : "No matches. Try a shorter name or a state.") : "Search IITs, NITs, IIITs and other JoSAA institutes."}</p>
      <ul>{results.slice(0, 30).map(campus => <li key={campus.id}>
        <Link href={`/college/${campus.id}`} onClick={() => dialog.current?.close()}>
          <strong>{campus.name}</strong><small>{campus.type} · {campus.state}</small>
        </Link>
      </li>)}</ul>
      <Link href="/colleges" onClick={() => dialog.current?.close()}>Browse all colleges →</Link>
    </dialog>
  </>;
}
