"use client";

import AbstractPreview from "@/components/abstract-editor/abstract-preview";
import styles from "./abstract-view.module.scss";
import ChangeRequestHistory, { HistoryRequest } from "./change-request-history";
import TextDialog from "./text-dialog";
import { Toast, useToast } from "./toast";
import Button from "@/components/form/button";
import { api } from "@/convex/_generated/api";
import { getAbstractStatusTone, getCategoryLabel } from "@/lib/abstractDisplay";
import {
  AbstractStatus,
  canAuthorWithdraw,
  canRequestCorrection,
  canRequestWithdrawal,
  formatIct,
  formatIctDate,
  MAX_CHANGE_REQUEST_MESSAGE_LENGTH,
  MAX_OPEN_CORRECTIONS,
  normalizeStatus,
} from "@/lib/abstractWorkflow";
import { formatAffiliation } from "@/lib/affiliation";
import { submitterDisplayName } from "@/lib/authorRoles";
import { FunctionReturnType } from "convex/server";
import Link from "next/link";
import { useState } from "react";

export type AbstractViewDetail = NonNullable<
  FunctionReturnType<typeof api.abstracts.getMineById>
>;
type Detail = AbstractViewDetail;
type Me = NonNullable<FunctionReturnType<typeof api.users.me>>;
type Dialog = "withdraw" | "correction" | "withdrawal-request" | null;

const STATUS_ICONS: Record<AbstractStatus, string> = {
  draft: "bx-edit",
  submitted: "bx-hourglass",
  resubmitted: "bx-hourglass",
  revision_requested: "bx-edit",
  accepted: "bx-check-circle",
  rejected: "bx-x-circle",
  withdrawn: "bx-block",
};

/** Heading, date and message for the status card. */
function statusCopy(abstract: Detail["abstract"]) {
  const status = normalizeStatus(abstract.status);
  switch (status) {
    case "draft":
      return {
        title: "Draft",
        date: `Last edited ${formatIctDate(abstract.updatedAt)}`,
        message: "Not submitted yet. Drafts can be edited until you submit them.",
      };
    case "submitted":
      return {
        title: "Submitted for review",
        date: formatIctDate(abstract.submittedAt),
        message:
          "The scientific committee is reviewing your abstract. It is locked until they decide.",
      };
    case "resubmitted":
      return {
        title: "Resubmitted for review",
        date: formatIctDate(abstract.updatedAt),
        message:
          "Your revised abstract is back with the scientific committee. It is locked until they decide.",
      };
    case "revision_requested":
      return {
        title: "Revision requested",
        date: formatIctDate(abstract.revisionRequestedAt),
        message:
          "The committee has asked for changes. Your abstract is unlocked: edit it, then resubmit, even after the submission deadline.",
      };
    case "accepted":
      return {
        title:
          abstract.category === "poster"
            ? "Accepted for poster presentation"
            : abstract.category === "oral"
              ? "Accepted for oral presentation"
              : "Accepted",
        date: formatIctDate(abstract.reviewedAt),
        message:
          "Congratulations. The scientific committee has accepted your abstract for presentation.",
      };
    case "rejected":
      return {
        title: "Not accepted",
        date: formatIctDate(abstract.reviewedAt),
        message:
          "The scientific committee has completed its review. Your abstract was not accepted this year. Thank you for submitting to ASRC.",
      };
    case "withdrawn":
      return {
        title: "Withdrawn",
        date: formatIctDate(abstract.withdrawnAt),
        message:
          "This abstract has been withdrawn and is no longer under review. It can't be restored.",
      };
  }
}

/**
 * The author's abstract page: the document, then a sticky column with the
 * status, the submission details and the actions the status allows.
 */
