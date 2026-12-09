import React from 'react';
import type { RotationAngle } from '../../../types/station';

const ANGLES: RotationAngle[] = [0, 90, 180, 270];

interface RotationControlProps {
  value: number;
  onChange: (deg: RotationAngle) => void;
}

export const RotationControl: React.FC<RotationControlProps> = ({
  value,
  onChange,
}) => {
  return (
    <div className="grid grid-cols-4 gap-1">
      {ANGLES.map((deg) => (
        <button
          key={deg}
          type="button"
          onClick={() => onChange(deg)}
          className={`rounded-lg border py-1.5 font-mono text-xs font-semibold transition ${
            value === deg
              ? 'border-blue-500 bg-blue-50 text-blue-700 dark:border-blue-500 dark:bg-blue-950/60 dark:text-blue-300'
              : 'border-slate-200 bg-white text-slate-600 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300'
          }`}
        >
          {deg}°
        </button>
      ))}
    </div>
  );
};
