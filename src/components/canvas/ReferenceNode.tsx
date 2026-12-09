import React from 'react';
import {
  EQUIPMENT_CATALOG,
  getEquipmentCanvasSublines,
  isEquipmentReferenceKind,
} from '../../data/equipmentCatalog';
import type { ReferenceElement } from '../../types/station';

interface ReferenceNodeProps {
  item: ReferenceElement;
  selected: boolean;
  darkMode: boolean;
  fieldMode: boolean;
  dimmed: boolean;
  onPointerDown: (e: React.PointerEvent<SVGGElement>, item: ReferenceElement) => void;
  onResizePointerDown: (
    e: React.PointerEvent<SVGRectElement>,
    item: ReferenceElement
  ) => void;
}

interface VariantProps {
  item: ReferenceElement;
  selected: boolean;
  darkMode: boolean;
  counterRotate180?: string;
}

const StoreReference: React.FC<VariantProps> = ({
  item,
  selected,
  darkMode,
  counterRotate180,
}) => {
  const { x, y, width, height, label } = item;
  const cx = x + width / 2;
  const cy = y + height / 2;
  return (
    <>
      <rect
        x={x}
        y={y}
        width={width}
        height={height}
        rx={10}
        fill={darkMode ? '#1E293B' : '#F8FAFC'}
        stroke={selected ? '#3B82F6' : darkMode ? '#475569' : '#64748B'}
        strokeWidth={selected ? 2.5 : 1.75}
      />
      <rect
        x={x + 8}
        y={y + 8}
        width={width - 16}
        height={10}
        rx={3}
        fill={darkMode ? '#334155' : '#E2E8F0'}
      />
      <rect
        x={cx - 28}
        y={y + height - 6}
        width={56}
        height={6}
        rx={2}
        fill={darkMode ? '#64748B' : '#94A3B8'}
      />
      <g transform={counterRotate180}>
        <text
          x={cx}
          y={cy + 5}
          textAnchor="middle"
          fill={darkMode ? '#E2E8F0' : '#1E293B'}
          fontSize={12}
          fontWeight={700}
        >
          {label}
        </text>
      </g>
    </>
  );
};

const StreetReference: React.FC<VariantProps> = ({
  item,
  selected,
  darkMode,
  counterRotate180,
}) => {
  const { x, y, width, height, label } = item;
  const cx = x + width / 2;
  const cy = y + height / 2;
  const boxW = Math.min(360, Math.max(160, label.length * 8.4 + 40));

  return (
    <>
      <rect
        x={x}
        y={y}
        width={width}
        height={height}
        rx={6}
        fill={darkMode ? '#0F172A' : '#334155'}
        stroke={selected ? '#3B82F6' : darkMode ? '#475569' : '#1E293B'}
        strokeWidth={selected ? 2.5 : 1.5}
      />
      {width >= height ? (
        <line
          x1={x + 16}
          y1={cy}
          x2={x + width - 16}
          y2={cy}
          stroke="#FACC15"
          strokeWidth={2.5}
          strokeDasharray="16 12"
        />
      ) : (
        <line
          x1={cx}
          y1={y + 16}
          x2={cx}
          y2={y + height - 16}
          stroke="#FACC15"
          strokeWidth={2.5}
          strokeDasharray="16 12"
        />
      )}
      <g
        transform={
          height > width ? `rotate(-90 ${cx} ${cy})` : counterRotate180
        }
      >
        <rect
          x={cx - boxW / 2}
          y={cy - 12}
          width={boxW}
          height={24}
          rx={6}
          fill={darkMode ? '#1E293B' : '#0F172A'}
          fillOpacity={0.9}
        />
        <text
          x={cx}
          y={cy + 4}
          textAnchor="middle"
          fill="#F8FAFC"
          fontSize={11}
          fontWeight={600}
          letterSpacing="0.03em"
        >
          {label}
        </text>
      </g>
    </>
  );
};

const ArrowReference: React.FC<VariantProps> = ({
  item,
  selected,
  darkMode,
  counterRotate180,
}) => {
  const { x, y, width, height, label } = item;
  const cx = x + width / 2;
  const cy = y + height / 2;
  return (
    <>
      <rect
        x={x}
        y={y}
        width={width}
        height={height}
        rx={8}
        fill={selected ? 'rgba(59, 130, 246, 0.08)' : 'transparent'}
        stroke={selected ? '#3B82F6' : 'transparent'}
        strokeWidth={1.5}
        strokeDasharray="4 3"
      />
      <line
        x1={x + 12}
        y1={cy}
        x2={x + width - 22}
        y2={cy}
        stroke={darkMode ? '#38BDF8' : '#0284C7'}
        strokeWidth={4}
        strokeLinecap="round"
      />
      <polygon
        points={`${x + width - 10},${cy} ${x + width - 28},${cy - 10} ${x + width - 28},${cy + 10}`}
        fill={darkMode ? '#38BDF8' : '#0284C7'}
      />
      <g transform={counterRotate180}>
        <rect
          x={cx - 34}
          y={cy - 19}
          width={68}
          height={16}
          rx={4}
          fill={darkMode ? '#0F172A' : '#FFFFFF'}
          fillOpacity={0.92}
          stroke={darkMode ? '#334155' : '#CBD5E1'}
          strokeWidth={1}
        />
        <text
          x={cx}
          y={cy - 8}
          textAnchor="middle"
          fill={darkMode ? '#E0F2FE' : '#0369A1'}
          fontSize={10}
          fontWeight={700}
        >
          {label}
        </text>
      </g>
    </>
  );
};

