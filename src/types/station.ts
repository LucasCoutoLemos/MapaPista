export type RotationAngle = 0 | 90 | 180 | 270;

export interface FuelType {
  id: string;
  code: string;
  name: string;
  color: string;
}

export interface TankCompartment {
  id: string;
  label: string;
  combustivelId: string;
  capacidadeLitros: number;
}

export interface Tank {
  id: string;
  numero: string;
  observacao: string;
  x: number;
  y: number;
  width: number;
  height: number;
  rotation: RotationAngle;
  locked?: boolean;
  compartments: TankCompartment[];
}

export interface Island {
  id: string;
  label: string;
  x: number;
  y: number;
  width: number;
  height: number;
  rotation: RotationAngle;
  locked?: boolean;
}

export type PumpPreset =
  | 'simple-1'
  | 'simple-2'
  | 'quad'
  | 'sextuple'
  | 'octuple';

export type NozzleSide = 'A' | 'B';

export interface Nozzle {
  id: string;
  lado: NozzleSide;
  posicao: number;
  numeroFisico: string;
  enderecoLogico: string;
  tanqueId: string | null;
  compartimentoId: string | null;
}

export interface Pump {
  id: string;
  numero: string;
  modelo: string;
  preset: PumpPreset;
  x: number;
  y: number;
  rotation: RotationAngle;
  locked?: boolean;
  mostrarLados: boolean;
  nozzles: Nozzle[];
}

export type EquipmentReferenceKind =
  | 'concentrator'
  | 'pdv'
  | 'pos'
  | 'tank-gauge'
  | 'router'
  | 'switch'
  | 'server'
  | 'wifi-ap'
  | 'rfid-controller'
  | 'nobreak'
  | 'totem'
  | 'compressor';

export type ReferenceKind =
  | 'store'
  | 'street'
  | 'arrow'
  | 'text'
  | EquipmentReferenceKind;

export interface EquipmentMetadata {
  ipPrincipal?: string;
  ipSecundario?: string;
  imei?: string;
  modelo?: string;
  serial?: string;
  porta?: string;
  protocolo?: string;
  portas?: string;
  ssid?: string;
  potencia?: string;
  observacao?: string;
}

export interface ReferenceElement {
  id: string;
  kind: ReferenceKind;
  label: string;
  x: number;
  y: number;
  width: number;
  height: number;
  rotation: number;
  locked?: boolean;
  metadata?: EquipmentMetadata;
}

export type PipeStyle = 'curved' | 'orthogonal';

export interface StationProject {
  schemaVersion: 1;
  id: string;
  nome: string;
  endereco: string;
  observacoes: string;
  updatedAt: string;
  fuels: FuelType[];
  tanks: Tank[];
  islands: Island[];
  pumps: Pump[];
  references: ReferenceElement[];
}

export type EntityType = 'tank' | 'island' | 'pump' | 'reference';

export interface SelectedEntity {
  type: EntityType;
  id: string;
  nozzleId?: string;
}

export type CanvasTool = 'pan' | 'select';

export type AlignAction =
  | 'left'
  | 'center-x'
  | 'right'
  | 'top'
  | 'center-y'
  | 'bottom'
  | 'distribute-x'
  | 'distribute-y';

export interface StationLibraryEntry {
  id: string;
  nome: string;
  endereco: string;
  updatedAt: string;
  tankCount: number;
  pumpCount: number;
  nozzleCount: number;
}

export interface FocusTargetRequest {
  x: number;
  y: number;
  zoom?: number;
  counter: number;
}

export interface LayerSettings {
  showConnections: boolean;
  pipeStyle: PipeStyle;
  showLogicalAddresses: boolean;
  focusModeEnabled: boolean;
  showGrid: boolean;
  snapToGrid: boolean;
}

export interface ViewportState {
  x: number;
  y: number;
  zoom: number;
}

export interface HoveredTankTarget {
  tankId: string;
  compartmentId?: string;
}

export type PaletteDragItem =
  | { kind: 'tank'; compartments: 1 | 2 | 3 }
  | { kind: 'island' }
  | { kind: 'pump'; preset: PumpPreset }
  | { kind: 'reference'; refKind: ReferenceKind };

export interface ToastItem {
  id: string;
  type: 'success' | 'info' | 'warning' | 'error';
  message: string;
}
