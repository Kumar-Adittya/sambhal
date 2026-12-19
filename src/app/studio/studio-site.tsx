"use client";

import { useEffect, useRef } from "react";
import { openDemoRequest } from "@/components/marketing/demo-request";
import { Emblem, EmblemSymbol } from "./emblem";

const M = "/studio";
const FRAMES = 121;
const frameSrc = (i: number) => `${M}/seq/f${String(i + 1).padStart(3, "0")}.jpg`;

/**
 * "Book a call" links keep href="#call" so they still scroll to the CTA
 * without JavaScript; with it, they open the shared Book a demo form.
 */
function BookLink({ placement, className, children }: { placement: string; className?: string; children: React.ReactNode }) {
  return (
    <a
      href="#call"
      className={className}
      aria-haspopup="dialog"
      onClick={(e) => {
        e.preventDefault();
        openDemoRequest(`studio-${placement}`);
      }}
    >
      {children}
    </a>
  );
}

const PLANS = [
  {
    id: "broker-presence",
    who: "For brokers and channel partners",
    tag: null,
    name: "Broker Presence",
    what: "Brand refresh, listing templates, 4 reels a month, WhatsApp catalogue, CRM setup.",
    price: "₹1.5L",
    note: "setup, then ₹40,000 a month",
  },
  {
    id: "signature-launch-kit",
    who: "For builders launching a ₹50 Cr+ project",
    tag: "Most builders start here",
    name: "Signature Launch Kit",
    what: "3D tower model, 6 exterior and 8 interior CGIs, a 60 to 90 second film, microsite, 20 ad creatives, Meta lead ads into Sambhaal with WhatsApp follow-up.",
    price: "₹5L",
    note: "one time",
  },
  {
    id: "sell-through-retainer",
    who: "For builders with unsold inventory",
    tag: null,
    name: "Sell-Through Retainer",
    what: "Fresh content monthly, Meta ads managed, leads called and qualified, a monthly report on visits and bookings.",
    price: "₹75,000",
    note: "a month, plus ad spend",
  },
];

const FILMS = [
  ["marble", "Material and detail film"],
  ["living", "Interior walkthrough"],
  ["bedroom", "Golden hour lifestyle"],
  ["dining", "Amenity and dining"],
  ["arch", "Aerial architecture"],
] as const;

const TICKER = Array.from({ length: 4 }).flatMap(() => ["Seen", "Wanted", "Sold"]);

