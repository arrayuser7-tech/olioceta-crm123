"use client";

import * as React from "react";
import { ArrowUpRight, Check, ChevronDown, TrendingDown, TrendingUp } from "lucide-react";
import { cn } from "@/lib/utils";

const SERIES: Record<string, { data: number[]; labels: string[] }> = {
  Weekly: {
    data: [128, 152, 141, 226, 384, 262, 214],
    labels: ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"],
  },
  Monthly: {
    data: [
      60, 75, 91, 110, 120, 122, 116, 106, 96, 89, 88, 95, 112, 150, 339, 384, 400, 388, 318, 240,
      182, 146, 126, 117, 115, 117, 121, 127, 134, 143,
    ],
    labels: Array.from({ length: 30 }, (_, i) => `Day ${i + 1}`),
  },
  Yearly: {
    data: [92, 108, 104, 146, 171, 158, 214, 246, 231, 397, 322, 288],
    labels: ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"],
  },
};

/* Timeline (seconds) */
const T_GRID = 0.7;
const T_DRAW0 = 0.15;
const T_DRAW = 1.65;
const T_NUM0 = 0.45;
const T_NUM = 1.1;
const T_ARROW = 1.6;
const T_REST = 2.2;
const T_BREATH = 5.5;
const T_MORPH = 0.65;

export interface PeakChartProps {
  /** Series drawn as the curve, oldest first. Changing it smoothly morphs the line. */
  data?: number[];
  /** Optional point labels for hover readout and axis endpoints, one per point. */
  labels?: string[];
  /** Headline number. Counts up on reveal and smoothly re-tweens when changed. */
  value?: number;
  /** Text drawn right before the headline number (e.g. "$"). */
  valuePrefix?: string;
  /** Text drawn right after the headline number (e.g. "%"). */
  valueSuffix?: string;
  /** Decimal places for the headline number. */
  decimals?: number;
  /** Card title shown in the CRM card header. */
  title?: string;
  /** Optional subtitle below the title in the CRM card header. */
  subtitle?: string;
  /** Caption shown beside the trend pill below the headline value. */
  caption?: string;
  /** Freshness label shown in the top bar (e.g. "Updated 2h ago"). */
  updatedText?: string;
  /** Trend direction indicator: emerald up, danger down, or hidden. */
  trend?: "up" | "down" | "none";
  /** Options listed in the period dropdown. */
  periods?: string[];
  /** Selected period (controlled). */
  period?: string;
  /** Initially selected period when uncontrolled. */
  defaultPeriod?: string;
  /** Called when the user selects a period from the dropdown. */
  onPeriodChange?: (period: string) => void;
  /** Primary accent color (defaults to CRM emerald #087F5B). */
  accent?: string;
  /** Optional canvas height in pixels (defaults to 228px on desktop, 190px on narrow mobile). */
  height?: number;
  /** Seconds per reveal cycle (0 = reveal once then idle pulse). */
  loop?: number;
  /** Formats the hover readout value. */
  formatValue?: (value: number) => string;
  /** Optional click handler on the card title/header for drilldown navigation. */
  onHeaderClick?: () => void;
  /** Optional header drilldown tooltip. */
  headerTooltip?: string;
  /** Optional right-side header extra node (rendered before period selector). */
  headerActions?: React.ReactNode;
  /** Extra class name on the outer card. */
  className?: string;
  /** Extra inline styles on the outer card. */
  style?: React.CSSProperties;
}

/* ---------- maths & color helpers ---------- */

const clamp01 = (x: number) => (x < 0 ? 0 : x > 1 ? 1 : x);
const smooth = (x: number) => {
  const t = clamp01(x);
  return t * t * (3 - 2 * t);
};
const easeInOut = (x: number) => {
  const t = clamp01(x);
  return t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2;
};
const easeOut = (x: number) => 1 - Math.pow(1 - clamp01(x), 3);
const backOut = (x: number) => {
  const t = clamp01(x);
  const c = 1.75;
  return 1 + (c + 1) * Math.pow(t - 1, 3) + c * Math.pow(t - 1, 2);
};

