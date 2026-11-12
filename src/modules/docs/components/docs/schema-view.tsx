import { Badge } from "@/components/ui/form";

type Schema = Record<string, unknown>;
const isObj = (v: unknown): v is Schema => !!v && typeof v === "object" && !Array.isArray(v);

function typeLabel(s: Schema): string {
  if (Array.isArray(s.enum)) return `enum(${s.enum.map(String).join(" | ")})`;
  if (s.type === "array") return `array<${isObj(s.items) ? typeLabel(s.items) : "any"}>`;
  const t = String(s.type ?? (s.properties ? "object" : s.oneOf ? "oneOf" : s.anyOf ? "anyOf" : s.allOf ? "allOf" : "any"));
  return s.format ? `${t} (${s.format})` : t;
}

function childProps(s: Schema): Schema | null {
  if (isObj(s.properties)) return s.properties;
  if (s.type === "array" && isObj(s.items) && isObj(s.items.properties)) return s.items.properties;
  return null;
}

function Rows({ schema, depth }: { schema: Schema; depth: number }) {
  const props = childProps(schema);
  if (!props || depth > 5) return null;
  const owner = isObj(schema.properties) ? schema : (schema.items as Schema);
  const required = Array.isArray(owner.required) ? (owner.required as string[]) : [];
  return (
    <ul className={depth > 0 ? "ml-4 border-l pl-4" : ""}>
      {Object.entries(props).map(([name, raw]) => {
        const s = isObj(raw) ? raw : {};
        return (
          <li key={name} className="border-b py-2 last:border-0">
            <div className="flex flex-wrap items-center gap-2 text-sm">
              <code className="font-mono font-semibold">{name}</code>
              <span className="text-xs text-muted-foreground">{typeLabel(s)}</span>
              {required.includes(name) && <Badge tone="red">required</Badge>}
              {s.nullable === true && <Badge>nullable</Badge>}
              {s.deprecated === true && <Badge tone="amber">deprecated</Badge>}
            </div>
            {typeof s.description === "string" && <p className="mt-0.5 text-sm text-muted-foreground">{s.description}</p>}
            {s.example !== undefined && typeof s.example !== "object" && <p className="text-xs text-muted-foreground">Ví dụ: <code>{String(s.example)}</code></p>}
            <Rows schema={s} depth={depth + 1} />
          </li>
        );
      })}
    </ul>
  );
}

export function SchemaView({ schema }: { schema: unknown }) {
  if (!isObj(schema)) return null;
  if (!childProps(schema)) return <p className="text-sm text-muted-foreground">Kiểu: <code>{typeLabel(schema)}</code></p>;
  return <Rows schema={schema} depth={0} />;
}
