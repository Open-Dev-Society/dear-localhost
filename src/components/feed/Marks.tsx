import { Atom, BookOpenCheck, FlaskConical, Globe2, Leaf, Rocket } from "lucide-react";
import { cn } from "@/lib/utils";

export function Mark({ name, className }: { name: string; className?: string }) {
  const mask = "url(/marks/" + name + ".svg) center / contain no-repeat";
  return (
    <span
      aria-hidden
      className={cn("block size-4 shrink-0 bg-current", className)}
      style={{ mask, WebkitMask: mask }}
    />
  );
}

export function SourceMark({ source }: { source: string }) {
  switch (source) {
    case "Hacker News":
      return (
        <span
          aria-hidden
          className="grid size-4 place-items-center rounded-[3px] bg-[#f60] text-xs font-medium text-white"
        >
          Y
        </span>
      );
    case "GitHub Trending":
      return <Mark name="github" className="text-ink" />;
    case "DEV Community":
      return <Mark name="devdotto" className="text-ink" />;
    case "Hugging Face Papers":
      return <Mark name="huggingface" className="text-amber-500" />;
    case "Spaceflight News":
      return <Rocket size={15} className="text-flame" />;
    case "Lobsters":
      return (
        <span className="grid size-4 place-items-center rounded-[4px] bg-red-700 text-xs font-bold text-white">
          L
        </span>
      );
    case "Quanta Magazine":
      return (
        <span
          aria-hidden
          className="grid size-4 place-items-center rounded-[4px] bg-[#EA580C] text-[10px] font-bold text-white"
        >
          Q
        </span>
      );
    case "Phys.org":
      return <Atom size={15} className="text-[#0284C7]" />;
    case "arXiv":
      return (
        <span
          aria-hidden
          className="grid size-4 place-items-center rounded-[4px] bg-[#B91C1C] text-[10px] font-bold text-white"
        >
          X
        </span>
      );
    case "OpenAlex":
      return <BookOpenCheck size={15} className="text-[#0D9488]" />;
    case "Nature":
      return <Leaf size={15} className="text-[#16A34A]" />;
    case "Editorial":
      return <FlaskConical size={15} className="text-[#8B5CF6]" />;
    default:
      return <Globe2 size={15} className="text-subtle" />;
  }
}

export function AssetMark({ symbol }: { symbol: string }) {
  const icons: Record<string, React.ReactNode> = {
    BTC: <Mark name="bitcoin" className="size-full bg-[#f7931a]" />,
    ETH: (
      <span className="grid size-full place-items-center rounded-full bg-[#627eea]">
        <Mark name="ethereum" className="size-[68%] bg-white" />
      </span>
    ),
    SOL: (
      <span className="grid size-full place-items-center rounded-full bg-black">
        <Mark name="solana" className="size-[60%] bg-gradient-to-b from-[#18faca] to-[#bc50ff]" />
      </span>
    ),
    AAPL: <Mark name="apple" className="size-[74%] text-ink" />,
    NVDA: <Mark name="nvidia" className="size-full bg-[#76b900]" />,
    MSFT: (
      <span className="grid size-[72%] grid-cols-2 gap-px">
        <i className="bg-[#f25022]" />
        <i className="bg-[#7fba00]" />
        <i className="bg-[#00a4ef]" />
        <i className="bg-[#ffb900]" />
      </span>
    ),
  };
  return (
    <span aria-hidden className="grid size-[26px] shrink-0 place-items-center">
      {icons[symbol] ?? symbol.charAt(0)}
    </span>
  );
}

export function Avatar({ name }: { name: string }) {
  const colors = [
    "bg-violet-500/15 text-violet-700 dark:text-violet-300",
    "bg-flame-soft text-flame",
    "bg-amber-500/15 text-amber-800 dark:text-amber-300",
    "bg-teal-500/15 text-teal-700 dark:text-teal-300",
  ];
  return (
    <span
      aria-hidden
      className={cn(
        "grid size-7 shrink-0 place-items-center rounded-full text-[11px] font-semibold",
        colors[name.charCodeAt(0) % colors.length],
      )}
    >
      {name
        .split(" ")
        .slice(0, 2)
        .map((word) => word[0])
        .join("")
        .toUpperCase()}
    </span>
  );
}
