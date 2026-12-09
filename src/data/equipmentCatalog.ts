import type {
  EquipmentMetadata,
  EquipmentReferenceKind,
  ReferenceKind,
} from '../types/station';

export const EQUIPMENT_KIND_ORDER: readonly EquipmentReferenceKind[] = [
  'concentrator',
  'tank-gauge',
  'pdv',
  'pos',
  'server',
  'router',
  'switch',
  'wifi-ap',
  'rfid-controller',
  'nobreak',
  'totem',
  'compressor',
];

const EQUIPMENT_KIND_SET = new Set<string>(EQUIPMENT_KIND_ORDER);

export function isEquipmentReferenceKind(
  kind: ReferenceKind
): kind is EquipmentReferenceKind {
  return EQUIPMENT_KIND_SET.has(kind);
}

export interface EquipmentFieldSpec {
  key: keyof EquipmentMetadata;
  label: string;
  placeholder: string;
  mono?: boolean;
  multiline?: boolean;
}

export interface EquipmentSpec {
  kind: EquipmentReferenceKind;
  paletteGroup: 'automation' | 'infra';
  label: string;
  detail: string;
  categoryLabel: string;
  defaultPrefix: string;
  shortBadge: string;
  accentColor: string;
  defaultWidth: number;
  defaultHeight: number;
  supportsIpPrincipal?: boolean;
  supportsIpSecundario?: boolean;
  supportsImei?: boolean;
  fields: readonly EquipmentFieldSpec[];
}

export const EQUIPMENT_METADATA_LABELS: Record<
  keyof EquipmentMetadata,
  string
> = {
  ipPrincipal: 'IP Principal',
  ipSecundario: 'IP Secundário',
  imei: 'IMEI',
  modelo: 'Modelo / Fabricante',
  serial: 'Número de Série',
  porta: 'Porta / COM / TCP',
  protocolo: 'Protocolo',
  portas: 'Qtd. Portas',
  ssid: 'Rede Wi-Fi (SSID)',
  potencia: 'Potência (VA / kVA)',
  observacao: 'Observações',
};

const FIELD_MODELO: EquipmentFieldSpec = {
  key: 'modelo',
  label: 'Modelo / Fabricante',
  placeholder: 'Ex: Companytec, Gilbarco, Dell...',
};

const FIELD_SERIAL: EquipmentFieldSpec = {
  key: 'serial',
  label: 'Número de Série',
  placeholder: 'Opcional',
  mono: true,
};

const FIELD_OBS: EquipmentFieldSpec = {
  key: 'observacao',
  label: 'Observações Técnicas',
  placeholder: 'Local de instalação, ponto de rede, senha/observações...',
  multiline: true,
};

