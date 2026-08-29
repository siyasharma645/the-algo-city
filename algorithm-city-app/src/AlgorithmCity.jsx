import React, { useState, useRef, useEffect, useMemo, useCallback } from "react";
import { motion, AnimatePresence } from "framer-motion";
import {
  Map as MapIcon,
  Eye,
  Radar,
  Clock,
  User,
  RotateCcw,
  Volume2,
  VolumeX,
  X,
} from "lucide-react";

/* ---------------------------------------------------------------------
   ALGORITHM CITY
   A frontend-only, session-local, learning city. Nothing here is sent
   anywhere. Every score, road and building lives in React state and
   forgets itself the moment you reset it or close the tab.
--------------------------------------------------------------------- */

const TILE_W = 74;
const TILE_H = 40;
const ORIGIN_X = 700;
const ORIGIN_Y = 430;

function project(gx, gy) {
  return {
    x: ORIGIN_X + (gx - gy) * (TILE_W / 2),
    y: ORIGIN_Y + (gx + gy) * (TILE_H / 2),
  };
}

function clamp(v, min, max) {
  return Math.min(max, Math.max(min, v));
}

function shade(hex, percent) {
  const num = parseInt(hex.slice(1), 16);
  let r = (num >> 16) + Math.round(2.55 * percent);
  let g = ((num >> 8) & 0xff) + Math.round(2.55 * percent);
  let b = (num & 0xff) + Math.round(2.55 * percent);
  r = clamp(r, 0, 255);
  g = clamp(g, 0, 255);
  b = clamp(b, 0, 255);
  return `rgb(${r},${g},${b})`;
}

function boxFaces(gx, gy, w, d, h) {
  const A = project(gx, gy);
  const B = project(gx + w, gy);
  const C = project(gx + w, gy + d);
  const D = project(gx, gy + d);
  const top = (p) => ({ x: p.x, y: p.y - h });
  const At = top(A),
    Bt = top(B),
    Ct = top(C),
    Dt = top(D);
  const pts = (arr) => arr.map((p) => `${p.x.toFixed(1)},${p.y.toFixed(1)}`).join(" ");
  return {
    top: pts([At, Bt, Ct, Dt]),
    right: pts([C, B, Bt, Ct]),
    left: pts([C, D, Dt, Ct]),
    center: { x: (At.x + Ct.x) / 2, y: (At.y + Ct.y) / 2 },
  };
}

const DISTRICTS = [
  {
    id: "knowledge",
    name: "KNOWLEDGE",
    sub: "Education, science, research",
    gx: -3.6,
    gy: -3.6,
    color: "#5B8DEF",
    buildings: [
      { id: "cs", name: "Computer Science", base: 44 },
      { id: "lab", name: "Research Lab", base: 37 },
      { id: "math", name: "Mathematics", base: 33 },
    ],
    signature: { id: "signature", name: "Deep Study Archive" },
  },
  {
    id: "media",
    name: "MEDIA",
    sub: "News, articles, trends",
    gx: 0,
    gy: -4.6,
    color: "#E0665C",
    buildings: [
      { id: "news", name: "Breaking Desk", base: 40 },
      { id: "long", name: "Long-form Wing", base: 34 },
      { id: "trend", name: "Trend Watch", base: 38 },
    ],
    signature: { id: "signature", name: "Global Wire Room" },
  },
  {
    id: "entertainment",
    name: "ENTERTAINMENT",
    sub: "Movies, music, games",
    gx: 3.6,
    gy: -3.6,
    color: "#C9679A",
    buildings: [
      { id: "cinema", name: "Cinema", base: 41 },
      { id: "venue", name: "Music Venue", base: 36 },
      { id: "arcade", name: "Arcade", base: 39 },
    ],
    signature: { id: "signature", name: "Nightlife Tower" },
  },
  {
    id: "shopping",
    name: "SHOPPING",
    sub: "Products, brands, commerce",
    gx: 4.8,
    gy: 0,
    color: "#E0A93E",
    buildings: [
      { id: "market", name: "Marketplace", base: 42 },
      { id: "flagship", name: "Flagship Store", base: 35 },
      { id: "warehouse", name: "Warehouse", base: 31 },
    ],
    signature: { id: "signature", name: "Commerce Exchange" },
  },
  {
    id: "work",
    name: "WORK",
    sub: "Career, productivity, tech",
    gx: 3.6,
    gy: 3.6,
    color: "#4FBFA8",
    buildings: [
      { id: "startup", name: "Startup Hub", base: 39 },
      { id: "career", name: "Career Office", base: 33 },
      { id: "techlab", name: "Tech Labs", base: 40 },
    ],
    signature: { id: "signature", name: "Technology Hub" },
  },
  {
    id: "social",
    name: "SOCIAL",
    sub: "People, communities, talk",
    gx: 0,
    gy: 4.8,
    color: "#E08F5C",
    buildings: [
      { id: "cafe", name: "Plaza Cafe", base: 37 },
      { id: "hall", name: "Community Hall", base: 34 },
      { id: "forum", name: "Forums", base: 38 },
    ],
    signature: { id: "signature", name: "Nightlife District" },
  },
  {
    id: "travel",
    name: "TRAVEL",
    sub: "Places, maps, experiences",
    gx: -3.6,
    gy: 3.6,
    color: "#6FBF6F",
    buildings: [
      { id: "terminal", name: "Terminal", base: 32 },
      { id: "transit", name: "Transit Hub", base: 36 },
      { id: "guide", name: "Guidebook House", base: 30 },
    ],
    signature: { id: "signature", name: "World News Center" },
  },
  {
    id: "creativity",
    name: "CREATIVITY",
    sub: "Design, art, photography",
    gx: -4.8,
    gy: 0,
    color: "#9B7FE0",
    buildings: [
      { id: "studio", name: "Design Studio", base: 38 },
      { id: "gallery", name: "Gallery", base: 35 },
      { id: "loft", name: "Writers' Loft", base: 33 },
    ],
    signature: { id: "signature", name: "Research Lab Annex" },
  },
];

const ACCENT = "#F2D48B";
const REVEAL_STEPS = [
  { big: "THIS CITY DIDN'T EXIST BEFORE YOU." },
  { small: "Every building you expanded\u2026" },
  { small: "Every road you strengthened\u2026" },
  { small: "Every district you ignored\u2026" },
  { small: "became a signal." },
  { big: "YOU BUILT THIS." },
  { small: "This is what a recommendation algorithm does." },
];

