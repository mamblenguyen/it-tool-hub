export type SqlDialect = "postgres" | "mysql" | "sqlite";

export type ColumnDefinition = {
  name: string;
  type: string;
  isPrimary: boolean;
  isNullable: boolean;
  isUnique: boolean;
  defaultValue?: string;
  isForeignKey?: boolean;
  foreignTable?: string;
  foreignColumn?: string;
  /** Allowed values for enum columns (Prisma `enum`, SQL `ENUM(...)` / `CHECK (... IN (...))`) */
  enumValues?: string[];
};

export type TableDefinition = {
  name: string;
  columns: ColumnDefinition[];
  comment?: string;
};

export type RelationDefinition = {
  id: string;
  sourceTable: string;
  sourceColumn: string;
  targetTable: string;
  targetColumn: string;
  cardinality: "1:1" | "1:N" | "N:N";
};

export type SchemaModel = {
  tables: TableDefinition[];
  relations: RelationDefinition[];
};

export type MockFieldType =
  // Identifiers
  | "id"
  | "uuid"
  | "cuid"
  | "fk_int"
  // People & contact
  | "name_vi"
  | "name_en"
  | "username"
  | "email"
  | "phone_vn"
  | "gender"
  | "role"
  // Organisation & place
  | "company"
  | "province_vn"
  | "address"
  | "country"
  // Text
  | "title"
  | "product"
  | "slug"
  | "word"
  | "sentence"
  | "paragraph"
  | "code"
  | "status"
  | "enum"
  // Web & tech
  | "url"
  | "image_url"
  | "url_path"
  | "http_method"
  | "http_status"
  | "ip"
  | "user_agent"
  | "password_hash"
  | "token"
  | "semver"
  | "locale"
  | "mime_type"
  | "file_name"
  | "color"
  | "currency"
  // Numbers
  | "integer"
  | "small_int"
  | "sequence"
  | "count"
  | "rating"
  | "percent"
  | "age"
  | "year"
  | "decimal"
  | "price_vnd"
  | "price_usd"
  | "file_size"
  | "latitude"
  | "longitude"
  // Boolean
  | "boolean"
  // Dates
  | "created_at"
  | "updated_at"
  | "date_recent"
  | "date_future"
  | "date_past"
  | "birthday"
  // Structured
  | "json"
  | "json_array"
  | "null";

export type MockFieldSpec = {
  name: string;
  type: MockFieldType;
  /** Values to pick from for `enum` / `status` / `role` */
  options?: string[];
  /** Emit NULL for a share of rows (nullable columns) */
  nullable?: boolean;
};
