"use client";

import { FaqJsonLd } from "@/components/seo/JsonLd";
import { useState } from "react";
import styles from "./FAQSection.module.css";

interface FAQItem {
  question: string;
  answer: string;
}

const FAQ_ITEMS: FAQItem[] = [
  {
    question: "Can I predict colleges with 95 or 98 percentile in JEE Main?",
    answer: "This predictor needs a rank. The same percentile can correspond to different ranks across years. Wait for your published rank or try several possible ranks as scenarios. Entering 98 in the rank box would mean rank 98.",
  },
  {
    question: "Which college can I get with a 50,000 rank in JEE Main?",
    answer: "Select JEE Main and enter 50000 if that is your CRL for OPEN seats. Choose your state and seat pool, then compare branches. If you have a separate category rank, run a second check with the matching category. Keep the two lists separate.",
  },
  {
    question: "Are these official JoSAA 2027 cutoffs?",
    answer: "No. The tool uses 2026 ranks to help you plan. A past closing rank tells you where allotment ended in that round. Seats, preferences and the applicant pool can change in 2027.",
  },
  {
    question: "Which JEE exam should I select?",
    answer: "Select JEE Advanced to check IIT options. Select JEE Main to check NIT, IIIT and other JoSAA options in the predictor.",
  },
  {
    question: "How does the JEE College Predictor estimate admission chances?",
    answer: "The predictor compares your rank with JoSAA 2026 cutoffs for a matching program and seat pool. It uses the earliest available opening rank and latest available closing rank for each match. Actual allotments depend on the current round, seat availability and candidate choices.",
  },
  {
    question: "Should I enter my category rank or CRL?",
    answer: "Enter your Common Rank List (CRL) rank for OPEN seats. Select the applicable reserved category and enter its category rank to check reserved seats.",
  },
  {
    question: "Which state should I enter for the Home State quota?",
    answer: "Use the state or union territory that applies to your JoSAA State Code of Eligibility. It is usually where you first appeared for the qualifying Class 12 exam. The state affects results for institutes with state-based quotas. Check JoSAA’s official rules for exceptions.",
  },
  {
    question: "Is the JEE College Predictor free?",
    answer: "Yes. You can use the rank-based college predictor for free.",
  },
];

export default function FAQSection() {
  const [openIndex, setOpenIndex] = useState<number | null>(null);

  const toggleFAQ = (index: number) => {
    setOpenIndex(openIndex === index ? null : index);
  };

  return (
    <section className={styles.faqSection} id="faqs">
      <FaqJsonLd items={FAQ_ITEMS} />
      <div className={styles.container}>
        <div className={styles.header}>
          <span className={styles.badge}>FAQ</span>
          <h2 className={styles.title}>How to predict colleges by JEE rank</h2>
          <p className={styles.subtitle}>
            See <a style={{textDecoration:"underline"}} href="/colleges-by-rank">college examples by rank</a> or check the <a style={{textDecoration:"underline"}} href="/cutoffs/2026">2026 JoSAA cutoff tables</a>.
          </p>
        </div>

        <div className={styles.faqList}>
          {FAQ_ITEMS.map((item, index) => {
            const isOpen = openIndex === index;
            return (
              <div
                key={index}
                className={`${styles.faqCard} ${isOpen ? styles.faqCardOpen : ""}`}
              >
                <button
                  className={styles.faqHeader}
                  onClick={() => toggleFAQ(index)}
                  aria-expanded={isOpen}
                >
                  <span className={styles.questionText}>{item.question}</span>
                  <div className={styles.iconWrapper}>
                    <svg
                      width="18"
                      height="18"
                      viewBox="0 0 24 24"
                      fill="none"
                      stroke="currentColor"
                      strokeWidth="2.5"
                      className={`${styles.icon} ${isOpen ? styles.iconRotate : ""}`}
                    >
                      <path d="M12 5v14M5 12h14" />
                    </svg>
                  </div>
                </button>
                <div
                  className={styles.faqBody}
                  style={{
                    maxHeight: isOpen ? "60rem" : "0",
                    opacity: isOpen ? "1" : "0",
                  }}
                >
                  <p className={styles.answerText}>{item.answer}</p>
                </div>
              </div>
            );
          })}
        </div>
      </div>
    </section>
  );
}
