export type ProjectFile = {
  path: string;
  content?: string;
  size?: number;
};

export type DependencyInfo = {
  name: string;
  version: string;
  scope: "production" | "development";
};

export type DetectionItem = {
  name: string;
  confidence: number;
  evidence: string[];
};

export type ApiRoute = {
  path: string;
  method: string;
  file: string;
  confidence: number;
};

export type DatabaseTable = {
  name: string;
  columns: string[];
  relations: string[];
  source: string;
};

export type DatabaseRelationship = {
  fromTable: string;
  fromColumn: string;
  toTable: string;
  toColumn: string;
  kind: "one-to-one" | "one-to-many" | "many-to-one" | "many-to-many" | "self-reference";
  source: string;
};

export type ModuleRelationship = {
  from: string;
  to: string;
  kind: "import" | "route" | "service" | "storage";
};

export type WarningItem = {
  code: string;
  message: string;
};

export type ProjectAnalysisReport = {
  summary: {
    projectName: string;
    totalFiles: number;
    analyzedFiles: number;
    sourceBytes: number;
    status: "OK" | "PARTIAL";
    note: string;
  };
  technology: {
    languages: DetectionItem[];
    frameworks: DetectionItem[];
    dependencies: DependencyInfo[];
    packageManager: string | null;
    runtime: string[];
  };
  database: {
    provider: string | null;
    tables: DatabaseTable[];
    relations: string[];
    erd: DatabaseRelationship[];
  };
  api: {
    routes: ApiRoute[];
    frontendRoutes: Array<{ path: string; file: string; kind: "page" | "route" }>;
  };
  structure: {
    modules: string[];
    topLevel: string[];
    relationships: ModuleRelationship[];
    entryPoints: string[];
    serviceLayers: string[];
  };
  warnings: WarningItem[];
};

export type TemplateChecklistItem = {
  item: string;
  status: "pass" | "warn" | "missing";
  detail: string;
};

export type ProjectFunctionItem = {
  module: string;
  description: string;
  functions: string[];
};

export type ProjectAssessment = {
  executiveSummary: {
    headline: string;
    strengths: string[];
    risks: string[];
    recommendations: string[];
  };
  quality: {
    architectureScore: number;
    securityScore: number;
    complianceScore: number;
    overallScore: number;
  };
  architectureScore: number;
  securityScore: number;
  complianceScore: number;
  overallScore: number;
  templateChecklist: TemplateChecklistItem[];
};

const IGNORED_DIRECTORIES = new Set([
  "node_modules",
  "vendor",
  ".git",
  ".next",
  "dist",
  "build",
  "out",
  "coverage",
  "cache",
  "tmp",
  "temp",
  "storage",
  "logs",
  "bootstrap/cache",
  "__pycache__",
  ".venv",
  "venv",
  "target",
  "bin",
  "obj",
]);

const IGNORED_FILE_PATTERNS = [
  /^\.env(?:\..+)?$/i,
  /\.(pem|key|p12|pfx|crt|cer)$/i,
  /\.(sqlite|db|log)$/i,
  /\.(min\.js|map)$/i,
  /\.(png|jpg|jpeg|gif|webp|svg|ico|pdf|zip|gz|tar|mp4|mp3|wav|avi|mov|exe|dll|wasm)$/i,
];

const SECRET_PATTERNS = [/DATABASE_URL/i, /SECRET/i, /TOKEN/i, /API[_-]?KEY/i, /PRIVATE[_-]?KEY/i];

function normalizePath(input: string) {
  return input.replace(/\\/g, "/").replace(/^\.?\/+/, "").replace(/\/+/g, "/").trim();
}

function toDisplayName(value: string) {
  return value
    .replace(/[-_.]+/g, " ")
    .replace(/\b\w/g, (m) => m.toUpperCase())
    .trim();
}

function appendDetectionItem(list: DetectionItem[], name: string, evidence: string) {
  const match = list.find((item) => item.name === name);
  if (match) {
    if (!match.evidence.includes(evidence)) match.evidence.push(evidence);
    match.confidence = Math.min(99, match.confidence + 5);
    return match;
  }

  const next: DetectionItem = { name, confidence: 75, evidence: [evidence] };
  list.push(next);
  return next;
}

function safeJsonParse(raw: string | undefined) {
  if (!raw) return null;
  try {
    return JSON.parse(raw) as Record<string, unknown>;
  } catch {
    return null;
  }
}

function isIgnoredPath(path: string) {
  const normalized = normalizePath(path);
  if (!normalized) return true;

  const segments = normalized.split("/");
  if (segments.some((segment) => IGNORED_DIRECTORIES.has(segment))) return true;

  const simple = normalized.split("/").at(-1) ?? "";
  if (IGNORED_FILE_PATTERNS.some((pattern) => pattern.test(simple))) return true;

  if (normalized.includes(".env") || normalized.includes("/env/")) return true;

  return false;
}

function detectSecretExposure(content: string | undefined) {
  if (!content) return false;
  return SECRET_PATTERNS.some((pattern) => pattern.test(content));
}

