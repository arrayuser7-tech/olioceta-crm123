"use client";

import * as React from "react";
import { motion, AnimatePresence } from "framer-motion";
import { cn } from "@/lib/utils";

export interface DonutChartSegment {
  value: number;
  color: string;
  label: string;
  [key: string]: unknown;
}

export interface DonutChartProps extends React.HTMLAttributes<HTMLDivElement> {
  data: DonutChartSegment[];
  totalValue?: number;
  size?: number;
  strokeWidth?: number;
  animationDuration?: number;
  animationDelayPerSegment?: number;
  highlightOnHover?: boolean;
  activeSegmentLabel?: string | null;
  centerContent?: React.ReactNode;
  onSegmentHover?: (segment: DonutChartSegment | null) => void;
  onSegmentClick?: (segment: DonutChartSegment) => void;
}

function polarToCartesian(cx: number, cy: number, r: number, angleRad: number) {
  return {
    x: cx + r * Math.sin(angleRad),
    y: cy - r * Math.cos(angleRad),
  };
}

function describeArc(
  cx: number,
  cy: number,
  r: number,
  startAngle: number,
  endAngle: number,
): string {
  const sweep = endAngle - startAngle;
  if (sweep <= 0) return "";
  const clampedEnd = sweep >= Math.PI * 2 ? startAngle + Math.PI * 1.9999 : endAngle;
  const start = polarToCartesian(cx, cy, r, startAngle);
  const end = polarToCartesian(cx, cy, r, clampedEnd);
  const largeArcFlag = clampedEnd - startAngle > Math.PI ? 1 : 0;
  return `M ${start.x.toFixed(3)} ${start.y.toFixed(3)} A ${r.toFixed(3)} ${r.toFixed(3)} 0 ${largeArcFlag} 1 ${end.x.toFixed(3)} ${end.y.toFixed(3)}`;
}

