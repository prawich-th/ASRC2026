"use client";

import ChangeRequestHistory from "@/components/abstract-workflow/change-request-history";
import TextDialog from "@/components/abstract-workflow/text-dialog";
import { Toast, useToast } from "@/components/abstract-workflow/toast";
import workflow from "@/components/abstract-workflow/workflow.module.scss";
import Button from "@/components/form/button";
import LoadingScreen from "@/components/layout/loading-screen";
import { api } from "@/convex/_generated/api";
import { Id } from "@/convex/_generated/dataModel";
import { getAbstractStatusLabel } from "@/lib/abstractDisplay";
import {
  canApplyCorrection,
  formatIct,
  isUnderReview,
  MAX_COMMITTEE_RESPONSE_LENGTH,
  MAX_REVISION_NOTE_LENGTH,
} from "@/lib/abstractWorkflow";
import { useMutation, useQuery } from "convex/react";
import { FunctionReturnType } from "convex/server";
import { useState } from "react";
import styles from "./admin.module.scss";
import CorrectionEditor from "./correction-editor";
import VersionHistory from "./version-history";

type ReviewDetail = NonNullable<
  FunctionReturnType<typeof api.abstracts.getForReview>
>;

type Dialog =
  | { kind: "revision"; requestId: Id<"abstractChangeRequests"> }
  | { kind: "decline"; requestId: Id<"abstractChangeRequests"> }
  | { kind: "approve"; requestId: Id<"abstractChangeRequests"> }
  | null;

const AUDIT_LABELS: Record<string, string> = {
  status_changed: "Status changed",
  change_request_created: "Request created",
  change_request_applied: "Correction request applied",
  change_request_revision_requested: "Request answered with a revision",
  change_request_approved: "Request approved",
  change_request_declined: "Request declined",
  change_request_closed: "Request closed",
  correction_applied: "Correction applied",
};