function buildPackageMetadata(files: ProjectFile[]) {
  const packageJson = files.find((file) => normalizePath(file.path) === "package.json");
  const manifest = safeJsonParse(packageJson?.content);

  const productionDeps = manifest && typeof manifest === "object" && manifest.dependencies && typeof manifest.dependencies === "object"
    ? Object.entries(manifest.dependencies as Record<string, unknown>).map(([name, value]) => ({ name, version: String(value ?? "latest"), scope: "production" as const }))
    : [];

  const devDeps = manifest && typeof manifest === "object" && manifest.devDependencies && typeof manifest.devDependencies === "object"
    ? Object.entries(manifest.devDependencies as Record<string, unknown>).map(([name, value]) => ({ name, version: String(value ?? "latest"), scope: "development" as const }))
    : [];

  return {
    manifest,
    dependencies: [...productionDeps, ...devDeps],
    packageManager: (() => {
      if (files.some((file) => normalizePath(file.path) === "pnpm-lock.yaml")) return "pnpm";
      if (files.some((file) => normalizePath(file.path) === "yarn.lock")) return "yarn";
      if (files.some((file) => normalizePath(file.path) === "package-lock.json")) return "npm";
      return null;
    })(),
  };
}

function detectLanguages(files: ProjectFile[], packageJson: Record<string, unknown> | null) {
  const languages: DetectionItem[] = [];
  const push = (name: string, evidence: string) => appendDetectionItem(languages, name, evidence);

  for (const file of files) {
    const path = normalizePath(file.path);
    const lower = path.toLowerCase();

    if (lower.endsWith(".ts") || lower.endsWith(".tsx") || lower.includes("tsconfig.json")) push("TypeScript", path);
    if (lower.endsWith(".js") || lower.endsWith(".jsx") || lower.includes("vite.config") || lower.includes("next.config")) push("JavaScript", path);
    if (lower.endsWith(".py") || lower.endsWith("requirements.txt") || lower.includes("pyproject.toml") || lower.includes("setup.py")) push("Python", path);
    if (lower.endsWith(".php") || lower.includes("composer.json") || lower.includes("artisan")) push("PHP", path);
    if (lower.endsWith(".java") || lower.includes("pom.xml") || lower.includes("build.gradle")) push("Java", path);
    if (lower.endsWith(".cs") || lower.includes(".csproj") || lower.includes(".sln")) push("C#", path);
    if (lower.endsWith(".go") || lower.includes("go.mod")) push("Go", path);
    if (lower.endsWith(".rb") || lower.includes("gemfile")) push("Ruby", path);
    if (lower.endsWith(".rs") || lower.includes("cargo.toml")) push("Rust", path);
    if (lower.endsWith(".sql") || lower.includes("schema.prisma") || lower.includes("migration")) push("SQL", path);
    if (lower.endsWith(".css") || lower.endsWith(".scss") || lower.endsWith(".sass")) push("CSS", path);
    if (lower.endsWith(".html") || lower.endsWith(".htm")) push("HTML", path);
  }

  if (packageJson?.name) push("JavaScript", "package.json");
  if (languages.length === 0) push("Unknown", "no source signatures found");

  return languages.sort((a, b) => b.confidence - a.confidence);
}

function detectFrameworks(files: ProjectFile[], packageJson: Record<string, unknown> | null, dependencies: DependencyInfo[]) {
  const frameworks: DetectionItem[] = [];
  const push = (name: string, evidence: string) => appendDetectionItem(frameworks, name, evidence);

  const depNames = new Set(dependencies.map((dep) => dep.name));
  const allPaths = files.map((file) => normalizePath(file.path)).join("\n");

  if (depNames.has("next") || allPaths.includes("next.config")) push("Next.js", "next dependency or config");
  if (depNames.has("react") || allPaths.includes("app/") || allPaths.includes("src/")) push("React", "react dependency or app structure");
  if (depNames.has("@vitejs/plugin-react") || depNames.has("vite") || allPaths.includes("vite.config")) push("Vite", "vite config");
  if (depNames.has("express") || allPaths.includes("express")) push("Express.js", "express dependency");
  if (depNames.has("@nestjs/core") || depNames.has("@nestjs/common") || allPaths.includes("nestjs")) push("NestJS", "nestjs dependency");
  if (depNames.has("laravel/framework") || allPaths.includes("artisan")) push("Laravel", "Laravel structure");
  if (depNames.has("django") || allPaths.includes("manage.py")) push("Django", "Django structure");
  if (depNames.has("fastapi") || allPaths.includes("fastapi")) push("FastAPI", "FastAPI dependency");
  if (depNames.has("@prisma/client") || files.some((file) => normalizePath(file.path).includes("prisma/schema.prisma"))) push("Prisma", "Prisma schema");
  if (packageJson && typeof packageJson === "object" && "next" in packageJson) push("Next.js", "package.json");

  if (frameworks.length === 0 && (allPaths.includes("/components/") || allPaths.includes("/routes/"))) {
    push("Single-page app", "frontend route and component structure");
  }

  return frameworks.sort((a, b) => b.confidence - a.confidence);
}

function inferTableNameFromColumn(columnName: string) {
  const base = columnName.replace(/_id$/i, "");
  if (!base) return "related";
  return /s$/i.test(base) ? base : `${base}s`;
}