const TextReference: React.FC<VariantProps> = ({
  item,
  selected,
  darkMode,
}) => {
  const { x, y, width, height, label } = item;
  return (
    <>
      <rect
        x={x}
        y={y}
        width={width}
        height={height}
        rx={8}
        fill={darkMode ? '#0F172A' : '#FFFBEB'}
        fillOpacity={0.94}
        stroke={selected ? '#3B82F6' : darkMode ? '#475569' : '#F59E0B'}
        strokeWidth={selected ? 2 : 1.25}
        strokeDasharray={selected ? undefined : '5 3'}
      />
      <foreignObject
        x={x + 10}
        y={y + 8}
        width={Math.max(20, width - 20)}
        height={Math.max(20, height - 16)}
      >
        <div
          style={{
            width: '100%',
            height: '100%',
            overflow: 'hidden',
            fontSize: '11px',
            lineHeight: '1.35',
            fontWeight: 500,
            color: darkMode ? '#E2E8F0' : '#451A03',
            display: 'flex',
            alignItems: 'center',
            wordBreak: 'break-word',
          }}
        >
          {label}
        </div>
      </foreignObject>
    </>
  );
};

const EquipmentReference: React.FC<VariantProps> = ({
  item,
  selected,
  darkMode,
  counterRotate180,
}) => {
  if (!isEquipmentReferenceKind(item.kind)) return null;
  const spec = EQUIPMENT_CATALOG[item.kind];
  const { id, x, y, width, height, label, metadata } = item;
  const sublines = getEquipmentCanvasSublines(item.kind, metadata);
  const clipId = `eq-clip-${id}`;
  const badgeW = Math.max(30, spec.shortBadge.length * 6.5 + 10);

  return (
    <>
      <defs>
        <clipPath id={clipId}>
          <rect x={x + 6} y={y + 3} width={Math.max(20, width - 10)} height={Math.max(20, height - 6)} rx={6} />
        </clipPath>
      </defs>
      <rect
        x={x}
        y={y}
        width={width}
        height={height}
        rx={8}
        fill={darkMode ? '#0F172A' : '#FFFFFF'}
        stroke={selected ? '#3B82F6' : darkMode ? '#334155' : '#94A3B8'}
        strokeWidth={selected ? 2.5 : 1.6}
      />
      <rect
        x={x}
        y={y}
        width={5.5}
        height={height}
        rx={2.5}
        fill={spec.accentColor}
      />
      <g clipPath={`url(#${clipId})`} transform={counterRotate180}>
        <rect
          x={x + 11}
          y={y + 8}
          width={badgeW}
          height={15}
          rx={4}
          fill={spec.accentColor}
        />
        <text
          x={x + 11 + badgeW / 2}
          y={y + 18.5}
          textAnchor="middle"
          fill="#FFFFFF"
          fontSize={8.5}
          fontWeight={700}
          style={{ fontFamily: "'JetBrains Mono', Consolas, monospace" }}
        >
          {spec.shortBadge}
        </text>
        <text
          x={x + 16 + badgeW}
          y={y + 19}
          fill={darkMode ? '#F1F5F9' : '#0F172A'}
          fontSize={11}
          fontWeight={700}
        >
          {label}
        </text>

        {sublines.length > 0 ? (
          sublines.map((line, idx) => (
            <text
              key={idx}
              x={x + 11}
              y={y + 35 + idx * 13}
              fill={darkMode ? '#CBD5E1' : '#334155'}
              fontSize={9.5}
              fontWeight={600}
              style={{ fontFamily: "'JetBrains Mono', Consolas, monospace" }}
            >
              {line}
            </text>
          ))
        ) : (
          <text
            x={x + 11}
            y={y + 37}
            fill={darkMode ? '#64748B' : '#94A3B8'}
            fontSize={9}
            fontWeight={500}
          >
            {spec.detail}
          </text>
        )}
      </g>
    </>
  );
};

export const ReferenceNode: React.FC<ReferenceNodeProps> = React.memo(
  ({
    item,
    selected,
    darkMode,
    fieldMode,
    dimmed,
    onPointerDown,
    onResizePointerDown,
  }) => {
    const { x, y, width, height, rotation, kind, locked } = item;
    const cx = x + width / 2;
    const cy = y + height / 2;
    const counterRotate180 =
      Math.abs(((rotation % 360) + 360) % 360 - 180) < 1
        ? `rotate(180 ${cx} ${cy})`
        : undefined;

    return (
      <g
        transform={`rotate(${rotation} ${cx} ${cy})`}
        style={{
          opacity: dimmed ? 0.25 : 1,
          transition: 'opacity 160ms ease',
          cursor: fieldMode ? 'default' : locked ? 'not-allowed' : 'grab',
        }}
        onPointerDown={(e) => onPointerDown(e, item)}
      >
        {kind === 'store' && (
          <StoreReference
            item={item}
            selected={selected}
            darkMode={darkMode}
            counterRotate180={counterRotate180}
          />
        )}
        {kind === 'street' && (
          <StreetReference
            item={item}
            selected={selected}
            darkMode={darkMode}
            counterRotate180={counterRotate180}
          />
        )}
        {kind === 'arrow' && (
          <ArrowReference
            item={item}
            selected={selected}
            darkMode={darkMode}
            counterRotate180={counterRotate180}
          />
        )}
        {kind === 'text' && (
          <TextReference
            item={item}
            selected={selected}
            darkMode={darkMode}
          />
        )}
        {isEquipmentReferenceKind(kind) && (
          <EquipmentReference
            item={item}
            selected={selected}
            darkMode={darkMode}
            counterRotate180={counterRotate180}
          />
        )}

        {locked && !fieldMode && (
          <g transform={`translate(${x + width - 22}, ${y + 6})`}>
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
              onResizePointerDown(e, item);
            }}
          />
        )}
      </g>
    );
  }
);
