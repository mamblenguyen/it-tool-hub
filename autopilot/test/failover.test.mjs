// Chạy: node --test autopilot/test/
import { test, before } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";

const here = import.meta.dirname;
process.env.AUTOPILOT_DATA = fs.mkdtempSync(path.join(os.tmpdir(), "autopilot-test-"));
process.env.AUTOPILOT_CLAUDE_BIN = process.execPath;
process.env.AUTOPILOT_CLAUDE_PREFIX = path.join(here, "fake-claude.mjs");
process.env.ANTHROPIC_API_KEY = "sk-ant-api-should-never-reach-claude";
process.env.CLAUDE_CODE_OAUTH_TOKEN = "parent-token-should-not-leak";

let runner;
before(async () => {
  runner = await import("../runner.mjs");
});

const base = () => ({ id: "t-" + Math.random().toString(36).slice(2, 7), cwd: os.tmpdir(), prompt: "hi", allowed: ["Read"], permissionMode: "default", timeoutMs: 20_000 });

/** Gắn hooks giả: danh sách tài khoản theo thứ tự, ghi lại các báo cáo */
function setup(tokens) {
  const reports = [];
  const used = [];
  runner.hooks.claudeAccount = async (tried) => {
    const a = tokens.find((t) => !tried.has(t.id));
    if (!a) return null;
    used.push(a.id);
    return a;
  };
  runner.hooks.claudeReport = (id, status) => reports.push(`${id}:${status}`);
  return { reports, used };
}

test("chế độ local: chạy đúng một lần, không rò token của tiến trình cha, API key bị gỡ", async () => {
  runner.hooks.claudeAccount = null;
  runner.hooks.claudeReport = null;
  const r = await runner.runClaudeFailover(base());
  assert.equal(r.ok, true);
  assert.match(r.text, /token=\(none\)/);
  assert.match(r.text, /apikey=\(none\)/);
});

test("hết hạn mức thì chuyển sang tài khoản kế tiếp và làm tiếp đúng phiên đang dở", async () => {
  const { reports, used } = setup([
    { id: "A", label: "A", token: "limited-token" },
    { id: "B", label: "B", token: "good-token" },
  ]);
  const r = await runner.runClaudeFailover(base());
  assert.equal(r.ok, true);
  assert.match(r.text, /token=good-token/);
  assert.match(r.text, /--resume sess-1/, "phải --resume phiên của lần chạy trước");
  assert.deepEqual(used, ["A", "B"]);
  assert.deepEqual(reports, ["A:limited", "B:ok"]);
});

test("thông báo hết hạn mức của gói đăng ký (5-hour limit) cũng được nhận ra và chuyển tài khoản", async () => {
  const { reports } = setup([
    { id: "A", label: "A", token: "fivehour-token" },
    { id: "B", label: "B", token: "good-token" },
  ]);
  const r = await runner.runClaudeFailover(base());
  assert.equal(r.ok, true);
  assert.deepEqual(reports, ["A:limited", "B:ok"]);
});

test("token hỏng cũng chuyển tài khoản và được báo là invalid", async () => {
  const { reports } = setup([
    { id: "A", label: "A", token: "limited-token" },
    { id: "B", label: "B", token: "bad-token" },
    { id: "C", label: "C", token: "good-token" },
  ]);
  const r = await runner.runClaudeFailover(base());
  assert.equal(r.ok, true);
  assert.deepEqual(reports, ["A:limited", "B:invalid", "C:ok"]);
});

test("mọi tài khoản đều không dùng được: trả limited để worker tạm dừng và xếp lại việc", async () => {
  const { reports } = setup([
    { id: "A", label: "A", token: "limited-token" },
    { id: "B", label: "B", token: "bad-token" },
  ]);
  const r = await runner.runClaudeFailover(base());
  assert.equal(r.ok, false);
  assert.equal(r.limited, true);
  assert.deepEqual(reports, ["A:limited", "B:invalid"]);
});

test("lỗi không do tài khoản thì không thử tài khoản khác", async () => {
  const { used } = setup([
    { id: "A", label: "A", token: "boom-token" },
    { id: "B", label: "B", token: "good-token" },
  ]);
  const r = await runner.runClaudeFailover(base());
  assert.equal(r.ok, false);
  assert.equal(r.limited, false);
  assert.deepEqual(used, ["A"]);
});

test("không có tài khoản nào dùng được ngay từ đầu", async () => {
  setup([]);
  const r = await runner.runClaudeFailover(base());
  assert.equal(r.ok, false);
  assert.equal(r.limited, true);
});

test("githubEnvFor chỉ đặt biến môi trường, không đụng file", () => {
  const env = runner.githubEnvFor("ghp_x");
  assert.equal(env.GH_TOKEN, "ghp_x");
  assert.equal(env.GIT_TERMINAL_PROMPT, "0");
  assert.match(env.GIT_CONFIG_VALUE_0, /gh auth git-credential/);
});
