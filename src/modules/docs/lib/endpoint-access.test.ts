import { describe, expect, it } from "vitest";
import { parseEndpointAccess } from "@/modules/docs/lib/endpoint-access";

describe("parseEndpointAccess", () => {
  it("renders the authorized-account marker as admin and lists both roles", () => {
    expect(parseEndpointAccess("[SUPER_ADMIN] [TÀI_KHOẢN_CÓ_QUYỀN] Xoá khách hàng")).toEqual({
      title: "Xoá khách hàng",
      roles: ["admin", "super_admin"],
    });
  });

  it("deduplicates equivalent admin markers", () => {
    expect(parseEndpointAccess("[ADMIN] [TÀI_KHOẢN_CÓ_QUYỀN] Cập nhật khách hàng")).toEqual({
      title: "Cập nhật khách hàng",
      roles: ["admin"],
    });
  });

  it("leaves an ordinary summary unchanged", () => {
    expect(parseEndpointAccess("Danh sách khách hàng")).toEqual({
      title: "Danh sách khách hàng",
      roles: [],
    });
  });

  it("extracts client and public markers as badges", () => {
    expect(parseEndpointAccess("[CLIENT] Xoá tài khoản")).toEqual({ title: "Xoá tài khoản", roles: ["client"] });
    expect(parseEndpointAccess("[CÔNG_KHAI] Đăng nhập")).toEqual({ title: "Đăng nhập", roles: ["công_khai"] });
  });
});
