/** Structural types shared by the controls. The engine exports matching shapes. */
export interface Range3 {
  low: number;
  mode: number;
  high: number;
}

export type Provenance = 'source' | 'partial' | 'assumption' | 'system';

export interface FieldSpec {
  key: string;
  label: string;
  unit: string;
  help: string;
  min: number;
  max: number;
  step: number;
  provenance: Provenance;
  note: string;
  sources: { title: string; url: string }[];
}

/** `path` looks like `inputs.sellPrice.low`; `message` says in Vietnamese how to fix it. */
export interface Issue {
  path: string;
  message: string;
}
