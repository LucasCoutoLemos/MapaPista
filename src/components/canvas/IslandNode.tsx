import React from 'react';
import type { Island } from '../../types/station';

interface IslandNodeProps {
  island: Island;
  selected: boolean;
  darkMode: boolean;
  fieldMode: boolean;
  dimmed: boolean;
  onPointerDown: (e: React.PointerEvent<SVGGElement>, island: Island) => void;
  onResizePointerDown: (
    e: React.PointerEvent<SVGRectElement>,
    island: Island
  ) => void;
}

export const IslandNode: React.FC<IslandNodeProps> = React.memo(
  ({
    island,
    selected,
    darkMode,
    fieldMode,
    dimmed,
    onPointerDown,
    onResizePointerDown,
  }) => {
    const { x, y, width, height, rotation, label, locked } = island;
    const cx = x + width / 2;
    const cy = y + height / 2;

    const fill = darkMode ? '#1E293B' : '#F1F5F9';
    const stroke = selected
      ? '#3B82F6'
      : darkMode
        ? '#475569'
        : '#94A3B8';
    const innerStroke = darkMode ? '#334155' : '#CBD5E1';
    const textColor = darkMode ? '#CBD5E1' : '#334155';
    const labelW = Math.max(58, label.length * 7.2 + 16);

    return (
      <g
        transform={`rotate(${rotation} ${cx} ${cy})`}
        style={{
          opacity: dimmed ? 0.25 : 1,
          transition: 'opacity 160ms ease',
          cursor: fieldMode ? 'default' : locked ? 'not-allowed' : 'grab',
        }}
        onPointerDown={(e) => onPointerDown(e, island)}
      >
        <rect
          x={x}
          y={y}
          width={width}
          height={height}
          rx={24}
          ry={24}
          fill={fill}
          fillOpacity={darkMode ? 0.72 : 0.85}
          stroke={stroke}
          strokeWidth={selected ? 2.5 : 1.75}
        />

        <rect
          x={x + 8}
          y={y + 8}
          width={Math.max(16, width - 16)}
          height={Math.max(16, height - 16)}
          rx={18}
          ry={18}
          fill="none"
          stroke={innerStroke}
          strokeWidth={1.25}
          strokeDasharray="6 4"
        />

        {[
          [x + 18, y + 18],
          [x + width - 18, y + 18],
          [x + 18, y + height - 18],
          [x + width - 18, y + height - 18],
        ].map(([bx, by], idx) => (
          <circle
            key={idx}
            cx={bx}
            cy={by}
            r={3.5}
            fill={darkMode ? '#64748B' : '#94A3B8'}
          />
        ))}

        <g
          transform={
            rotation === 180 ? `rotate(180 ${x + 56} ${y + 20})` : undefined
          }
        >
          <rect
            x={x + 22}
            y={y + 10}
            width={labelW}
            height={20}
            rx={6}
            fill={darkMode ? '#0F172A' : '#FFFFFF'}
            stroke={innerStroke}
            strokeWidth={1}
          />
          <text
            x={x + 22 + labelW / 2}
            y={y + 24}
            textAnchor="middle"
            fill={textColor}
            fontSize={11}
            fontWeight={700}
          >
            {label}
          </text>
        </g>

        {locked && !fieldMode && (
          <g transform={`translate(${x + width - 30}, ${y + 10})`}>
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

        {selected && !locked && !fieldMode && (
          <rect
            x={x + width - 7}
            y={y + height - 7}
            width={14}
            height={14}
            rx={3}
            fill="#3B82F6"
            stroke="#FFFFFF"
            strokeWidth={2}
            style={{ cursor: 'nwse-resize' }}
            onPointerDown={(e) => {
              e.stopPropagation();
              onResizePointerDown(e, island);
            }}
          />
        )}
      </g>
    );
  }
);
