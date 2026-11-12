export type BodyField = { name: string; type: string; required: boolean; description?: string; enum?: string[] };

const isObj = (v: unknown): v is Record<string, unknown> => typeof v === "object" && v !== null && !Array.isArray(v);

/** Top-level properties of a request body schema, used to label the fields of the "Form" tab. */
export function bodyFieldsOf(schema: unknown): BodyField[] {
  if (!isObj(schema) || !isObj(schema.properties)) return [];
  const required = Array.isArray(schema.required) ? schema.required.map(String) : [];
  return Object.entries(schema.properties).map(([name, raw]) => {
    const p = isObj(raw) ? raw : {};
    const type = typeof p.type === "string" ? (p.format === "binary" ? "file" : p.type) : "string";
    return {
      name,
      type,
      required: required.includes(name),
      description: typeof p.description === "string" ? p.description : undefined,
      enum: Array.isArray(p.enum) ? p.enum.map(String) : undefined,
    };
  });
}
