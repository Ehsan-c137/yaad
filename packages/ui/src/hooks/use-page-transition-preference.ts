"use client";

import { useEffect, useSyncExternalStore } from "react";

import type { DevicePerformanceInfo } from "@/lib/device-performance";

import { getDevicePerformanceInfo } from "@/lib/device-performance";

import { useLocalStorage } from "./use-local-storage";

export type TransitionPreference = "auto" | "disabled" | "enabled";

export interface PageTransitionPreferenceResult {
  deviceInfo: DevicePerformanceInfo;
  isLowDevice: boolean;
  preference: TransitionPreference;
  setPreference: (preference: TransitionPreference) => void;
  transitionsEnabled: boolean;
}

type NavigatorWithConnection = Navigator & {
  connection?: {
    addEventListener?: (type: string, listener: () => void) => void;
    removeEventListener?: (type: string, listener: () => void) => void;
  };
};

const deviceListeners = new Set<() => void>();
let cachedDeviceInfo: DevicePerformanceInfo | null = null;
let cleanupDeviceListeners: (() => void) | null = null;

function refreshDeviceInfo() {
  cachedDeviceInfo = getDevicePerformanceInfo();
  deviceListeners.forEach((listener) => listener());
}

function subscribeDeviceInfo(callback: () => void): () => void {
  deviceListeners.add(callback);

  if (deviceListeners.size === 1 && typeof window !== "undefined") {
    cachedDeviceInfo = getDevicePerformanceInfo();
    const motionMedia = window.matchMedia("(prefers-reduced-motion: reduce)");
    const dataMedia = window.matchMedia("(prefers-reduced-data: reduce)");
    const nav = window.navigator as NavigatorWithConnection;

    motionMedia.addEventListener("change", refreshDeviceInfo);
    dataMedia.addEventListener("change", refreshDeviceInfo);

    if (typeof nav.connection?.addEventListener === "function") {
      nav.connection.addEventListener("change", refreshDeviceInfo);
    }

    cleanupDeviceListeners = () => {
      motionMedia.removeEventListener("change", refreshDeviceInfo);
      dataMedia.removeEventListener("change", refreshDeviceInfo);

      if (typeof nav.connection?.removeEventListener === "function") {
        nav.connection.removeEventListener("change", refreshDeviceInfo);
      }
    };
  }

  return () => {
    deviceListeners.delete(callback);

    if (deviceListeners.size === 0) {
      cleanupDeviceListeners?.();
      cleanupDeviceListeners = null;
      cachedDeviceInfo = null;
    }
  };
}

const SERVER_DEVICE_INFO: DevicePerformanceInfo = {
  cores: null,
  deviceMemory: null,
  saveData: false,
  prefersReducedMotion: false,
  prefersReducedData: false,
  isLowEndDevice: false,
};

function getDeviceSnapshot(): DevicePerformanceInfo {
  if (typeof window === "undefined") return SERVER_DEVICE_INFO;
  if (!cachedDeviceInfo) {
    cachedDeviceInfo = getDevicePerformanceInfo();
  }

  return cachedDeviceInfo;
}

function getServerDeviceSnapshot(): DevicePerformanceInfo {
  return SERVER_DEVICE_INFO;
}

export function usePageTransitionPreference(): PageTransitionPreferenceResult {
  const [preference, setPreference] = useLocalStorage<TransitionPreference>(
    "page-transition-preference",
    "auto",
  );

  const deviceInfo = useSyncExternalStore(
    subscribeDeviceInfo,
    getDeviceSnapshot,
    getServerDeviceSnapshot,
  );

  const transitionsEnabled =
    preference === "enabled"
      ? !deviceInfo.prefersReducedMotion
      : preference === "disabled"
        ? false
        : !deviceInfo.isLowEndDevice;

  useEffect(() => {
    if (typeof document !== "undefined") {
      const lowVal = deviceInfo.isLowEndDevice ? "true" : "false";
      const transVal = transitionsEnabled ? "enabled" : "disabled";

      if (document.documentElement.dataset.lowDevice !== lowVal) {
        document.documentElement.dataset.lowDevice = lowVal;
      }
      if (document.documentElement.dataset.pageTransitions !== transVal) {
        document.documentElement.dataset.pageTransitions = transVal;
      }
    }
  }, [deviceInfo.isLowEndDevice, transitionsEnabled]);

  return {
    deviceInfo,
    isLowDevice: deviceInfo.isLowEndDevice,
    preference,
    setPreference,
    transitionsEnabled,
  };
}
