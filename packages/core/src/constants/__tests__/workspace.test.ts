import { describe, expect, it } from "vitest";

import { DEFAULT_WORKSPACE } from "../workspace";

describe("workspace constants", () => {
  it("defines the default personal workspace id", () => {
    expect(DEFAULT_WORKSPACE).toBe("ws_personal");
  });
});
