import React from 'react';
import type { FuelType, HoveredTankTarget, Tank } from '../../types/station';
import { formatLiters } from '../../utils/summary';

interface TankNodeProps {
  tank: Tank;
  fuelMap: Map<string, FuelType>;
  selected: boolean;
  darkMode: boolean;
  fieldMode: boolean;
  dimmed: boolean;
  focusedCompartmentId: string | null;
  nozzleCountByComp: Map<string, number>;
  onPointerDown: (e: React.PointerEvent<SVGGElement>, tank: Tank) => void;
  onSelectCompartment?: (tank: Tank, compartmentId: string) => void;
  onHoverTank: (target: HoveredTankTarget | null) => void;
}

export const TankNode: React.FC<TankNodeProps> = React.memo(
  ({
    tank,
    fuelMap,
    selected,
    darkMode,
    fieldMode,
    dimmed,
    focusedCompartmentId,
    nozzleCountByComp,
    onPointerDown,
    onSelectCompartment,
    onHoverTank,
  }) => {
    const { x, y, width, height, rotation, compartments, locked } = tank;
    const cx = x + width / 2;
    const cy = y + height / 2;
    const compCount = Math.max(1, compartments.length);
    const segWidth = width / compCount;

    const textCounterRotate = rotation === 180 ? `rotate(180 ${cx} ${cy})` : undefined;

    const bodyBg = darkMode ? '#0F172A' : '#FFFFFF';
    const rimStroke = selected
      ? '#2563EB'
      : darkMode
        ? '#475569'
        : '#334155';
    const labelColor = darkMode ? '#F8FAFC' : '#0F172A';
    const subColor = darkMode ? '#94A3B8' : '#475569';
    const clipId = `tank-clip-${tank.id}`;
    const badgeW = Math.max(42, tank.numero.length * 9 + 14);

    return (
      <g
        transform={`rotate(${rotation} ${cx} ${cy})`}
        style={{
          opacity: dimmed ? 0.2 : 1,
          transition: 'opacity 160ms ease',
          cursor: fieldMode ? 'pointer' : locked ? 'not-allowed' : 'grab',
        }}
        onPointerDown={(e) => onPointerDown(e, tank)}
        onMouseLeave={() => onHoverTank(null)}
      >
        <defs>
          <clipPath id={clipId}>
            <rect x={x} y={y} width={width} height={height} rx={height / 2} ry={height / 2} />
          </clipPath>
        </defs>

        {selected && (
          <rect
            x={x - 5}
            y={y - 5}
            width={width + 10}
            height={height + 10}
            rx={height / 2 + 5}
            ry={height / 2 + 5}
            fill="none"
            stroke="#3B82F6"
            strokeWidth={2}
            strokeDasharray="6 4"
          />
        )}

        <rect
          x={x}
          y={y}
          width={width}
          height={height}
          rx={height / 2}
          ry={height / 2}
          fill={bodyBg}
        />

        <g clipPath={`url(#${clipId})`}>
          {compartments.map((comp, idx) => {
            const fuel = fuelMap.get(comp.combustivelId);
            const color = fuel?.color ?? '#64748B';
            const code = fuel?.code ?? 'N/D';
            const sx = x + idx * segWidth;
            const isCompFocused = focusedCompartmentId === comp.id;
            const compDimmed =
              focusedCompartmentId !== null && focusedCompartmentId !== comp.id;
            const pipeCount = nozzleCountByComp.get(comp.id) ?? 0;

            return (
              <g
                key={comp.id}
                style={{
                  opacity: compDimmed ? 0.35 : 1,
                  transition: 'opacity 150ms ease',
                }}
                onMouseEnter={() =>
                  onHoverTank({ tankId: tank.id, compartmentId: comp.id })
                }
                onClick={(e) => {
                  if (fieldMode && onSelectCompartment) {
                    e.stopPropagation();
                    onSelectCompartment(tank, comp.id);
                  }
                }}
              >
                <rect
                  x={sx}
                  y={y}
                  width={segWidth}
                  height={height}
                  fill={color}
                  fillOpacity={darkMode ? 0.18 : 0.12}
                />

                <rect
                  x={sx}
                  y={y}
                  width={segWidth}
                  height={8}
                  fill={color}
                  fillOpacity={0.95}
                />
                <rect
                  x={sx}
                  y={y + height - 5}
                  width={segWidth}
                  height={5}
                  fill={color}
                  fillOpacity={0.8}
                />

                {isCompFocused && (
                  <rect
                    x={sx + 1}
                    y={y + 1}
                    width={segWidth - 2}
                    height={height - 2}
                    fill="none"
                    stroke={color}
                    strokeWidth={2.5}
                  />
                )}

                {idx > 0 && (
                  <line
                    x1={sx}
                    y1={y}
                    x2={sx}
                    y2={y + height}
                    stroke={darkMode ? '#475569' : '#64748B'}
                    strokeWidth={2}
                    strokeDasharray="4 3"
                  />
                )}

                <g
                  transform={
                    rotation === 180
                      ? `rotate(180 ${sx + segWidth / 2} ${cy})`
                      : undefined
                  }
                >
                  <rect
                    x={sx + segWidth / 2 - 24}
                    y={y + 16}
                    width={48}
                    height={20}
                    rx={6}
                    fill={color}
                  />
                  <text
                    x={sx + segWidth / 2}
                    y={y + 30}
                    textAnchor="middle"
                    fill="#FFFFFF"
                    fontSize={11}
                    fontWeight={700}
                    className="font-mono"
                  >
                    {code}
                  </text>

                  {compCount > 1 && (
                    <text
                      x={sx + segWidth / 2}
                      y={y + 50}
                      textAnchor="middle"
                      fill={labelColor}
                      fontSize={10.5}
                      fontWeight={700}
                      className="font-mono"
                    >
                      {comp.label}
                    </text>
                  )}

                  <text
                    x={sx + segWidth / 2}
                    y={compCount > 1 ? y + 66 : y + 57}
                    textAnchor="middle"
                    fill={labelColor}
                    fontSize={compCount === 3 ? 10 : 11}
                    fontWeight={600}
                    className="font-mono"
                  >
                    {formatLiters(comp.capacidadeLitros)}
                  </text>

                  <text
                    x={sx + segWidth / 2}
                    y={y + height - 11}
                    textAnchor="middle"
                    fill={subColor}
                    fontSize={9}
                    fontWeight={500}
                  >
                    {pipeCount} {pipeCount === 1 ? 'bico' : 'bicos'}
                  </text>
                </g>
              </g>
            );
          })}
        </g>

        <rect
          x={x}
          y={y}
          width={width}
          height={height}
          rx={height / 2}
          ry={height / 2}
          fill="none"
          stroke={rimStroke}
          strokeWidth={selected ? 2.5 : 2}
        />

        <g transform={textCounterRotate}>
          <rect
            x={x + 14}
            y={y - 12}
            width={badgeW}
            height={20}
            rx={6}
            fill={darkMode ? '#1E293B' : '#0F172A'}
            stroke={selected ? '#3B82F6' : darkMode ? '#475569' : '#0F172A'}
            strokeWidth={1}
          />
          <text
            x={x + 14 + badgeW / 2}
            y={y + 2}
            textAnchor="middle"
            fill="#FFFFFF"
            fontSize={11}
            fontWeight={700}
            className="font-mono"
          >
            {tank.numero}
          </text>

          {locked && !fieldMode && (
            <g transform={`translate(${x + width - 26}, ${y - 12})`}>
              <rect width={18} height={18} rx={5} fill="#F59E0B" />
              <path
                d="M6 8V6.5a3 3 0 0 1 6 0V8m-7 0h8v5.5H5V8z"
                fill="none"
                stroke="#0F172A"
                strokeWidth={1.5}
                strokeLinecap="round"
                strokeLinejoin="round"
              />
            </g>
          )}
        </g>
      </g>
    );
  }
);
