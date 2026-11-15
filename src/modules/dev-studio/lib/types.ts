export type IndentSize = "2" | "4" | "tab";

export type FormatLanguage = "json" | "yaml" | "xml" | "sql";

export type JsonStats = {
  bytes: number;
  lines: number;
  characters: number;
  depth: number;
  keyCount: number;
  arrayCount: number;
  objectCount: number;
};
