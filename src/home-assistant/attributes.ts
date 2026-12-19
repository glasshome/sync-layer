export type Attributes = Readonly<Record<string, unknown>>;

export const num = (v: unknown): number | undefined =>
  typeof v === "number" && Number.isFinite(v) ? v : undefined;

export const text = (v: unknown): string | undefined => (typeof v === "string" ? v : undefined);

export const flag = (v: unknown): boolean | undefined => (typeof v === "boolean" ? v : undefined);

export const texts = (v: unknown): readonly string[] | undefined =>
  Array.isArray(v) && v.every((item) => typeof item === "string") ? v : undefined;

export const hasBit = (features: number, bit: number): boolean => (features & bit) === bit;

/** Drops the keys whose value is undefined, so an absent reading is an absent field. */
export function defined<T extends Record<string, unknown>>(fields: T): Partial<T> {
  const out: Partial<T> = {};
  for (const key of Object.keys(fields) as (keyof T)[]) {
    if (fields[key] !== undefined) out[key] = fields[key];
  }
  return out;
}

const MIREDS_PER_KELVIN = 1_000_000;

export const kelvinOf = (mireds: number | undefined): number | undefined =>
  mireds === undefined || mireds <= 0 ? undefined : Math.round(MIREDS_PER_KELVIN / mireds);
