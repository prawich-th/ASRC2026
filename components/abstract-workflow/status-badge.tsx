import { getAbstractStatusLabel, getAbstractStatusTone } from "@/lib/abstractDisplay";
import { StoredAbstractStatus } from "@/lib/abstractWorkflow";
import styles from "./workflow.module.scss";

/** Design-system Badge for an abstract's status. */
export default function StatusBadge({ status }: { status: StoredAbstractStatus }) {
  return (
    <span className={`${styles.badge} ${styles[getAbstractStatusTone(status)]}`}>
      {getAbstractStatusLabel(status)}
    </span>
  );
}
