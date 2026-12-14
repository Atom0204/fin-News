"use client";

import { useMemo, useState } from "react";
import { ChartPoint, ChartRange } from "@/types/dashboard";
import { formatCurrency } from "@/lib/format";

interface StockChartProps {
  points: ChartPoint[];
  previousClose: number;
  currency: string;
  range: ChartRange;
  onRangeChange: (range: ChartRange) => void;
  isLoading: boolean;
}

const RANGES: ChartRange[] = ["1D", "5D", "1M", "6M", "1Y", "5Y"];

export function StockChart({
  points,
  previousClose,
  currency,
  range,
  onRangeChange,
  isLoading,
}: StockChartProps) {
  const [hoverIdx, setHoverIdx] = useState<number | null>(null);

  const stats = useMemo(() => {
    if (points.length === 0) return null;
    const closes = points.map((p) => p.close);
    const minVal = Math.min(...closes);
    const maxVal = Math.max(...closes);
    const first = points[0].close;
    const last = points[points.length - 1].close;
    const isUp = last >= (range === "1D" && previousClose > 0 ? previousClose : first);
    const periodDiff = last - first;
    const periodPct = first > 0 ? (periodDiff / first) * 100 : 0;

    return { minVal, maxVal, first, last, isUp, periodDiff, periodPct };
  }, [points, previousClose, range]);

  const width = 620;
  const height = 220;
  const padX = 8;
  const padY = 14;

  const coords = useMemo(() => {
    if (!stats || points.length < 2) return [];
    const span = stats.maxVal - stats.minVal || 1;
    return points.map((p, i) => {
      const x = padX + (i / (points.length - 1)) * (width - padX * 2);
      const y =
        padY +
        (1 - (p.close - stats.minVal) / span) * (height - padY * 2);
      return { x, y, point: p };
    });
  }, [points, stats]);

  const linePath = useMemo(() => {
    if (coords.length < 2) return "";
    return coords
      .map((c, idx) => `${idx === 0 ? "M" : "L"}${c.x.toFixed(2)},${c.y.toFixed(2)}`)
      .join(" ");
  }, [coords]);

  const areaPath = useMemo(() => {
    if (coords.length < 2) return "";
    const first = coords[0];
    const last = coords[coords.length - 1];
    return `${linePath} L${last.x.toFixed(2)},${height} L${first.x.toFixed(2)},${height} Z`;
  }, [coords, linePath]);

  const strokeColor = stats?.isUp ? "var(--gain)" : "var(--loss)";
  const activePoint =
    hoverIdx !== null && coords[hoverIdx]
      ? coords[hoverIdx]
      : coords[coords.length - 1];

  const updateHoverByClientX = (clientX: number, svgEl: SVGSVGElement) => {
    if (coords.length < 2) return;
    const rect = svgEl.getBoundingClientRect();
    const relX = ((clientX - rect.left) / rect.width) * width;
    let nearest = 0;
    let bestDist = Infinity;
    for (let i = 0; i < coords.length; i++) {
      const d = Math.abs(coords[i].x - relX);
      if (d < bestDist) {
        bestDist = d;
        nearest = i;
      }
    }
    setHoverIdx(nearest);
  };

  const handleMouseMove = (e: React.MouseEvent<SVGSVGElement>) => {
    updateHoverByClientX(e.clientX, e.currentTarget);
  };

  const handleTouchMove = (e: React.TouchEvent<SVGSVGElement>) => {
    if (e.touches.length > 0) {
      updateHoverByClientX(e.touches[0].clientX, e.currentTarget);
    }
  };

  const formatIstDisplay = (point: ChartPoint): string => {
    const d = new Date(point.time);
    if (Number.isNaN(d.getTime())) return point.label;
    if (range === "1D" || range === "5D") {
      return (
        d.toLocaleString("en-IN", {
          timeZone: "Asia/Kolkata",
          month: "short",
          day: "numeric",
          hour: "numeric",
          minute: "2-digit",
          hour12: true,
        }) + " IST"
      );
    }
    return d.toLocaleDateString("en-IN", {
      timeZone: "Asia/Kolkata",
      month: "short",
      day: "numeric",
      year: range === "5Y" ? "2-digit" : undefined,
    });
  };

  const formatAxisTick = (point: ChartPoint): string => {
    const d = new Date(point.time);
    if (Number.isNaN(d.getTime())) return point.label;
    if (range === "1D") {
      return d.toLocaleTimeString("en-IN", {
        timeZone: "Asia/Kolkata",
        hour: "numeric",
        minute: "2-digit",
        hour12: true,
      });
    }
    if (range === "5D") {
      return d.toLocaleString("en-IN", {
        timeZone: "Asia/Kolkata",
        month: "short",
        day: "numeric",
        hour: "numeric",
        hour12: true,
      });
    }
    return d.toLocaleDateString("en-IN", {
      timeZone: "Asia/Kolkata",
      month: "short",
      day: "numeric",
      year: range === "5Y" ? "2-digit" : undefined,
    });
  };

  const axisTicks = useMemo(() => {
    if (points.length < 2) return [];
    const indices =
      points.length <= 4
        ? points.map((_, i) => i)
        : [
            0,
            Math.floor((points.length - 1) / 3),
            Math.floor(((points.length - 1) * 2) / 3),
            points.length - 1,
          ];
    const unique = Array.from(new Set(indices));
    return unique.map((idx) => points[idx]);
  }, [points]);

  return (
    <div className="rounded-xl border border-sand bg-canvas/70 p-3.5">
      {/* Header row */}
      <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-baseline gap-2.5">
          {activePoint ? (
            <>
              <span className="font-mono text-sm font-semibold tabular-nums text-ink">
                {formatCurrency(activePoint.point.close, currency)}
              </span>
              <span className="text-xs text-slate">
                {formatIstDisplay(activePoint.point)}
              </span>
            </>
          ) : (
            <span className="text-xs text-slate">Price History</span>
          )}

          {stats && hoverIdx === null && (
            <span
              className={`font-mono text-xs font-medium tabular-nums ${
                stats.periodDiff >= 0 ? "text-gain" : "text-loss"
              }`}
            >
              ({stats.periodDiff >= 0 ? "+" : ""}
              {stats.periodPct.toFixed(2)}% in {range})
            </span>
          )}
        </div>

        {/* Timeframe buttons */}
        <div className="flex items-center rounded-lg border border-sand bg-surface p-0.5">
          {RANGES.map((r) => (
            <button
              key={r}
              type="button"
              onClick={() => onRangeChange(r)}
              className={`rounded-md px-2.5 py-1.5 font-mono text-[11px] font-semibold transition-colors sm:px-2 sm:py-1 ${
                range === r
                  ? "bg-accent text-accent-fg"
                  : "text-slate hover:text-ink"
              }`}
            >
              {r}
            </button>
          ))}
        </div>
      </div>

      {/* Chart Canvas */}
      <div className="relative h-48 w-full select-none">
        {isLoading ? (
          <div className="flex h-full items-center justify-center rounded-lg bg-muted/50 text-xs text-slate">
            Loading {range} market series...
          </div>
        ) : coords.length < 2 ? (
          <div className="flex h-full items-center justify-center rounded-lg bg-muted/40 text-xs text-slate">
            Historical chart data unavailable for this interval.
          </div>
        ) : (
          <svg
            viewBox={`0 0 ${width} ${height}`}
            preserveAspectRatio="none"
            className="h-full w-full cursor-crosshair touch-pan-y overflow-visible"
            onMouseMove={handleMouseMove}
            onMouseLeave={() => setHoverIdx(null)}
            onTouchStart={handleTouchMove}
            onTouchMove={handleTouchMove}
            onTouchEnd={() => setHoverIdx(null)}
          >
            <defs>
              <linearGradient id="priceAreaGrad" x1="0" y1="0" x2="0" y2="1">
                <stop offset="0%" stopColor={strokeColor} stopOpacity="0.10" />
                <stop offset="100%" stopColor={strokeColor} stopOpacity="0.00" />
              </linearGradient>
            </defs>

            {/* Horizontal reference guides */}
            <line
              x1={padX}
              y1={height * 0.25}
              x2={width - padX}
              y2={height * 0.25}
              stroke="var(--border-sand)"
              strokeDasharray="3 4"
            />
            <line
              x1={padX}
              y1={height * 0.5}
              x2={width - padX}
              y2={height * 0.5}
              stroke="var(--border-sand)"
              strokeDasharray="3 4"
            />
            <line
              x1={padX}
              y1={height * 0.75}
              x2={width - padX}
              y2={height * 0.75}
              stroke="var(--border-sand)"
              strokeDasharray="3 4"
            />

            <path d={areaPath} fill="url(#priceAreaGrad)" />
            <path
              d={linePath}
              fill="none"
              stroke={strokeColor}
              strokeWidth="1.8"
              strokeLinejoin="round"
              strokeLinecap="round"
            />

            {hoverIdx !== null && activePoint && (
              <>
                <line
                  x1={activePoint.x}
                  y1={padY}
                  x2={activePoint.x}
                  y2={height - padY}
                  stroke="var(--text-slate)"
                  strokeWidth="1"
                  strokeDasharray="3 3"
                />
                <circle
                  cx={activePoint.x}
                  cy={activePoint.y}
                  r="4.5"
                  fill={strokeColor}
                  stroke="var(--bg-surface)"
                  strokeWidth="2"
                />
              </>
            )}
          </svg>
        )}
      </div>

      {/* X-Axis Timings (IST) */}
      {axisTicks.length >= 2 && (
        <div className="mt-1.5 flex items-center justify-between border-t border-sand/60 pt-1.5 font-mono text-[10px] text-slate">
          {axisTicks.map((pt, idx) => (
            <span key={pt.time + "-" + idx} className="truncate">
              {formatAxisTick(pt)}
            </span>
          ))}
        </div>
      )}

      {stats && (
        <div className="mt-1.5 flex items-center justify-between font-mono text-[11px] tabular-nums text-slate">
          <span>Low: {formatCurrency(stats.minVal, currency)}</span>
          <span>High: {formatCurrency(stats.maxVal, currency)}</span>
        </div>
      )}
    </div>
  );
}
