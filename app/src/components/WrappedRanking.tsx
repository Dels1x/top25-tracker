import { useEffect, useState } from "react";
import { motion, Reorder, useDragControls } from "framer-motion";
import { WRAPPED_YEAR } from "../lib/wrappedRoute";
import { monthLabel } from "../lib/wrappedStats";
import type { MonthListSummary } from "../lib/wrappedTop100";
import { Cover } from "./WrappedCover";
import styles from "./WrappedRanking.module.css";

interface RankMonthsProps {
  lists: MonthListSummary[];
  /** Starting order, best first. */
  initialOrder: string[];
  /** Months that weren't in the saved ranking yet (shown with a "New" tag). */
  newMonths: string[];
  onSave: (order: string[]) => void;
  onCancel: () => void;
}

/** Lets a person order their monthly lists from best to worst. */
export function RankMonths({ lists, initialOrder, newMonths, onSave, onCancel }: RankMonthsProps) {
  const [order, setOrder] = useState(initialOrder);
  const byMonth = new Map(lists.map((l) => [l.month, l]));
  // Month whose full list is shown: `pinned` when opened by its button (touch,
  // keyboard), otherwise it follows the mouse and closes when it leaves the card.
  const [preview, setPreview] = useState<{ month: string; pinned: boolean } | null>(null);
  const previewList = preview ? byMonth.get(preview.month) : undefined;

  useEffect(() => {
    if (!preview?.pinned) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") setPreview(null);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [preview]);

  function move(month: string, delta: -1 | 1) {
    setOrder((current) => {
      const from = current.indexOf(month);
      const to = from + delta;
      if (to < 0 || to >= current.length) return current;
      const next = [...current];
      [next[from], next[to]] = [next[to], next[from]];
      return next;
    });
  }

  return (
    <div className={styles.screen}>
      <motion.div
        className={styles.header}
        initial={{ opacity: 0, y: 16 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.5 }}
      >
        <div className={styles.eyebrow}>YOUR TOP 100</div>
        <h1 className={styles.title}>Rank your months</h1>
        <p className={styles.lead}>
          Put your {WRAPPED_YEAR} lists in order, best at the top. Your Top 100 is built from this order and from
          where each song placed in its month.
        </p>
        {newMonths.length > 0 && (
          <p className={styles.notice}>
            New since you last ranked: {newMonths.map((m) => monthLabel(m)).join(", ")}. It's at the bottom; move it
            to where it belongs.
          </p>
        )}
      </motion.div>

      <div className={styles.edgeLabel}>Best</div>
      <Reorder.Group axis="y" values={order} onReorder={setOrder} className={styles.list}>
        {order.map((month, i) => {
          const list = byMonth.get(month);
          if (!list) return null;
          return (
            <MonthCard
              key={month}
              list={list}
              place={i + 1}
              isFirst={i === 0}
              isLast={i === order.length - 1}
              isNew={newMonths.includes(month)}
              onMove={(delta) => move(month, delta)}
              onHover={(hovering) =>
                setPreview((current) => {
                  if (current?.pinned) return current;
                  return hovering ? { month, pinned: false } : null;
                })
              }
              onToggle={() =>
                setPreview((current) => (current?.pinned && current.month === month ? null : { month, pinned: true }))
              }
              onDragStart={() => setPreview(null)}
            />
          );
        })}
      </Reorder.Group>
      <div className={styles.edgeLabel}>Worst</div>

      {previewList && (
        <MonthPreview list={previewList} pinned={preview!.pinned} onClose={() => setPreview(null)} />
      )}

      <div className={styles.actions}>
        <button type="button" className={styles.secondary} onClick={onCancel}>
          Cancel
        </button>
        <button type="button" className={styles.primary} onClick={() => onSave(order)}>
          Build my Top 100
        </button>
      </div>
    </div>
  );
}

function MonthCard({
  list,
  place,
  isFirst,
  isLast,
  isNew,
  onMove,
  onHover,
  onToggle,
  onDragStart,
}: {
  list: MonthListSummary;
  place: number;
  isFirst: boolean;
  isLast: boolean;
  isNew: boolean;
  onMove: (delta: -1 | 1) => void;
  onHover: (hovering: boolean) => void;
  onToggle: () => void;
  onDragStart: () => void;
}) {
  const controls = useDragControls();
  const label = monthLabel(list.month);
  const topSong = list.top[0];
  return (
    <Reorder.Item
      value={list.month}
      dragListener={false}
      dragControls={controls}
      className={styles.card}
      whileDrag={{ scale: 1.03, boxShadow: "0 18px 40px rgba(0, 0, 0, 0.45)" }}
      onPointerEnter={(e) => e.pointerType === "mouse" && onHover(true)}
      onPointerLeave={(e) => e.pointerType === "mouse" && onHover(false)}
    >
      <div
        className={styles.handle}
        onPointerDown={(e) => {
          onDragStart();
          controls.start(e);
        }}
        aria-hidden="true"
        title="Drag to reorder"
      >
        ⠿
      </div>
      <div className={styles.place}>{place}</div>
      <div className={styles.body}>
        <div className={styles.month}>
          {label}
          {isNew && <span className={styles.newTag}>New</span>}
        </div>
        {topSong && (
          <div className={styles.topSong}>
            #1 {topSong.title} · {topSong.artists}
          </div>
        )}
        <div className={styles.covers}>
          {list.top.map((s) => (
            <Cover key={`${s.rank}-${s.title}`} id={s.spotifyId} label={s.title} className={styles.cover} />
          ))}
          <button type="button" className={styles.allSongsButton} onClick={onToggle}>
            All {list.size}
          </button>
        </div>
      </div>
      <div className={styles.moveButtons}>
        <button type="button" onClick={() => onMove(-1)} disabled={isFirst} aria-label={`Move ${label} up`}>
          ▲
        </button>
        <button type="button" onClick={() => onMove(1)} disabled={isLast} aria-label={`Move ${label} down`}>
          ▼
        </button>
      </div>
    </Reorder.Item>
  );
}

/** The month's whole list, compact enough to fit on one screen. */
function MonthPreview({ list, pinned, onClose }: { list: MonthListSummary; pinned: boolean; onClose: () => void }) {
  return (
    <div className={`${styles.preview} ${pinned ? styles.previewPinned : ""}`} role="dialog" aria-label={monthLabel(list.month)}>
      <div className={styles.previewHead}>
        <span>{monthLabel(list.month)}</span>
        {pinned && (
          <button type="button" className={styles.previewClose} onClick={onClose} aria-label="Close">
            ✕
          </button>
        )}
      </div>
      <ol className={styles.previewList}>
        {list.songs.map((song) => (
          <li key={`${song.rank}-${song.title}`} className={styles.previewRow} title={`${song.artists} - ${song.title}`}>
            <span className={styles.previewRank}>#{song.rank}</span>
            <Cover id={song.spotifyId} label={song.title} className={styles.previewCover} />
            <span className={styles.previewText}>
              {song.artists} - {song.title}
            </span>
          </li>
        ))}
      </ol>
    </div>
  );
}
