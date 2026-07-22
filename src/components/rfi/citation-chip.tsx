"use client";

export default function CitationChip({
  index,
  active,
  onClick,
}: {
  index: number;
  active: boolean;
  onClick: () => void;
}) {
  return (
    <button
      onClick={onClick}
      className={`inline-flex items-center justify-center h-[15px] min-w-[15px] px-[3px] rounded-[3px] font-mono text-[9.5px] leading-none translate-y-[-4px] mx-0.5 transition-colors ${
        active
          ? "bg-accent text-white"
          : "bg-accent-soft text-accent hover:bg-accent hover:text-white"
      }`}
      aria-label={`View source ${index}`}
    >
      {index}
    </button>
  );
}
