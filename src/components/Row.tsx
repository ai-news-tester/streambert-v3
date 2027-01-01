import type { ReactNode } from "react";
import MediaCard from "./MediaCard";
import type { MediaSummary } from "../lib/types";

interface Props {
  title: string;
  items: MediaSummary[];
  loading?: boolean;
  onSeeAll?: () => void;
}

export default function Row({ title, items, loading, onSeeAll }: Props) {
  if (loading) {
    return (
      <section className="mb-8 px-7">
        <h2 className="mb-3 text-lg font-semibold">{title}</h2>
        <div className="flex gap-3">
          {Array.from({ length: 8 }).map((_, i) => (
            <div key={i} className="aspect-[2/3] w-[168px] shrink-0 animate-pulse rounded-lg bg-[var(--bg-card)]" />
          ))}
        </div>
      </section>
    );
  }
  if (!items.length) return null;

  return (
    <section className="group/row mb-8 px-7">
      <div className="mb-3 flex items-baseline justify-between">
        <h2 className="text-lg font-semibold">{title}</h2>
        {onSeeAll && (
          <button onClick={onSeeAll} className="text-xs text-[var(--text-dim)] hover:text-white">
            See all →
          </button>
        )}
      </div>
      <div className="no-scrollbar -mx-1 flex gap-3 overflow-x-auto px-1 pb-1">
        {items.map((it) => (
          <MediaCard key={`${it.mediaType}:${it.id}`} item={it} />
        ))}
      </div>
    </section>
  );
}

export function RowSkeleton(): ReactNode {
  return null;
}
