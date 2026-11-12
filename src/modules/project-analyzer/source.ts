import AdmZip from "adm-zip";
import { AppError } from "@/core/errors";
import type { ProjectFile } from "@/modules/project-analyzer/service";

/** Giới hạn để một file ZIP nhỏ không thể bung ra làm cạn bộ nhớ của function (zip bomb). */
export const SOURCE_LIMITS = {
  /** ZIP người dùng upload (dữ liệu nén) */
  maxUploadBytes: 4 * 1024 * 1024,
  /** Archive tải từ GitHub (dữ liệu nén) */
  maxArchiveBytes: 30 * 1024 * 1024,
  /** Tổng dung lượng sau giải nén của các file được đọc */
  maxSourceBytes: 20 * 1024 * 1024,
  /** File lớn hơn mức này bị bỏ qua (thường là asset/bundle, không cần cho phân tích) */
  maxFileBytes: 500_000,
  maxEntries: 8_000,
  /** Tỷ lệ nén bất thường của một file → nghi zip bomb */
  maxCompressionRatio: 200,
} as const;

const SUPPORTED_HOSTS = new Set(["github.com", "www.github.com"]);
const TEXT_EXT = /\.(js|mjs|cjs|ts|tsx|jsx|json|md|yml|yaml|toml|ini|env\.example|sql|prisma|graphql|php|py|java|kt|cs|go|rs|rb|vue|svelte|html|css|scss|txt|xml|gradle|sh)$/i;

export function normalizeGitHubRepoUrl(url: string) {
  let parsed: URL;
  try {
    parsed = new URL(url);
  } catch {
    throw new AppError("VALIDATION", "URL repository không hợp lệ.");
  }
  const host = parsed.hostname.toLowerCase();
  const pathPieces = parsed.pathname.split("/").filter(Boolean);

  if (pathPieces.length < 2) {
    throw new AppError("VALIDATION", "URL repository cần có định dạng https://github.com/<owner>/<repo>.");
  }

  const owner = pathPieces[0];
  const repo = pathPieces[1].replace(/\.git$/i, "");
  const safeName = /^[A-Za-z0-9_.-]+$/;

  if (!safeName.test(owner) || !safeName.test(repo)) {
    throw new AppError("VALIDATION", "URL repository không hợp lệ.");
  }

  return { host, owner, repo };
}

function normalizeArchivePath(path: string) {
  return path.replace(/\\/g, "/").replace(/^\/+/, "").replace(/\.\.(?:\/|$)/g, "");
}

function isIgnoredPath(path: string) {
  return !path || path.startsWith("__MACOSX/") || /(^|\/)(\.git|node_modules|vendor|dist|build|\.next)\//.test(path);
}

function looksLikeText(text: string) {
  if (text.length === 0) return true;
  const sample = text.slice(0, 4000);
  let printable = 0;
  for (const char of sample) if (/[ -~\n\r\t -￿]/.test(char) && char !== "�") printable += 1;
  return printable / sample.length >= 0.85;
}

/** Đọc các file văn bản trong ZIP, kiểm tra dung lượng TRƯỚC khi giải nén từng file. */
export function extractProjectFiles(buffer: Buffer): ProjectFile[] {
  let zip: AdmZip;
  try {
    zip = new AdmZip(buffer);
  } catch {
    throw new AppError("VALIDATION", "File ZIP bị hỏng hoặc không đúng định dạng.");
  }

  const entries = zip.getEntries();
  if (entries.length > SOURCE_LIMITS.maxEntries) {
    throw new AppError("VALIDATION", `ZIP có quá nhiều file (tối đa ${SOURCE_LIMITS.maxEntries}).`);
  }

  const files: ProjectFile[] = [];
  let total = 0;

  for (const entry of entries) {
    if (entry.isDirectory) continue;
    const path = normalizeArchivePath(entry.entryName);
    if (isIgnoredPath(path)) continue;

    const declaredSize = entry.header.size;
    const compressedSize = Math.max(1, entry.header.compressedSize);
    if (declaredSize === 0 || declaredSize > SOURCE_LIMITS.maxFileBytes) continue;
    if (declaredSize / compressedSize > SOURCE_LIMITS.maxCompressionRatio) continue;
    if (total + declaredSize > SOURCE_LIMITS.maxSourceBytes) {
      throw new AppError("VALIDATION", "Source giải nén vượt ngưỡng 20 MB. Vui lòng chọn phạm vi nhỏ hơn.");
    }

    const data = entry.getData();
    // Header có thể khai sai kích thước: kiểm tra lại dữ liệu thực.
    if (!data || data.length === 0 || data.length > SOURCE_LIMITS.maxFileBytes) continue;
    total += data.length;
    if (total > SOURCE_LIMITS.maxSourceBytes) {
      throw new AppError("VALIDATION", "Source giải nén vượt ngưỡng 20 MB. Vui lòng chọn phạm vi nhỏ hơn.");
    }

    const text = data.toString("utf8");
    if (!TEXT_EXT.test(path) && !looksLikeText(text)) continue;
    files.push({ path, content: text, size: data.length });
  }

  return files;
}

