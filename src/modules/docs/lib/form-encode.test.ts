import { describe, expect, it } from "vitest";
import { encodeMultipart, encodeUrlencoded, toFormPairs } from "@/modules/docs/lib/form-encode";
import { bodyFieldsOf } from "@/modules/docs/lib/body-fields";

describe("toFormPairs", () => {
  it("uses bracket syntax for nested objects and arrays, and 1/0 for booleans", () => {
    expect(toFormPairs({ name: "A", room: { id: 5 }, ids: [1, 2], active: true, off: false, skip: null })).toEqual([
      ["name", "A"], ["room[id]", "5"], ["ids[0]", "1"], ["ids[1]", "2"], ["active", "1"], ["off", "0"],
    ]);
  });
});

describe("encoders", () => {
  it("url-encodes names and values", () => {
    expect(encodeUrlencoded([["a[b]", "x y&z"]])).toBe("a%5Bb%5D=x%20y%26z");
  });
  it("builds a multipart body with the boundary and CRLF line ends", () => {
    expect(encodeMultipart([["phone", "09"]], "B")).toBe('--B\r\nContent-Disposition: form-data; name="phone"\r\n\r\n09\r\n--B--\r\n');
  });
});

describe("bodyFieldsOf", () => {
  it("lists top-level properties with required, enum and file markers", () => {
    const fields = bodyFieldsOf({ type: "object", required: ["name"], properties: { name: { type: "string", description: "Tên" }, kind: { type: "string", enum: ["a", "b"] }, photo: { type: "string", format: "binary" }, n: { type: "integer" } } });
    expect(fields).toEqual([
      { name: "name", type: "string", required: true, description: "Tên", enum: undefined },
      { name: "kind", type: "string", required: false, description: undefined, enum: ["a", "b"] },
      { name: "photo", type: "file", required: false, description: undefined, enum: undefined },
      { name: "n", type: "integer", required: false, description: undefined, enum: undefined },
    ]);
    expect(bodyFieldsOf(null)).toEqual([]);
  });
});
