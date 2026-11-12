export type EndpointAccessRole = "client" | "công_khai" | "tenant" | "admin" | "partner" | "super_admin" | "system";

const ACCESS_ROLE_LABELS: Record<string, EndpointAccessRole> = {
  CLIENT: "client",
  "CÔNG_KHAI": "công_khai",
  PUBLIC: "công_khai",
  // Minihouse's own renter/tenant, self-service (cổng cư dân) — a different audience from Homestay's "client".
  "KHÁCH_THUÊ": "tenant",
  ADMIN: "admin",
  "TÀI_KHOẢN_CÓ_QUYỀN": "admin",
  "MỌI_TÀI_KHOẢN_ADMIN": "admin",
  // The partner's own owner account (as opposed to its staff, who are plain "admin").
  "CHỦ_ĐỐI_TÁC": "partner",
  SUPER_ADMIN: "super_admin",
  // Machine-to-machine: webhooks, device callbacks, integrations — no human account involved.
  "TÍCH_HỢP": "system",
};

/** Short badge text for a role, kept to 2-3 letters so it never wraps a sidebar row. */
export const ACCESS_ROLE_ABBR: Record<EndpointAccessRole, string> = {
  client: "KH",
  "công_khai": "CK",
  tenant: "CD",
  admin: "AD",
  partner: "ĐT",
  super_admin: "SA",
  system: "HT",
};

/** Full Vietnamese label for a role, shown in tooltips and on the endpoint's own page. */
export const ACCESS_ROLE_LABEL: Record<EndpointAccessRole, string> = {
  client: "Khách",
  "công_khai": "Công khai",
  tenant: "Cư dân (khách thuê)",
  admin: "Admin",
  partner: "Chủ đối tác",
  super_admin: "Super Admin",
  system: "Hệ thống (tích hợp)",
};

const ROLE_ORDER: readonly EndpointAccessRole[] = ["client", "công_khai", "tenant", "admin", "partner", "super_admin", "system"];

/** Extracts supported access markers from the beginning of an endpoint summary. */
export function parseEndpointAccess(summary: string): { title: string; roles: EndpointAccessRole[] } {
  const roles: EndpointAccessRole[] = [];
  let title = summary.trim();

  while (title.startsWith("[")) {
    const closingBracket = title.indexOf("]");
    if (closingBracket < 0) break;

    const marker = title.slice(1, closingBracket).trim().toLocaleUpperCase("vi");
    const role = ACCESS_ROLE_LABELS[marker];
    if (!role) break;

    if (!roles.includes(role)) roles.push(role);
    title = title.slice(closingBracket + 1).trimStart();
  }

  const orderedRoles = ROLE_ORDER.filter((role) => roles.includes(role));
  return { title, roles: orderedRoles };
}

export function endpointAccessTone(role: EndpointAccessRole): "green" | "amber" | "blue" | "red" | "purple" | "teal" | "muted" {
  if (role === "client") return "green";
  if (role === "công_khai") return "amber";
  if (role === "tenant") return "teal";
  if (role === "partner") return "purple";
  if (role === "super_admin") return "red";
  if (role === "system") return "muted";
  return "blue"; // admin
}
