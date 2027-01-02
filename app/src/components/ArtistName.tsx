import { isProducerCredit, producerName } from "../lib/producers";
import styles from "./ArtistName.module.css";

/** A row or legend name; someone's producer credits get a small "producer" tag. */
export function ArtistName({ name }: { name: string }) {
  if (!isProducerCredit(name)) return <>{name}</>;
  return (
    <>
      {producerName(name)} <span className={styles.tag}>producer</span>
    </>
  );
}
