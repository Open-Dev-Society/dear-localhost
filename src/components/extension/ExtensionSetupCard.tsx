"use client";

import React, { useState } from "react";
import Link from "next/link";
import { Check, Copy, Download, ExternalLink, PanelRight, Sparkles, X } from "lucide-react";
import { Dialog } from "@/components/layout/Dialog";

const CHROME_EXTENSIONS_URL = "chrome://extensions";
const EDGE_EXTENSIONS_URL = "edge://extensions";

export function ExtensionSetupCard({ compact = false }: { compact?: boolean }) {
  const [copiedUrl, setCopiedUrl] = useState<string | null>(null);

  const copyAddress = async (value: string) => {
    try {
      await navigator.clipboard.writeText(value);
      setCopiedUrl(value);
      setTimeout(() => setCopiedUrl((cur) => (cur === value ? null : cur)), 2500);
    } catch {
      setCopiedUrl(null);
    }
  };

  return (
    <div className={compact ? "space-y-4" : "space-y-6"}>
      <div className="flex flex-wrap items-center gap-3">
        <a
          href="/dear-localhost-extension.zip"
          download="dear-localhost-extension.zip"
          className="primary-button px-5 py-2.5 text-sm"
        >
          <Download size={16} aria-hidden="true" />
          <span>Download extension (.zip)</span>
        </a>
        <button
          type="button"
          onClick={() => copyAddress(CHROME_EXTENSIONS_URL)}
          className="inline-flex min-h-10 items-center gap-1.5 rounded-lg border border-line-strong bg-canvas px-3.5 text-[13px] font-medium text-ink hover:border-flame hover:text-flame transition-colors"
        >
          {copiedUrl === CHROME_EXTENSIONS_URL ? (
            <>
              <Check size={14} className="text-delta-up" aria-hidden="true" />
              <span>Copied chrome://extensions</span>
            </>
          ) : (
            <>
              <Copy size={14} aria-hidden="true" />
              <span>Copy chrome://extensions</span>
            </>
          )}
        </button>
        {!compact && (
          <Link
            href="/feed"
            className="inline-flex min-h-10 items-center gap-1.5 text-[13px] font-medium text-muted hover:text-flame"
          >
            <span>Back to Live feed</span>
            <ExternalLink size={13} aria-hidden="true" />
          </Link>
        )}
      </div>

      <div className={compact ? "grid gap-3" : "grid gap-4 md:grid-cols-3"}>
        <div className="rounded-xl border border-line bg-canvas p-4 space-y-1.5">
          <div className="font-mono text-[11px] font-bold uppercase tracking-wider text-flame">
            Step 01
          </div>
          <h3 className="font-semibold text-[15px] text-ink">Download &amp; unzip</h3>
          <p className="text-[13px] leading-relaxed text-muted">
            Click <strong>Download extension (.zip)</strong> above and extract the{" "}
            <code className="rounded bg-surface-2 px-1 py-0.5 text-[11.5px]">
              dear-localhost-extension
            </code>{" "}
            folder anywhere on your computer.
          </p>
        </div>

        <div className="rounded-xl border border-line bg-canvas p-4 space-y-1.5">
          <div className="font-mono text-[11px] font-bold uppercase tracking-wider text-flame">
            Step 02
          </div>
          <h3 className="font-semibold text-[15px] text-ink">Enable Developer mode</h3>
          <p className="text-[13px] leading-relaxed text-muted">
            Paste{" "}
            <button
              type="button"
              onClick={() => copyAddress(CHROME_EXTENSIONS_URL)}
              className="font-mono text-[12px] text-ink underline decoration-line-strong hover:text-flame"
            >
              chrome://extensions
            </button>{" "}
            (or{" "}
            <button
              type="button"
              onClick={() => copyAddress(EDGE_EXTENSIONS_URL)}
              className="font-mono text-[12px] text-ink underline decoration-line-strong hover:text-flame"
            >
              edge://extensions
            </button>
            ) into your address bar and toggle <strong>Developer mode</strong> on.
          </p>
        </div>

        <div className="rounded-xl border border-line bg-canvas p-4 space-y-1.5">
          <div className="font-mono text-[11px] font-bold uppercase tracking-wider text-flame">
            Step 03
          </div>
          <h3 className="font-semibold text-[15px] text-ink">Click Load unpacked</h3>
          <p className="text-[13px] leading-relaxed text-muted">
            Click <strong>Load unpacked</strong>, pick the extracted folder, then pin the{" "}
            <strong>Dear Localhost</strong> icon and hit <strong>Panel</strong> for Side Panel mode.
          </p>
        </div>
      </div>

      <div className="flex flex-wrap items-center gap-x-4 gap-y-1.5 text-xs text-muted border-t border-line pt-3">
        <span className="inline-flex items-center gap-1.5 font-medium text-ink">
          <PanelRight size={14} className="text-flame" aria-hidden="true" />
          Works on Chrome, Edge, Brave, Arc &amp; Chromium
        </span>
        <span className="inline-flex items-center gap-1.5">
          <Sparkles size={13} className="text-flame" aria-hidden="true" />
          Manifest V3 · Production &amp; localhost:3000 toggle built in
        </span>
      </div>
    </div>
  );
}

export function ExtensionModal({
  isOpen,
  onClose,
}: {
  isOpen: boolean;
  onClose: () => void;
}) {
  if (!isOpen) return null;

  return (
    <Dialog label="Download browser extension" onClose={onClose}>
      <div className="relative w-full max-w-xl rounded-2xl border border-line bg-surface p-5 sm:p-6 shadow-sheet space-y-4">
        <button
          type="button"
          onClick={onClose}
          aria-label="Close"
          className="icon-btn absolute end-3.5 top-3.5"
        >
          <X size={18} />
        </button>
        <div className="space-y-1 pr-8">
          <div className="font-mono text-[11px] font-semibold uppercase tracking-[0.12em] text-flame">
            Chrome &amp; Edge Extension
          </div>
          <h2 className="font-serif text-2xl font-semibold tracking-[-.035em] text-ink">
            Watch the tech wire from any tab.
          </h2>
          <p className="text-sm text-muted">
            Get Live Wire in Chrome’s Side Panel, check if any GitHub repo or paper has an active
            debate, and see Signal 86+ alerts.
          </p>
        </div>
        <ExtensionSetupCard compact />
      </div>
    </Dialog>
  );
}
