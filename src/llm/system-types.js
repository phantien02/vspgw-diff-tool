// src/llm/system-types.js
export const SYSTEM_TYPES = [
  { id: 'ggsn-vht',      label: 'GGSN (VHT)' },
  { id: 'ggsn-ericsson', label: 'GGSN (Ericsson)' },
  { id: 'ims-vht',       label: 'IMS (VHT)' },
  { id: 'ims-ericsson',  label: 'IMS (Ericsson)' },
  { id: 'msc',           label: 'MSC' },
];

export const SYSTEM_TYPE_IDS = SYSTEM_TYPES.map(s => s.id);
