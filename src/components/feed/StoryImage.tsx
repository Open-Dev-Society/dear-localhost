"use client";

import React, { useEffect, useRef, useState } from "react";
import { cn } from "@/lib/utils";

interface StoryImageProps {
  src?: string | null;
  alt: string;
  className?: string;
  overlay?: boolean;
}

export function StoryImage({ src, alt, className, overlay }: StoryImageProps) {
  const normalized = src?.replace(/&amp;|&#38;|&#x26;/gi, "&").trim();
  const [failed, setFailed] = useState<string | null>(null);
  const imgRef = useRef<HTMLImageElement>(null);

  useEffect(() => {
    const img = imgRef.current;
    if (normalized && img && img.complete && img.naturalWidth === 0) {
      setFailed(normalized);
    }
  }, [normalized]);


  if (!normalized || failed === normalized) return null;

  const isGitHubOg = normalized.includes("opengraph.githubassets.com");

  return (
    <div
      className={cn(
        "relative overflow-hidden rounded-md border border-line",
        overlay ? "bg-transparent" : isGitHubOg ? "bg-white" : "bg-surface-2",
        className,
      )}
    >
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img
        ref={imgRef}
        src={normalized}
        alt={alt}
        loading="lazy"
        referrerPolicy="no-referrer"
        onError={() => setFailed(normalized)}
        className={cn(
          "w-full h-full block",
          isGitHubOg ? "object-contain" : "object-cover",
        )}
      />
    </div>
  );
}
