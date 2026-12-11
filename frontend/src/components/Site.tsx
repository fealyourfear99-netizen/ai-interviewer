"use client";

import { useEffect, useState } from "react";
import { SITE, type Site as SiteData } from "@/data/site";
import { FONTS } from "@/data/fonts";
import { PendulumHero } from "@/components/PendulumHero";
import { DemoTools } from "@/components/DemoTools";

/** Main Pendulum Hero integrated above the FlexHire Live Sandbox & Studio. */
export function Site() {
  const [site, setSite] = useState<SiteData>(SITE);
  const { tagline, font, questions, answer, answerLink, colors, wipe, speed, tileScale, letters, logo, uppercase } = site;
  const hero = { questions, answer, answerLink, colors, wipe, speed, tileScale, letters, logo, uppercase };

  const c = hero.colors;
  const vars = { "--bg": c.bg, "--ink": c.ink, "--paper": c.paper, "--tile": c.tile, "--pd-font": FONTS[font].css } as React.CSSProperties;

  // Synchronize active Pendulum palette with global CSS tokens so the rest of the page blends seamlessly.
  useEffect(() => {
    if (typeof document === "undefined") return;
    const root = document.documentElement.style;
    root.setProperty("--pd-bg", c.bg);
    root.setProperty("--pd-ink", c.ink);
    root.setProperty("--pd-paper", c.paper);
    root.setProperty("--pd-tile", c.tile);
    root.setProperty("--pd-bg2", c.bg2 || c.tile);
    window.dispatchEvent(new CustomEvent("roundone:pendulum-theme", { detail: c }));
  }, [c]);

  const openTrial = () => {
    if (typeof window !== "undefined" && typeof (window as any).handleStartTrialClick === "function") {
      (window as any).handleStartTrialClick();
    }
  };

  return (
    <div className={`pendulum-page${hero.wipe ? " wipe-on" : ""}`} style={vars}>
      <PendulumHero {...hero} font={FONTS[font].css} tracking={FONTS[font].track}>
        <span className="tagline">{tagline}</span>
        <div className="pd-cta-row">
          <button type="button" className="pd-cta-primary" onClick={openTrial}>
            Claim 10 Free AI Interviews <i className="bi bi-arrow-up-right" />
          </button>
          <a
            className="pd-cta-secondary"
            href="#pricing"
            onClick={(e) => {
              e.preventDefault();
              if (typeof (window as any).switchFrontTab === "function") {
                (window as any).switchFrontTab("pricing");
              }
            }}
          >
            View Pricing <i className="bi bi-tags" />
          </a>
        </div>
      </PendulumHero>
      <DemoTools site={site} setSite={setSite} />
    </div>
  );
}
