"use client";

import AbstractPreview from "@/components/abstract-editor/abstract-preview";
import { AuthorRoleSummary } from "@/components/abstract-editor/author-role-marks";
import ChangeRequestHistory from "@/components/abstract-workflow/change-request-history";
import StatusBadge from "@/components/abstract-workflow/status-badge";
import TextDialog from "@/components/abstract-workflow/text-dialog";
import { Toast, useToast } from "@/components/abstract-workflow/toast";
import workflow from "@/components/abstract-workflow/workflow.module.scss";
import Button from "@/components/form/button";
import Footer from "@/components/layout/footer";
import LoadingScreen from "@/components/layout/loading-screen";
import { api } from "@/convex/_generated/api";
import { Id } from "@/convex/_generated/dataModel";
import {
  getAbstractStatusLabel,
  getAbstractStatusMessage,
  getAbstractStatusTone,
  getCategoryLabel,
} from "@/lib/abstractDisplay";
import {
  canAuthorWithdraw,
  canRequestCorrection,
  canRequestWithdrawal,
  formatIct,
  formatIctDate,
  MAX_CHANGE_REQUEST_MESSAGE_LENGTH,
  MAX_OPEN_CORRECTIONS,
  normalizeStatus,
} from "@/lib/abstractWorkflow";
import { useConvexAuth, useMutation, useQuery } from "convex/react";
import Link from "next/link";
import { useParams, useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import styles from "../abstracts.module.scss";

type Dialog = "withdraw" | "correction" | "withdrawal-request" | null;

export default function AbstractViewPage() {
  const params = useParams<{ id: string }>();
  const router = useRouter();
  const { isAuthenticated, isLoading } = useConvexAuth();
  const abstractId = params.id as Id<"abstracts">;

  const me = useQuery(api.users.me);
  const detail = useQuery(api.abstracts.getMineById, { abstractId });
  const requests = useQuery(api.abstractWorkflow.listMyChangeRequests, {
    abstractId,
  });
  const withdraw = useMutation(api.abstractWorkflow.withdraw);
  const requestCorrection = useMutation(api.abstractWorkflow.requestCorrection);
  const requestWithdrawal = useMutation(api.abstractWorkflow.requestWithdrawal);
  const [dialog, setDialog] = useState<Dialog>(null);
  const { toast, show, dismiss } = useToast();

  useEffect(() => {
    if (!isLoading && !isAuthenticated) {
      router.replace("/login");
    }
  }, [isLoading, isAuthenticated, router]);

  if (isLoading || !isAuthenticated || detail === undefined) {
    return <LoadingScreen what="your abstract" />;
  }

  if (!detail) {
    return (
      <div className={styles.page}>
        <main className={styles.main}>
          <div className={styles.inner}>
            <section className={styles.card}>
              <h2>Abstract not found</h2>
              <p className={styles.helperText}>
                The abstract may have been removed or you may not have
                permission to view it.
              </p>
              <div className={styles.actions}>
                <Link href="/profile/abstracts">
                  <Button className="primary" type="button">
                    Back to my abstracts
                  </Button>
                </Link>
              </div>
            </section>
          </div>
        </main>
        <Footer />
      </div>
    );
  }

  const abstract = detail.abstract;
  const status = normalizeStatus(abstract.status);
  const statusTone = getAbstractStatusTone(status);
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
  const hasActions =
    editable || showCorrection || showWithdraw || showWithdrawalRequest;

  return (
    <div className={styles.page}>
      <section className={styles.banner}>
        <div className={styles.bannerInner}>
          <Link className={styles.eyebrow} href="/profile/abstracts">
            <i className="bx bx-arrow-left" aria-hidden="true" />
            My abstracts
          </Link>
          <h1>{abstract.title || "Untitled abstract"}</h1>
          <p>
            <StatusBadge status={abstract.status} />
          </p>
        </div>
      </section>
      <main className={styles.main}>
        <div className={styles.inner}>
          {status === "revision_requested" ? (
            <section className={workflow.notice} aria-labelledby="revision-heading">
              <i className="bx bx-edit" aria-hidden="true" />
              <div>
                <h2 id="revision-heading">The committee has asked for a revision</h2>
                <p>
                  {abstract.revisionNote ??
                    abstract.submitterFeedback ??
                    "Please review your abstract and resubmit it."}
                </p>
                {abstract.revisionRequestedAt ? (
                  <p className={styles.helperText}>
                    Requested {formatIct(abstract.revisionRequestedAt)}. Your
                    abstract is unlocked until you resubmit it, even after the
                    submission deadline.
                  </p>
                ) : null}
              </div>
            </section>
          ) : null}

          <section className={styles.metadataGrid}>
            <div className={styles.card}>
              <ul className={styles.metaRows}>
                <li>
                  <strong>Submission ID</strong>
                  <span>{abstract.code}</span>
                </li>
                <li>
                  <strong>Submitted</strong>
                  <span>{formatIct(abstract.submittedAt)}</span>
                </li>
                {abstract.currentVersion ? (
                  <li>
                    <strong>Version</strong>
                    <span>{abstract.currentVersion}</span>
                  </li>
                ) : null}
                {status === "accepted" ? (
                  <li>
                    <strong>Presentation format</strong>
                    <span>{getCategoryLabel(abstract.category)}</span>
                  </li>
                ) : null}
                {status === "withdrawn" ? (
                  <li>
                    <strong>Withdrawn</strong>
                    <span>{formatIct(abstract.withdrawnAt)}</span>
                  </li>
                ) : null}
              </ul>
            </div>

            <div className={styles.statusCard}>
              <div className={`${styles.statusHead} ${styles[statusTone]}`}>
                <span>{getAbstractStatusLabel(status)}</span>
                <i
                  className={`bx ${editable ? "bx-lock-open" : "bx-lock"}`}
                  aria-hidden="true"
                />
              </div>
              <div className={styles.statusBody}>
                <p>{getAbstractStatusMessage(status)}</p>
                {withdrawalPending ? (
                  <p>
                    Your withdrawal request is with the committee. The abstract
                    stays accepted until they approve it.
                  </p>
                ) : null}
                <p className={styles.updated}>
                  Last updated {formatIctDate(abstract.updatedAt)}
                </p>
              </div>
            </div>
          </section>

          {abstract.submitterFeedback && status !== "revision_requested" ? (
            <section className={styles.card}>
              <h2>Committee feedback</h2>
              <p>{abstract.submitterFeedback}</p>
              {abstract.reviewedAt ? (
                <p className={styles.helperText}>
                  Reviewed {formatIctDate(abstract.reviewedAt)}
                </p>
              ) : null}
            </section>
          ) : null}

          <section className={styles.card}>
            <h2>Your abstract</h2>
            <AbstractPreview
              submitter={me ?? undefined}
              abstract={abstract}
              affiliations={detail.affiliations}
            />
            <AuthorRoleSummary
              authors={abstract.authorList ?? []}
              submitter={me ?? undefined}
            />
            {hasActions ? (
              <div className={workflow.footer}>
                {showWithdraw ? (
                  <span className={workflow.start}>
                    <Button
                      type="button"
                      className="dangerText"
                      onClick={() => setDialog("withdraw")}
                    >
                      Withdraw abstract
                    </Button>
                  </span>
                ) : null}
                {showWithdrawalRequest ? (
                  <span className={workflow.start}>
                    <Button
                      type="button"
                      className="dangerText"
                      disabled={withdrawalPending}
                      onClick={() => setDialog("withdrawal-request")}
                    >
                      {withdrawalPending ? "Withdrawal requested" : "Request withdrawal"}
                    </Button>
                  </span>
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
                {status === "draft" ? (
                  <Link href={`/abstracts/${abstract._id}/edit`}>
                    <Button className="primary" type="button">
                      Edit draft
                    </Button>
                  </Link>
                ) : null}
                {status === "revision_requested" ? (
                  <>
                    <Link href={`/abstracts/${abstract._id}/edit`}>
                      <Button className="secondary" type="button">
                        Edit
                      </Button>
                    </Link>
                    <Link href={`/abstracts/${abstract._id}/edit?step=review`}>
                      <Button className="primary" type="button">
                        Resubmit
                      </Button>
                    </Link>
                  </>
                ) : null}
              </div>
            ) : null}
          </section>

          {detail.files.length > 0 ? (
            <section className={styles.card}>
              <h2>Supporting material</h2>
              <ul className={styles.supportingList}>
                {detail.files.map((file) => (
                  <li key={file._id} className={styles.supportingItem}>
                    <i
                      className={`bx bx-file ${styles.icon}`}
                      aria-hidden="true"
                    />
                    <div className={styles.content}>
                      <strong>{file.fileName}</strong>
                      <span className={styles.fileKind}>
                        {file.kind === "supplementary"
                          ? "Supplementary"
                          : "Paper"}
                      </span>
                      <span>
                        Uploaded: {formatIctDate(file.uploadedAt)} (
                        {Math.ceil(file.size / 1024)} KB)
                      </span>
                    </div>
                    <div className={styles.rowActions}>
                      {file.url ? (
                        <a href={file.url} target="_blank" rel="noreferrer">
                          <Button className="green" type="button">
                            Open
                          </Button>
                        </a>
                      ) : (
                        <span className={styles.helperText}>Unavailable</span>
                      )}
                    </div>
                  </li>
                ))}
              </ul>
            </section>
          ) : null}

          {status !== "draft" ? (
            <section className={styles.card} aria-labelledby="requests-heading">
              <h2 id="requests-heading">Requests and committee responses</h2>
              {requests === undefined ? (
                <LoadingScreen variant="inline" what="your requests" />
              ) : (
                <ChangeRequestHistory requests={requests} />
              )}
            </section>
          ) : null}
        </div>
      </main>
      <Footer />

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
            await withdraw({ abstractId, reason: reason || undefined });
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
            await requestCorrection({ abstractId, message });
            setDialog(null);
            show("Correction request sent. We've emailed you a receipt.");
          }}
        />
      ) : null}
      {dialog === "withdrawal-request" ? (
        <TextDialog
          title="Request withdrawal?"
          description="Your abstract has been accepted, so the committee must approve its withdrawal. It stays accepted until they do."
          label="Reason"
          maxLength={MAX_CHANGE_REQUEST_MESSAGE_LENGTH}
          confirmLabel="Request withdrawal"
          destructive
          onClose={() => setDialog(null)}
          onConfirm={async (message) => {
            await requestWithdrawal({ abstractId, message: message || undefined });
            setDialog(null);
            show("Withdrawal request sent to the committee.");
          }}
        />
      ) : null}
      <Toast toast={toast} onDismiss={dismiss} />
    </div>
  );
}
