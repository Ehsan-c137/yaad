import { fireEvent, render, screen } from "@testing-library/react";
import { beforeEach, describe, expect, it } from "vitest";

import {
  getConfiguredServerUrl,
  setConfiguredServerUrl,
} from "@yaad/core/constants/endpoints";

import { ServerUrlConfig } from "../server-url-config";

describe("ServerUrlConfig", () => {
  beforeEach(() => {
    setConfiguredServerUrl(null);
  });

  it("validates and persists a custom server URL", () => {
    render(<ServerUrlConfig />);

    fireEvent.click(screen.getByRole("button", { name: "Change" }));

    const input = screen.getByLabelText("Sync Server URL");
    fireEvent.change(input, { target: { value: "not-a-url" } });
    fireEvent.click(screen.getByRole("button", { name: "Save" }));
    expect(screen.getByText(/valid url/i)).toBeDefined();
    expect(getConfiguredServerUrl()).toBeNull();

    fireEvent.change(input, {
      target: { value: "https://notes.example.com/" },
    });
    fireEvent.click(screen.getByRole("button", { name: "Save" }));
    expect(getConfiguredServerUrl()).toBe("https://notes.example.com");

    fireEvent.click(screen.getByRole("button", { name: "Reset server URL" }));
    expect(getConfiguredServerUrl()).toBeNull();
  });
});
