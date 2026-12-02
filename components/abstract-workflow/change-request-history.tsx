import {
  CHANGE_REQUEST_STATUS_LABELS,
  CHANGE_REQUEST_TYPE_LABELS,
  ChangeRequestStatus,
  ChangeRequestType,
  formatIct,
  getChangeRequestTone,
} from "@/lib/abstractWorkflow";
import type { ReactNode } from "react";
import styles from "./workflow.module.scss";

export type HistoryRequest = {
  _id: string;
  type: ChangeRequestType;
  message?: string;
  status: ChangeRequestStatus;
  committeeResponse?: string;
  handledAt?: number;
  createdAt: number;
};

/** Requests and committee responses, newest first. */
export default function ChangeRequestHistory({
  requests,
  renderActions,
}: {
  requests: ReadonlyArray<HistoryRequest>;
  /** Admin views add per-request actions. */
  renderActions?: (request: HistoryRequest) => ReactNode;
}) {
  if (requests.length === 0) {
    return <p className={styles.muted}>No correction or withdrawal requests yet.</p>;
  }
  return (
    <ol className={styles.history}>
      {requests.map((request) => (
        <li key={request._id} className={styles.historyItem}>
          <div className={styles.historyHead}>
            <strong>{CHANGE_REQUEST_TYPE_LABELS[request.type]} request</strong>
            <span
              className={`${styles.badge} ${styles[getChangeRequestTone(request.status)]}`}
            >
              {CHANGE_REQUEST_STATUS_LABELS[request.status]}
            </span>
            <time dateTime={new Date(request.createdAt).toISOString()}>
              {formatIct(request.createdAt)}
            </time>
          </div>
          {request.message ? (
            <p className={styles.message}>{request.message}</p>
          ) : (
            <p className={styles.muted}>No message.</p>
          )}
          {request.committeeResponse ? (
            <p className={styles.response}>
              <span>
                Committee response
                {request.handledAt ? ` · ${formatIct(request.handledAt)}` : ""}
              </span>
              {request.committeeResponse}
            </p>
          ) : null}
          {renderActions ? renderActions(request) : null}
        </li>
      ))}
    </ol>
  );
}
