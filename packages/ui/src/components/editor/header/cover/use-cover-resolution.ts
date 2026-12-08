import { documentService } from "@yaad/core/services/document-service";
import { useCallback, useEffect, useState } from "react";

export type CoverStatus = "error" | "idle" | "loaded" | "loading" | "resolving";

export interface CoverResolutionResult {
  displayUrl: string | undefined;
  status: CoverStatus;
  setImageLoaded: () => void;
  setImageError: () => void;
  retry: () => void;
}

export function useCoverResolution(
  coverImage: string | undefined,
): CoverResolutionResult {
  const isBlobCover = Boolean(coverImage?.startsWith("blob_"));
  const [resolvedBlob, setResolvedBlob] = useState<{
    key: string;
    url: string | undefined;
    status: CoverStatus;
  } | null>(null);
  const [directStatus, setDirectStatus] = useState<{
    url: string | undefined;
    status: CoverStatus;
  }>({ url: coverImage, status: "loading" });
  const [retryCounter, setRetryCounter] = useState(0);

  const blobCacheKey = isBlobCover ? `${coverImage}:${retryCounter}` : "";

  useEffect(() => {
    if (!coverImage || !coverImage.startsWith("blob_")) return;

    let active = true;
    let createdObjectUrl: string | null = null;
    const currentKey = `${coverImage}:${retryCounter}`;

    void documentService
      .getBlob(coverImage)
      .then((blob) => {
        if (!active) return;

        if (blob) {
          createdObjectUrl = URL.createObjectURL(blob);
          setResolvedBlob({
            key: currentKey,
            url: createdObjectUrl,
            status: "loading",
          });
        } else {
          setResolvedBlob({
            key: currentKey,
            url: undefined,
            status: "error",
          });
        }
      })
      .catch(() => {
        if (!active) return;
        setResolvedBlob({
          key: currentKey,
          url: undefined,
          status: "error",
        });
      });

    return () => {
      active = false;

      if (createdObjectUrl) {
        URL.revokeObjectURL(createdObjectUrl);
      }
    };
  }, [coverImage, retryCounter]);

  const setImageLoaded = useCallback(() => {
    if (isBlobCover) {
      setResolvedBlob((prev) =>
        prev && prev.key === blobCacheKey
          ? { ...prev, status: "loaded" }
          : prev,
      );
    } else {
      setDirectStatus({ url: coverImage, status: "loaded" });
    }
  }, [isBlobCover, blobCacheKey, coverImage]);

  const setImageError = useCallback(() => {
    if (isBlobCover) {
      setResolvedBlob((prev) =>
        prev && prev.key === blobCacheKey ? { ...prev, status: "error" } : prev,
      );
    } else {
      setDirectStatus({ url: coverImage, status: "error" });
    }
  }, [isBlobCover, blobCacheKey, coverImage]);

  const retry = useCallback(() => {
    if (!isBlobCover) {
      setDirectStatus({ url: coverImage, status: "loading" });
    }
    setRetryCounter((prev) => prev + 1);
  }, [isBlobCover, coverImage]);

  if (!coverImage) {
    return {
      displayUrl: undefined,
      status: "idle",
      setImageLoaded,
      setImageError,
      retry,
    };
  }

  if (isBlobCover) {
    const activeBlob = resolvedBlob?.key === blobCacheKey ? resolvedBlob : null;

    return {
      displayUrl: activeBlob?.url,
      status: activeBlob?.status ?? "resolving",
      setImageLoaded,
      setImageError,
      retry,
    };
  }

  const effectiveDirectStatus =
    directStatus.url === coverImage ? directStatus.status : "loading";

  return {
    displayUrl: coverImage,
    status: effectiveDirectStatus,
    setImageLoaded,
    setImageError,
    retry,
  };
}