export const EQUIPMENT_CATALOG: Record<EquipmentReferenceKind, EquipmentSpec> =
  {
    concentrator: {
      kind: 'concentrator',
      paletteGroup: 'automation',
      label: 'Concentrador Automação',
      detail: 'IP, porta TCP/COM e protocolo',
      categoryLabel: 'Concentrador de Automação',
      defaultPrefix: 'Concentrador ',
      shortBadge: 'CONC',
      accentColor: '#7C3AED',
      defaultWidth: 160,
      defaultHeight: 70,
      supportsIpPrincipal: true,
      fields: [
        {
          key: 'ipPrincipal',
          label: 'IP Principal',
          placeholder: 'Ex: 192.168.1.50',
          mono: true,
        },
        {
          key: 'porta',
          label: 'Porta / Canal',
          placeholder: 'Ex: 2001 ou COM1',
          mono: true,
        },
        {
          key: 'protocolo',
          label: 'Protocolo',
          placeholder: 'Ex: Companytec / Gilbarco / Wayne',
        },
        FIELD_MODELO,
        FIELD_SERIAL,
        FIELD_OBS,
      ],
    },
    'tank-gauge': {
      kind: 'tank-gauge',
      paletteGroup: 'automation',
      label: 'Medidor de Tanque',
      detail: 'Telemedidor / Console Veeder-Root',
      categoryLabel: 'Medidor de Tanque',
      defaultPrefix: 'Medidor ',
      shortBadge: 'MED',
      accentColor: '#059669',
      defaultWidth: 150,
      defaultHeight: 60,
      supportsIpPrincipal: true,
      fields: [
        {
          key: 'ipPrincipal',
          label: 'IP Principal',
          placeholder: 'Ex: 192.168.1.60',
          mono: true,
        },
        {
          key: 'porta',
          label: 'Porta / Canal',
          placeholder: 'Ex: 10001 ou RS-232',
          mono: true,
        },
        {
          key: 'protocolo',
          label: 'Protocolo',
          placeholder: 'Ex: TLS-350 / TLS-450 / Gilbarco',
        },
        FIELD_MODELO,
        FIELD_SERIAL,
        FIELD_OBS,
      ],
    },
    pdv: {
      kind: 'pdv',
      paletteGroup: 'automation',
      label: 'Caixa (PDV)',
      detail: '2 IPs (Principal e Secundário)',
      categoryLabel: 'Caixa (PDV)',
      defaultPrefix: 'PDV ',
      shortBadge: 'PDV',
      accentColor: '#0891B2',
      defaultWidth: 160,
      defaultHeight: 70,
      supportsIpPrincipal: true,
      supportsIpSecundario: true,
      fields: [
        {
          key: 'ipPrincipal',
          label: 'IP Principal',
          placeholder: 'Ex: 192.168.1.101',
          mono: true,
        },
        {
          key: 'ipSecundario',
          label: 'IP Secundário',
          placeholder: 'Ex: 192.168.10.101',
          mono: true,
        },
        FIELD_MODELO,
        FIELD_SERIAL,
        FIELD_OBS,
      ],
    },
    pos: {
      kind: 'pos',
      paletteGroup: 'automation',
      label: 'PDV Móvel (POS)',
      detail: 'Terminal móvel com IMEI',
      categoryLabel: 'PDV Móvel (POS)',
      defaultPrefix: 'POS ',
      shortBadge: 'POS',
      accentColor: '#0284C7',
      defaultWidth: 160,
      defaultHeight: 70,
      supportsIpPrincipal: true,
      supportsImei: true,
      fields: [
        {
          key: 'imei',
          label: 'IMEI',
          placeholder: 'Ex: 356938035643809',
          mono: true,
        },
        {
          key: 'ipPrincipal',
          label: 'IP Wi-Fi (opcional)',
          placeholder: 'Ex: 192.168.1.150',
          mono: true,
        },
        FIELD_MODELO,
        FIELD_SERIAL,
        FIELD_OBS,
      ],
    },
    server: {
      kind: 'server',
      paletteGroup: 'automation',
      label: 'Servidor / Retaguarda',
      detail: 'ERP / Banco de Dados do posto',
      categoryLabel: 'Servidor / Retaguarda',
      defaultPrefix: 'Servidor ',
      shortBadge: 'SRV',
      accentColor: '#EA580C',
      defaultWidth: 160,
      defaultHeight: 70,
      supportsIpPrincipal: true,
      supportsIpSecundario: true,
      fields: [
        {
          key: 'ipPrincipal',
          label: 'IP Principal',
          placeholder: 'Ex: 192.168.1.10',
          mono: true,
        },
        {
          key: 'ipSecundario',
          label: 'IP Secundário / VPN',
          placeholder: 'Ex: 10.8.0.10',
          mono: true,
        },
        FIELD_MODELO,
        FIELD_SERIAL,
        FIELD_OBS,
      ],
    },
    router: {
      kind: 'router',
      paletteGroup: 'automation',
      label: 'Roteador / Firewall',
      detail: 'Gateway LAN + link backup WAN2',
      categoryLabel: 'Roteador / Firewall',
      defaultPrefix: 'Roteador ',
      shortBadge: 'RTR',
      accentColor: '#2563EB',
      defaultWidth: 160,
      defaultHeight: 70,
      supportsIpPrincipal: true,
      supportsIpSecundario: true,
      fields: [
        {
          key: 'ipPrincipal',
          label: 'IP Principal (LAN)',
          placeholder: 'Ex: 192.168.1.1',
          mono: true,
        },
        {
          key: 'ipSecundario',
          label: 'IP Secundário (Backup/WAN2)',
          placeholder: 'Ex: 192.168.2.1',
          mono: true,
        },
        FIELD_MODELO,
        FIELD_SERIAL,
        FIELD_OBS,
      ],
    },
    switch: {
      kind: 'switch',
      paletteGroup: 'automation',
      label: 'Switch de Rede',
      detail: 'Distribuição Ethernet / Rack',
      categoryLabel: 'Switch de Rede',
      defaultPrefix: 'Switch ',
      shortBadge: 'SW',
      accentColor: '#4F46E5',
      defaultWidth: 150,
      defaultHeight: 60,
      supportsIpPrincipal: true,
      fields: [
        {
          key: 'ipPrincipal',
          label: 'IP Gerência',
          placeholder: 'Ex: 192.168.1.2',
          mono: true,
        },
        {
          key: 'portas',
          label: 'Qtd. Portas',
          placeholder: 'Ex: 16 portas Gigabit',
        },
        FIELD_MODELO,
        FIELD_SERIAL,
        FIELD_OBS,
      ],
    },
    'wifi-ap': {
      kind: 'wifi-ap',
      paletteGroup: 'automation',
      label: 'Ponto Wi-Fi (AP)',
      detail: 'Cobertura POS na pista',
      categoryLabel: 'Ponto Wi-Fi (AP)',
      defaultPrefix: 'AP Wi-Fi ',
      shortBadge: 'WIFI',
      accentColor: '#0D9488',
      defaultWidth: 150,
      defaultHeight: 60,
      supportsIpPrincipal: true,
      fields: [
        {
          key: 'ipPrincipal',
          label: 'IP Principal',
          placeholder: 'Ex: 192.168.1.20',
          mono: true,
        },
        {
          key: 'ssid',
          label: 'Rede Wi-Fi (SSID)',
          placeholder: 'Ex: PISTA-POS',
        },
        FIELD_MODELO,
        FIELD_SERIAL,
        FIELD_OBS,
      ],
    },
    'rfid-controller': {
      kind: 'rfid-controller',
      paletteGroup: 'automation',
      label: 'Identificador RFID',
      detail: 'Leitor frentista / frota',
      categoryLabel: 'Identificador RFID',
      defaultPrefix: 'RFID ',
      shortBadge: 'RFID',
      accentColor: '#9333EA',
      defaultWidth: 150,
      defaultHeight: 60,
      supportsIpPrincipal: true,
      fields: [
        {
          key: 'ipPrincipal',
          label: 'IP Principal',
          placeholder: 'Ex: 192.168.1.70',
          mono: true,
        },
        {
          key: 'porta',
          label: 'Porta / Canal',
          placeholder: 'Ex: RS-485 / TCP 3000',
          mono: true,
        },
        FIELD_MODELO,
        FIELD_SERIAL,
        FIELD_OBS,
      ],
    },
    nobreak: {
      kind: 'nobreak',
      paletteGroup: 'infra',
      label: 'Nobreak / Quadro Energia',
      detail: 'Proteção elétrica automação/PDV',
      categoryLabel: 'Nobreak / Energia',
      defaultPrefix: 'Nobreak ',
      shortBadge: 'UPS',
      accentColor: '#D97706',
      defaultWidth: 150,
      defaultHeight: 60,
      fields: [
        {
          key: 'potencia',
          label: 'Potência (VA / kVA)',
          placeholder: 'Ex: 1500 VA / 3 kVA',
        },
        FIELD_MODELO,
        FIELD_SERIAL,
        FIELD_OBS,
      ],
    },
    totem: {
      kind: 'totem',
      paletteGroup: 'infra',
      label: 'Totem / Placa Preços',
      detail: 'Painel eletrônico de preços',
      categoryLabel: 'Totem de Preços',
      defaultPrefix: 'Totem ',
      shortBadge: 'TOT',
      accentColor: '#E11D48',
      defaultWidth: 150,
      defaultHeight: 60,
      supportsIpPrincipal: true,
      fields: [
        {
          key: 'ipPrincipal',
          label: 'IP / Controladora',
          placeholder: 'Ex: 192.168.1.90',
          mono: true,
        },
        FIELD_MODELO,
        FIELD_SERIAL,
        FIELD_OBS,
      ],
    },
    compressor: {
      kind: 'compressor',
      paletteGroup: 'infra',
      label: 'Calibrador / Compressor',
      detail: 'Ponto de ar e água na pista',
      categoryLabel: 'Calibrador / Compressor',
      defaultPrefix: 'Calibrador ',
      shortBadge: 'CAL',
      accentColor: '#475569',
      defaultWidth: 150,
      defaultHeight: 60,
      fields: [FIELD_MODELO, FIELD_SERIAL, FIELD_OBS],
    },
  };

