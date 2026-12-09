import React from 'react';
import type { FuelType, PipeStyle, Pump, Tank } from '../../types/station';
import {
  buildPipePath,
  getNozzleWorldAnchor,
  getTankCompartmentWorldAnchor,
} from '../../utils/geometry';
import { resolveNozzleFuel } from '../../utils/summary';

interface PipeConnectionsProps {
  tankMap: Map<string, Tank>;
  pumps: Pump[];
  fuelMap: Map<string, FuelType>;
  pipeStyle: PipeStyle;
  showAllConnections: boolean;
  focusActive: boolean;
  highlightedNozzleIds: Set<string>;
  darkMode: boolean;
}

interface PipeSegment {
  id: string;
  d: string;
  color: string;
  start: { x: number; y: number };
  end: { x: number; y: number };
  isHighlighted: boolean;
}

export const PipeConnections: React.FC<PipeConnectionsProps> = React.memo(
  ({
    tankMap,
    pumps,
    fuelMap,
    pipeStyle,
    showAllConnections,
    focusActive,
    highlightedNozzleIds,
    darkMode,
  }) => {
    if (!showAllConnections && !focusActive) {
      return null;
    }

    const segments: PipeSegment[] = [];
    const haloColor = darkMode ? '#020617' : '#FFFFFF';

    let globalIndex = 0;
    for (const pump of pumps) {
      for (const nozzle of pump.nozzles) {
        const resolved = resolveNozzleFuel(nozzle, tankMap, fuelMap);
        if (!resolved.tank) continue;

        const isHighlighted = !focusActive || highlightedNozzleIds.has(nozzle.id);
        if (!showAllConnections && !highlightedNozzleIds.has(nozzle.id)) {
          continue;
        }

        const endAnchor = getNozzleWorldAnchor(pump, nozzle);
        const startAnchor = getTankCompartmentWorldAnchor(
          resolved.tank,
          resolved.compartment?.id ?? null,
          endAnchor
        );

        const laneOffset = ((globalIndex % 5) - 2) * 8;
        globalIndex += 1;

        const d = buildPipePath(startAnchor, endAnchor, pipeStyle, laneOffset);
        segments.push({
          id: `${pump.id}-${nozzle.id}`,
          d,
          color: resolved.fuel?.color ?? '#64748B',
          start: startAnchor,
          end: endAnchor,
          isHighlighted,
        });
      }
    }

    const ordered = [...segments].sort((a, b) =>
      a.isHighlighted === b.isHighlighted ? 0 : a.isHighlighted ? 1 : -1
    );

    return (
      <g style={{ pointerEvents: 'none' }}>
        {ordered.map((seg) => {
          const opacity = focusActive ? (seg.isHighlighted ? 1 : 0.12) : 0.85;
          const strokeWidth = focusActive && seg.isHighlighted ? 3.5 : 2.3;

          return (
            <g
              key={seg.id}
              style={{ opacity, transition: 'opacity 160ms ease' }}
            >
              <path
                d={seg.d}
                fill="none"
                stroke={haloColor}
                strokeWidth={strokeWidth + 3}
                strokeLinecap="round"
                strokeLinejoin="round"
                strokeOpacity={0.85}
              />

              <path
                d={seg.d}
                fill="none"
                stroke={seg.color}
                strokeWidth={strokeWidth}
                strokeLinecap="round"
                strokeLinejoin="round"
              />

              {focusActive && seg.isHighlighted && (
                <path
                  d={seg.d}
                  fill="none"
                  stroke="#FFFFFF"
                  strokeOpacity={0.75}
                  strokeWidth={1.6}
                  strokeDasharray="6 6"
                  strokeLinecap="round"
                  className="animate-pipe-flow"
                />
              )}

              <circle
                cx={seg.start.x}
                cy={seg.start.y}
                r={focusActive && seg.isHighlighted ? 4.5 : 3.5}
                fill={seg.color}
                stroke={haloColor}
                strokeWidth={1.5}
              />
              <circle
                cx={seg.end.x}
                cy={seg.end.y}
                r={focusActive && seg.isHighlighted ? 4 : 3}
                fill={seg.color}
                stroke={haloColor}
                strokeWidth={1.5}
              />
            </g>
          );
        })}
      </g>
    );
  }
);