/** Committee tools for one abstract: requests, corrections, versions, audit log. */
export default function AbstractWorkflowPanel({ detail }: { detail: ReviewDetail }) {
  const abstractId = detail.abstract._id;
  const data = useQuery(api.abstractWorkflow.getAdminWorkflow, { abstractId });
  const requestRevision = useMutation(api.abstractWorkflow.requestRevision);
  const declineRequest = useMutation(api.abstractWorkflow.declineRequest);
  const approveWithdrawal = useMutation(api.abstractWorkflow.approveWithdrawal);
  const [dialog, setDialog] = useState<Dialog>(null);
  const [correcting, setCorrecting] = useState<
    { requestId?: Id<"abstractChangeRequests">; message?: string } | null
  >(null);
  const { toast, show, dismiss } = useToast();

  if (data === undefined) {
    return <LoadingScreen variant="inline" what="requests and versions" />;
  }
  const status = detail.abstract.status;
  const underReview = isUnderReview(status);
  const correctable = canApplyCorrection(status);

  return (
    <>
      <section
        id="requests"
        className={`${styles.card} ${styles.stack}`}
        aria-labelledby="requests-heading"
      >
        <div className={styles.header}>
          <div>
            <h2 id="requests-heading">Change requests</h2>
            <p>Corrections and withdrawal requests from the corresponding author.</p>
          </div>
          {correctable && !correcting ? (
            <Button type="button" className="secondary sm" onClick={() => setCorrecting({})}>
              Correct abstract
            </Button>
          ) : null}
        </div>
        <ChangeRequestHistory
          requests={data.requests}
          renderActions={(request) => {
            if (request.status !== "open") return null;
            const requestId = request._id as Id<"abstractChangeRequests">;
            return request.type === "correction" ? (
              <div className={workflow.dialogActions}>
                <Button
                  type="button"
                  className="dangerText sm"
                  onClick={() => setDialog({ kind: "decline", requestId })}
                >
                  Decline
                </Button>
                <Button
                  type="button"
                  className="secondary sm"
                  disabled={!underReview}
                  title={
                    underReview
                      ? undefined
                      : `Revisions can only be requested while the abstract is under review (now ${getAbstractStatusLabel(status).toLowerCase()}).`
                  }
                  onClick={() => setDialog({ kind: "revision", requestId })}
                >
                  Request revision from author
                </Button>
                <Button
                  type="button"
                  className="green sm"
                  disabled={!correctable}
                  onClick={() =>
                    setCorrecting({ requestId, message: request.message })
                  }
                >
                  Apply correction
                </Button>
              </div>
            ) : (
              <div className={workflow.dialogActions}>
                <Button
                  type="button"
                  className="secondary sm"
                  onClick={() => setDialog({ kind: "decline", requestId })}
                >
                  Decline
                </Button>
                <Button
                  type="button"
                  className="destructive sm"
                  onClick={() => setDialog({ kind: "approve", requestId })}
                >
                  Approve withdrawal
                </Button>
              </div>
            );
          }}
        />
      </section>

      {correcting ? (
        <CorrectionEditor
          key={correcting.requestId ?? "direct"}
          detail={detail}
          requestId={correcting.requestId}
          requestMessage={correcting.message}
          onCancel={() => setCorrecting(null)}
          onApplied={(version) => {
            setCorrecting(null);
            show(`Correction applied. The abstract is now version ${version}.`);
          }}
        />
      ) : null}

      <VersionHistory versions={data.versions} />

      <section className={`${styles.card} ${styles.stack}`} aria-labelledby="audit-heading">
        <h2 id="audit-heading">Audit log</h2>
        {data.audit.length === 0 ? (
          <p className={styles.helperText}>No recorded actions yet.</p>
        ) : (
          <div className={styles.tableWrap}>
            <table className={styles.table}>
              <thead>
                <tr>
                  <th>When (ICT)</th>
                  <th>Who</th>
                  <th>What</th>
                  <th>From → to</th>
                  <th>Note</th>
                </tr>
              </thead>
              <tbody>
                {data.audit.map((entry) => (
                  <tr key={entry._id}>
                    <td>{formatIct(entry.createdAt)}</td>
                    <td>{entry.actorName ?? "System"}</td>
                    <td>
                      {AUDIT_LABELS[entry.action] ?? entry.action}
                      {entry.version ? ` (v${entry.version})` : ""}
                    </td>
                    <td>
                      {entry.fromStatus && entry.toStatus
                        ? `${getAbstractStatusLabel(entry.fromStatus)} → ${getAbstractStatusLabel(entry.toStatus)}`
                        : "—"}
                    </td>
                    <td className={styles.article}>{entry.note ?? ""}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>

      {dialog?.kind === "revision" ? (
        <TextDialog
          title="Request a revision from the author?"
          description="The abstract will be unlocked for the author to edit and resubmit, and this request will be marked as answered."
          label="Note to the author"
          required
          admin
          maxLength={MAX_REVISION_NOTE_LENGTH}
          confirmLabel="Request revision"
          onClose={() => setDialog(null)}
          onConfirm={async (note) => {
            await requestRevision({ abstractId, note, changeRequestId: dialog.requestId });
            setDialog(null);
            show("Revision requested. The author has been emailed.");
          }}
        />
      ) : null}
      {dialog?.kind === "decline" ? (
        <TextDialog
          title="Decline this request?"
          description="The author will see your response on their abstract page and by email."
          label="Response to the author"
          required
          admin
          maxLength={MAX_COMMITTEE_RESPONSE_LENGTH}
          confirmLabel="Decline request"
          onClose={() => setDialog(null)}
          onConfirm={async (response) => {
            await declineRequest({ changeRequestId: dialog.requestId, response });
            setDialog(null);
            show("Request declined.");
          }}
        />
      ) : null}
      {dialog?.kind === "approve" ? (
        <TextDialog
          title="Approve the withdrawal?"
          description="The accepted abstract will be withdrawn and removed from the programme. This can't be undone."
          label="Response to the author"
          admin
          destructive
          maxLength={MAX_COMMITTEE_RESPONSE_LENGTH}
          confirmLabel="Withdraw abstract"
          onClose={() => setDialog(null)}
          onConfirm={async (response) => {
            await approveWithdrawal({
              changeRequestId: dialog.requestId,
              response: response || undefined,
            });
            setDialog(null);
            show("Abstract withdrawn. The author has been emailed.");
          }}
        />
      ) : null}
      <Toast toast={toast} onDismiss={dismiss} />
    </>
  );
}