const DonutChart = React.forwardRef<HTMLDivElement, DonutChartProps>(
  (
    {
      data,
      totalValue: propTotalValue,
      size = 200,
      strokeWidth = 22,
      animationDuration = 0.85,
      animationDelayPerSegment = 0.05,
      highlightOnHover = true,
      activeSegmentLabel,
      centerContent,
      onSegmentHover,
      onSegmentClick,
      className,
      ...props
    },
    ref,
  ) => {
    const [hoveredLabel, setHoveredLabel] = React.useState<string | null>(null);
    const activeLabel = activeSegmentLabel !== undefined ? activeSegmentLabel : hoveredLabel;

    const nonZeroSegments = React.useMemo(
      () => data.filter((segment) => Number(segment.value) > 0),
      [data],
    );

    const internalTotalValue = React.useMemo(
      () =>
        propTotalValue ??
        nonZeroSegments.reduce((sum, segment) => sum + Number(segment.value || 0), 0),
      [nonZeroSegments, propTotalValue],
    );

    const cx = size / 2;
    const cy = size / 2;
    const radius = Math.max(12, size / 2 - strokeWidth / 2);
    const circumference = 2 * Math.PI * radius;

    const arcSegments = React.useMemo(() => {
      if (internalTotalValue <= 0 || nonZeroSegments.length === 0) return [];
      const multi = nonZeroSegments.length > 1;
      const capInsetRad = (strokeWidth / 2 + 2.5) / radius;
      let cumulativeAngle = 0;

      return nonZeroSegments.map((segment, index) => {
        const val = Number(segment.value) || 0;
        const rawSweep = (val / internalTotalValue) * Math.PI * 2;
        const rawStart = cumulativeAngle;
        const rawEnd = cumulativeAngle + rawSweep;
        cumulativeAngle = rawEnd;

        const inset = multi
          ? rawSweep > capInsetRad * 2 + 0.04
            ? capInsetRad
            : rawSweep * 0.35
          : 0;
        const visStart = rawStart + inset;
        const visEnd = Math.max(visStart + 0.015, rawEnd - inset);

        return {
          segment,
          index,
          isFullCircle: !multi && rawSweep >= Math.PI * 1.99,
          visPath: describeArc(cx, cy, radius, visStart, visEnd),
          hitPath: describeArc(cx, cy, radius, rawStart, rawEnd),
        };
      });
    }, [nonZeroSegments, internalTotalValue, cx, cy, radius, strokeWidth]);

    const handleEnter = (segment: DonutChartSegment) => {
      setHoveredLabel(segment.label);
      onSegmentHover?.(segment);
    };

    const handleLeave = () => {
      setHoveredLabel(null);
      onSegmentHover?.(null);
    };

    return (
      <div
        ref={ref}
        className={cn("relative flex items-center justify-center shrink-0 select-none", className)}
        style={{ width: size, height: size }}
        onMouseLeave={handleLeave}
        {...props}
      >
        <svg
          width={size}
          height={size}
          viewBox={`0 0 ${size} ${size}`}
          className="overflow-visible"
        >
          {/* Base background ring */}
          <circle
            cx={cx}
            cy={cy}
            r={radius}
            fill="none"
            stroke="#EDF0ED"
            strokeWidth={strokeWidth}
            pointerEvents="none"
          />

          {/* Data Segments rendered as true geometric arcs so hit areas never overlap */}
          <AnimatePresence>
            {arcSegments.map(({ segment, index, isFullCircle, visPath, hitPath }) => {
              const isActive = activeLabel === segment.label;
              const isDimmed = activeLabel !== null && activeLabel !== undefined && !isActive;
              const interactive = Boolean(highlightOnHover || onSegmentClick);

              if (isFullCircle) {
                return (
                  <motion.circle
                    key={segment.label || index}
                    cx={cx}
                    cy={cy}
                    r={radius}
                    fill="none"
                    stroke={segment.color}
                    strokeWidth={isActive && highlightOnHover ? strokeWidth + 3 : strokeWidth}
                    strokeDasharray={`${circumference} ${circumference}`}
                    pointerEvents="stroke"
                    initial={{ opacity: 0, strokeDashoffset: circumference }}
                    animate={{
                      opacity: isDimmed ? 0.38 : 1,
                      strokeDashoffset: 0,
                    }}
                    transition={{
                      opacity: { duration: 0.2 },
                      strokeDashoffset: { duration: animationDuration, ease: "easeOut" },
                    }}
                    className={cn(interactive && "cursor-pointer")}
                    style={{
                      transformBox: "fill-box",
                      transformOrigin: "center",
                      filter:
                        isActive && highlightOnHover
                          ? `drop-shadow(0px 0px 6px ${segment.color}66)`
                          : "none",
                      transform: isActive && highlightOnHover ? "scale(1.025)" : "scale(1)",
                      transition:
                        "filter 0.2s ease-out, transform 0.2s ease-out, stroke-width 0.18s ease-out",
                    }}
                    onMouseEnter={() => handleEnter(segment)}
                    onMouseLeave={handleLeave}
                    onClick={() => onSegmentClick?.(segment)}
                  />
                );
              }

              return (
                <g key={segment.label || index}>
                  {/* Visible rounded-cap arc */}
                  <motion.path
                    d={visPath}
                    fill="none"
                    stroke={segment.color}
                    strokeWidth={isActive && highlightOnHover ? strokeWidth + 3 : strokeWidth}
                    strokeLinecap="round"
                    pointerEvents="none"
                    initial={{ opacity: 0, pathLength: 0 }}
                    animate={{
                      opacity: isDimmed ? 0.38 : 1,
                      pathLength: 1,
                    }}
                    transition={{
                      opacity: {
                        duration: 0.2,
                        delay: activeLabel ? 0 : index * animationDelayPerSegment,
                      },
                      pathLength: {
                        duration: animationDuration,
                        delay: index * animationDelayPerSegment,
                        ease: "easeOut",
                      },
                    }}
                    style={{
                      transformOrigin: `${cx}px ${cy}px`,
                      filter:
                        isActive && highlightOnHover
                          ? `drop-shadow(0px 0px 6px ${segment.color}66)`
                          : "none",
                      transform: isActive && highlightOnHover ? "scale(1.025)" : "scale(1)",
                      transition:
                        "filter 0.2s ease-out, transform 0.2s ease-out, stroke-width 0.18s ease-out",
                    }}
                  />

                  {/* Sector-exact transparent stroke hit target matching [rawStart, rawEnd] */}
                  <path
                    d={hitPath}
                    fill="none"
                    stroke="transparent"
                    strokeWidth={strokeWidth + 8}
                    strokeLinecap="butt"
                    pointerEvents="stroke"
                    className={cn(interactive && "cursor-pointer")}
                    onMouseEnter={() => handleEnter(segment)}
                    onMouseLeave={handleLeave}
                    onClick={() => onSegmentClick?.(segment)}
                  />
                </g>
              );
            })}
          </AnimatePresence>
        </svg>

        {/* Center Content */}
        {centerContent && (
          <div
            className="absolute flex flex-col items-center justify-center pointer-events-none text-center"
            style={{
              width: Math.max(60, size - strokeWidth * 2.5),
              height: Math.max(60, size - strokeWidth * 2.5),
            }}
          >
            {centerContent}
          </div>
        )}
      </div>
    );
  },
);

DonutChart.displayName = "DonutChart";

export { DonutChart };
export default DonutChart;