export async function loadZipUpload(file: File, maxBytes = SOURCE_LIMITS.maxUploadBytes): Promise<ProjectFile[]> {
  if (file.size > maxBytes) {
    throw new AppError("VALIDATION", `ZIP upload vượt quá giới hạn ${Math.round(maxBytes / 1024 / 1024)} MB.`);
  }
  return extractProjectFiles(Buffer.from(await file.arrayBuffer()));
}

/** Đọc body của response nhưng dừng ngay khi vượt giới hạn (không tin header content-length). */
async function readLimited(response: Response, limit: number): Promise<Buffer> {
  const declared = Number(response.headers.get("content-length") ?? 0);
  if (declared > limit) throw new AppError("VALIDATION", "Repository quá lớn để phân tích. Hãy upload ZIP phần source cần phân tích.");
  if (!response.body) return Buffer.alloc(0);

  const reader = response.body.getReader();
  const chunks: Uint8Array[] = [];
  let received = 0;
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    received += value.byteLength;
    if (received > limit) {
      await reader.cancel();
      throw new AppError("VALIDATION", "Repository quá lớn để phân tích. Hãy upload ZIP phần source cần phân tích.");
    }
    chunks.push(value);
  }
  return Buffer.concat(chunks);
}

export async function fetchGitHubRepository(url: string): Promise<ProjectFile[]> {
  const { host, owner, repo } = normalizeGitHubRepoUrl(url);
  if (!SUPPORTED_HOSTS.has(host)) throw new AppError("VALIDATION", "Chỉ hỗ trợ GitHub public repository (github.com).");

  const headers = { "User-Agent": "IT-Tool-Hub-Project-Analyzer" };
  const infoResponse = await fetch(`https://api.github.com/repos/${owner}/${repo}`, {
    headers: { ...headers, Accept: "application/vnd.github+json" },
    cache: "no-store",
    signal: AbortSignal.timeout(15_000),
  });
  // GitHub API không token chỉ cho 60 request/giờ/IP, và trên Vercel IP này dùng chung với khách hàng khác nên rất dễ
  // bị 403/429. Khi đó bỏ qua bước đọc thông tin và tải thẳng nhánh mặc định (HEAD) từ codeload (không tính vào hạn
  // mức API); dung lượng vẫn được chặn bởi readLimited bên dưới.
  const rateLimited = infoResponse.status === 403 || infoResponse.status === 429;
  if (!infoResponse.ok && !rateLimited) {
    throw new AppError("VALIDATION", "Repository không tồn tại hoặc không phải public repository.");
  }

  let archivePath = "zip/HEAD";
  if (infoResponse.ok) {
    const repoInfo = (await infoResponse.json()) as { default_branch?: string; size?: number };
    // `size` của GitHub API tính bằng KB (toàn bộ repo, gồm cả lịch sử) — chặn sớm repo quá lớn.
    if ((repoInfo.size ?? 0) > 200 * 1024) {
      throw new AppError("VALIDATION", "Repository quá lớn để phân tích. Hãy upload ZIP phần source cần phân tích.");
    }
    if (repoInfo.default_branch) archivePath = `zip/refs/heads/${encodeURI(repoInfo.default_branch)}`;
  }

  const archiveResponse = await fetch(`https://codeload.github.com/${owner}/${repo}/${archivePath}`, {
    headers,
    cache: "no-store",
    signal: AbortSignal.timeout(30_000),
  });
  if (!archiveResponse.ok) throw new AppError("VALIDATION", "Không thể tải archive của repository này.");

  return extractProjectFiles(await readLimited(archiveResponse, SOURCE_LIMITS.maxArchiveBytes));
}
