// Claude giả dùng cho test: hành vi phụ thuộc token được truyền qua CLAUDE_CODE_OAUTH_TOKEN
import fs from "node:fs";
fs.readFileSync(0); // đọc hết prompt trên stdin
const token = process.env.CLAUDE_CODE_OAUTH_TOKEN || "(none)";
const args = process.argv.slice(2).join(" ");
const out = (o) => process.stdout.write(JSON.stringify(o) + "\n");
out({ type: "system", subtype: "init", session_id: "sess-1" });
if (token === "(none)" && process.env.FAKE_LOCAL_LIMITED) out({ type: "result", is_error: true, result: "Claude usage limit reached (local login).", session_id: "sess-1" });
else if (token === "limited-token") out({ type: "result", is_error: true, result: "Claude usage limit reached. Your limit will reset at 5pm.", session_id: "sess-1" });
else if (token === "fivehour-token") out({ type: "result", is_error: true, result: "You've hit your 5-hour limit · resets 6pm (Asia/Ho_Chi_Minh)", session_id: "sess-1" });
else if (token === "bad-token") out({ type: "result", is_error: true, result: "Invalid authentication credentials. Please run /login", session_id: "sess-1" });
else if (token === "boom-token") out({ type: "result", is_error: true, result: "Something unrelated went wrong", session_id: "sess-1" });
else out({ type: "result", is_error: false, result: `ok token=${token} apikey=${process.env.ANTHROPIC_API_KEY ?? "(none)"} args=${args}`, session_id: "sess-1" });