export default function AbstractView({
  detail,
  me,
  requests,
  onWithdraw,
  onRequestCorrection,
  onRequestWithdrawal,
}: {
  detail: Detail;
  me: Me | null | undefined;
  requests: ReadonlyArray<HistoryRequest> | undefined;
  onWithdraw: (reason: string | undefined) => Promise<unknown>;
  onRequestCorrection: (message: string) => Promise<unknown>;
  onRequestWithdrawal: (message: string | undefined) => Promise<unknown>;
}) {
  const [dialog, setDialog] = useState<Dialog>(null);
  const { toast, show, dismiss } = useToast();

  const abstract = detail.abstract;
  const status = normalizeStatus(abstract.status);
  const copy = statusCopy(abstract);
  const tone = getAbstractStatusTone(status);
  const openCorrections = (requests ?? []).filter(
    (request) => request.type === "correction" && request.status === "open",
  ).length;
  const withdrawalPending = (requests ?? []).some(
    (request) => request.type === "withdrawal" && request.status === "open",
  );
  const showCorrection = canRequestCorrection(status);
  const showWithdraw = canAuthorWithdraw(status);
  const showWithdrawalRequest = canRequestWithdrawal(status);
  const editable = status === "draft" || status === "revision_requested";
  const hasRequests = (requests?.length ?? 0) > 0;
  const showActions =
    editable || showCorrection || showWithdraw || showWithdrawalRequest || hasRequests;

  const affiliations = new Map(detail.affiliations.map((item) => [item._id, item]));
  const presenters = (abstract.authorList ?? []).filter(
    (author) => author.presenting && !author.facultyAdvisor,
  );
  const feedback =
    status === "accepted" || status === "rejected" ? abstract.submitterFeedback : undefined;

  const lockNote =
    status === "accepted"
      ? "Locked after the decision. To change anything, send a request to the committee."
      : status === "submitted" || status === "resubmitted"
        ? "Locked while the committee reviews it. For small fixes, send a correction request."
        : status === "revision_requested"
          ? "Unlocked for your revision until you resubmit."
          : status === "draft"
            ? "Editable until you submit it."
            : null;

  return (
    <div className={styles.layout}>
      <div className={styles.main}>
        <Link className={styles.back} href="/profile/abstracts">
          <i className="bx bx-chevron-left" aria-hidden="true" />
          My abstracts
        </Link>
        <AbstractPreview
          submitter={me ?? undefined}
          abstract={abstract}
          affiliations={detail.affiliations}
          showWordCount
          fill
        />
        {detail.files.length > 0 ? (
          <section className={`${styles.panel} ${styles.statusBody}`} aria-labelledby="files-heading">
            <h2 id="files-heading" className={styles.label}>
              Supporting material
            </h2>
            <ul className={styles.files}>
              {detail.files.map((file) => (
                <li key={file._id}>
                  {file.url ? (
                    <a href={file.url} target="_blank" rel="noreferrer">
                      <i className="bx bx-file" aria-hidden="true" />
                      <span>{file.fileName}</span>
                      <small>{Math.ceil(file.size / 1024)} KB</small>
                    </a>
                  ) : (
                    <span>{file.fileName} (unavailable)</span>
                  )}
                </li>
              ))}
            </ul>
          </section>
        ) : null}
      </div>

      <aside className={styles.aside} aria-label="Status and actions">
        <section className={styles.panel} aria-labelledby="status-heading">
          <div className={`${styles.statusHead} ${styles[tone]}`}>
            <i className={`bx ${STATUS_ICONS[status]}`} aria-hidden="true" />
            <div>
              <h2 id="status-heading">{copy.title}</h2>
              <p>{copy.date}</p>
            </div>
          </div>
          <div className={styles.statusBody}>
            <p>{copy.message}</p>
            {status === "revision_requested" &&
            (abstract.revisionNote || abstract.submitterFeedback) ? (
              <div className={styles.subsection}>
                <h3 className={styles.label}>Committee feedback</h3>
                <p>{abstract.revisionNote ?? abstract.submitterFeedback}</p>
              </div>
            ) : null}
            {feedback ? (
              <div className={styles.subsection}>
                <h3 className={styles.label}>Committee feedback</h3>
                <p>{feedback}</p>
              </div>
            ) : null}
            {status === "accepted" ? (
              <div className={styles.subsection}>
                <h3 className={styles.label}>Next step</h3>
                <p>
                  {withdrawalPending
                    ? "Your withdrawal request is with the committee. The abstract stays accepted until they approve it."
                    : "Instructions for confirming participation will be emailed to you and shown here."}
                </p>
              </div>
            ) : null}
            {status === "withdrawn" && abstract.withdrawalReason ? (
              <div className={styles.subsection}>
                <h3 className={styles.label}>Reason</h3>
                <p>{abstract.withdrawalReason}</p>
              </div>
            ) : null}
          </div>
        </section>

        <section className={styles.panel} aria-label="Submission details">
          <dl className={styles.facts}>
            <div>
              <dt>Submission ID</dt>
              <dd>{abstract.code}</dd>
            </div>
            <div>
              <dt>Submitted</dt>
              <dd>{abstract.submittedAt ? formatIct(abstract.submittedAt) : "Not yet"}</dd>
            </div>
            {abstract.currentVersion ? (
              <div>
                <dt>Version</dt>
                <dd>{abstract.currentVersion}</dd>
              </div>
            ) : null}
            {status === "accepted" ? (
              <div>
                <dt>Format</dt>
                <dd>{getCategoryLabel(abstract.category)}</dd>
              </div>
            ) : null}
            <div>
              <dt>Corresponding</dt>
              <dd>
                {me ? submitterDisplayName(me) : ""}
                {me?.email ? <span className={styles.muted}>{me.email}</span> : null}
              </dd>
            </div>
            <div>
              <dt>Presenting</dt>
              <dd>
                {presenters.length === 0
                  ? "None selected"
                  : presenters.map((author, index) => {
                      const affiliation = author.affiliationId
                        ? affiliations.get(author.affiliationId)
                        : undefined;
                      return (
                        <span key={index} className={styles.presenter}>
                          {author.name}
                          {affiliation ? (
                            <span className={styles.muted}>
                              {[affiliation.faculty, affiliation.university]
                                .filter(Boolean)
                                .join(", ") || formatAffiliation(affiliation)}
                            </span>
                          ) : null}
                        </span>
                      );
                    })}
              </dd>
            </div>
          </dl>
        </section>

        {showActions ? (
          <section className={`${styles.panel} ${styles.actions}`} aria-label="Actions">
            {lockNote ? (
              <p className={styles.lockNote}>
                <i
                  className={`bx ${editable ? "bx-lock-open" : "bx-lock"}`}
                  aria-hidden="true"
                />
                {lockNote}
              </p>
            ) : null}
            {status === "revision_requested" ? (
              <div className={styles.buttonRow}>
                <Link href={`/abstracts/${abstract._id}/edit`}>
                  <Button type="button" className="secondary">
                    Edit
                  </Button>
                </Link>
                <Link href={`/abstracts/${abstract._id}/edit?step=review`}>
                  <Button type="button" className="primary">
                    Resubmit
                  </Button>
                </Link>
              </div>
            ) : null}
            {status === "draft" ? (
              <Link href={`/abstracts/${abstract._id}/edit`}>
                <Button type="button" className="primary">
                  Continue editing
                </Button>
              </Link>
            ) : null}
            {showCorrection ? (
              <Button
                type="button"
                className="secondary"
                disabled={openCorrections >= MAX_OPEN_CORRECTIONS}
                title={
                  openCorrections >= MAX_OPEN_CORRECTIONS
                    ? `You have ${MAX_OPEN_CORRECTIONS} open requests. Please wait for the committee to respond.`
                    : undefined
                }
                onClick={() => setDialog("correction")}
              >
                Request a correction
              </Button>
            ) : null}
            {showWithdraw ? (
              <Button
                type="button"
                className={`dangerText ${styles.centered}`}
                onClick={() => setDialog("withdraw")}
              >
                Withdraw abstract
              </Button>
            ) : null}
            {showWithdrawalRequest ? (
              <Button
                type="button"
                className={`dangerText ${styles.centered}`}
                disabled={withdrawalPending}
                onClick={() => setDialog("withdrawal-request")}
              >
                {withdrawalPending ? "Withdrawal requested" : "Request withdrawal"}
              </Button>
            ) : null}
            {status !== "draft" ? (
              <div className={styles.subsection}>
                <h3 className={styles.label}>Your requests</h3>
                {requests === undefined ? null : requests.length === 0 ? (
                  <p className={styles.muted}>None yet. Committee replies will appear here.</p>
                ) : (
                  <ChangeRequestHistory requests={requests} />
                )}
              </div>
            ) : null}
          </section>
        ) : null}
      </aside>

      {dialog === "withdraw" ? (
        <TextDialog
          title="Withdraw this abstract?"
          description="It will be removed from review and can't be restored. You can submit a new abstract before the deadline."
          label="Reason"
          maxLength={MAX_CHANGE_REQUEST_MESSAGE_LENGTH}
          confirmLabel="Withdraw abstract"
          destructive
          onClose={() => setDialog(null)}
          onConfirm={async (reason) => {
            await onWithdraw(reason || undefined);
            setDialog(null);
            show("Your abstract has been withdrawn.");
          }}
        />
      ) : null}
      {dialog === "correction" ? (
        <TextDialog
          title="Request a correction"
          description="Your abstract stays locked. The committee will apply the fix or ask you to revise and resubmit."
          label="What needs to change"
          placeholder="Describe what needs to change, e.g. a misspelt author name or wrong affiliation"
          required
          maxLength={MAX_CHANGE_REQUEST_MESSAGE_LENGTH}
          confirmLabel="Send request"
          onClose={() => setDialog(null)}
          onConfirm={async (message) => {
            await onRequestCorrection(message);
            setDialog(null);
            show("Correction request sent. We've emailed you a receipt.");
          }}
        />
      ) : null}
      {dialog === "withdrawal-request" ? (
        <TextDialog
          title="Request withdrawal?"
          description="The committee will review your request. If it is approved, your abstract is removed from the programme."
          label="Reason"
          maxLength={MAX_CHANGE_REQUEST_MESSAGE_LENGTH}
          confirmLabel="Send request"
          destructive
          onClose={() => setDialog(null)}
          onConfirm={async (message) => {
            await onRequestWithdrawal(message || undefined);
            setDialog(null);
            show("Withdrawal request sent to the committee.");
          }}
        />
      ) : null}
      <Toast toast={toast} onDismiss={dismiss} />
    </div>
  );
}
