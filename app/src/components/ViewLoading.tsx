import styles from "./ViewLoading.module.css";

/** Shown while a lazily loaded view's code downloads. */
export function ViewLoading() {
  return <div className={styles.loading}>Loading…</div>;
}
