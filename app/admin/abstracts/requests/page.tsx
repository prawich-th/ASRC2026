"use client";

import workflow from "@/components/abstract-workflow/workflow.module.scss";
import styles from "@/components/admin/admin.module.scss";
import Button from "@/components/form/button";
import LoadingScreen from "@/components/layout/loading-screen";
import { api } from "@/convex/_generated/api";
import {
  CHANGE_REQUEST_STATUS_LABELS,
  CHANGE_REQUEST_TYPE_LABELS,
  ChangeRequestStatus,
  ChangeRequestType,
  formatIct,
  getChangeRequestTone,
} from "@/lib/abstractWorkflow";
import {
  ABSTRACT_CHANGE_REQUEST_STATUSES,
  ABSTRACT_CHANGE_REQUEST_TYPES,
} from "@/lib/formOptions";
import { usePaginatedQuery } from "convex/react";
import Link from "next/link";
import { useState } from "react";

const PAGE_SIZE = 25;

export default function ChangeRequestsPage() {
  const [type, setType] = useState<ChangeRequestType | "">("");
  const [status, setStatus] = useState<ChangeRequestStatus | "">("open");
  const query = usePaginatedQuery(
    api.abstractWorkflow.listChangeRequests,
    { type: type || undefined, status: status || undefined },
    { initialNumItems: PAGE_SIZE },
  );

  return (
    <section className={`${styles.card} ${styles.stack}`}>
      <div className={styles.header}>
        <div>
          <h1>Change requests</h1>
          <p>
            Correction and withdrawal requests from corresponding authors.
            Open one to apply a correction, request a revision, approve or
            decline.
          </p>
        </div>
      </div>

      <div className={styles.filterPanel}>
        <label>
          Type
          <select
            className={styles.select}
            value={type}
            onChange={(event) => setType(event.target.value as ChangeRequestType | "")}
          >
            <option value="">All types</option>
            {ABSTRACT_CHANGE_REQUEST_TYPES.map((value) => (
              <option key={value} value={value}>
                {CHANGE_REQUEST_TYPE_LABELS[value]}
              </option>
            ))}
          </select>
        </label>
        <label>
          Status
          <select
            className={styles.select}
            value={status}
            onChange={(event) =>
              setStatus(event.target.value as ChangeRequestStatus | "")
            }
          >
            <option value="">All statuses</option>
            {ABSTRACT_CHANGE_REQUEST_STATUSES.map((value) => (
              <option key={value} value={value}>
                {CHANGE_REQUEST_STATUS_LABELS[value]}
              </option>
            ))}
          </select>
        </label>
      </div>

      {query.status === "LoadingFirstPage" ? (
        <LoadingScreen variant="inline" what="requests" />
      ) : query.results.length === 0 ? (
        <p className={styles.empty}>
          {status === "open" && !type
            ? "No open requests. You're all caught up."
            : "No requests match the selected filters."}
        </p>
      ) : (
        <div className={styles.tableWrap}>
          <table className={styles.table}>
            <thead>
              <tr>
                <th>ID</th>
                <th>Abstract</th>
                <th>Corresponding author</th>
                <th>Type</th>
                <th>Message</th>
                <th>Received (ICT)</th>
                <th>Status</th>
                <th>Action</th>
              </tr>
            </thead>
            <tbody>
              {query.results.map(({ request, abstract, correspondingAuthor }) => (
                <tr key={request._id}>
                  <td>{abstract.code}</td>
                  <td>
                    <Link href={`/admin/abstracts/${abstract._id}#requests`}>
                      <strong>{abstract.title || "Untitled"}</strong>
                    </Link>
                  </td>
                  <td>
                    {correspondingAuthor.name}
                    {correspondingAuthor.email ? (
                      <span className={styles.cellMeta}>{correspondingAuthor.email}</span>
                    ) : null}
                  </td>
                  <td>{CHANGE_REQUEST_TYPE_LABELS[request.type]}</td>
                  <td className={styles.article}>{request.message ?? "—"}</td>
                  <td>{formatIct(request.createdAt)}</td>
                  <td>
                    <span
                      className={`${workflow.badge} ${
                        workflow[getChangeRequestTone(request.status)]
                      }`}
                    >
                      {CHANGE_REQUEST_STATUS_LABELS[request.status]}
                    </span>
                  </td>
                  <td>
                    <Link href={`/admin/abstracts/${abstract._id}#requests`}>
                      {request.status === "open" ? "Handle" : "View"}
                    </Link>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      {query.status === "CanLoadMore" || query.status === "LoadingMore" ? (
        <div className={styles.queueFooter}>
          <Button
            className="green"
            type="button"
            disabled={query.status === "LoadingMore"}
            onClick={() => query.loadMore(PAGE_SIZE)}
          >
            {query.status === "LoadingMore" ? "Loading…" : "Load more"}
          </Button>
        </div>
      ) : null}
    </section>
  );
}