function initScores() {
  const o = {};
  DISTRICTS.forEach((d) => (o[d.id] = 50));
  return o;
}
function initVisits() {
  const o = {};
  DISTRICTS.forEach((d) => (o[d.id] = 0));
  return o;
}
function initBuildingScores() {
  const o = {};
  DISTRICTS.forEach((d) => {
    o[d.id] = {};
    d.buildings.forEach((b) => (o[d.id][b.id] = b.base));
  });
  return o;
}
function initUnlocked() {
  const o = {};
  DISTRICTS.forEach((d) => (o[d.id] = false));
  return o;
}

export default function AlgorithmCity() {
  const [phase, setPhase] = useState("landing"); // landing | descending | city
  const [mode, setMode] = useState("normal"); // normal | attention | algorithm
  const [reducedMotion] = useState(
    () =>
      typeof window !== "undefined" &&
      window.matchMedia &&
      window.matchMedia("(prefers-reduced-motion: reduce)").matches
  );

  // view
  const [viewScale, setViewScale] = useState(1);
  const [viewX, setViewX] = useState(0);
  const [viewY, setViewY] = useState(0);
  const dragRef = useRef({ dragging: false, sx: 0, sy: 0, ox: 0, oy: 0 });

  // model
  const [scores, setScores] = useState(initScores);
  const [visits, setVisits] = useState(initVisits);
  const [buildingScores, setBuildingScores] = useState(initBuildingScores);
  const [unlocked, setUnlocked] = useState(initUnlocked);
  const [connections, setConnections] = useState({});
  const [currentId, setCurrentId] = useState(null);
  const [history, setHistory] = useState([]);
  const [totalInteractions, setTotalInteractions] = useState(0);

  // ui
  const [hoveredId, setHoveredId] = useState(null);
  const [selectedId, setSelectedId] = useState(null);
  const [selectedBuildingId, setSelectedBuildingId] = useState(null);
  const [buildingTimer, setBuildingTimer] = useState(0);
  const [toast, setToast] = useState(null);
  const [constructing, setConstructing] = useState(null);
  const [timelineOpen, setTimelineOpen] = useState(false);
  const [viewingIndex, setViewingIndex] = useState(null);
  const [profileOpen, setProfileOpen] = useState(false);
  const [revealOpen, setRevealOpen] = useState(false);
  const [revealShown, setRevealShown] = useState(false);
  const [revealStep, setRevealStep] = useState(0);
  const [resetting, setResetting] = useState(false);
  const [soundOn, setSoundOn] = useState(false);
  const audioRef = useRef({ ctx: null, gain: null, osc: null });

  const displayScores = viewingIndex !== null && history[viewingIndex] ? history[viewingIndex].scores : scores;

  /* ---------------- audio ---------------- */
  const toggleSound = useCallback(() => {
    if (!soundOn) {
      try {
        const Ctx = window.AudioContext || window.webkitAudioContext;
        const ctx = new Ctx();
        const gain = ctx.createGain();
        gain.gain.value = 0.0001;
        const osc = ctx.createOscillator();
        osc.type = "sine";
        osc.frequency.value = 52;
        osc.connect(gain);
        gain.connect(ctx.destination);
        osc.start();
        gain.gain.linearRampToValueAtTime(0.03, ctx.currentTime + 1.4);
        audioRef.current = { ctx, gain, osc };
        setSoundOn(true);
      } catch (e) {
        /* audio unavailable, ignore */
      }
    } else {
      const { ctx, gain, osc } = audioRef.current;
      try {
        gain.gain.linearRampToValueAtTime(0.0001, ctx.currentTime + 0.5);
        setTimeout(() => {
          try {
            osc.stop();
            ctx.close();
          } catch (e) {}
        }, 550);
      } catch (e) {}
      setSoundOn(false);
    }
  }, [soundOn]);

  const blip = useCallback(
    (freq = 420) => {
      if (!soundOn) return;
      try {
        const { ctx } = audioRef.current;
        if (!ctx) return;
        const g = ctx.createGain();
        g.gain.value = 0.0001;
        const o = ctx.createOscillator();
        o.type = "triangle";
        o.frequency.value = freq;
        o.connect(g);
        g.connect(ctx.destination);
        o.start();
        g.gain.linearRampToValueAtTime(0.045, ctx.currentTime + 0.02);
        g.gain.linearRampToValueAtTime(0.0001, ctx.currentTime + 0.3);
        o.stop(ctx.currentTime + 0.32);
      } catch (e) {}
    },
    [soundOn]
  );

  /* ---------------- derived ---------------- */
  const getPrediction = useCallback(
    (id) => {
      if (!id) return null;
      const conn = connections[id];
      if (conn && Object.keys(conn).length) {
        let best = null;
        let bestW = -1;
        Object.entries(conn).forEach(([k, w]) => {
          if (w > bestW) {
            bestW = w;
            best = k;
          }
        });
        if (best) return best;
      }
      let best = null;
      let bestS = -1;
      DISTRICTS.forEach((d) => {
        if (d.id !== id && scores[d.id] > bestS) {
          bestS = scores[d.id];
          best = d.id;
        }
      });
      return best;
    },
    [connections, scores]
  );

  const predictedId = useMemo(() => {
    if (mode !== "normal" || !currentId) return null;
    const distinctVisited = Object.values(visits).filter((v) => v > 0).length;
    if (distinctVisited < 2) return null;
    return getPrediction(currentId);
  }, [mode, currentId, visits, getPrediction]);

  /* ---------------- interactions ---------------- */
  const handleDistrictClick = useCallback(
    (id) => {
      if (resetting) return;
      const wasPredicted = predictedId;
      const nextScores = { ...scores };
      Object.keys(nextScores).forEach((k) => {
        nextScores[k] = k === id ? clamp(nextScores[k] + 16, 0, 100) : clamp(nextScores[k] - 2, 0, 100);
      });
      setScores(nextScores);
      setVisits((prev) => ({ ...prev, [id]: (prev[id] || 0) + 1 }));

      if (currentId && currentId !== id) {
        setConnections((prev) => {
          const next = { ...prev };
          next[currentId] = { ...(next[currentId] || {}) };
          next[currentId][id] = (next[currentId][id] || 0) + 1;
          next[id] = { ...(next[id] || {}) };
          next[id][currentId] = (next[id][currentId] || 0) + 1;
          return next;
        });
        if (wasPredicted && wasPredicted !== id) {
          setToast({ title: "PREDICTION MISSED.", subtitle: "MODEL UPDATED." });
          setTimeout(() => setToast(null), 2200);
        }
      }

      setHistory((prev) => [...prev.slice(-11), { t: Date.now(), scores: nextScores, current: id }]);
      setCurrentId(id);
      setSelectedId(id);
      setSelectedBuildingId(null);
      setViewingIndex(null);
      blip(320 + DISTRICTS.findIndex((d) => d.id === id) * 24);

      const districtLabel = DISTRICTS.find((d) => d.id === id)?.name || id;
      if (nextScores[id] >= 75 && !unlocked[id]) {
        setUnlocked((prev) => ({ ...prev, [id]: true }));
        setConstructing(id);
        setToast({ title: "NEW INTEREST DETECTED", subtitle: districtLabel });
        setTimeout(() => {
          setConstructing(null);
          setToast({ title: `${districtLabel} HUB`, subtitle: "ONLINE" });
          setTimeout(() => setToast(null), 1800);
        }, 1900);
      }

      setTotalInteractions((t) => {
        const nt = t + 1;
        if (!revealShown && nt >= 10) {
          setTimeout(() => {
            setRevealOpen(true);
            setRevealShown(true);
            setRevealStep(0);
          }, 500);
        }
        return nt;
      });
    },
    [scores, currentId, predictedId, unlocked, resetting, blip, revealShown]
  );

  const handleBuildingClick = useCallback(
    (districtId, buildingId) => {
      setBuildingScores((prev) => ({
        ...prev,
        [districtId]: {
          ...prev[districtId],
          [buildingId]: clamp((prev[districtId][buildingId] || 30) + 12, 0, 100),
        },
      }));
      setSelectedBuildingId(buildingId);
      setBuildingTimer(0);
      blip(560);
    },
    [blip]
  );

  useEffect(() => {
    if (!selectedBuildingId) return;
    const iv = setInterval(() => setBuildingTimer((s) => s + 1), 1000);
    return () => clearInterval(iv);
  }, [selectedBuildingId]);

  const doReset = useCallback(() => {
    setResetting(true);
    setTimeout(() => {
      setScores(initScores());
      setVisits(initVisits());
      setBuildingScores(initBuildingScores());
      setUnlocked(initUnlocked());
      setConnections({});
      setCurrentId(null);
      setHistory([]);
      setTotalInteractions(0);
      setSelectedId(null);
      setSelectedBuildingId(null);
      setMode("normal");
      setRevealOpen(false);
      setRevealShown(false);
      setProfileOpen(false);
      setTimelineOpen(false);
      setViewingIndex(null);
      setViewScale(1);
      setViewX(0);
      setViewY(0);
      setToast({ title: "MODEL ERASED.", subtitle: "The city remembers nothing." });
      setTimeout(() => setToast(null), 2400);
    }, 650);
    setTimeout(() => setResetting(false), 1250);
  }, []);

  /* ---------------- pan / zoom ---------------- */
  const onWheel = useCallback((e) => {
    e.preventDefault();
    setViewScale((s) => clamp(s - e.deltaY * 0.001, 0.6, 2.2));
  }, []);
  const onPointerDown = useCallback(
    (e) => {
      dragRef.current = { dragging: true, sx: e.clientX, sy: e.clientY, ox: viewX, oy: viewY };
    },
    [viewX, viewY]
  );
  const onPointerMove = useCallback((e) => {
    if (!dragRef.current.dragging) return;
    const dx = e.clientX - dragRef.current.sx;
    const dy = e.clientY - dragRef.current.sy;
    setViewX(dragRef.current.ox + dx);
    setViewY(dragRef.current.oy + dy);
  }, []);
  const onPointerUp = useCallback(() => {
    dragRef.current.dragging = false;
  }, []);

  /* ---------------- profile stats ---------------- */
  const profile = useMemo(() => {
    const entries = DISTRICTS.map((d) => ({ id: d.id, name: d.name, score: displayScores[d.id] }));
    entries.sort((a, b) => b.score - a.score);
    const total = entries.reduce((s, e) => s + e.score, 0) || 1;
    const top3 = entries.slice(0, 3).reduce((s, e) => s + e.score, 0);
    const concentration = Math.round((top3 / total) * 100);
    let strongest = null;
    let strongestW = -1;
    Object.entries(connections).forEach(([a, obj]) => {
      Object.entries(obj).forEach(([b, w]) => {
        if (w > strongestW) {
          strongestW = w;
          strongest = [a, b];
        }
      });
    });
    const label = (id) => DISTRICTS.find((d) => d.id === id)?.name || id;
    const districtsVisited = Object.values(visits).filter((v) => v > 0).length;
    return {
      primary: entries[0],
      secondary: entries[1],
      strongest: strongest ? `${label(strongest[0])} \u2192 ${label(strongest[1])}` : "Not yet formed",
      style: concentration > 62 ? "DEEP DIVER" : "BROAD EXPLORER",
      predictability: concentration,
      districtsVisited,
    };
  }, [displayScores, connections, visits]);

  /* ---------------- render helpers ---------------- */
  const worldTransform = `translate(${viewX},${viewY}) scale(${viewScale})`;

  const plaza = boxFaces(-1.6, -1.6, 3.2, 3.2, 0);
  const plazaCenter = project(0, 0);

  const districtPlates = DISTRICTS.map((d) => {
    const plate = boxFaces(d.gx - 1.7, d.gy - 1.7, 3.4, 3.4, 0);
    return { ...d, plate };
  });

  const buildingOffsets = [
    { dx: -0.85, dy: -0.85 },
    { dx: 0.55, dy: -0.55 },
    { dx: -0.2, dy: 0.75 },
  ];
  const sigOffset = { dx: 0.85, dy: 0.85 };

  return (
    <div
      className="relative overflow-hidden select-none"
      style={{
        position: "fixed",
        inset: 0,
        width: "100%",
        height: "100%",
        background: "#0A0B0E",
        fontFamily: "'Inter', sans-serif",
      }}
    >
      <style>{`
        @import url('https://fonts.googleapis.com/css2?family=Sora:wght@300;400;500;600;700&family=Inter:wght@300;400;500;600&family=JetBrains+Mono:wght@400;500&display=swap');
        .ac-display { font-family: 'Sora', sans-serif; }
        .ac-mono { font-family: 'JetBrains Mono', monospace; }
        .ac-scroll::-webkit-scrollbar { width: 6px; }
        .ac-scroll::-webkit-scrollbar-thumb { background: rgba(255,255,255,0.15); border-radius: 4px; }
        .ac-btn:focus-visible, .ac-focusable:focus-visible { outline: 1.5px solid ${ACCENT}; outline-offset: 3px; }
        .ac-hit { cursor: pointer; }
        .ac-fs9 { font-size: 9px; }
        .ac-fs10 { font-size: 10px; }
        .ac-fs11 { font-size: 11px; }
        .ac-track15 { letter-spacing: 0.15em; }
        .ac-track20 { letter-spacing: 0.2em; }
        .ac-track25 { letter-spacing: 0.25em; }
        .ac-w320 { width: 320px; }
        .ac-maxw220 { max-width: 220px; }
        .ac-wpanel1 { width: min(560px, 88vw); }
        .ac-wpanel2 { width: min(460px, 92vw); }
        .ac-hero { font-size: clamp(2.2rem, 7vw, 5.5rem); }
        .ac-reveal-lg { font-size: clamp(1.6rem, 5vw, 3.2rem); }
        .ac-reveal-final { font-size: clamp(1.4rem, 4.4vw, 2.6rem); }
        input[type="range"].ac-accent-range { accent-color: ${ACCENT}; }
      `}</style>

      {/* ---------------- LANDING ---------------- */}
      <AnimatePresence>
        {phase === "landing" && (
          <motion.div
            key="landing"
            className="absolute inset-0 z-40 flex flex-col items-center justify-center text-center px-6"
            exit={{ opacity: 0 }}
            transition={{ duration: 0.6 }}
          >
            <motion.h1
              initial={{ opacity: 0, y: 16 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.9, ease: "easeOut" }}
              className="ac-display ac-hero tracking-tight font-medium"
              style={{ color: "#ECEAE4" }}
            >
              ALGORITHM CITY
            </motion.h1>
            <motion.p
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              transition={{ delay: 0.5, duration: 0.9 }}
              className="mt-5 text-base md:text-lg"
              style={{ color: "#9A9EA6" }}
            >
              A city built from your attention.
            </motion.p>
            <motion.p
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              transition={{ delay: 0.9, duration: 0.9 }}
              className="mt-1 ac-mono text-xs ac-track25"
              style={{ color: "#5C6068" }}
            >
              EXPLORE FREELY
            </motion.p>
            <motion.button
              initial={{ opacity: 0, y: 10 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ delay: 1.3, duration: 0.7 }}
              onClick={() => {
                setPhase("descending");
                setTimeout(() => setPhase("city"), reducedMotion ? 50 : 1500);
              }}
              className="ac-btn mt-10 px-7 py-3 text-sm ac-track15 ac-mono border rounded-full"
              style={{ borderColor: "rgba(242,212,139,0.4)", color: ACCENT }}
            >
              ENTER THE CITY
            </motion.button>
          </motion.div>
        )}
      </AnimatePresence>

      {/* ---------------- CITY CANVAS ---------------- */}
      {(phase === "descending" || phase === "city") && (
        <motion.div
          className="absolute inset-0"
          initial={{ opacity: 0, scale: reducedMotion ? 1 : 2.6, filter: "blur(6px)" }}
          animate={{ opacity: 1, scale: 1, filter: "blur(0px)" }}
          transition={{ duration: reducedMotion ? 0.2 : 1.6, ease: [0.16, 1, 0.3, 1] }}
          onWheel={onWheel}
          onPointerDown={onPointerDown}
          onPointerMove={onPointerMove}
          onPointerUp={onPointerUp}
          onPointerLeave={onPointerUp}
        >
          <motion.svg
            viewBox="0 0 1400 860"
            className="w-full h-full"
            style={{ cursor: dragRef.current.dragging ? "grabbing" : "grab" }}
            animate={resetting ? { opacity: 0.15, filter: "grayscale(1)" } : { opacity: 1, filter: "grayscale(0)" }}
            transition={{ duration: 0.6 }}
          >
            <defs>
              <filter id="ac-glow" x="-60%" y="-60%" width="220%" height="220%">
                <feGaussianBlur stdDeviation="4.5" result="blur" />
                <feMerge>
                  <feMergeNode in="blur" />
                  <feMergeNode in="SourceGraphic" />
                </feMerge>
              </filter>
              <radialGradient id="ac-vignette" cx="50%" cy="45%" r="75%">
                <stop offset="0%" stopColor="#14161B" />
                <stop offset="100%" stopColor="#07080A" />
              </radialGradient>
            </defs>

            <rect x="0" y="0" width="1400" height="860" fill="url(#ac-vignette)" />

            <g transform={worldTransform}>
              {/* roads: plaza to district */}
              {districtPlates.map((d) => {
                const strength = (displayScores[d.id] || 0) / 100;
                return (
                  <line
                    key={`road-${d.id}`}
                    x1={plazaCenter.x}
                    y1={plazaCenter.y}
                    x2={d.plate.center.x}
                    y2={d.plate.center.y}
                    stroke={ACCENT}
                    strokeWidth={1 + strength * 3.2}
                    strokeOpacity={0.12 + strength * 0.28}
                  />
                );
              })}

              {/* roads: interest connections */}
              {Object.entries(connections).flatMap(([a, obj]) =>
                Object.entries(obj).map(([b, w]) => {
                  if (a >= b) return null;
                  const da = districtPlates.find((d) => d.id === a);
                  const db = districtPlates.find((d) => d.id === b);
                  if (!da || !db) return null;
                  const mx = (da.plate.center.x + db.plate.center.x) / 2;
                  const my = (da.plate.center.y + db.plate.center.y) / 2;
                  const cx = mx + (plazaCenter.x - mx) * 0.28;
                  const cy = my + (plazaCenter.y - my) * 0.28;
                  return (
                    <path
                      key={`conn-${a}-${b}`}
                      d={`M ${da.plate.center.x},${da.plate.center.y} Q ${cx},${cy} ${db.plate.center.x},${db.plate.center.y}`}
                      fill="none"
                      stroke={ACCENT}
                      strokeWidth={0.8 + Math.min(w, 6) * 0.7}
                      strokeOpacity={0.1 + Math.min(w, 6) * 0.08}
                    />
                  );
                })
              )}

              {/* traffic particles on strong connections */}
              {!reducedMotion &&
                Object.entries(connections).flatMap(([a, obj]) =>
                  Object.entries(obj).map(([b, w]) => {
                    if (a >= b || w < 1) return null;
                    const da = districtPlates.find((d) => d.id === a);
                    const db = districtPlates.find((d) => d.id === b);
                    if (!da || !db) return null;
                    return (
                      <motion.circle
                        key={`traffic-${a}-${b}`}
                        r={2.2}
                        fill={ACCENT}
                        filter="url(#ac-glow)"
                        animate={{
                          cx: [da.plate.center.x, db.plate.center.x, da.plate.center.x],
                          cy: [da.plate.center.y, db.plate.center.y, da.plate.center.y],
                          opacity: [0, 0.9, 0],
                        }}
                        transition={{
                          duration: Math.max(2.5, 6 - w),
                          repeat: Infinity,
                          ease: "linear",
                        }}
                      />
                    );
                  })
                )}

              {/* prediction path */}
              {predictedId &&
                (() => {
                  const from = districtPlates.find((d) => d.id === currentId);
                  const to = districtPlates.find((d) => d.id === predictedId);
                  if (!from || !to) return null;
                  return (
                    <g>
                      <motion.line
                        x1={from.plate.center.x}
                        y1={from.plate.center.y}
                        x2={to.plate.center.x}
                        y2={to.plate.center.y}
                        stroke={ACCENT}
                        strokeWidth={2}
                        strokeDasharray="6 7"
                        filter="url(#ac-glow)"
                        animate={reducedMotion ? {} : { strokeDashoffset: [0, -26] }}
                        transition={{ duration: 1.1, repeat: Infinity, ease: "linear" }}
                      />
                      <text
                        x={(from.plate.center.x + to.plate.center.x) / 2}
                        y={(from.plate.center.y + to.plate.center.y) / 2 - 10}
                        textAnchor="middle"
                        className="ac-mono"
                        fontSize="10"
                        fill={ACCENT}
                        opacity={0.85}
                      >
                        WE THINK YOU'LL GO HERE NEXT
                      </text>
                    </g>
                  );
                })()}

              {/* plaza */}
              <polygon points={plaza.top} fill="#1B1D22" stroke="rgba(255,255,255,0.08)" />
              <text
                x={plazaCenter.x}
                y={plazaCenter.y + 3}
                textAnchor="middle"
                className="ac-mono"
                fontSize="9"
                fill="#5C6068"
              >
                CENTER
              </text>

              {/* districts */}
              {districtPlates.map((d) => {
                const score = displayScores[d.id] || 0;
                const isHovered = hoveredId === d.id;
                const isSelected = selectedId === d.id;
                const isAttention = mode === "attention";
                return (
                  <g
                    key={d.id}
                    className="ac-hit ac-focusable"
                    tabIndex={0}
                    role="button"
                    aria-label={`${d.name} district, activity ${Math.round(score)} percent`}
                    onMouseEnter={() => setHoveredId(d.id)}
                    onMouseLeave={() => setHoveredId(null)}
                    onClick={() => handleDistrictClick(d.id)}
                    onKeyDown={(e) => {
                      if (e.key === "Enter" || e.key === " ") handleDistrictClick(d.id);
                    }}
                  >
                    <polygon
                      points={d.plate.top}
                      fill={isAttention ? shade(d.color, -10) : "#15171C"}
                      stroke={d.color}
                      strokeOpacity={isHovered || isSelected ? 0.9 : 0.28}
                      strokeWidth={isHovered || isSelected ? 1.6 : 1}
                      opacity={isAttention ? 0.35 + (score / 100) * 0.5 : 1}
                    />

                    {/* buildings */}
                    {d.buildings.map((b, i) => {
                      const off = buildingOffsets[i];
                      const bScore = buildingScores[d.id]?.[b.id] ?? b.base;
                      const h = 22 + bScore * (isAttention ? 1.6 : 1.0);
                      const box = boxFaces(d.gx + off.dx, d.gy + off.dy, 0.75, 0.75, h);
                      const isBSel = isSelected && selectedBuildingId === b.id;
                      return (
                        <g
                          key={b.id}
                          className="ac-hit"
                          onClick={(e) => {
                            e.stopPropagation();
                            setSelectedId(d.id);
                            handleBuildingClick(d.id, b.id);
                          }}
                        >
                          <polygon points={box.left} fill={shade(d.color, isAttention ? -5 : -34)} />
                          <polygon points={box.right} fill={shade(d.color, isAttention ? 5 : -18)} />
                          <polygon
                            points={box.top}
                            fill={shade(d.color, isAttention ? 26 : 12)}
                            stroke={isBSel ? ACCENT : "transparent"}
                            strokeWidth={isBSel ? 1.4 : 0}
                          />
                        </g>
                      );
                    })}

                    {/* signature building */}
                    {unlocked[d.id] &&
                      (() => {
                        const h = 30 + score * 1.4;
                        const box = boxFaces(d.gx + sigOffset.dx, d.gy + sigOffset.dy, 0.85, 0.85, h);
                        return (
                          <g key="sig">
                            <polygon points={box.left} fill={shade(d.color, -30)} />
                            <polygon points={box.right} fill={shade(d.color, -14)} />
                            <polygon points={box.top} fill={ACCENT} opacity={0.85} filter="url(#ac-glow)" />
                          </g>
                        );
                      })()}

                    {/* construction pulse */}
                    {constructing === d.id && !reducedMotion && (
                      <motion.circle
                        cx={d.plate.center.x}
                        cy={d.plate.center.y - 40}
                        r={4}
                        stroke={ACCENT}
                        strokeWidth={2}
                        fill="none"
                        filter="url(#ac-glow)"
                        initial={{ r: 4, opacity: 1 }}
                        animate={{ r: 60, opacity: 0 }}
                        transition={{ duration: 1.6, repeat: 2, ease: "easeOut" }}
                      />
                    )}

                    {/* prediction target ring */}
                    {predictedId === d.id && !reducedMotion && (
                      <motion.circle
                        cx={d.plate.center.x}
                        cy={d.plate.center.y}
                        r={62}
                        stroke={ACCENT}
                        strokeWidth={1}
                        fill="none"
                        opacity={0.4}
                        animate={{ scale: [1, 1.12, 1], opacity: [0.45, 0.15, 0.45] }}
                        transition={{ duration: 2.4, repeat: Infinity }}
                        style={{ transformOrigin: `${d.plate.center.x}px ${d.plate.center.y}px` }}
                      />
                    )}

                    {/* label */}
                    <text
                      x={d.plate.center.x}
                      y={d.plate.center.y + 92}
                      textAnchor="middle"
                      className="ac-display"
                      fontSize="12"
                      letterSpacing="1.5"
                      fill={isHovered || isSelected ? "#ECEAE4" : "#7A7F87"}
                    >
                      {isAttention ? "" : d.name}
                    </text>

                    {/* hover readout */}
                    {isHovered && (
                      <g transform={`translate(${d.plate.center.x - 55},${d.plate.center.y - 145})`}>
                        <rect width="110" height="58" rx="4" fill="#0D0E11" stroke={d.color} strokeOpacity="0.4" />
                        <text x="10" y="16" className="ac-mono" fontSize="9" fill={d.color} letterSpacing="1">
                          {isAttention ? "INTEREST" : d.name}
                        </text>
                        <text x="10" y="30" className="ac-mono" fontSize="8" fill="#7A7F87">
                          ACTIVITY {Math.round(score)}%
                        </text>
                        <text x="10" y="42" className="ac-mono" fontSize="8" fill="#7A7F87">
                          VISITS {visits[d.id] || 0}
                        </text>
                        <text x="10" y="53" className="ac-mono" fontSize="8" fill="#7A7F87">
                          {score > 66 ? "INTEREST HIGH" : score > 40 ? "INTEREST MED" : "INTEREST LOW"}
                        </text>
                      </g>
                    )}
                  </g>
                );
              })}
            </g>
          </motion.svg>
        </motion.div>
      )}

      {/* ---------------- TOP LEFT BRAND ---------------- */}
      {phase === "city" && (
        <div className="absolute top-5 left-5 z-30 pointer-events-none">
          <div className="ac-display text-sm tracking-wide" style={{ color: "#ECEAE4" }}>
            ALGORITHM CITY
          </div>
          <div className="ac-mono ac-fs10 mt-1 ac-track20" style={{ color: ACCENT }}>
            MODE: {mode.toUpperCase()}
          </div>
        </div>
      )}

      {/* privacy note */}
      {phase === "city" && (
        <div
          className="absolute bottom-5 left-5 z-30 ac-mono ac-fs10 ac-maxw220 leading-relaxed pointer-events-none"
          style={{ color: "#4A4E55" }}
        >
          Your city is generated locally. No personal data is collected.
        </div>
      )}

      {/* ---------------- MINIMAP ---------------- */}
      {phase === "city" && (
        <div
          className="absolute top-5 right-5 z-30 rounded-md p-2"
          style={{ background: "rgba(13,14,17,0.7)", border: "1px solid rgba(255,255,255,0.08)" }}
        >
          <svg viewBox="0 0 220 220" width="120" height="120">
            {Object.entries(connections).flatMap(([a, obj]) =>
              Object.entries(obj).map(([b, w]) => {
                if (a >= b) return null;
                const da = DISTRICTS.find((d) => d.id === a);
                const db = DISTRICTS.find((d) => d.id === b);
                const pa = { x: 110 + (da.gx - da.gy) * 9, y: 110 + (da.gx + da.gy) * 5 };
                const pb = { x: 110 + (db.gx - db.gy) * 9, y: 110 + (db.gx + db.gy) * 5 };
                return (
                  <line
                    key={`mm-${a}-${b}`}
                    x1={pa.x}
                    y1={pa.y}
                    x2={pb.x}
                    y2={pb.y}
                    stroke={ACCENT}
                    strokeOpacity={0.15 + Math.min(w, 6) * 0.1}
                    strokeWidth={1}
                  />
                );
              })
            )}
            {DISTRICTS.map((d) => {
              const p = { x: 110 + (d.gx - d.gy) * 9, y: 110 + (d.gx + d.gy) * 5 };
              const r = 2.5 + (displayScores[d.id] || 0) / 14;
              return (
                <circle
                  key={d.id}
                  cx={p.x}
                  cy={p.y}
                  r={r}
                  fill={d.color}
                  opacity={visits[d.id] ? 0.95 : 0.3}
                />
              );
            })}
          </svg>
        </div>
      )}

      {/* ---------------- TOAST ---------------- */}
      <AnimatePresence>
        {toast && (
          <motion.div
            initial={{ opacity: 0, y: -12 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -12 }}
            className="absolute top-6 left-1/2 -translate-x-1/2 z-50 px-5 py-2.5 rounded-full text-center"
            style={{ background: "rgba(13,14,17,0.9)", border: `1px solid ${ACCENT}55` }}
          >
            <div className="ac-mono ac-fs11 ac-track15" style={{ color: ACCENT }}>
              {toast.title}
            </div>
            {toast.subtitle && (
              <div className="ac-mono ac-fs10 mt-0.5" style={{ color: "#9A9EA6" }}>
                {toast.subtitle}
              </div>
            )}
          </motion.div>
        )}
      </AnimatePresence>

      {/* ---------------- DISTRICT / BUILDING PANEL ---------------- */}
      <AnimatePresence>
        {selectedId && phase === "city" && !revealOpen && (
          <motion.div
            initial={{ x: 340, opacity: 0 }}
            animate={{ x: 0, opacity: 1 }}
            exit={{ x: 340, opacity: 0 }}
            transition={{ duration: 0.35, ease: "easeOut" }}
            className="absolute top-0 right-0 h-full ac-w320 z-40 p-5 ac-scroll overflow-y-auto"
            style={{ background: "rgba(10,11,14,0.92)", borderLeft: "1px solid rgba(255,255,255,0.08)", backdropFilter: "blur(10px)" }}
          >
            {(() => {
              const d = DISTRICTS.find((x) => x.id === selectedId);
              if (!d) return null;
              const score = displayScores[d.id] || 0;
              return (
                <div>
                  <div className="flex items-start justify-between">
                    <div>
                      <div className="ac-mono ac-fs10 ac-track20" style={{ color: d.color }}>
                        DISTRICT
                      </div>
                      <div className="ac-display text-2xl mt-1" style={{ color: "#ECEAE4" }}>
                        {d.name}
                      </div>
                      <div className="text-xs mt-1" style={{ color: "#7A7F87" }}>
                        {d.sub}
                      </div>
                    </div>
                    <button
                      className="ac-btn p-1 rounded"
                      aria-label="Close panel"
                      onClick={() => setSelectedId(null)}
                    >
                      <X size={16} color="#7A7F87" />
                    </button>
                  </div>

                  <div className="mt-5">
                    <div className="flex justify-between ac-mono ac-fs10" style={{ color: "#7A7F87" }}>
                      <span>ATTENTION INDEX</span>
                      <span>{Math.round(score)}</span>
                    </div>
                    <div className="mt-1.5 h-1.5 rounded-full" style={{ background: "rgba(255,255,255,0.08)" }}>
                      <div
                        className="h-1.5 rounded-full"
                        style={{ width: `${score}%`, background: d.color, transition: "width 0.5s ease" }}
                      />
                    </div>
                    <div className="ac-mono ac-fs10 mt-2" style={{ color: "#7A7F87" }}>
                      VISITS {visits[d.id] || 0}
                    </div>
                  </div>

                  <div className="mt-6 ac-mono ac-fs10 ac-track20" style={{ color: "#5C6068" }}>
                    BUILDINGS
                  </div>
                  <div className="mt-2 space-y-2">
                    {d.buildings.map((b) => {
                      const bScore = buildingScores[d.id]?.[b.id] ?? b.base;
                      const isSel = selectedBuildingId === b.id;
                      return (
                        <div key={b.id}>
                          <button
                            className="ac-btn w-full text-left px-3 py-2 rounded-md"
                            style={{
                              background: isSel ? "rgba(242,212,139,0.08)" : "rgba(255,255,255,0.03)",
                              border: `1px solid ${isSel ? ACCENT + "55" : "rgba(255,255,255,0.06)"}`,
                            }}
                            onClick={() => handleBuildingClick(d.id, b.id)}
                          >
                            <div className="flex justify-between items-center">
                              <span className="text-sm" style={{ color: "#ECEAE4" }}>
                                {b.name}
                              </span>
                              <span className="ac-mono ac-fs10" style={{ color: "#7A7F87" }}>
                                {Math.round(bScore)}%
                              </span>
                            </div>
                          </button>
                          {isSel && (
                            <motion.div
                              initial={{ opacity: 0, height: 0 }}
                              animate={{ opacity: 1, height: "auto" }}
                              className="mt-1.5 px-3 py-2 ac-mono ac-fs10 space-y-1"
                              style={{ color: "#9A9EA6", background: "rgba(255,255,255,0.02)", borderRadius: 6 }}
                            >
                              <div>INTEREST {Math.round(bScore)}%</div>
                              <div>INTERACTIONS {Math.floor(bScore / 8)}</div>
                              <div>
                                TIME SPENT {String(Math.floor(buildingTimer / 60)).padStart(2, "0")}:
                                {String(buildingTimer % 60).padStart(2, "0")}
                              </div>
                            </motion.div>
                          )}
                        </div>
                      );
                    })}
                    {unlocked[d.id] && (
                      <div
                        className="px-3 py-2 rounded-md ac-mono ac-fs10"
                        style={{ background: "rgba(242,212,139,0.06)", border: `1px solid ${ACCENT}33`, color: ACCENT }}
                      >
                        {d.signature.name.toUpperCase()} \u2014 UNLOCKED
                      </div>
                    )}
                  </div>
                </div>
              );
            })()}
          </motion.div>
        )}
      </AnimatePresence>

      {/* ---------------- TIMELINE ---------------- */}
      <AnimatePresence>
        {timelineOpen && phase === "city" && (
          <motion.div
            initial={{ y: 60, opacity: 0 }}
            animate={{ y: 0, opacity: 1 }}
            exit={{ y: 60, opacity: 0 }}
            className="absolute bottom-24 left-1/2 -translate-x-1/2 z-40 ac-wpanel1 rounded-xl p-4"
            style={{ background: "rgba(10,11,14,0.92)", border: "1px solid rgba(255,255,255,0.08)", backdropFilter: "blur(10px)" }}
          >
            <div className="flex justify-between items-center">
              <span className="ac-mono ac-fs10 ac-track20" style={{ color: ACCENT }}>
                {viewingIndex === null ? "NOW" : `SNAPSHOT ${viewingIndex + 1} / ${history.length}`}
              </span>
              {viewingIndex !== null && (
                <button className="ac-btn ac-mono ac-fs10" style={{ color: "#7A7F87" }} onClick={() => setViewingIndex(null)}>
                  RETURN TO NOW
                </button>
              )}
            </div>
            <input
              type="range"
              min={0}
              max={Math.max(0, history.length - 1)}
              value={viewingIndex === null ? Math.max(0, history.length - 1) : viewingIndex}
              disabled={history.length === 0}
              onChange={(e) => setViewingIndex(Number(e.target.value))}
              className="w-full mt-3 ac-accent-range"
            />
            <div className="flex justify-between ac-mono ac-fs9 mt-1" style={{ color: "#4A4E55" }}>
              <span>START</span>
              <span>NOW</span>
            </div>
            {history.length === 0 && (
              <div className="ac-mono ac-fs10 mt-2" style={{ color: "#4A4E55" }}>
                Explore a district to begin recording the timeline.
              </div>
            )}
          </motion.div>
        )}
      </AnimatePresence>

      {/* ---------------- PROFILE ---------------- */}
      <AnimatePresence>
        {profileOpen && phase === "city" && (
          <motion.div
            initial={{ opacity: 0, scale: 0.96 }}
            animate={{ opacity: 1, scale: 1 }}
            exit={{ opacity: 0, scale: 0.96 }}
            className="absolute inset-0 z-40 flex items-center justify-center p-6"
            style={{ background: "rgba(6,7,9,0.72)" }}
            onClick={() => setProfileOpen(false)}
          >
            <div
              onClick={(e) => e.stopPropagation()}
              className="ac-wpanel2 rounded-xl p-6"
              style={{ background: "#0D0E11", border: "1px solid rgba(255,255,255,0.08)" }}
            >
              <div className="ac-mono ac-fs10 ac-track20" style={{ color: ACCENT }}>
                YOUR CITY
              </div>
              <div className="ac-display text-2xl mt-2" style={{ color: "#ECEAE4" }}>
                {profile.primary?.name || "\u2014"}
              </div>
              <div className="grid grid-cols-2 gap-4 mt-5">
                <Stat label="PRIMARY DISTRICT" value={profile.primary?.name} />
                <Stat label="SECONDARY" value={profile.secondary?.name} />
                <Stat label="STRONGEST CONNECTION" value={profile.strongest} full />
                <Stat label="EXPLORATION STYLE" value={profile.style} />
                <Stat label="PREDICTABILITY" value={`${profile.predictability}%`} />
              </div>
              <div className="mt-5 text-sm leading-relaxed" style={{ color: "#9A9EA6" }}>
                You explored {profile.districtsVisited} district{profile.districtsVisited === 1 ? "" : "s"}. But{" "}
                {profile.predictability}% of your attention stayed within 3 of them.
              </div>
              {!revealShown && (
                <div className="mt-4 ac-mono ac-fs10" style={{ color: "#4A4E55" }}>
                  {Math.max(0, 10 - totalInteractions)} more interactions to unlock your full reveal.
                </div>
              )}
              <button
                className="ac-btn mt-6 w-full py-2.5 rounded-full ac-mono ac-fs11 ac-track15"
                style={{ border: `1px solid ${ACCENT}55`, color: ACCENT }}
                onClick={() => setProfileOpen(false)}
              >
                CLOSE
              </button>
            </div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* ---------------- REVEAL ---------------- */}
      <AnimatePresence>
        {revealOpen && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="absolute inset-0 z-50 flex flex-col items-center justify-center text-center px-6"
            style={{ background: "rgba(5,6,8,0.96)" }}
          >
            {revealStep < REVEAL_STEPS.length ? (
              <>
                <motion.div
                  key={revealStep}
                  initial={{ opacity: 0, y: 10 }}
                  animate={{ opacity: 1, y: 0 }}
                  transition={{ duration: 0.6 }}
                  className={REVEAL_STEPS[revealStep].big ? "ac-display ac-reveal-lg" : "text-lg md:text-xl"}
                  style={{ color: REVEAL_STEPS[revealStep].big ? "#ECEAE4" : "#9A9EA6", maxWidth: 620 }}
                >
                  {REVEAL_STEPS[revealStep].big || REVEAL_STEPS[revealStep].small}
                </motion.div>
                <button
                  className="ac-btn mt-10 px-6 py-2.5 rounded-full ac-mono ac-fs11 ac-track15"
                  style={{ border: `1px solid ${ACCENT}55`, color: ACCENT }}
                  onClick={() => setRevealStep((s) => s + 1)}
                >
                  CONTINUE
                </button>
              </>
            ) : (
              <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} transition={{ duration: 0.6 }}>
                <div className="ac-display ac-reveal-final" style={{ color: "#ECEAE4" }}>
                  HOW MUCH OF THE CITY IS REALLY YOU?
                </div>
                <div className="mt-8 flex flex-col sm:flex-row gap-3 justify-center">
                  <button
                    className="ac-btn px-6 py-3 rounded-full ac-mono ac-fs11 ac-track15"
                    style={{ background: ACCENT, color: "#0A0B0E" }}
                    onClick={() => {
                      setRevealOpen(false);
                      setMode("algorithm");
                    }}
                  >
                    EXPLORE MY MODEL
                  </button>
                  <button
                    className="ac-btn px-6 py-3 rounded-full ac-mono ac-fs11 ac-track15"
                    style={{ border: "1px solid rgba(255,255,255,0.2)", color: "#9A9EA6" }}
                    onClick={() => {
                      setRevealOpen(false);
                      doReset();
                    }}
                  >
                    RESET THE CITY
                  </button>
                </div>
              </motion.div>
            )}
          </motion.div>
        )}
      </AnimatePresence>

      {/* ---------------- ALGORITHM VIEW OVERLAY ---------------- */}
      {mode === "algorithm" && phase === "city" && (
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          className="absolute bottom-24 left-1/2 -translate-x-1/2 z-40 rounded-xl px-6 py-4"
          style={{ background: "rgba(10,11,14,0.9)", border: "1px solid rgba(255,255,255,0.08)" }}
        >
          <div className="ac-mono ac-fs10 ac-track20 mb-2" style={{ color: ACCENT }}>
            USER MODEL
          </div>
          <div className="grid grid-cols-4 gap-6">
            <Stat label="INTERESTS" value={String(DISTRICTS.reduce((s, d) => s + d.buildings.length, 0))} />
            <Stat
              label="CONNECTIONS"
              value={String(
                Object.values(connections).reduce((s, o) => s + Object.keys(o).length, 0) / 2
              )}
            />
            <Stat label="PREDICTIONS" value={String(Object.keys(connections).length)} />
            <Stat label="CONFIDENCE" value={`${profile.predictability}%`} />
          </div>
        </motion.div>
      )}

      {/* ---------------- CONTROL DOCK ---------------- */}
      {phase === "city" && (
        <div
          className="absolute bottom-6 left-1/2 -translate-x-1/2 z-40 flex items-center gap-1 px-2 py-2 rounded-full"
          style={{ background: "rgba(13,14,17,0.85)", border: "1px solid rgba(255,255,255,0.08)", backdropFilter: "blur(10px)" }}
        >
          <DockButton
            icon={<MapIcon size={15} />}
            label="MAP"
            active={mode === "normal" && !timelineOpen && !profileOpen}
            onClick={() => {
              setMode("normal");
              setSelectedId(null);
              setTimelineOpen(false);
              setProfileOpen(false);
              setViewScale(1);
              setViewX(0);
              setViewY(0);
            }}
          />
          <DockButton
            icon={<Eye size={15} />}
            label="ATTENTION"
            active={mode === "attention"}
            onClick={() => setMode((m) => (m === "attention" ? "normal" : "attention"))}
          />
          <DockButton
            icon={<Radar size={15} />}
            label="INSPECT"
            active={mode === "algorithm"}
            onClick={() => setMode((m) => (m === "algorithm" ? "normal" : "algorithm"))}
          />
          <DockButton icon={<Clock size={15} />} label="TIME" active={timelineOpen} onClick={() => setTimelineOpen((v) => !v)} />
          <DockButton icon={<User size={15} />} label="PROFILE" active={profileOpen} onClick={() => setProfileOpen((v) => !v)} />
          <DockButton icon={<RotateCcw size={15} />} label="RESET" onClick={doReset} />
          <div className="w-px h-5" style={{ background: "rgba(255,255,255,0.1)" }} />
          <DockButton
            icon={soundOn ? <Volume2 size={15} /> : <VolumeX size={15} />}
            label={soundOn ? "SOUND ON" : "SOUND OFF"}
            active={soundOn}
            onClick={toggleSound}
          />
        </div>
      )}
    </div>
  );
}

function DockButton({ icon, label, active, onClick }) {
  return (
    <button
      className="ac-btn flex flex-col items-center gap-1 px-3 py-2 rounded-full transition-colors"
      style={{ color: active ? ACCENT : "#7A7F87" }}
      onClick={onClick}
      aria-label={label}
      title={label}
    >
      {icon}
    </button>
  );
}

function Stat({ label, value, full }) {
  return (
    <div className={full ? "col-span-2" : ""}>
      <div className="ac-mono ac-fs9 ac-track15" style={{ color: "#5C6068" }}>
        {label}
      </div>
      <div className="text-sm mt-1" style={{ color: "#ECEAE4" }}>
        {value ?? "\u2014"}
      </div>
    </div>
  );
}
