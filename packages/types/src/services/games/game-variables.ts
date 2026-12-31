/** Public field constraints shared by reviewed game installers. Values are delivered separately. */
export interface GameVariable {
  name: string;
  default: string;
  secret: boolean;
  /** Compiled requirements become visible in the service configurator. */
  required?: boolean;
  maxBytes: number;
  min?: number;
  max?: number;
  choices?: string[];
}

export function validateGameVariables(
  fields: readonly GameVariable[],
  values: Record<string, string>,
  errorCode: string,
): Record<string, string> {
  const result: Record<string, string> = {};
  for (const field of fields) {
    const value = values[field.name] ?? field.default;
    if (
      (field.required === true && value.length === 0) ||
      new TextEncoder().encode(value).length > field.maxBytes ||
      /[\r\n\0]/.test(value) ||
      (field.choices && !field.choices.includes(value)) ||
      (field.min !== undefined &&
        (!/^\d+$/.test(value) || Number(value) < field.min)) ||
      (field.max !== undefined &&
        (!/^\d+$/.test(value) || Number(value) > field.max))
    )
      throw new Error(errorCode);
    result[field.name] = value;
  }
  if (
    Object.keys(values).some(
      (key) => !fields.some((field) => field.name === key),
    )
  )
    throw new Error(errorCode);
  return result;
}
