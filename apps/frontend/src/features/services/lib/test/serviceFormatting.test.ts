import { expect, it } from "vitest";
import { serviceBytes } from "@/entities/service/lib/serviceFormatting";
it("keeps small measured usage visible instead of rounding it to zero MiB", () => {
  expect(serviceBytes(560 * 1024, "en")).toBe("560 KiB");
  expect(serviceBytes(1, "en")).toBe("1 B");
  expect(serviceBytes(512 * 1048576, "en")).toBe("512 MiB");
  expect(serviceBytes(0, "en")).toBe("0 MiB");
  expect(serviceBytes(Number.NaN, "en")).toBe("—");
});
