import { motion } from "framer-motion";
import { useCoverArt } from "../lib/useCoverArt";
import styles from "./Wrapped.module.css";

/** `size` in px, or omit it to size the cover from `className` instead. */
export function Cover({
  id,
  size,
  label,
  rounded,
  className = "",
}: {
  id: string | null;
  size?: number;
  label: string;
  rounded?: boolean;
  className?: string;
}) {
  const url = useCoverArt(id);
  return (
    <div
      className={`${styles.cover} ${rounded ? `${styles.coverRound} ${styles.spin}` : ""} ${className}`}
      style={size ? { width: size, height: size, fontSize: size * 0.4 } : undefined}
      aria-hidden="true"
    >
      <span>{label.trim().charAt(0).toUpperCase()}</span>
      {rounded && <span className={styles.vinylHole} />}
      {url && (
        <motion.img
          src={url}
          alt=""
          initial={{ opacity: 0, scale: 1.08 }}
          animate={{ opacity: 1, scale: 1 }}
          transition={{ duration: 0.5 }}
        />
      )}
    </div>
  );
}
