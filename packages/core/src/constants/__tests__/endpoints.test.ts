import { afterEach, beforeEach, describe, expect, it } from "vitest";

import {
  getConfiguredServerUrl,
  getDefaultApiBaseUrl,
  getDefaultChatWsUrl,
  getDefaultWsUrl,
  normalizeServerUrl,
  setConfiguredServerUrl,
} from "../endpoints";

describe("endpoints", () => {
  beforeEach(() => {
    setConfiguredServerUrl(null);
  });

  afterEach(() => {
    setConfiguredServerUrl(null);
  });

  it("normalizes http and https server URLs without trailing slashes", () => {
    expect(normalizeServerUrl("https://notes.example.com/")).toBe(
      "https://notes.example.com",
    );
    expect(normalizeServerUrl("  http://192.168.1.50:8080///  ")).toBe(
      "http://192.168.1.50:8080",
    );
  });

  it("rejects empty or non-http(s) URLs", () => {
    expect(() => normalizeServerUrl("")).toThrow();
    expect(() => normalizeServerUrl("ftp://notes.example.com")).toThrow();
    expect(() => normalizeServerUrl("not a url")).toThrow();
  });

  it("resolves API and WebSocket URLs from configured server URL", () => {
    setConfiguredServerUrl("https://notes.example.com/");

    expect(getConfiguredServerUrl()).toBe("https://notes.example.com");
    expect(getDefaultApiBaseUrl()).toBe("https://notes.example.com");
    expect(getDefaultWsUrl()).toBe("wss://notes.example.com/collab");
    expect(getDefaultChatWsUrl()).toBe("wss://notes.example.com/chat");
  });

  it("maps http configured server URL to ws:// WebSocket URL", () => {
    setConfiguredServerUrl("http://192.168.1.20:8080");

    expect(getDefaultWsUrl("/collab")).toBe("ws://192.168.1.20:8080/collab");
    expect(getDefaultChatWsUrl()).toBe("ws://192.168.1.20:8080/chat");
  });
});
