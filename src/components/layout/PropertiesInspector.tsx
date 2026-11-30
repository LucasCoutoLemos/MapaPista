import React from 'react';
import { useStationStore } from '../../store/useStationStore';
import { IslandInspector } from './inspector/IslandInspector';
import { PumpInspector } from './inspector/PumpInspector';
import { ReferenceInspector } from './inspector/ReferenceInspector';
import { StationInspector } from './inspector/StationInspector';
import { TankInspector } from './inspector/TankInspector';

export const PropertiesInspector: React.FC = React.memo(() => {
  const selected = useStationStore((s) => s.selected);

  if (!selected) {
    return <StationInspector />;
  }

  switch (selected.type) {
    case 'tank':
      return <TankInspector tankId={selected.id} />;
    case 'pump':
      return (
        <PumpInspector pumpId={selected.id} focusedNozzleId={selected.nozzleId} />
      );
    case 'island':
      return <IslandInspector islandId={selected.id} />;
    case 'reference':
      return <ReferenceInspector referenceId={selected.id} />;
  }
});
