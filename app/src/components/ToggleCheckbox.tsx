import { useId } from "react";
import styles from "./ToggleCheckbox.module.css";

interface ToggleCheckboxProps {
  checked: boolean;
  onChange: (value: boolean) => void;
  label: string;
  /** What the option does, shown on hover and keyboard focus. */
  hint?: string;
}

/** A labeled checkbox for a global scoring-option toggle (shown above the active view). */
export function ToggleCheckbox({ checked, onChange, label, hint }: ToggleCheckboxProps) {
  const hintId = useId();
  return (
    <label className={styles.label}>
      <input
        type="checkbox"
        className={styles.checkbox}
        checked={checked}
        onChange={(e) => onChange(e.target.checked)}
        aria-label={label}
        aria-describedby={hint ? hintId : undefined}
      />
      <span className={hint ? styles.hinted : undefined}>{label}</span>
      {hint && (
        <span id={hintId} role="tooltip" className={styles.hint}>
          {hint}
        </span>
      )}
    </label>
  );
}