export function StudioSite() {
  const navRef = useRef<HTMLElement>(null);
  const reelRef = useRef<HTMLDivElement>(null);
  const zoomRef = useRef<HTMLImageElement>(null);
  const storyRef = useRef<HTMLElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const realRef = useRef<HTMLDivElement>(null);
  const realImgRef = useRef<HTMLImageElement>(null);
  const fcardRef = useRef<HTMLDivElement>(null);
  const progRef = useRef<HTMLElement>(null);
  const loadRef = useRef<HTMLDivElement>(null);

  // Solid nav after the hero, slow zoom on the kitchen render, reduced motion.
  useEffect(() => {
    const nav = navRef.current;
    const zImg = zoomRef.current;
    const onScroll = () => {
      nav?.classList.toggle("solid", window.scrollY > window.innerHeight * 0.6);
      if (zImg?.parentElement) {
        const r = zImg.parentElement.getBoundingClientRect();
        const k = Math.min(1, Math.max(0, 1 - (r.top + r.height / 2) / window.innerHeight));
        zImg.style.transform = `scale(${(1.18 - 0.18 * k).toFixed(4)})`;
      }
    };
    window.addEventListener("scroll", onScroll, { passive: true });
    onScroll();
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
      document.querySelectorAll<HTMLVideoElement>(".st video").forEach((v) => {
        v.removeAttribute("autoplay");
        v.pause();
      });
    }
    return () => window.removeEventListener("scroll", onScroll);
  }, []);

  // Scroll film: 121 frames drawn to a canvas as the tower section scrolls.
  useEffect(() => {
    const cv = canvasRef.current;
    const story = storyRef.current;
    const cx = cv?.getContext("2d");
    if (!cv || !story || !cx) return;
    const steps = Array.from(story.querySelectorAll<HTMLElement>(".step"));
    const frames: HTMLImageElement[] = new Array(FRAMES);
    const timers: number[] = [];
    let shown = -1;
    let target = 0;
    let cur = 0;
    let raf = 0;
    let alive = true;

    const load = (i: number) => {
      if (frames[i]) return;
      const im = new Image();
      im.decoding = "async";
      im.src = frameSrc(i);
      im.onload = () => {
        if (i === 0 && alive) {
          loadRef.current?.remove();
          shown = -1;
        }
      };
      frames[i] = im;
    };
    load(0);
    for (let i = 1; i < FRAMES; i++) timers.push(window.setTimeout(() => load(i), i * 12));

    const size = () => {
      const r = cv.getBoundingClientRect();
      const d = Math.min(window.devicePixelRatio, 2);
      cv.width = r.width * d;
      cv.height = r.height * d;
      shown = -1;
    };
    window.addEventListener("resize", size);
    size();

    const clamp = (v: number, a = 0, b = 1) => Math.min(b, Math.max(a, v));
    const ss = (a: number, b: number, v: number) => {
      const t = clamp((v - a) / (b - a));
      return t * t * (3 - 2 * t);
    };
    const ok = (im?: HTMLImageElement) => Boolean(im?.complete && im.naturalWidth);
    const nearest = (i: number) => {
      for (let d = 0; d < FRAMES; d++) {
        if (ok(frames[i - d])) return frames[i - d];
        if (ok(frames[i + d])) return frames[i + d];
      }
      return null;
    };
    const draw = (i: number) => {
      const im = nearest(i);
      if (!im) return false;
      const W = cv.width;
      const H = cv.height;
      const off = window.innerWidth > 820 ? W * 0.08 : 0;
      const s = Math.max((W + 2 * off) / im.naturalWidth, H / im.naturalHeight);
      const w = im.naturalWidth * s;
      const h = im.naturalHeight * s;
      cx.drawImage(im, (W - w) / 2 + off, (H - h) / 2, w, h);
      return true;
    };
    const onScroll = () => {
      const r = story.getBoundingClientRect();
      target = clamp(-r.top / (r.height - window.innerHeight));
    };
    window.addEventListener("scroll", onScroll, { passive: true });
    onScroll();

    let last = performance.now();
    const tick = (now: number) => {
      raf = requestAnimationFrame(tick);
      const dt = Math.min((now - last) / 1000, 0.05);
      last = now;
      cur += (target - cur) * (1 - Math.exp(-dt * 8));
      const p = cur;
      const fi = Math.round(clamp(p / 0.72) * (FRAMES - 1));
      if (fi !== shown && draw(fi)) shown = fi;
      const rv = ss(0.74, 0.84, p);
      if (realRef.current) realRef.current.style.opacity = String(rv);
      if (realImgRef.current) realImgRef.current.style.transform = `scale(${(1.25 - 0.25 * ss(0.74, 1, p)).toFixed(4)})`;
      const si = p < 0.18 ? 0 : p < 0.42 ? 1 : p < 0.74 ? 2 : 3;
      steps.forEach((s, i) => s.classList.toggle("on", i === si));
      fcardRef.current?.classList.toggle("on", p > 0.5 && p < 0.76);
      if (progRef.current) progRef.current.style.width = `${(p * 100).toFixed(1)}%`;
    };
    raf = requestAnimationFrame(tick);

    return () => {
      alive = false;
      cancelAnimationFrame(raf);
      timers.forEach(clearTimeout);
      window.removeEventListener("resize", size);
      window.removeEventListener("scroll", onScroll);
    };
  }, []);

  const stepReel = (d: number) => {
    const reel = reelRef.current;
    const clip = reel?.querySelector<HTMLElement>(".clip");
    if (reel && clip) reel.scrollBy({ left: d * (clip.offsetWidth + 20), behavior: "smooth" });
  };

  return (
    <>
      <EmblemSymbol />
      <nav className="top" id="nav" ref={navRef} aria-label="Main">
        <div className="bar">
          <div className="links">
            <a href="#tower">3D</a>
            <a href="#films">Films</a>
            <a href="#pricing">Pricing</a>
          </div>
          <a className="logo" href="#top" aria-label="Sambhaal Studio, top of page">
            <Emblem className="lm" />
            <span className="lw">
              <small>Sambhaal</small>
              <b>Studio</b>
            </span>
          </a>
          <div className="right">
            <BookLink placement="nav" className="btn light">
              Book a call
            </BookLink>
            <a className="burger" href="#footer" aria-label="Menu">
              <i />
            </a>
          </div>
        </div>
      </nav>

      <header className="hero" id="top">
        <video src={`${M}/media/hero.mp4`} autoPlay muted loop playsInline preload="auto" aria-hidden="true" />
        <div className="shade" />
        <div className="wrap in">
          <Emblem className="mark rise" />
          <span className="kick rise">Sambhaal Studio</span>
          <h1 className="rise">Seen. Wanted. Sold.</h1>
          <p className="rise d2">
            We present your project. Sambhaal sells it. 3D towers, films and ad campaigns for luxury homes in India and Dubai.
          </p>
          <div className="row rise d3">
            <BookLink placement="hero" className="btn light">
              Book a Studio call
            </BookLink>
            <a className="btn dark" href="#tower">
              Scroll the tower
            </a>
          </div>
        </div>
      </header>

      <section className="story" id="tower" ref={storyRef} aria-label="Scroll film: the tower, the penthouse and the kitchen">
        <div className="stick">
          <canvas
            ref={canvasRef}
            role="img"
            aria-label="Film of a waterfront tower at blue hour. The top floor lifts away and opens into a furnished penthouse, then the view moves into its kitchen."
          />
          <div className="real" ref={realRef} aria-hidden="true">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={`${M}/img/kitchen169.jpg`} alt="" ref={realImgRef} />
          </div>
          <div className="load" ref={loadRef}>
            Loading film…
          </div>
          <div className="copy">
            <div className="step on">
              <small>The building</small>
              <h2>Sixteen floors on the water.</h2>
              <p>Your tower at blue hour, the way buyers will first see it in ads, on the site and in the sales lounge.</p>
              <dl className="stats">
                <div>
                  <dt>16</dt>
                  <dd>Floors</dd>
                </div>
                <div>
                  <dt>14</dt>
                  <dd>Residences</dd>
                </div>
                <div>
                  <dt>1</dt>
                  <dd>Per floor</dd>
                </div>
                <div>
                  <dt>2028</dt>
                  <dd>Ready</dd>
                </div>
              </dl>
            </div>
            <div className="step">
              <small>Pick a home</small>
              <h2>The penthouse lifts out.</h2>
              <p>The floor a buyer asks about comes forward on its own.</p>
            </div>
            <div className="step">
              <small>Sky Penthouse</small>
              <h2>Every room, opened up.</h2>
              <p>The roof comes off and the whole home is laid out, lit and furnished.</p>
            </div>
            <div className="step">
              <small>Step inside</small>
              <h2>Then they walk in.</h2>
              <p>From the floor plan straight into the kitchen, with the harbour behind it.</p>
            </div>
          </div>
          <div className="fcard" ref={fcardRef} aria-hidden="true">
            <small>Floor 16</small>
            <h3>Sky Penthouse</h3>
            <dl>
              <div>
                <dt>Beds</dt>
                <dd>4</dd>
              </div>
              <div>
                <dt>Baths</dt>
                <dd>4.5</dd>
              </div>
              <div>
                <dt>Sq ft</dt>
                <dd>5,400</dd>
              </div>
            </dl>
            <p>Ready 2028</p>
          </div>
          <div className="bar">
            <i ref={progRef} />
          </div>
        </div>
      </section>

      <section className="inside" id="inside">
        <div className="wrap head">
          <h2>Rooms buyers can picture themselves in</h2>
          <p>Photoreal renders from your approved plans: the hero kitchen, the amenities and the tower at blue hour.</p>
        </div>
        <figure className="zoom">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img ref={zoomRef} src={`${M}/img/kitchen.jpg`} alt="Render of a penthouse kitchen with a black marble island and a city view at dusk" loading="lazy" />
          <figcaption>
            <small>Residence</small>The chef&apos;s kitchen
          </figcaption>
        </figure>
        <div className="amen">
          <figure className="am">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={`${M}/img/pool.jpg`} alt="Render of a rooftop infinity pool facing the harbour at dusk" loading="lazy" />
            <figcaption>
              <small>Amenity</small>Infinity pool deck
            </figcaption>
          </figure>
          <figure className="am">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={`${M}/img/tower.jpg`} alt="Render of a white-banded residential tower on the waterfront at blue hour" loading="lazy" />
            <figcaption>
              <small>The building</small>Sixteen floors on the water
            </figcaption>
          </figure>
        </div>
      </section>

      <section className="blk" id="films">
        <div className="wrap head">
          <h2>Films that make people book a visit</h2>
          <p>Walkthroughs, lifestyle and aerial films cut for Instagram, WhatsApp and the sales lounge.</p>
        </div>
        <div
          className="reel"
          ref={reelRef}
          tabIndex={0}
          aria-label="Films"
          onKeyDown={(e) => {
            if (e.key === "ArrowRight") stepReel(1);
            if (e.key === "ArrowLeft") stepReel(-1);
          }}
        >
          {FILMS.map(([file, cap]) => (
            <figure className="clip" style={{ margin: 0 }} key={file}>
              <div className="v">
                <video src={`${M}/media/${file}.mp4`} autoPlay muted loop playsInline preload="metadata" aria-hidden="true" />
              </div>
              <figcaption className="cap">{cap}</figcaption>
            </figure>
          ))}
        </div>
        <div className="wrap reelnav">
          <button type="button" aria-label="Previous film" onClick={() => stepReel(-1)}>
            ←
          </button>
          <button type="button" aria-label="Next film" onClick={() => stepReel(1)}>
            →
          </button>
        </div>
      </section>

      <section className="blk" id="services">
        <div className="wrap">
          <div className="head">
            <h2>One team for how it looks and how it sells</h2>
            <p>Design studios stop at pictures. Ad agencies stop at leads. We do both, and every lead is followed up inside your CRM.</p>
          </div>
          <div className="bento">
            <div className="card">
              <div className="big">3D</div>
              <h3>Towers, units and plans</h3>
              <p>Interactive building models, CGI renders and floor plans that turn into furnished 3D homes.</p>
            </div>
            <div className="card">
              <div className="big">Film</div>
              <h3>Launch and walkthrough films</h3>
              <p>60 to 90 second films and reels from your approved plans.</p>
            </div>
            <div className="card">
              <div className="big">Ads</div>
              <h3>Buyers, not just leads</h3>
              <p>Meta lead ads for HNI and NRI buyers, RERA number on every one.</p>
            </div>
            <div className="card">
              <div className="big">CRM</div>
              <h3>Follow-up in seconds</h3>
              <p>WhatsApp sends the brochure on its own. Our callers book the site visit in Sambhaal.</p>
            </div>
          </div>
        </div>
      </section>

      <section className="pricing" id="pricing">
        <div className="wrap">
          <div className="head">
            <h2>Fixed scope. Prices in the open.</h2>
            <p>Every package includes the Sambhaal CRM for your sales team, set up by us.</p>
          </div>
          <div className="plans">
            {PLANS.map((p) => (
              <BookLink key={p.id} placement={`plan-${p.id}`} className="plan">
                <span className="who">
                  {p.who}
                  {p.tag && <b>{p.tag}</b>}
                </span>
                <span>
                  <h3>{p.name}</h3>
                  <span className="what">{p.what}</span>
                </span>
                <span className="price">
                  {p.price}
                  <small>{p.note}</small>
                </span>
              </BookLink>
            ))}
          </div>
          <p className="fine">
            Prices before GST. 50% to begin. Dubai pricing on request. Founding offer: 40% off for the first three builders who let us publish their results.
          </p>
        </div>
      </section>

      <section className="cta" id="call">
        <video src={`${M}/media/arch.mp4`} autoPlay muted loop playsInline preload="metadata" aria-hidden="true" />
        <div className="wrap in">
          <Emblem className="mark" />
          <span className="kick">The 3D is the start</span>
          <h2>Then we fill the site visits.</h2>
          <p>Thirty minutes with our Studio lead. You leave with a plan and a price, whether or not you hire us.</p>
          <div className="row">
            <BookLink placement="cta" className="btn gold">
              Book a Studio call
            </BookLink>
            <a className="btn light" href="#pricing">
              See the packages
            </a>
          </div>
        </div>
      </section>

      <footer id="footer">
        <div className="ticker" aria-hidden="true">
          <div className="track">
            {TICKER.map((w, i) => (
              <span key={i} style={{ display: "contents" }}>
                <span>{w}</span>
                <Emblem />
              </span>
            ))}
          </div>
        </div>
        <div className="fgrid">
          <div>
            <span className="lab">Menu</span>
            <nav className="big" aria-label="Footer">
              <a href="#tower">The 3D tower</a>
              <a href="#films">Films</a>
              <a href="#services">Services</a>
              <a href="#pricing">Packages</a>
              <BookLink placement="footer">Book a call</BookLink>
            </nav>
          </div>
          <div className="two">
            <div>
              <span className="lab">Studio</span>
              <a href="#tower">3D towers</a>
              <a href="#tower">Plan to 3D</a>
              <a href="#films">Launch films</a>
              <a href="#services">CGI renders</a>
            </div>
            <div>
              <span className="lab">Growth</span>
              <a href="#services">Meta lead ads</a>
              <a href="#services">Calling team</a>
              <a href="#services">WhatsApp follow-up</a>
              <a href="#services">Sambhaal CRM</a>
            </div>
          </div>
          <div>
            <span className="lab">Contact</span>
            <address>
              Sambhaal Studio
              <br />
              <BookLink placement="footer-contact">Book a 30-minute call</BookLink>
              <br />
              <br />
              Delhi-NCR · Mumbai · Dubai
            </address>
          </div>
        </div>
        <div className="fbase">
          <div>Design, film and 3D for luxury real estate.</div>
          <div>Sambhaal Studio and Sambhaal Growth are services by Sambhaal.</div>
          <div>© 2026 Sambhaal</div>
        </div>
      </footer>
    </>
  );
}
