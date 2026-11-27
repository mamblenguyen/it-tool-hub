import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { applyUpdate } from "../updater.mjs";

const mk = () => fs.mkdtempSync(path.join(os.tmpdir(), "ap-upd-"));
const files = ["a.mjs", "b.html"];

test("replaces only changed files and reports them", async () => {
  const dir = mk();
  fs.writeFileSync(path.join(dir, "a.mjs"), "export const v = 1;\n");
  fs.writeFileSync(path.join(dir, "b.html"), "<p>same</p>");
  const remote = { "a.mjs": "export const v = 2;\n", "b.html": "<p>same</p>" };
  const changed = await applyUpdate({ dir, repo: "x/y", files, fetchFile: async (_r, _b, f) => remote[f] });
  assert.deepEqual(changed, ["a.mjs"]);
  assert.equal(fs.readFileSync(path.join(dir, "a.mjs"), "utf8"), remote["a.mjs"]);
  assert.deepEqual(await applyUpdate({ dir, repo: "x/y", files, fetchFile: async (_r, _b, f) => remote[f] }), []);
});

test("a broken download changes nothing", async () => {
  const dir = mk();
  fs.writeFileSync(path.join(dir, "a.mjs"), "export const v = 1;\n");
  fs.writeFileSync(path.join(dir, "b.html"), "old");
  const remote = { "a.mjs": "export const v = ;;(\n", "b.html": "new" };
  await assert.rejects(applyUpdate({ dir, repo: "x/y", files, fetchFile: async (_r, _b, f) => remote[f] }));
  assert.equal(fs.readFileSync(path.join(dir, "b.html"), "utf8"), "old");
  assert.equal(fs.readFileSync(path.join(dir, "a.mjs"), "utf8"), "export const v = 1;\n");
});

test("a failed fetch changes nothing", async () => {
  const dir = mk();
  fs.writeFileSync(path.join(dir, "a.mjs"), "export const v = 1;\n");
  await assert.rejects(applyUpdate({ dir, repo: "x/y", files, fetchFile: async (_r, _b, f) => { if (f === "b.html") throw new Error("net"); return "export const v = 9;\n"; } }));
  assert.equal(fs.readFileSync(path.join(dir, "a.mjs"), "utf8"), "export const v = 1;\n");
});
