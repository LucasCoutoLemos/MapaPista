import React from 'react';
import type { FuelType, Pump, Tank } from '../../types/station';
import { getNozzleLocalRect, getPumpDimensions } from '../../utils/geometry';
import { resolveNozzleFuel } from '../../utils/summary';

interface PumpNodeProps {
  pump: Pump;
  tankMap: Map<string, Tank>;
  fuelMap: Map<string, FuelType>;
  selected: boolean;
  selectedNozzleId?: string;
  darkMode: boolean;
  fieldMode: boolean;
  showLogicalAddresses: boolean;
  focusActive: boolean;
  highlightedNozzleIds: Set<string>;
  onPointerDown: (e: React.PointerEvent<SVGGElement>, pump: Pump) => void;
  onSelectNozzle: (
    e: React.PointerEvent<SVGGElement>,
    pump: Pump,
    nozzleId: string
  ) => void;
  onHoverNozzle: (nozzleId: string | null) => void;
}

export const PumpNode: React.FC<PumpNodeProps> = React.memo(
  ({
    pump,
    tankMap,
    fuelMap,
    selected,
    selectedNozzleId,
    darkMode,
    fieldMode,
    showLogicalAddresses,
    focusActive,
    highlightedNozzleIds,
    onPointerDown,
    onSelectNozzle,
    onHoverNozzle,
  }) => {
    const { width, height, hasSideA, hasSideB } = getPumpDimensions(pump);
    const { x, y, rotation, locked } = pump;
    const cx = x + width / 2;
    const cy = y + height / 2;

    const chassisFill = darkMode ? '#0F172A' : '#FFFFFF';
    const chassisStroke = selected
      ? '#3B82F6'
      : darkMode
        ? '#64748B'
        : '#334155';
    const headerBg = darkMode ? '#1E293B' : '#F8FAFC';
    const titleColor = darkMode ? '#F8FAFC' : '#0F172A';
    const subColor = darkMode ? '#94A3B8' : '#64748B';

    const anyNozzleHighlighted =
      !focusActive || pump.nozzles.some((n) => highlightedNozzleIds.has(n.id));

    return (
      <g
        transform={`rotate(${rotation} ${cx} ${cy})`}
        style={{
          opacity: focusActive && !anyNozzleHighlighted ? 0.25 : 1,
          transition: 'opacity 160ms ease',
          cursor: fieldMode ? 'pointer' : locked ? 'not-allowed' : 'grab',
        }}
        onPointerDown={(e) => onPointerDown(e, pump)}
      >
        {selected && (
          <rect
            x={x - 5}
            y={y - 5}
            width={width + 10}
            height={height + 10}
            rx={14}
            ry={14}
            fill="none"
            stroke="#3B82F6"
            strokeWidth={2}
            strokeDasharray="5 3"
          />
        )}

        <rect
          x={x}
          y={y}
          width={width}
          height={height}
          rx={10}
          ry={10}
          fill={chassisFill}
          stroke={chassisStroke}
          strokeWidth={selected ? 2.2 : 1.75}
        />

        <rect
          x={x + 4}
          y={hasSideA ? y + 40 : y + 10}
          width={width - 8}
          height={hasSideA && hasSideB ? height - 80 : height - 48}
          rx={6}
          fill={headerBg}
          stroke={darkMode ? '#334155' : '#E2E8F0'}
          strokeWidth={1}
        />

        {pump.mostrarLados && hasSideA && (
          <g
            transform={
              rotation === 180 ? `rotate(180 ${cx} ${y - 9})` : undefined
            }
          >
            <rect
              x={cx - 24}
              y={y - 16}
              width={48}
              height={14}
              rx={4}
              fill={darkMode ? '#334155' : '#0F172A'}
            />
            <text
              x={cx}
              y={y - 6}
              textAnchor="middle"
              fill="#FFFFFF"
              fontSize={8.5}
              fontWeight={700}
              letterSpacing="0.06em"
            >
              LADO A
            </text>
          </g>
        )}

        {pump.mostrarLados && hasSideB && (
          <g
            transform={
              rotation === 180 ? `rotate(180 ${cx} ${y + height + 9})` : undefined
            }
          >
            <rect
              x={cx - 24}
              y={y + height + 2}
              width={48}
              height={14}
              rx={4}
              fill={darkMode ? '#334155' : '#0F172A'}
            />
            <text
              x={cx}
              y={y + height + 12}
              textAnchor="middle"
              fill="#FFFFFF"
              fontSize={8.5}
              fontWeight={700}
              letterSpacing="0.06em"
            >
              LADO B
            </text>
          </g>
        )}

        <g
          transform={
            rotation === 180
              ? `rotate(180 ${cx} ${hasSideA && hasSideB ? cy : hasSideA ? y + height - 20 : y + 20})`
              : undefined
          }
        >
          <text
            x={cx}
            y={
              hasSideA && hasSideB
                ? pump.modelo
                  ? cy - 2
                  : cy + 4
                : hasSideA
                  ? y + height - 20
                  : y + 24
            }
            textAnchor="middle"
            fill={titleColor}
            fontSize={12}
            fontWeight={700}
          >
            {pump.numero}
          </text>
          {pump.modelo && (
            <text
              x={cx}
              y={hasSideA && hasSideB ? cy + 11 : hasSideA ? y + height - 8 : y + 36}
              textAnchor="middle"
              fill={subColor}
              fontSize={8.5}
              fontWeight={500}
            >
              {pump.modelo.length > 22 ? `${pump.modelo.slice(0, 21)}…` : pump.modelo}
            </text>
          )}
        </g>

        {locked && !fieldMode && (
          <g transform={`translate(${x + width - 22}, ${y + height / 2 - 9})`}>
            <rect width={16} height={16} rx={4} fill="#F59E0B" />
            <path
              d="M5 7V5.8a3 3 0 0 1 6 0V7m-7 0h8v5H4V7z"
              fill="none"
              stroke="#0F172A"
              strokeWidth={1.4}
              strokeLinecap="round"
              strokeLinejoin="round"
            />
          </g>
        )}

        {pump.nozzles.map((nozzle) => {
          const localRect = getNozzleLocalRect(pump, nozzle);
          const nx = x + localRect.x;
          const ny = y + localRect.y;
          const nw = localRect.width;
          const nh = localRect.height;

          const resolved = resolveNozzleFuel(nozzle, tankMap, fuelMap);
          const fuelColor = resolved.fuel?.color ?? '#94A3B8';
          const fuelCode = resolved.fuel?.code ?? '—';
          const isLinked = Boolean(resolved.tank);
          const isNozzleSelected = selectedNozzleId === nozzle.id;
          const isDimmed = focusActive && !highlightedNozzleIds.has(nozzle.id);

          return (
            <g
              key={nozzle.id}
              style={{
                opacity: isDimmed ? 0.25 : 1,
                transition: 'opacity 150ms ease',
                cursor: 'pointer',
              }}
              onPointerDown={(e) => onSelectNozzle(e, pump, nozzle.id)}
              onMouseEnter={() => onHoverNozzle(nozzle.id)}
              onMouseLeave={() => onHoverNozzle(null)}
            >
              <rect
                x={nx}
                y={ny}
                width={nw}
                height={nh}
                rx={6}
                fill={darkMode ? '#1E293B' : '#FFFFFF'}
                stroke={
                  isNozzleSelected
                    ? '#2563EB'
                    : isLinked
                      ? fuelColor
                      : darkMode
                        ? '#475569'
                        : '#CBD5E1'
                }
                strokeWidth={isNozzleSelected ? 2.4 : 1.4}
                strokeDasharray={isLinked ? undefined : '3 2'}
              />

              <rect
                x={nx}
                y={nozzle.lado === 'A' ? ny : ny + nh - 5}
                width={nw}
                height={5}
                rx={2}
                fill={fuelColor}
              />

              <g
                transform={
                  rotation === 180
                    ? `rotate(180 ${nx + nw / 2} ${ny + nh / 2})`
                    : undefined
                }
              >
                <text
                  x={nx + 7}
                  y={ny + (nozzle.lado === 'A' ? 18 : 15)}
                  fill={titleColor}
                  fontSize={11}
                  fontWeight={700}
                  className="font-mono"
                >
                  {nozzle.numeroFisico || '--'}
                </text>

                <rect
                  x={nx + nw - 28}
                  y={ny + (nozzle.lado === 'A' ? 8 : 5)}
                  width={24}
                  height={13}
                  rx={3.5}
                  fill={fuelColor}
                  fillOpacity={isLinked ? 0.95 : 0.4}
                />
                <text
                  x={nx + nw - 16}
                  y={ny + (nozzle.lado === 'A' ? 17.5 : 14.5)}
                  textAnchor="middle"
                  fill="#FFFFFF"
                  fontSize={8}
                  fontWeight={700}
                  className="font-mono"
                >
                  {fuelCode.slice(0, 4)}
                </text>

                {showLogicalAddresses && nozzle.enderecoLogico && (
                  <text
                    x={nx + nw / 2}
                    y={ny + (nozzle.lado === 'A' ? 27 : 23)}
                    textAnchor="middle"
                    fill={subColor}
                    fontSize={8.5}
                    fontWeight={600}
                    className="font-mono"
                  >
                    [{nozzle.enderecoLogico.toUpperCase()}]
                  </text>
                )}
              </g>
            </g>
          );
        })}
      </g>
    );
  }
);