function rgbOf(color: string): [number, number, number] {
  const c = color.trim();
  const hex = /^#([0-9a-f]{6}|[0-9a-f]{3})(?![0-9a-f])/i.exec(c);
  if (hex) {
    const h = hex[1].length === 3 ? hex[1].split("").map((d) => d + d).join("") : hex[1];
    return [parseInt(h.slice(0, 2), 16), parseInt(h.slice(2, 4), 16), parseInt(h.slice(4, 6), 16)];
  }
  const m = /^rgba?\(\s*([\d.]+)[\s,]+([\d.]+)[\s,]+([\d.]+)/i.exec(c);
  return m ? [+m[1], +m[2], +m[3]] : [8, 127, 91];
}

const rgba = (rgb: [number, number, number], a: number) =>
  `rgba(${rgb[0]},${rgb[1]},${rgb[2]},${clamp01(a).toFixed(4)})`;

/* ---------- responsive spline builder ---------- */

type Curve = {
  ys: Float32Array;
  peakX: number;
  lo: number;
  hi: number;
  n: number;
  padX: number;
  plotW: number;
  plotTop: number;
  plotBottom: number;
  canvasW: number;
};

function buildCurve(raw: number[], canvasW: number, canvasH: number): Curve {
  const w = Math.max(120, Math.round(canvasW));
  const padX = w < 420 ? 26 : 32;
  const plotTop = 28;
  const plotBottom = Math.max(plotTop + 40, canvasH - 22);
  const plotX0 = padX;
  const plotX1 = Math.max(plotX0 + 40, w - padX);
  const plotW = plotX1 - plotX0;

  const sanitized = raw.map((v) => (Number.isFinite(v) ? v : 0));
  const vals =
    sanitized.length >= 2
      ? sanitized
      : sanitized.length === 1
      ? [sanitized[0], sanitized[0]]
      : [0, 0];
  const n = vals.length;

  let lo = Infinity;
  let hi = -Infinity;
  let pk = 0;
  for (let i = 0; i < n; i++) {
    if (vals[i] < lo) lo = vals[i];
    if (vals[i] > hi) {
      hi = vals[i];
      pk = i;
    }
  }

  const span = hi - lo || 1;
  const flatY = hi === 0 ? plotBottom - 18 : (plotTop + plotBottom) / 2;
  const yv = vals.map((v) =>
    hi === lo ? flatY : plotTop + (1 - (v - lo) / span) * (plotBottom - plotTop),
  );

  const h = plotW / (n - 1);
  const sl: number[] = [];
  for (let i = 0; i < n - 1; i++) sl.push((yv[i + 1] - yv[i]) / h);
  const m: number[] = [sl[0]];
  for (let i = 1; i < n - 1; i++) {
    const a = sl[i - 1];
    const b = sl[i];
    m.push((Math.sign(a) + Math.sign(b)) * Math.min(Math.abs(a), Math.abs(b), 0.25 * Math.abs(a + b)));
  }
  m.push(sl[n - 2]);

  const ys = new Float32Array(w + 1);
  for (let x = 0; x <= w; x++) {
    let y: number;
    if (x <= plotX0) y = yv[0] + (x - plotX0) * m[0];
    else if (x >= plotX1) y = yv[n - 1] + (x - plotX1) * m[n - 1];
    else {
      const t = (x - plotX0) / h;
      const i = Math.min(n - 2, Math.floor(t));
      const f = t - i;
      const f2 = f * f;
      const f3 = f2 * f;
      y =
        (2 * f3 - 3 * f2 + 1) * yv[i] +
        (f3 - 2 * f2 + f) * h * m[i] +
        (-2 * f3 + 3 * f2) * yv[i + 1] +
        (f3 - f2) * h * m[i + 1];
    }
    ys[x] = y;
  }

  return {
    ys,
    peakX: plotX0 + pk * h,
    lo,
    hi,
    n,
    padX,
    plotW,
    plotTop,
    plotBottom,
    canvasW: w,
  };
}

function curveY(ys: Float32Array, x: number) {
  const maxX = ys.length - 1;
  const xc = Math.max(0, Math.min(maxX, x));
  const i = Math.min(maxX - 1, Math.floor(xc));
  const f = xc - i;
  return ys[i] * (1 - f) + ys[i + 1] * f;
}

/* ---------- timeline ---------- */

type Frame = {
  grid: number;
  draw: number;
  dotS: number;
  dotA: number;
  num: number;
  numA: number;
  arrow: number;
  arrowA: number;
  breath: number;
};

function inverseEase(target: number) {
  let lo = 0;
  let hi = 1;
  for (let i = 0; i < 24; i++) {
    const m = (lo + hi) / 2;
    if (easeInOut(m) < target) lo = m;
    else hi = m;
  }
  return (lo + hi) / 2;
}

function frameAt(t: number, loop: number): Frame {
  const f: Frame = {
    grid: smooth(t / T_GRID),
    draw: easeInOut((t - T_DRAW0) / T_DRAW),
    dotS: backOut((t - T_DRAW0) / 0.35),
    dotA: smooth((t - T_DRAW0) / 0.18),
    num: easeOut((t - T_NUM0) / T_NUM),
    numA: smooth((t - T_NUM0) / 0.35),
    arrow: backOut((t - T_ARROW) / 0.35),
    arrowA: smooth((t - T_ARROW) / 0.18),
    breath: 0,
  };
  if (loop > 0) {
    const L = loop;
    const s = (((t - (L - 2.2)) % L) + L) % L;
    f.breath = s < T_BREATH ? Math.pow(Math.sin((Math.PI * s) / T_BREATH), 2) : 0;
  } else if (t > T_REST) {
    f.breath = 0.55 * Math.pow(Math.sin((Math.PI * (t - T_REST)) / T_BREATH), 2);
  }
  return f;
}

/* ---------- component ---------- */

export function PeakChart({
  data,
  labels,
  value = 400,
  valuePrefix = "",
  valueSuffix = "%",
  decimals = 0,
  title = "Conversion rate",
  subtitle,
  caption = "Increase vs last month",
  updatedText = "Live CRM",
  trend = "up",
  periods = ["Weekly", "Monthly", "Yearly"],
  period,
  defaultPeriod = "Monthly",
  onPeriodChange,
  accent = "#087F5B",
  height: explicitHeight,
  loop = 0,
  formatValue,
  onHeaderClick,
  headerTooltip,
  headerActions,
  className,
  style,
}: PeakChartProps) {
  const [innerPeriod, setInnerPeriod] = React.useState(defaultPeriod);
  const current = period ?? innerPeriod;
  const [open, setOpen] = React.useState(false);
  const [canvasW, setCanvasW] = React.useState(640);

  const hostRef = React.useRef<HTMLDivElement>(null);
  const canvasRef = React.useRef<HTMLCanvasElement>(null);
  const digitsRef = React.useRef<HTMLSpanElement>(null);
  const numRef = React.useRef<HTMLDivElement>(null);
  const arrowRef = React.useRef<HTMLSpanElement>(null);
  const readRef = React.useRef<HTMLDivElement>(null);
  const readValRef = React.useRef<HTMLSpanElement>(null);
  const readLabRef = React.useRef<HTMLSpanElement>(null);
  const pillRef = React.useRef<HTMLButtonElement>(null);
  const menuRef = React.useRef<HTMLDivElement>(null);

  const canvasH = explicitHeight ?? (canvasW < 480 ? 190 : 228);

  React.useEffect(() => {
    const host = hostRef.current;
    if (!host || typeof ResizeObserver === "undefined") return;
    const sync = () => {
      const w = Math.floor(host.clientWidth);
      if (w > 0) {
        setCanvasW((prev) => (Math.abs(prev - w) >= 2 ? w : prev));
      }
    };
    sync();
    const ro = new ResizeObserver(sync);
    ro.observe(host);
    return () => ro.disconnect();
  }, []);

  const series = data ?? SERIES[current]?.data ?? SERIES.Monthly.data;
  const builtIn = SERIES[current];
  const pointLabels =
    labels ?? (builtIn && builtIn.data.length === series.length ? builtIn.labels : undefined);

  const accentRgb = React.useMemo(() => rgbOf(accent), [accent]);

  const live = React.useRef({
    curve: buildCurve(series, canvasW, canvasH),
    from: null as Curve | null,
    morph: 1,
    labels: pointLabels,
    value,
    shownValue: 0,
    valueFrom: 0,
    valueT: 1,
    hover: null as number | null,
    hoverX: 0,
    hoverMix: 0,
    fmt: formatValue,
    prefix: valuePrefix,
    suffix: valueSuffix,
    decimals,
    loop,
    accentRgb,
    kick: () => {},
  });

  React.useEffect(() => {
    live.current.labels = pointLabels;
    live.current.fmt = formatValue;
    live.current.prefix = valuePrefix;
    live.current.suffix = valueSuffix;
    live.current.decimals = decimals;
    live.current.loop = loop;
    live.current.accentRgb = accentRgb;
    live.current.kick();
  }, [pointLabels, formatValue, valuePrefix, valueSuffix, decimals, loop, accentRgb]);

  // Morph smoothly when data, period, or container size changes
  const seriesKey = `${current}:${canvasW}:${canvasH}:${series.join(",")}`;
  const firstCurveRef = React.useRef(true);
  React.useEffect(() => {
    const next = buildCurve(series, canvasW, canvasH);
    const L = live.current;
    if (firstCurveRef.current) {
      firstCurveRef.current = false;
      L.curve = next;
      return;
    }
    if (L.curve.canvasW !== canvasW) {
      // Container resized: snap cleanly to new geometry without distorting widths
      L.from = null;
      L.curve = next;
      L.morph = 1;
      L.kick();
      return;
    }
    const t = easeInOut(L.morph);
    if (L.from && L.morph < 1 && L.from.ys.length === L.curve.ys.length) {
      const ys = new Float32Array(L.curve.ys.length);
      for (let x = 0; x < ys.length; x++) ys[x] = L.from.ys[x] + (L.curve.ys[x] - L.from.ys[x]) * t;
      L.from = { ...L.curve, ys, peakX: L.from.peakX + (L.curve.peakX - L.from.peakX) * t };
    } else {
      L.from = L.curve;
    }
    L.curve = next;
    L.morph = 0;
    L.kick();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [seriesKey]);

  // Re-tween headline number on value change
  React.useEffect(() => {
    const L = live.current;
    if (L.value === value) return;
    L.valueFrom = L.shownValue;
    L.value = value;
    L.valueT = 0;
    L.kick();
  }, [value]);

  // Main render loop
  React.useEffect(() => {
    const canvas = canvasRef.current;
    const host = hostRef.current;
    if (!canvas || !host) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    const L = live.current;
    const reduce =
      typeof matchMedia !== "undefined" && matchMedia("(prefers-reduced-motion: reduce)").matches;
    const dpr = Math.min(2, Math.max(1, window.devicePixelRatio || 1));

    canvas.width = Math.max(1, Math.round(canvasW * dpr));
    canvas.height = Math.max(1, Math.round(canvasH * dpr));
    canvas.style.width = `${canvasW}px`;
    canvas.style.height = `${canvasH}px`;

    const tLand = (frac: number) => T_DRAW0 + T_DRAW * inverseEase(frac);

    let clock = reduce ? T_REST + 0.01 : 0;
    let started = reduce;
    let visible = true;
    let raf = 0;
    let last = performance.now();

    const draw = (dt: number) => {
      const rgb = L.accentRgb;
      const loopS = L.loop > 0 ? Math.max(6, L.loop) : 0;
      const hovering = L.hover !== null;
      if (started && !reduce) {
        const tl = loopS ? clock % loopS : clock;
        const frozen = hovering && tl >= T_REST && (!loopS || tl < loopS - 2.2);
        if (!frozen) clock += dt;
      }
      const t = loopS ? clock % loopS : clock;
      const F = started ? frameAt(t, loopS) : frameAt(0, 0);
      if (reduce) F.breath = 0;

      if (L.morph < 1) L.morph = reduce ? 1 : Math.min(1, L.morph + dt / T_MORPH);
      const mk = easeInOut(L.morph);
      const C = L.curve;
      const canMorph = L.from && L.morph < 1 && L.from.ys.length === C.ys.length;
      const ys = canMorph ? new Float32Array(C.ys.length) : C.ys;
      if (canMorph && L.from) {
        for (let x = 0; x < ys.length; x++) ys[x] = L.from.ys[x] + (C.ys[x] - L.from.ys[x]) * mk;
      }
      const peakX = canMorph && L.from ? L.from.peakX + (C.peakX - L.from.peakX) * mk : C.peakX;
      const lo = canMorph && L.from ? L.from.lo + (C.lo - L.from.lo) * mk : C.lo;
      const hi = canMorph && L.from ? L.from.hi + (C.hi - L.from.hi) * mk : C.hi;

      const { padX, plotW, plotTop, plotBottom } = C;
      const xStart = padX;
      const xEnd = padX + plotW;

      const landed = t >= tLand((peakX - xStart) / Math.max(1, plotW)) && F.dotA > 0.99;
      const wantHover = hovering && (landed || reduce);
      if (L.hover !== null) {
        L.hoverX = reduce ? L.hover : L.hoverX + (L.hover - L.hoverX) * (1 - Math.exp(-dt * 16));
      }
      L.hoverMix = reduce
        ? wantHover
          ? 1
          : 0
        : L.hoverMix + ((wantHover ? 1 : 0) - L.hoverMix) * (1 - Math.exp(-dt * 12));

      // Headline number tween
      if (L.valueT < 1) L.valueT = reduce ? 1 : Math.min(1, L.valueT + dt / 0.8);
      const target = L.valueFrom + (L.value - L.valueFrom) * easeOut(L.valueT);
      const shown = target * F.num;
      L.shownValue = shown;
      if (digitsRef.current) {
        const txt = shown.toLocaleString("en-US", {
          minimumFractionDigits: L.decimals,
          maximumFractionDigits: L.decimals,
        });
        if (digitsRef.current.textContent !== txt) digitsRef.current.textContent = txt;
      }
      if (numRef.current) {
        numRef.current.style.opacity = String(F.numA);
      }
      if (arrowRef.current) {
        arrowRef.current.style.opacity = String(F.arrowA);
        arrowRef.current.style.transform = `scale(${Math.max(0, F.arrow).toFixed(3)})`;
      }

      // Draw crisp CRM canvas
      ctx.setTransform(1, 0, 0, 1, 0, 0);
      ctx.clearRect(0, 0, canvas.width, canvas.height);
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

      // Subtle atmospheric radial emerald/accent glow centered on the peak
      const peakY = curveY(ys, peakX);
      const glowRadius = Math.max(canvasW * 0.34, 180);
      const glowAlpha = 0.08 + 0.04 * F.breath;
      const bgGlow = ctx.createRadialGradient(
        peakX,
        peakY + 12,
        8,
        peakX,
        peakY + 18,
        glowRadius,
      );
      bgGlow.addColorStop(0, rgba(rgb, glowAlpha));
      bgGlow.addColorStop(0.55, rgba(rgb, glowAlpha * 0.35));
      bgGlow.addColorStop(1, rgba(rgb, 0));
      ctx.fillStyle = bgGlow;
      ctx.fillRect(0, 0, canvasW, canvasH);

      // Faint architectural CRM grid fading smoothly toward edges
      if (F.grid > 0.01) {
        const cols = C.n <= 14 ? Math.max(1, C.n - 1) : Math.max(5, Math.round(plotW / 72));
        const rows = 4;
        ctx.save();
        ctx.lineWidth = 1;
        for (let i = 0; i <= cols; i++) {
          const gx = xStart + (plotW * i) / cols;
          const distEdge = Math.min(gx - xStart, xEnd - gx) / (plotW * 0.5);
          const alpha = F.grid * 0.14 * smooth(distEdge + 0.22);
          const vGrad = ctx.createLinearGradient(0, plotTop - 8, 0, plotBottom + 6);
          vGrad.addColorStop(0, "rgba(216, 224, 218, 0)");
          vGrad.addColorStop(0.45, `rgba(208, 215, 208, ${alpha.toFixed(3)})`);
          vGrad.addColorStop(1, `rgba(208, 215, 208, ${(alpha * 1.4).toFixed(3)})`);
          ctx.strokeStyle = vGrad;
          ctx.beginPath();
          ctx.moveTo(Math.round(gx) + 0.5, plotTop - 8);
          ctx.lineTo(Math.round(gx) + 0.5, plotBottom + 4);
          ctx.stroke();
        }
        for (let r = 0; r <= rows; r++) {
          const gy = plotTop + ((plotBottom - plotTop) * r) / rows;
          const rowFade = 0.28 + 0.72 * (r / rows);
          const hGrad = ctx.createLinearGradient(xStart, 0, xEnd, 0);
          hGrad.addColorStop(0, "rgba(208, 215, 208, 0.05)");
          hGrad.addColorStop(0.5, `rgba(208, 215, 208, ${(0.42 * rowFade * F.grid).toFixed(3)})`);
          hGrad.addColorStop(1, "rgba(208, 215, 208, 0.05)");
          ctx.strokeStyle = hGrad;
          ctx.beginPath();
          ctx.moveTo(xStart, Math.round(gy) + 0.5);
          ctx.lineTo(xEnd, Math.round(gy) + 0.5);
          ctx.stroke();
        }
        ctx.restore();
      }

      // Draw progressive curve + soft area fill
      const drawX = xStart + F.draw * plotW;
      if (drawX - xStart > 1) {
        // Soft area gradient under drawn curve
        const areaGrad = ctx.createLinearGradient(0, plotTop, 0, plotBottom + 10);
        areaGrad.addColorStop(0, rgba(rgb, 0.18 + 0.05 * F.breath));
        areaGrad.addColorStop(0.75, rgba(rgb, 0.05));
        areaGrad.addColorStop(1, rgba(rgb, 0));

        ctx.beginPath();
        ctx.moveTo(xStart, plotBottom + 6);
        const startInt = Math.ceil(xStart);
        ctx.lineTo(xStart, curveY(ys, xStart));
        for (let x = startInt; x < drawX; x++) ctx.lineTo(x, ys[x]);
        ctx.lineTo(drawX, curveY(ys, drawX));
        ctx.lineTo(drawX, plotBottom + 6);
        ctx.closePath();
        ctx.fillStyle = areaGrad;
        ctx.fill();

        // Peak-emphasized emerald/accent stroke
        const lineGrad = ctx.createLinearGradient(xStart, 0, xEnd, 0);
        const falloff = Math.max(140, plotW * 0.28);
        const head = 0.95 * (1 - smooth((F.draw - 0.8) / 0.2));
        const activeFocusX = L.hoverMix > 0.05 ? L.hoverX : peakX;
        const stops = 40;
        for (let i = 0; i <= stops; i++) {
          const frac = i / stops;
          const gx = xStart + frac * plotW;
          const peakWeight = Math.exp(-Math.pow(Math.abs(gx - activeFocusX) / falloff, 1.4));
          let a = 0.42 + 0.58 * peakWeight;
          if (head > 0.01 && gx <= drawX + 12) {
            a = Math.max(a, head * Math.exp(-Math.max(0, drawX - gx) / 55));
          }
          lineGrad.addColorStop(frac, rgba(rgb, a));
        }

        ctx.strokeStyle = lineGrad;
        ctx.lineWidth = 2.8;
        ctx.lineCap = "round";
        ctx.lineJoin = "round";
        ctx.beginPath();
        ctx.moveTo(xStart, curveY(ys, xStart));
        for (let x = startInt; x < drawX; x++) ctx.lineTo(x, ys[x]);
        ctx.lineTo(drawX, curveY(ys, drawX));
        ctx.stroke();
      }

      // Vertical hover crosshair + glowing peak/scrub dot
      if (F.dotA > 0.01) {
        const restX = Math.max(xStart, Math.min(xEnd, peakX));
        const baseX = Math.min(drawX, restX);
        const dx = baseX + (L.hoverX - baseX) * L.hoverMix;
        const dy = curveY(ys, dx);

        if (L.hoverMix > 0.02) {
          ctx.save();
          ctx.globalAlpha = L.hoverMix * 0.55;
          ctx.strokeStyle = rgba(rgb, 0.35);
          ctx.lineWidth = 1;
          ctx.setLineDash([3, 3]);
          ctx.beginPath();
          ctx.moveTo(dx, plotTop);
          ctx.lineTo(dx, plotBottom + 4);
          ctx.stroke();
          ctx.restore();
        }

        const sinceLand = t - tLand((restX - xStart) / Math.max(1, plotW));
        const pulse = sinceLand > 0 && sinceLand < 1.0 && !reduce ? sinceLand / 1.0 : -1;

        ctx.save();
        ctx.globalAlpha = F.dotA;
        ctx.translate(dx, dy);
        ctx.scale(F.dotS, F.dotS);
        const boost = pulse >= 0 ? Math.sin(Math.PI * Math.min(1, pulse * 1.5)) : 0;

        // Soft outer glow
        const haloR = 16;
        const hg = ctx.createRadialGradient(0, 0, 0, 0, 0, haloR);
        hg.addColorStop(0, rgba(rgb, 0.32 * (1 + 0.7 * boost)));
        hg.addColorStop(0.55, rgba(rgb, 0.14 * (1 + 0.7 * boost)));
        hg.addColorStop(1, rgba(rgb, 0));
        ctx.fillStyle = hg;
        ctx.beginPath();
        ctx.arc(0, 0, haloR, 0, Math.PI * 2);
        ctx.fill();

        // Landing pulse ring
        if (pulse >= 0) {
          const r = 6 + 15 * easeOut(pulse);
          ctx.strokeStyle = rgba(rgb, 0.5 * (1 - pulse) * (1 - pulse));
          ctx.lineWidth = 1.6 * (1 - pulse) + 0.5;
          ctx.beginPath();
          ctx.arc(0, 0, r, 0, Math.PI * 2);
          ctx.stroke();
        }

        // Crisp white ring + accent core
        ctx.fillStyle = "#FFFFFF";
        ctx.beginPath();
        ctx.arc(0, 0, 6.2, 0, Math.PI * 2);
        ctx.fill();

        ctx.fillStyle = rgba(rgb, 1);
        ctx.beginPath();
        ctx.arc(0, 0, 4.2, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();

        // Hover readout pill anchored cleanly inside horizontal bounds
        const rd = readRef.current;
        if (rd) {
          const safeX = Math.max(76, Math.min(canvasW - 76, dx));
          const above = dy > 56;
          const anchorY = above ? dy - 16 : dy + 16;
          rd.style.opacity = L.hoverMix.toFixed(3);
          rd.style.transform = `translate(${safeX.toFixed(1)}px, ${anchorY.toFixed(1)}px) translate(-50%, ${
            above ? "-100%" : "0%"
          }) scale(${(0.95 + 0.05 * L.hoverMix).toFixed(3)})`;
          if (L.hoverMix > 0.01) {
            const v =
              hi === lo
                ? lo
                : lo + ((plotBottom - dy) / Math.max(1, plotBottom - plotTop)) * (hi - lo);
            const txt = L.fmt
              ? L.fmt(v)
              : `${L.prefix}${Math.round(v).toLocaleString("en-US")}${L.suffix}`;
            if (readValRef.current && readValRef.current.textContent !== txt) {
              readValRef.current.textContent = txt;
            }
            const n = C.n;
            const frac = clamp01((dx - xStart) / Math.max(1, plotW));
            const idx = Math.round(frac * (n - 1));
            const labelIdx = L.labels && L.labels.length > 0 ? Math.min(idx, L.labels.length - 1) : -1;
            const lab = labelIdx >= 0 && L.labels ? L.labels[labelIdx] : "";
            if (readLabRef.current && readLabRef.current.textContent !== lab) {
              readLabRef.current.textContent = lab;
            }
            if (readLabRef.current) readLabRef.current.style.display = lab ? "" : "none";
          }
        }
      }
    };

    const busy = () => {
      if (!started) return false;
      if (reduce) return L.morph < 1 || Math.abs(L.hoverMix - (L.hover !== null ? 1 : 0)) > 0.001;
      return true;
    };

    const tick = () => {
      raf = 0;
      const now = performance.now();
      const dt = Math.min(0.1, Math.max(0, (now - last) / 1000));
      last = now;
      draw(dt);
      if (visible && !document.hidden && busy()) raf = requestAnimationFrame(tick);
    };

    const kick = () => {
      if (!raf && visible && !document.hidden) {
        last = performance.now();
        raf = requestAnimationFrame(tick);
      }
    };
    L.kick = kick;
    draw(0);

    const io = new IntersectionObserver(([e]) => {
      visible = e.isIntersecting;
      if (visible) {
        started = true;
        kick();
      } else if (raf) {
        cancelAnimationFrame(raf);
        raf = 0;
      }
    });
    io.observe(host);
    const onVis = () => {
      if (!document.hidden) kick();
    };
    document.addEventListener("visibilitychange", onVis);
    return () => {
      io.disconnect();
      document.removeEventListener("visibilitychange", onVis);
      if (raf) cancelAnimationFrame(raf);
      L.kick = () => {};
    };
  }, [canvasW, canvasH]);

  // Close dropdown on outside press and Escape
  React.useEffect(() => {
    if (!open) return;
    const down = (e: PointerEvent) => {
      const t = e.target as Node;
      if (menuRef.current?.contains(t) || pillRef.current?.contains(t)) return;
      setOpen(false);
    };
    const key = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        setOpen(false);
        pillRef.current?.focus();
      }
    };
    window.addEventListener("pointerdown", down);
    window.addEventListener("keydown", key);
    return () => {
      window.removeEventListener("pointerdown", down);
      window.removeEventListener("keydown", key);
    };
  }, [open]);

  const choose = (p: string) => {
    setOpen(false);
    if (p === current) return;
    if (period === undefined) setInnerPeriod(p);
    onPeriodChange?.(p);
  };

  const onMove = (e: React.PointerEvent) => {
    const host = hostRef.current;
    if (!host) return;
    const r = host.getBoundingClientRect();
    const C = live.current.curve;
    const rawX = e.clientX - r.left;
    const nx = Math.max(C.padX, Math.min(C.padX + C.plotW, rawX));
    const L = live.current;
    if (L.hover === null && L.hoverMix < 0.02) L.hoverX = nx;
    L.hover = nx;
    L.kick();
  };

  const onLeave = () => {
    live.current.hover = null;
    live.current.kick();
  };

  const finalDigits = value.toLocaleString("en-US", {
    minimumFractionDigits: decimals,
    maximumFractionDigits: decimals,
  });

  const axisTicks = React.useMemo(() => {
    if (!pointLabels || pointLabels.length === 0) return [];
    const w = Math.max(120, Math.round(canvasW));
    const padX = w < 420 ? 26 : 32;
    const plotW = Math.max(40, w - 2 * padX);
    const total = pointLabels.length;

    if (total === 1) {
      return [{ label: pointLabels[0], x: padX + plotW / 2 }];
    }

    let indices: number[];
    if (total <= 8 || (total <= 12 && w >= 460)) {
      indices = pointLabels.map((_, i) => i);
    } else if (total <= 12) {
      indices = pointLabels.map((_, i) => i).filter((i) => i % 2 === 0);
    } else {
      indices = [
        0,
        Math.floor((total - 1) * 0.25),
        Math.floor((total - 1) * 0.5),
        Math.floor((total - 1) * 0.75),
        total - 1,
      ];
    }

    return indices.map((idx) => ({
      label: pointLabels[idx],
      x: padX + (idx / (total - 1)) * plotW,
    }));
  }, [pointLabels, canvasW]);

  return (
    <div
      data-peak-chart=""
      className={cn(
        "w-full rounded-xl border border-[#E8ECE8] bg-white p-5 shadow-[0_1px_3px_rgba(23,28,25,0.03)] select-none",
        className,
      )}
      style={style}
    >
      {/* Card Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-3.5 border-b border-[#EDF0ED]">
        <div
          onClick={onHeaderClick}
          title={headerTooltip}
          className={cn(onHeaderClick ? "cursor-pointer group" : "")}
        >
          <div className="flex items-center gap-2 flex-wrap">
            <h3
              className={cn(
                "text-sm sm:text-base font-semibold text-[#171C19] tracking-tight flex items-center gap-1.5",
                onHeaderClick && "group-hover:text-[#087F5B] transition-colors",
              )}
            >
              <span>{title}</span>
              {onHeaderClick && (
                <ArrowUpRight
                  size={14}
                  className="text-[#9AA19B] group-hover:text-[#087F5B] group-hover:translate-x-0.5 group-hover:-translate-y-0.5 transition-transform"
                />
              )}
            </h3>
            {updatedText && (
              <span className="text-[11px] font-medium text-[#737B75] bg-[#F5F6F4] border border-[#E8ECE8] px-2 py-0.5 rounded-md">
                {updatedText}
              </span>
            )}
          </div>
          {subtitle && <p className="text-xs text-[#737B75] mt-0.5">{subtitle}</p>}
        </div>

        {/* Right Controls: Optional actions + Period Selector */}
        <div className="flex flex-wrap items-center gap-2 self-start sm:self-auto">
          {headerActions}

          <div className="relative">
            <button
              ref={pillRef}
              type="button"
              aria-haspopup="listbox"
              aria-expanded={open}
              onClick={() => setOpen((o) => !o)}
              className="inline-flex items-center gap-2 px-3 py-1.5 rounded-lg bg-[#F5F6F4] hover:bg-[#EAF5EF] border border-[#E8ECE8] hover:border-[#087F5B]/30 text-xs font-medium text-[#171C19] transition-colors cursor-pointer"
            >
              <span>{current}</span>
              <ChevronDown
                size={13}
                className={cn(
                  "text-[#737B75] transition-transform duration-150",
                  open && "rotate-180",
                )}
              />
            </button>

            <div
              ref={menuRef}
              role="listbox"
              aria-label="Period"
              className={cn(
                "absolute right-0 top-[calc(100%+6px)] min-w-[140px] p-1 rounded-xl border border-[#E8ECE8] bg-white shadow-[0_12px_28px_rgba(23,28,25,0.12)] z-20 origin-top-right transition-all duration-150",
                open ? "opacity-100 scale-100 visible" : "opacity-0 scale-95 invisible pointer-events-none",
              )}
            >
              {periods.map((p) => {
                const selected = p === current;
                return (
                  <button
                    key={p}
                    type="button"
                    role="option"
                    aria-selected={selected}
                    onClick={() => choose(p)}
                    className={cn(
                      "flex items-center justify-between w-full px-3 py-1.5 rounded-lg text-xs text-left transition-colors cursor-pointer",
                      selected
                        ? "bg-[#EAF5EF] text-[#075C46] font-semibold"
                        : "text-[#525954] hover:bg-[#F5F6F4] hover:text-[#171C19]",
                    )}
                  >
                    <span>{p}</span>
                    {selected && <Check size={13} className="text-[#087F5B]" />}
                  </button>
                );
              })}
            </div>
          </div>
        </div>
      </div>

      {/* Headline Metric Strip */}
      <div className="flex flex-wrap items-baseline justify-between gap-2 pt-4 pb-1">
        <div
          ref={numRef}
          className="flex items-baseline gap-2.5 flex-wrap"
          style={{ opacity: 0 }}
        >
          <div className="text-2xl sm:text-3xl font-semibold text-[#171C19] tracking-tight font-mono tabular-nums flex items-baseline">
            {valuePrefix && <span className="mr-0.5">{valuePrefix}</span>}
            <span className="relative inline-block">
              <span className="invisible">{finalDigits}</span>
              <span ref={digitsRef} className="absolute right-0 top-0">
                {finalDigits}
              </span>
            </span>
            {valueSuffix && <span className="ml-0.5 text-xl sm:text-2xl">{valueSuffix}</span>}
          </div>

          {caption && (
            <span
              ref={arrowRef}
              className={cn(
                "inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[11px] font-medium border",
                trend === "up"
                  ? "bg-[#EAF5EF] text-[#075C46] border-[#087F5B]/20"
                  : trend === "down"
                  ? "bg-[#FAEEEE] text-[#C44D4D] border-[#C44D4D]/20"
                  : "bg-[#F5F6F4] text-[#737B75] border-[#E8ECE8]",
              )}
              style={{ opacity: 0 }}
            >
              {trend === "up" && <TrendingUp size={12} />}
              {trend === "down" && <TrendingDown size={12} />}
              <span>{caption}</span>
            </span>
          )}
        </div>
      </div>

      {/* Full-Width Interactive Peak Curve Stage */}
      <div
        ref={hostRef}
        className="relative w-full mt-1"
        style={{ height: canvasH }}
      >
        <canvas
          ref={canvasRef}
          aria-hidden
          className="block pointer-events-none"
        />

        {/* Pointer scrub hit surface across full card width */}
        <div
          onPointerMove={onMove}
          onPointerDown={onMove}
          onPointerLeave={onLeave}
          onPointerCancel={onLeave}
          className="absolute inset-0 cursor-crosshair touch-pan-y"
        />

        {/* Floating CRM Hover Readout Tooltip */}
        <div
          ref={readRef}
          aria-hidden
          className="absolute left-0 top-0 pointer-events-none z-10 flex items-baseline gap-2 px-3 py-1.5 rounded-lg bg-white/95 border border-[#E8ECE8] shadow-[0_6px_18px_rgba(23,28,25,0.1)] backdrop-blur-xs whitespace-nowrap"
          style={{ opacity: 0 }}
        >
          <span
            ref={readValRef}
            className="text-xs font-semibold font-mono text-[#171C19] tabular-nums"
          />
          <span ref={readLabRef} className="text-[11px] font-medium text-[#737B75]" />
        </div>
      </div>

      {/* Crisp Axis Labels Aligned Beneath Data Points */}
      {axisTicks.length > 0 && (
        <div className="relative w-full h-5 mt-1.5 text-[11px] font-mono text-[#737B75] select-none">
          {axisTicks.map((tick, idx) => (
            <span
              key={`${idx}-${tick.label}`}
              style={{ left: `${tick.x}px` }}
              className="absolute top-0 -translate-x-1/2 whitespace-nowrap"
            >
              {tick.label}
            </span>
          ))}
        </div>
      )}
    </div>
  );
}

export default PeakChart;
