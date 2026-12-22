import { useEffect, useId, useRef, useState, type ReactNode } from "react";
import {
  CLS_GOOD,
  CLS_POOR,
  INP_GOOD_MS,
  INP_POOR_MS,
  LAB_SCORE_GOOD,
  LAB_SCORE_NI,
  LCP_GOOD_MS,
  LCP_POOR_MS,
} from "../thresholds.js";
import type { Metric } from "../types.js";

export type IndicatorId = "score" | Metric["id"];

type Copy = { title: string; meaning: string; bands: string | null };

function amount(value: number): string {
  return value.toLocaleString("en-US");
}

export function indicatorCopy(id: IndicatorId): Copy {
  switch (id) {
    case "score":
      return {
        title: "Lab score",
        meaning: "A 0 to 100 score that Lighthouse calculates on a simulated mobile load. It summarizes other measures from that load. It does not come from real users and does not include INP.",
        bands: `Good from ${amount(LAB_SCORE_GOOD)}. Needs improvement from ${amount(LAB_SCORE_NI)}.`,
      };
    case "lcp":
      return {
        title: "LCP",
        meaning: "Largest Contentful Paint. Time until the largest text or image block in the visible area is painted.",
        bands: `Good up to ${amount(LCP_GOOD_MS)} ms. Poor from ${amount(LCP_POOR_MS)} ms.`,
      };
    case "inp":
      return {
        title: "INP",
        meaning: "Interaction to Next Paint. Time until the page responds to a click, tap, or key press. A single load does not measure it. It comes from CrUX when a key is present.",
        bands: `Good up to ${amount(INP_GOOD_MS)} ms. Poor from ${amount(INP_POOR_MS)} ms.`,
      };
    case "cls":
      return {
        title: "CLS",
        meaning: "Cumulative Layout Shift. Sum of unexpected content shifts. It is not a time.",
        bands: `Good up to ${amount(CLS_GOOD)}. Poor from ${amount(CLS_POOR)}.`,
      };
    case "ttfb":
      return {
        title: "TTFB",
        meaning: "Time to First Byte. Time until the first byte. Good in the lab up to 800 ms. It is not a Core Web Vital.",
        bands: "Good up to 800 ms. Poor from 1800 ms.",
      };
    case "fcp":
      return {
        title: "FCP",
        meaning: "First Contentful Paint. First text or image painted. It comes before LCP.",
        bands: "Good up to 1800 ms. Poor from 3000 ms.",
      };
    case "tbt":
      return {
        title: "TBT",
        meaning: "Total Blocking Time. Sum of main-thread blocks in the lab. It is an INP proxy, not field INP.",
        bands: "Good up to 200 ms. Poor from 600 ms.",
      };
    case "si":
      return {
        title: "Speed Index",
        meaning: "How quickly content becomes visible during the lab load.",
        bands: "Good up to 3400 ms. Poor from 5800 ms.",
      };
  }
}

function IndicatorIcon({ id }: { id: IndicatorId }) {
  const common = {
    viewBox: "0 0 24 24",
    fill: "none",
    stroke: "currentColor",
    strokeWidth: 1.5,
    "aria-hidden": true as const,
  };
  const paths: Record<IndicatorId, ReactNode> = {
    score: <path d="M5 16a7 7 0 0 1 14 0M12 16l4-5" />,
    lcp: (
      <>
        <rect x="4" y="5" width="16" height="14" rx="1" />
        <rect x="7" y="8" width="7" height="5" />
      </>
    ),
    cls: (
      <>
        <rect x="5" y="4" width="10" height="7" />
        <rect x="9" y="13" width="10" height="7" />
      </>
    ),
    ttfb: <path d="M4 12h9M11 8l4 4-4 4M18 12h2" />,
    inp: <path d="M8 3v9l-2 2M8 12l3 7 2-1 2 4 2-1-2-4 3-1z" />,
    fcp: <path d="M5 6h14M5 12h9M5 18h6" />,
    tbt: <path d="M8 4v16M16 8v8M4 12h16" />,
    si: <path d="M4 16l4-5 4 3 8-8" />,
  };
  return <svg {...common}>{paths[id]}</svg>;
}

export function ExplainButton({ id }: { id: IndicatorId }) {
  const copy = indicatorCopy(id);
  const dialogRef = useRef<HTMLDialogElement>(null);
  const titleId = useId();
  const [open, setOpen] = useState(false);

  useEffect(() => {
    const dialog = dialogRef.current;
    if (dialog === null) return;
    if (open && !dialog.open) dialog.showModal();
    if (!open && dialog.open) dialog.close();
  }, [open]);

  return (
    <>
      <button
        className="explain__open"
        type="button"
        aria-haspopup="dialog"
        aria-expanded={open}
        aria-label={`What ${copy.title} means`}
        onClick={() => setOpen(true)}
      >
        <IndicatorIcon id={id} />
      </button>
      <dialog
        ref={dialogRef}
        className="explain"
        aria-labelledby={titleId}
        onClose={() => setOpen(false)}
        onClick={(event) => {
          if (event.target === event.currentTarget) setOpen(false);
        }}
      >
        <div className="explain__body">
          <h2 id={titleId} className="explain__title">{copy.title}</h2>
          <p>{copy.meaning}</p>
          {copy.bands === null ? null : <p>{copy.bands}</p>}
          <button className="bench__ghost" type="button" onClick={() => setOpen(false)}>
            Close
          </button>
        </div>
      </dialog>
    </>
  );
}