function detectDatabase(files: ProjectFile[]) {
  const tablesMap = new Map<string, DatabaseTable>();
  const relations = new Set<string>();
  const relationRecords = new Map<string, DatabaseRelationship>();
  let provider: string | null = null;

  const ensureTable = (name: string, source: string): DatabaseTable => {
    const existing = tablesMap.get(name) ?? { name, columns: [], relations: [], source };
    tablesMap.set(name, existing);
    return existing;
  };

  const addRelationship = (tableName: string, localColumn: string, targetTable: string, targetColumn: string, source: string, kind: DatabaseRelationship["kind"] = "many-to-one") => {
    const normalizedTable = tableName || "unknown_table";
    const normalizedTargetTable = targetTable || "unknown_table";
    const relation = `${normalizedTable}.${localColumn} -> ${normalizedTargetTable}.${targetColumn}`;
    relations.add(relation);

    const key = `${normalizedTable}.${localColumn}->${normalizedTargetTable}.${targetColumn}`;
    if (!relationRecords.has(key)) {
      relationRecords.set(key, {
        fromTable: normalizedTable,
        fromColumn: localColumn,
        toTable: normalizedTargetTable,
        toColumn: targetColumn,
        kind,
        source,
      });
    }

    const table = ensureTable(normalizedTable, source);
    if (!table.relations.includes(relation)) table.relations.push(relation);
  };

  const pushRelation = (tableName: string, localColumn: string, targetTable: string, targetColumn: string, source: string) => {
    addRelationship(tableName, localColumn, targetTable, targetColumn, source, tableName === targetTable ? "self-reference" : "many-to-one");
  };

  for (const file of files) {
    const path = normalizePath(file.path);
    const content = file.content ?? "";

    if (path.includes("schema.prisma")) {
      const dataSourceMatch = content.match(/datasource\s+\w+\s*\{[^}]*provider\s*=\s*"([^"]+)"/is);
      if (dataSourceMatch) provider = dataSourceMatch[1];

      const modelMatches = [...content.matchAll(/model\s+(\w+)\s*\{([\s\S]*?)\n\}/g)];
      for (const match of modelMatches) {
        const name = match[1];
        const block = match[2] ?? "";
        const lines = block.split(/\r?\n/);
        const columns: string[] = [];

        for (const line of lines) {
          const trimmed = line.trim();
          if (!trimmed || trimmed.startsWith("//") || trimmed.startsWith("@@")) continue;

          const fieldMatch = trimmed.match(/^([A-Za-z_][A-Za-z0-9_]*)\s+/);
          if (fieldMatch) {
            columns.push(fieldMatch[1]);
          }

          const relationMatch = trimmed.match(/^([A-Za-z_][A-Za-z0-9_]*)\s+([A-Za-z_][A-Za-z0-9_]*)\s*(?:\[[^\]]*\])?\s*@relation\(([^)]*)\)/i);
          if (relationMatch) {
            const fieldName = relationMatch[1];
            const targetType = relationMatch[2];
            const relationClause = relationMatch[3] ?? "";
            const fields = relationClause.match(/fields:\s*\[([^\]]+)\]/i)?.[1]?.split(",").map((item) => item.trim()) ?? [];
            const references = relationClause.match(/references:\s*\[([^\]]+)\]/i)?.[1]?.split(",").map((item) => item.trim()) ?? [];
            const localColumn = fields[0] ?? `${fieldName}Id`;
            const targetColumn = references[0] ?? "id";

            if (targetType && targetType !== name) {
              addRelationship(name, localColumn, targetType, targetColumn, path, "many-to-one");
            }
          }
        }

        ensureTable(name, path);
        const table = tablesMap.get(name)!;
        table.columns = Array.from(new Set(columns.filter((column) => !["@@id", "@@unique", "@@index"].includes(column))));
      }
    }

    const schemaOperations = [
      ...content.matchAll(/Schema::create\(\s*['\"]([^'\"]+)['\"]\s*,\s*function\s*\([^)]*\)\s*\{([\s\S]*?)\n\s*\}\);/g),
      ...content.matchAll(/Schema::table\(\s*['\"]([^'\"]+)['\"]\s*,\s*function\s*\([^)]*\)\s*\{([\s\S]*?)\n\s*\}\);/g),
    ];

    for (const match of schemaOperations) {
      const tableName = match[1];
      const block = match[2] ?? "";
      const table = ensureTable(tableName, path);
      const columns = [...block.matchAll(/\$table->(?:bigIncrements|increments|id|bigInteger|integer|tinyInteger|smallInteger|mediumInteger|unsignedBigInteger|unsignedInteger|uuid|foreignUuid|foreignId|string|text|longText|boolean|dateTime|timestamp|json|jsonb|decimal|float|double|char|enum|date|time|year|binary|morphs|nullableMorphs|rememberToken|softDeletes|softDeletesTz|timestamps|timestampsTz)\s*\((?:['\"]([^'\"]+)['\"]|([A-Za-z_]+))/g)].map((columnMatch) => columnMatch[1] || columnMatch[2] || columnMatch[0]);
      table.columns = Array.from(new Set(columns.filter(Boolean).map((column) => column.replace(/^['\"]|['\"]$/g, ""))));

      const constrainedMatches = [...block.matchAll(/\$table->(?:foreignId|foreignUuid|unsignedBigInteger)\s*\(\s*['\"]([^'\"]+)['\"]\s*\)\s*->\s*constrained\s*\((?:['\"]([^'\"]+)['\"])?\s*\)/g)];
      for (const relationMatch of constrainedMatches) {
        const localColumn = relationMatch[1];
        const targetTable = relationMatch[2] ?? inferTableNameFromColumn(localColumn);
        pushRelation(tableName, localColumn, targetTable, "id", path);
      }

      const fkReferences = [...block.matchAll(/\$table->(?:foreignId|foreignUuid|unsignedBigInteger)\s*\(\s*['\"]([^'\"]+)['\"]\s*\)\s*->\s*references\s*\(\s*['\"]([^'\"]+)['\"]\s*\)\s*->\s*on\s*\(\s*['\"]([^'\"]+)['\"]\s*\)/g)];
      for (const relationMatch of fkReferences) {
        pushRelation(tableName, relationMatch[1], relationMatch[3], relationMatch[2], path);
      }

      const fkRelations = [...block.matchAll(/\$table->(?:foreignId|foreignUuid|unsignedBigInteger)\s*\(\s*['\"]([^'\"]+)['\"]\s*\)(?:[\s\S]*?)\s*->\s*(?:constrained|references)\s*\(\s*['\"]?([^'\"]+)['\"]?\s*\)/g)];
      for (const relationMatch of fkRelations) {
        const localColumn = relationMatch[1];
        const targetTable = relationMatch[2] || inferTableNameFromColumn(localColumn);
        pushRelation(tableName, localColumn, targetTable, "id", path);
      }
    }

    if (path.endsWith(".sql") || path.includes("migration")) {
      const sqlTables = [...content.matchAll(/CREATE\s+TABLE\s+(?:IF\s+NOT\s+EXISTS\s+)?(?:[\`\"]?)([A-Za-z0-9_]+)(?:[\`\"]?)\s*\(([\s\S]*?)\);/gi)];
      for (const match of sqlTables) {
        const tableName = match[1];
        const block = match[2] ?? "";
        const existing = ensureTable(tableName, path);
        if (!existing.columns.length) {
          const columns = [...block.matchAll(/(?:`|\")?([A-Za-z0-9_]+)(?:`|\")?\s+[^,\n]+/g)].map((column) => column[1]);
          existing.columns = Array.from(new Set(columns.filter((column) => !["PRIMARY", "UNIQUE", "KEY", "FOREIGN"].includes(column.toUpperCase()))));
        }

        const fkMatches = [...block.matchAll(/FOREIGN\s+KEY\s*\(\s*['\"]?([A-Za-z0-9_]+)['\"]?\s*\)\s*REFERENCES\s*['\"]?([A-Za-z0-9_]+)['\"]?\s*\(\s*['\"]?([A-Za-z0-9_]+)['\"]?\s*\)/gi)];
        for (const fk of fkMatches) {
          addRelationship(tableName, fk[1], fk[2], fk[3] || "id", path, "many-to-one");
        }
      }
    }

    if (/app\/models\//i.test(path) && /class\s+\w+\s+extends\s+Model/i.test(content)) {
      const modelName = path.split("/").at(-1)?.replace(/\.php$/i, "") ?? "";
      const modelAlias = modelName || "Model";
      const modelTable = content.match(/protected\s+\$table\s*=\s*["']([^"']+)["'];/i)?.[1] ?? modelAlias.toLowerCase() + "s";
      const table = ensureTable(modelTable, path);
      const relationMethods = [...content.matchAll(/function\s+(\w+)\s*\([^)]*\)\s*\{[\s\S]*?return\s+\$this->(belongsTo|hasMany|belongsToMany|hasOne)\((?:[A-Za-z_\\]+::class|["']([^"']+)["'])/g)];
      for (const match of relationMethods) {
        const name = match[1];
        const type = match[2] ?? match[3] ?? "";
        const relation = `${modelTable}.${name} -> ${type || "related"}`;
        relations.add(relation);
        if (!table.relations.includes(relation)) table.relations.push(relation);
      }
    }
  }

  const tables = [...tablesMap.values()].sort((a, b) => a.name.localeCompare(b.name)).slice(0, 80);
  const erd = [...relationRecords.values()].sort((a, b) => `${a.fromTable}.${a.fromColumn}`.localeCompare(`${b.fromTable}.${b.fromColumn}`)).slice(0, 200);
  return { provider, tables, relations: [...relations].slice(0, 50), erd };
}

function calculateApiMethod(content: string) {
  const patterns = [
    /export\s+(?:async\s+)?function\s+(GET|POST|PUT|PATCH|DELETE|OPTIONS)\s*\(/i,
    /export\s+const\s+(GET|POST|PUT|PATCH|DELETE|OPTIONS)\s*=\s*/i,
    /router\.(get|post|put|patch|delete|options)\s*\(/i,
    /app\.(get|post|put|patch|delete|options)\s*\(/i,
    /@(?:Get|Post|Put|Patch|Delete|Options)Mapping/i,
    /Route::(GET|POST|PUT|PATCH|DELETE|OPTIONS)\s*\(/i,
  ];

  for (const pattern of patterns) {
    const match = content.match(pattern);
    if (match) return match[1].toUpperCase();
  }

  return "GET";
}

function detectApiRoutes(files: ProjectFile[]) {
  const routesMap = new Map<string, ApiRoute>();
  const frontendRoutes: Array<{ path: string; file: string; kind: "page" | "route" }> = [];

  const addRoute = (method: string, routePath: string, filePath: string) => {
    const normalized = routePath.startsWith("/") ? routePath : `/${routePath}`;
    const key = `${method}:${normalized}`;
    if (!routesMap.has(key)) {
      routesMap.set(key, { path: normalized, method, file: filePath, confidence: 95 });
    }
  };

  const addResourceRoutes = (resourceName: string, filePath: string) => {
    const base = resourceName.replace(/^\//, "").replace(/\/$/, "");
    const paths: Array<[string, string]> = [
      ["GET", `/${base}`],
      ["POST", `/${base}`],
      ["GET", `/${base}/{id}`],
      ["PUT", `/${base}/{id}`],
      ["PATCH", `/${base}/{id}`],
      ["DELETE", `/${base}/{id}`],
    ];

    for (const [method, routePath] of paths) {
      addRoute(method, routePath, filePath);
    }
  };

  for (const file of files) {
    const path = normalizePath(file.path);
    const content = file.content ?? "";
    if (!content || !/[A-Za-z]/.test(content)) continue;

    const nextApiMatch = path.match(/(?:^|\/)(?:app|pages)\/api\/(.+)$/i);
    if (nextApiMatch) {
      const routePath = nextApiMatch[1].replace(/\/route\.(ts|tsx|js|jsx)$/i, "");
      const normalized = routePath ? `/api/${routePath.replace(/^\//, "")}` : "/api";
      addRoute(calculateApiMethod(content), normalized, path);
    }

    const prefixName = content.match(/Route::prefix\(\s*['\"]([^'\"]+)['\"]\s*\)\s*->\s*group\s*\(/i)?.[1] ?? "";
    const prefixedRoute = (routePath: string) => {
      if (!prefixName) return routePath;
      const trimmed = routePath.replace(/^\//, "");
      return `/${prefixName.replace(/^\//, "").replace(/\/$/, "")}/${trimmed}`.replace(/\/+/g, "/");
    };

    const resourceMatches = [...content.matchAll(/Route::(?:apiResource|resource)\s*\(\s*['\"]([^'\"]+)['\"]\s*,\s*(?:[A-Za-z_\\]+::class|[A-Za-z_]+)\s*\)/gi)];
    for (const resourceMatch of resourceMatches) {
      addResourceRoutes(resourceMatch[1], path);
    }

    const routeMatches = [...content.matchAll(/Route::(GET|POST|PUT|PATCH|DELETE|OPTIONS|ANY)\s*\(\s*['\"]([^'\"]+)['\"]\s*(?:,|\))/gi)];
    for (const match of routeMatches) {
      addRoute((match[1] ?? "GET").toUpperCase(), prefixedRoute(match[2] ?? "/"), path);
    }

    const lower = path.toLowerCase();
    const isFrontendRoute = /(?:^|\/)(app|pages|src)\/.+\.(tsx|jsx|ts|js)$/.test(path) && /route|page|path|Router|routes/i.test(content);
    if (isFrontendRoute) {
      const routeMatch = path.match(/(?:^|\/)(?:app|pages|src)\/(.+)$/i);
      const candidate = routeMatch ? routeMatch[1].replace(/\.(tsx|jsx|ts|js)$/i, "") : "";
      const normalizedPath = candidate
        ? `/${candidate.replace(/(^|\/)(index|page)$/, "").replace(/\/index$/, "")}`.replace(/\/+/g, "/") || "/"
        : "/";
      if (normalizedPath !== "/") {
        frontendRoutes.push({ path: normalizedPath, file: path, kind: /page|index/i.test(path) ? "page" : "route" });
      }
    }

    if (lower.includes("routes/") || lower.includes("/api/") || lower.includes("route.")) {
      const fallbackRoutes = [...content.matchAll(/(?:router\.|app\.|Route::)(get|post|put|patch|delete|options)\s*\(\s*['\"]([^'\"]+)['\"]/gi)];
      for (const match of fallbackRoutes) {
        addRoute((match[1] ?? "GET").toUpperCase(), prefixedRoute(match[2] ?? "/"), path);
      }
    }

    if (/controllers?/i.test(path) && /class\s+\w+\s+extends\s+Controller/i.test(content)) {
      continue;
    }

    if (/(?:^|\/)(app|pages|src|routes|controllers)\/.+\.(ts|tsx|js|jsx|php|py)$/.test(path) && (lower.includes("route.") || lower.includes("/api/") || lower.includes("routes/") || lower.includes("controller"))) {
      continue;
    }
  }

  const routes = [...routesMap.values()].sort((a, b) => a.path.localeCompare(b.path));
  return { routes: routes.slice(0, 200), frontendRoutes: frontendRoutes.slice(0, 50) };
}

function detectStructure(files: ProjectFile[]) {
  const modules = new Set<string>();
  const topLevel = new Set<string>();
  const relationships: ModuleRelationship[] = [];
  const entryPoints: string[] = [];
  const serviceLayers = new Set<string>();

  for (const file of files) {
    const path = normalizePath(file.path);
    const segments = path.split("/");
    if (segments.length > 1) {
      const root = segments[0];
      topLevel.add(root);
      if (["app", "components", "core", "modules", "lib", "src", "server", "pages", "routes", "services", "models"].includes(root)) modules.add(root);
      if (segments.length > 2 && ["modules", "components", "core", "lib", "services", "models"].includes(segments[1])) modules.add(segments[1]);
    }

    if (/(^|\/)(app|src|pages|server)\/(?:index|page|layout|route|main)\.(ts|tsx|js|jsx)$/i.test(path)) {
      entryPoints.push(path);
    }

    if (/service|controller|repository|model|dao|store|provider/i.test(path)) {
      serviceLayers.add(path);
    }

    const content = file.content ?? "";
    const matches = [...content.matchAll(/from\s+["']([^"']+)["'];|import\s+[^\n]+\s+from\s+["']([^"']+)["'];|require\(["']([^"']+)["']\)/g)];
    for (const match of matches) {
      const target = match[1] ?? match[2] ?? match[3];
      if (!target || target.startsWith(".") || target.startsWith("/") || target.startsWith("@/")) {
        const dep = target.replace(/^@\//, "").replace(/^\.\//, "");
        if (dep && dep !== "") {
          relationships.push({ from: path, to: dep, kind: "import" });
        }
      }
    }
  }

  return {
    modules: Array.from(modules).sort(),
    topLevel: Array.from(topLevel).sort().slice(0, 12),
    relationships: relationships.slice(0, 100),
    entryPoints: entryPoints.slice(0, 20),
    serviceLayers: Array.from(serviceLayers).slice(0, 20),
  };
}

export function translateProjectModuleName(raw: string): string {
  const normalized = raw.toLowerCase().trim();
  if (!normalized) return "Module dự án";

  const aliases: Array<[RegExp, string]> = [
    [/user|users|member|members|account|accounts|auth|authentication/, "Người dùng"],
    [/customer|customers|client|clients|guest|guests/, "Khách hàng"],
    [/product|products|item|items|catalog/, "Sản phẩm"],
    [/order|orders|sales|sale|shop|commerce|ecommerce/, "Bán hàng"],
    [/partner|partners|supplier|suppliers|vendor|vendors|agency|agencies/, "Đối tác"],
    [/payment|payments|transaction|transactions|finance|wallet/, "Thanh toán"],
    [/inventory|stock|warehouse|warehouses|kho/, "Kho hàng"],
    [/report|reports|analytics|statistic|dashboard/, "Báo cáo"],
    [/notification|notifications|message|messages|chat/, "Thông báo"],
    [/setting|settings|config|configuration/, "Cài đặt"],
    [/admin|administrator|management|manager/, "Quản trị"],
    [/category|categories|group|groups|tag|tags/, "Danh mục"],
    [/cart|carts|checkout|basket/, "Giỏ hàng"],
    [/api|route|routes|endpoint/, "API / Endpoint"],
    [/core|common|utils|lib|library/, "Nền tảng"],
    [/component|components|ui|page|pages|view|views/, "Giao diện người dùng"],
    [/module|modules|feature|features/, "Module nghiệp vụ"],
    [/service|services|repository|repositories|provider|providers/, "Dịch vụ nghiệp vụ"],
    [/schema|database|db|model|models/, "Dữ liệu / CSDL"],
  ];

  const match = aliases.find(([pattern]) => pattern.test(normalized));
  return match ? match[1] : toDisplayName(raw).replace(/\bApp\b|\bCore\b|\bModule\b|\bComponents\b|\bServices\b/gi, (m) => ({ App: "Ứng dụng", Core: "Nền tảng", Module: "Module", Components: "Giao diện", Services: "Dịch vụ" }[m] ?? m));
}

export function buildProjectFunctionCatalog(report: ProjectAnalysisReport | null | undefined): ProjectFunctionItem[] {
  if (!report) return [];

  const allText = [
    ...report.structure.modules,
    ...report.database.tables.map((table) => table.name),
    ...report.api.routes.map((route) => `${route.method} ${route.path}`),
  ].join(" ").toLowerCase();

  const catalog: Array<{ keywords: string[]; module: string; description: string; functions: string[] }> = [
    {
      keywords: ["user", "member", "account", "auth", "login", "role"],
      module: "Người dùng",
      description: "Quản lý tài khoản, vai trò và truy cập người dùng.",
      functions: [
        "CRUD người dùng",
        "Đăng ký / đăng nhập / đăng xuất",
        "Phân quyền và phân nhóm người dùng",
        "Khóa / mở khóa tài khoản",
      ],
    },
    {
      keywords: ["customer", "client", "guest", "contact"],
      module: "Khách hàng",
      description: "Theo dõi khách hàng, nhu cầu và lịch sử tương tác.",
      functions: [
        "CRUD khách hàng",
        "Theo dõi hồ sơ và lịch sử giao dịch",
        "Quản lý nhu cầu / yêu cầu",
        "Phân loại khách hàng theo nhóm",
      ],
    },
    {
      keywords: ["product", "item", "catalog", "category", "variant"],
      module: "Sản phẩm",
      description: "Quản lý hàng hóa, danh mục và giá trị sản phẩm.",
      functions: [
        "CRUD sản phẩm",
        "Quản lý danh mục và thuộc tính",
        "Thiết lập giá / khuyến mãi",
        "Cập nhật trạng thái và tồn kho",
      ],
    },
    {
      keywords: ["order", "sale", "cart", "checkout", "commerce"],
      module: "Bán hàng",
      description: "Xử lý đơn hàng, trạng thái bán hàng và giao dịch đầu ra.",
      functions: [
        "Tạo đơn hàng",
        "Cập nhật trạng thái đơn hàng",
        "Xem lịch sử và hóa đơn bán hàng",
        "Hủy / hoàn đơn và xử lý khiếu nại",
      ],
    },
    {
      keywords: ["partner", "supplier", "vendor", "agency", "provider"],
      module: "Đối tác",
      description: "Quản lý nhà cung cấp, đối tác và thỏa thuận hợp tác.",
      functions: [
        "CRUD đối tác / nhà cung cấp",
        "Quản lý hợp đồng và điều khoản",
        "Theo dõi giao nhận và cam kết",
        "Duyệt và đánh giá đối tác",
      ],
    },
    {
      keywords: ["payment", "transaction", "wallet", "finance"],
      module: "Thanh toán",
      description: "Quản lý giao dịch, thanh toán và xác nhận tài chính.",
      functions: [
        "Xử lý thanh toán / chốt giao dịch",
        "Theo dõi trạng thái thanh toán",
        "Yêu cầu hoàn tiền hoặc hủy giao dịch",
        "Báo cáo doanh thu và đối soát",
      ],
    },
    {
      keywords: ["inventory", "stock", "warehouse", "storage", "logistics"],
      module: "Kho hàng",
      description: "Theo dõi hàng tồn, nhập xuất và kiểm kê kho.",
      functions: [
        "Nhập kho / xuất kho",
        "Kiểm kê tồn kho",
        "Cảnh báo thiếu hàng / thừa hàng",
        "Theo dõi vị trí và lô hàng",
      ],
    },
    {
      keywords: ["report", "analytics", "dashboard", "statistic"],
      module: "Báo cáo",
      description: "Thống kê và theo dõi hiệu suất kinh doanh, hoạt động và dữ liệu hệ thống.",
      functions: [
        "Thống kê doanh thu và đơn hàng",
        "Báo cáo tồn kho và vận hành",
        "Xuất báo cáo theo thời kỳ",
        "Dashboard KPI / hiệu suất",
      ],
    },
    {
      keywords: ["notification", "message", "chat", "alert"],
      module: "Thông báo",
      description: "Gửi cảnh báo, cập nhật trạng thái và nhắc nhở cho người dùng.",
      functions: [
        "Gửi thông báo hệ thống",
        "Cấu hình template và kênh thông báo",
        "Theo dõi trạng thái gửi",
        "Quản lý lịch sử thông báo",
      ],
    },
    {
      keywords: ["setting", "config", "system", "admin", "permission"],
      module: "Cài đặt / Quản trị",
      description: "Cấu hình hệ thống, quyền quản trị và chính sách vận hành.",
      functions: [
        "Cấu hình hệ thống",
        "Quản lý quyền và phân quyền",
        "Thiết lập thông số vận hành",
        "Quản trị dữ liệu và nhật ký hệ thống",
      ],
    },
  ];

  const matched = catalog.filter((item) => item.keywords.some((keyword) => allText.includes(keyword)) || item.module === "Bán hàng");

  if (matched.length > 0) {
    return matched.map((item) => ({
      module: item.module,
      description: item.description,
      functions: item.functions,
    }));
  }

  return catalog.slice(0, 6).map((item) => ({
    module: item.module,
    description: item.description,
    functions: item.functions,
  }));
}

export function buildProjectAssessment(report: ProjectAnalysisReport): ProjectAssessment {
  const strengths: string[] = [];
  const risks: string[] = [];
  const recommendations: string[] = [];

  if (report.technology.frameworks.length > 0) {
    strengths.push(`Framework phát hiện: ${report.technology.frameworks.map((item) => item.name).join(", ")}`);
  } else {
    risks.push("Không xác định framework chính; cấu trúc ứng dụng có thể chưa rõ.");
  }

  if (report.database.tables.length > 0) {
    strengths.push(`Mô hình dữ liệu có ${report.database.tables.length} bảng.`);
  } else {
    recommendations.push("Thêm mô hình dữ liệu hoặc schema để làm rõ cấu trúc persistence.");
  }

  if (report.api.routes.length > 0) {
    strengths.push(`Phát hiện ${report.api.routes.length} route API.`);
  } else {
    recommendations.push("Xác định thêm API endpoints hoặc controller để hoàn thiện kiến trúc backend.");
  }

  if (report.structure.entryPoints.length > 0) {
    strengths.push(`Có ${report.structure.entryPoints.length} điểm vào ứng dụng.`);
  }

  if (report.warnings.length > 0) {
    risks.push(`Có ${report.warnings.length} cảnh báo quan trọng cần kiểm tra lại.`);
  } else {
    strengths.push("Không phát hiện cảnh báo trọng yếu trong quá trình phân tích tĩnh.");
  }

  if (report.technology.runtime.length > 0) {
    strengths.push(`Runtime được xác định: ${report.technology.runtime.join(", ")}.`);
  }

  if (report.structure.serviceLayers.length === 0) {
    recommendations.push("Tạo layer service/repository rõ ràng để tăng tính tổ chức và dễ kiểm thử.");
  }

  if (report.structure.topLevel.length > 0 && report.structure.topLevel.length < 4) {
    recommendations.push("Tách thêm module theo chức năng để giảm độ phụ thuộc và khó mở rộng.");
  }

  const templateChecklist: TemplateChecklistItem[] = [
    {
      item: "Project manifest",
      status: report.technology.packageManager || report.technology.dependencies.length > 0 ? "pass" : "missing",
      detail: report.technology.packageManager ? `Package manager: ${report.technology.packageManager}` : "Không phát hiện manifest hoặc package manager.",
    },
    {
      item: "Framework",
      status: report.technology.frameworks.length > 0 ? "pass" : "warn",
      detail: report.technology.frameworks.length > 0 ? report.technology.frameworks.map((item) => item.name).join(", ") : "Không rõ stack framework chính.",
    },
    {
      item: "Frontend UI",
      status: report.api.frontendRoutes.length > 0 ? "pass" : report.structure.entryPoints.length > 0 ? "warn" : "missing",
      detail: report.api.frontendRoutes.length > 0 ? `${report.api.frontendRoutes.length} route UI được phát hiện.` : "Thiếu route UI hoặc page entry rõ ràng.",
    },
    {
      item: "API layer",
      status: report.api.routes.length > 0 ? "pass" : "warn",
      detail: report.api.routes.length > 0 ? `${report.api.routes.length} endpoint API được nhận diện.` : "Chưa thấy route backend rõ ràng.",
    },
    {
      item: "Database model",
      status: report.database.tables.length > 0 ? "pass" : "warn",
      detail: report.database.tables.length > 0 ? `${report.database.tables.length} model/table được tìm thấy.` : "Chưa phát hiện schema hoặc model dữ liệu.",
    },
    {
      item: "Service layer",
      status: report.structure.serviceLayers.length > 0 ? "pass" : "warn",
      detail: report.structure.serviceLayers.length > 0 ? `${report.structure.serviceLayers.length} file service/repository được nhận diện.` : "Thiếu layer service hoặc repository.",
    },
    {
      item: "Modular structure",
      status: report.structure.modules.length > 0 ? "pass" : "warn",
      detail: report.structure.modules.length > 0 ? `Module chính: ${report.structure.modules.map(translateProjectModuleName).join(", ")}` : "Cấu trúc module chưa rõ.",
    },
  ];

  const architectureScore = clamp(Math.round(
    30 +
      (report.technology.frameworks.length * 12) +
      (report.api.routes.length * 5) +
      (report.api.frontendRoutes.length * 4) +
      (report.database.tables.length * 5) +
      (report.structure.modules.length * 6) +
      (report.structure.serviceLayers.length * 3)
  ), 0, 100);

  const securityScore = clamp(Math.round(
    100 -
      (report.warnings.length * 12) -
      (report.database.provider ? 0 : 8) -
      (report.technology.dependencies.some((dep) => dep.name.includes("dotenv")) ? 0 : 5)
  ), 0, 100);

  const complianceScore = clamp(Math.round(
    (templateChecklist.filter((item) => item.status === "pass").length / templateChecklist.length) * 100
  ), 0, 100);

  const overallScore = clamp(Math.round(
    (architectureScore * 0.45) +
    (complianceScore * 0.35) +
    (securityScore * 0.2)
  ), 0, 100);

  const headline =
    overallScore >= 80
      ? `Dự án có chất lượng kiến trúc tốt và sẵn sàng phát triển thêm.`
      : overallScore >= 60
        ? `Dự án ở mức ổn định nhưng cần củng cố cấu trúc và bảo mật.`
        : `Dự án đang ở giai đoạn đầu; cần cải thiện rõ ràng về module và policy bảo mật.`;

  return {
    executiveSummary: {
      headline,
      strengths: strengths.slice(0, 4),
      risks: risks.slice(0, 4),
      recommendations: recommendations.slice(0, 4),
    },
    quality: {
      architectureScore,
      securityScore,
      complianceScore,
      overallScore,
    },
    architectureScore,
    securityScore,
    complianceScore,
    overallScore,
    templateChecklist,
  };
}

function clamp(value: number, min: number, max: number) {
  return Math.min(max, Math.max(min, value));
}

export function analyzeProjectBundle(input: { files: ProjectFile[]; maxBytes?: number }): ProjectAnalysisReport {
  const maxBytes = input.maxBytes ?? 20 * 1024 * 1024;
  const warnings: WarningItem[] = [];
  const filtered: ProjectFile[] = [];
  let totalBytes = 0;

  for (const file of input.files) {
    const path = normalizePath(file.path);
    if (!path || isIgnoredPath(path)) {
      if (detectSecretExposure(file.content)) warnings.push({ code: "SKIPPED_SECRET_FILES", message: `Bỏ qua file chứa secret hoặc không nằm trong phạm vi phân tích: ${path}` });
      continue;
    }

    const content = file.content ?? "";
    const size = file.size ?? content.length;
    if (size <= 0 || !content.trim()) continue;

    if (content.includes("\u0000") || /[\x00-\x08\x0B\x0C\x0E-\x1F]/.test(content)) {
      continue;
    }

    totalBytes += Math.min(size, 500_000);
    filtered.push({ ...file, path, content: content.slice(0, 500_000), size: Math.min(size, 500_000) });
  }

  const packageInfo = buildPackageMetadata(filtered);
  const manifest = packageInfo.manifest;
  const projectName =
    (typeof manifest?.name === "string" && manifest.name) ||
    filtered.find((file) => normalizePath(file.path).includes("package.json"))?.path.split("/").slice(0, -1).at(-1) ||
    "unknown-project";

  const languages = detectLanguages(filtered, manifest as Record<string, unknown> | null);
  const frameworks = detectFrameworks(filtered, manifest as Record<string, unknown> | null, packageInfo.dependencies);
  const api = detectApiRoutes(filtered);
  const database = detectDatabase(filtered);
  const structure = detectStructure(filtered);
  const runtime = Array.from(new Set([
    ...(packageInfo.packageManager ? [packageInfo.packageManager] : []),
    ...(frameworks.some((item) => item.name === "Next.js") ? ["Node.js/Next.js"] : []),
    ...(frameworks.some((item) => item.name === "React") ? ["React client runtime"] : []),
    ...(frameworks.some((item) => item.name === "Vite") ? ["Vite build pipeline"] : []),
  ]));

  const status: "OK" | "PARTIAL" = totalBytes > maxBytes ? "PARTIAL" : "OK";

  if (filtered.length > 3000) {
    warnings.push({ code: "ANALYSIS_LIMITED", message: "Phân tích bị giới hạn vì số file vượt ngưỡng khuyến nghị." });
  }

  if (totalBytes > maxBytes) {
    warnings.push({ code: "SOURCE_LIMIT_EXCEEDED", message: `Dung lượng nguồn đã vượt ngưỡng an toàn (${Math.round(totalBytes / 1024 / 1024)} MB > ${Math.round(maxBytes / 1024 / 1024)} MB).` });
  }

  if (!filtered.some((file) => normalizePath(file.path) === "package.json") && !filtered.some((file) => normalizePath(file.path).includes("composer.json"))) {
    warnings.push({ code: "NO_MANIFEST", message: "Không phát hiện manifest gốc của framework hoặc dependency; kết quả dựa trên cấu trúc file và chữ ký mã nguồn." });
  }

  return {
    summary: {
      projectName,
      totalFiles: filtered.length,
      analyzedFiles: filtered.length,
      sourceBytes: totalBytes,
      status,
      note: status === "OK" ? "Đã phân tích thành công trong phạm vi mức an toàn." : "Phân tích được thực hiện một phần do vượt giới hạn cấu hình hoặc tài nguyên.",
    },
    technology: {
      languages,
      frameworks,
      dependencies: packageInfo.dependencies,
      packageManager: packageInfo.packageManager,
      runtime,
    },
    database: {
      provider: database.provider,
      tables: database.tables,
      relations: database.relations,
      erd: database.erd,
    },
    api: { routes: api.routes, frontendRoutes: api.frontendRoutes },
    structure,
    warnings,
  };
}