function cleanVal(val?: string): string {
  return (val ?? '').trim();
}

export function getEquipmentCanvasSublines(
  kind: EquipmentReferenceKind,
  meta?: EquipmentMetadata
): string[] {
  if (!meta) return [];
  const lines: string[] = [];

  const ip1 = cleanVal(meta.ipPrincipal);
  const ip2 = cleanVal(meta.ipSecundario);
  const imei = cleanVal(meta.imei);
  const porta = cleanVal(meta.porta);
  const protocolo = cleanVal(meta.protocolo);
  const portas = cleanVal(meta.portas);
  const ssid = cleanVal(meta.ssid);
  const potencia = cleanVal(meta.potencia);
  const modelo = cleanVal(meta.modelo);

  switch (kind) {
    case 'pdv':
    case 'server': {
      if (ip1) lines.push(`IP1: ${ip1}`);
      if (ip2) lines.push(`IP2: ${ip2}`);
      if (lines.length < 2 && modelo) lines.push(modelo);
      break;
    }
    case 'router': {
      if (ip1) lines.push(`LAN: ${ip1}`);
      if (ip2) lines.push(`WAN2: ${ip2}`);
      if (lines.length < 2 && modelo) lines.push(modelo);
      break;
    }
    case 'pos': {
      if (imei) lines.push(`IMEI: ${imei}`);
      if (ip1) lines.push(`IP: ${ip1}`);
      else if (modelo) lines.push(modelo);
      break;
    }
    case 'concentrator':
    case 'tank-gauge':
    case 'rfid-controller': {
      if (ip1) lines.push(porta ? `${ip1}:${porta}` : `IP: ${ip1}`);
      else if (porta) lines.push(`Porta: ${porta}`);
      if (protocolo) lines.push(protocolo);
      else if (modelo) lines.push(modelo);
      break;
    }
    case 'switch': {
      if (portas) lines.push(portas);
      if (ip1) lines.push(`IP: ${ip1}`);
      else if (modelo && lines.length < 2) lines.push(modelo);
      break;
    }
    case 'wifi-ap': {
      if (ssid) lines.push(`SSID: ${ssid}`);
      if (ip1) lines.push(`IP: ${ip1}`);
      else if (modelo && lines.length < 2) lines.push(modelo);
      break;
    }
    case 'nobreak': {
      if (potencia) lines.push(potencia);
      if (modelo) lines.push(modelo);
      break;
    }
    case 'totem': {
      if (ip1) lines.push(`IP: ${ip1}`);
      if (modelo) lines.push(modelo);
      break;
    }
    case 'compressor': {
      if (modelo) lines.push(modelo);
      const serial = cleanVal(meta.serial);
      if (serial && lines.length < 2) lines.push(`S/N: ${serial}`);
      break;
    }
  }

  return lines.slice(0, 2);
}

export function formatEquipmentDetails(
  meta?: EquipmentMetadata
): string {
  if (!meta) return '';
  const parts: string[] = [];
  const porta = cleanVal(meta.porta);
  const protocolo = cleanVal(meta.protocolo);
  const portas = cleanVal(meta.portas);
  const ssid = cleanVal(meta.ssid);
  const potencia = cleanVal(meta.potencia);
  const modelo = cleanVal(meta.modelo);
  const serial = cleanVal(meta.serial);
  const obs = cleanVal(meta.observacao);

  if (modelo) parts.push(`Modelo: ${modelo}`);
  if (porta) parts.push(`Porta: ${porta}`);
  if (protocolo) parts.push(`Protocolo: ${protocolo}`);
  if (portas) parts.push(`Portas: ${portas}`);
  if (ssid) parts.push(`SSID: ${ssid}`);
  if (potencia) parts.push(`Potência: ${potencia}`);
  if (serial) parts.push(`S/N: ${serial}`);
  if (obs) parts.push(`Obs.: ${obs}`);

  return parts.join(' • ');
}
