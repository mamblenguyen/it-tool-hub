"use server";

import { db } from "@/core/db";
import { requireUser } from "@/modules/docs/auth/session";
import { requireSpacePermission } from "@/modules/docs/auth/access";
import { AppError } from "@/core/errors";
import { rateLimit } from "@/core/rate-limit";
import { z } from "zod";
import { endpointInput, parseInput } from "@/modules/docs/lib/validation";
import { deleteEndpoint, saveEndpoint } from "@/modules/docs/services/api-reference";
import { IMPORT_MODES, decodeUpload, importIntoVersion } from "@/modules/docs/services/openapi";
import { UPLOAD_MAX_BYTES, formatMb } from "@/modules/docs/lib/import-limits";
import { loadImportLimits } from "@/modules/docs/lib/import-limits-server";
import { spaceIdOf } from "@/modules/docs/services/space-lookup";
import { revalidatePublic, run, str } from "@/modules/docs/actions/_util";

export async function saveEndpointAction(id: string | null, input: unknown) {
  return run(async () => {
    await requireUser(); // authenticate before touching the database
    const data = parseInput(endpointInput, input);
    const targetGroup = await db.apiGroup.findUnique({ where: { id: data.groupId }, select: { id: true } });
    if (!targetGroup) throw new AppError("VALIDATION", "Nhóm không tồn tại", { groupId: "Nhóm không tồn tại" });
    // Moving an endpoint between projects needs rights in both.
    const targetSpace = await spaceIdOf.apiGroup(data.groupId);
    const { user } = await requireSpacePermission(targetSpace, "api:write");
    if (id) {
      const currentSpace = await spaceIdOf.endpoint(id);
      if (currentSpace !== targetSpace) await requireSpacePermission(currentSpace, "api:write");
    }
    const endpointId = await saveEndpoint(id, data, user.id);
    revalidatePublic();
    return { id: endpointId };
  });
}

export async function deleteEndpointAction(id: string) {
  return run(async () => {
    await requireUser(); // authenticate before touching the database
    const { user } = await requireSpacePermission(await spaceIdOf.endpoint(id), "api:delete");
    await deleteEndpoint(id, user.id);
    revalidatePublic();
  });
}

export async function importOpenApi(fd: FormData) {
  return run(async () => {
    await requireUser(); // authenticate before touching the database
    const versionId = str(fd, "versionId");
    const version = await db.apiVersion.findUnique({ where: { id: versionId } });
    if (!version) throw new AppError("NOT_FOUND", "Không tìm thấy phiên bản API");
    const { user } = await requireSpacePermission(version.spaceId, "api:import");
    // One request per file, so importing a batch of module files needs headroom; still capped against abuse.
    await rateLimit(`import:${user.id}`, 400, 10 * 60_000);
    const file = fd.get("file");
    if (!(file instanceof File) || file.size === 0) throw new AppError("VALIDATION", "Vui lòng chọn file", { file: "Bắt buộc" });
    // file.size is the (gzipped) upload; the decompressed size is checked in decodeUpload / parseSpecText.
    if (file.size > UPLOAD_MAX_BYTES) {
      throw new AppError("VALIDATION", `Dữ liệu gửi lên vượt quá ${formatMb(UPLOAD_MAX_BYTES)} kể cả khi đã nén. Hãy tách file theo module.`, { file: "Quá lớn" });
    }
    if (!/\.(json|ya?ml)$/i.test(file.name)) throw new AppError("VALIDATION", "Chỉ chấp nhận .json, .yaml, .yml", { file: "Sai định dạng" });
    const groupId = str(fd, "groupId") || undefined;
    if (groupId) {
      const group = await db.apiGroup.findUnique({ where: { id: groupId }, select: { versionId: true } });
      if (!group || group.versionId !== versionId) throw new AppError("VALIDATION", "Nhóm không thuộc phiên bản này", { groupId: "Không hợp lệ" });
    }
    const mode = parseInput(z.enum(IMPORT_MODES), str(fd, "mode") || (groupId ? "merge_update" : "replace"));
    const continueFirstLoad = str(fd, "continueFirstLoad") === "1";
    await loadImportLimits();
    const summary = await importIntoVersion({ spaceId: version.spaceId, versionId, userId: user.id, filename: file.name, text: decodeUpload(Buffer.from(await file.arrayBuffer())), mode, groupId, continueFirstLoad });
    revalidatePublic();
    return summary;
  });
}
