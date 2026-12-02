"use client";

import AbstractPreview from "@/components/abstract-editor/abstract-preview";
import { Toast, useToast } from "@/components/abstract-workflow/toast";
import AbstractWorkflowPanel from "@/components/admin/abstract-workflow-panel";
import adminStyles from "@/components/admin/admin.module.scss";
import FilePreviewDrawer, { PreviewFile } from "@/components/admin/file-preview-drawer";
import LoadingScreen from "@/components/layout/loading-screen";
import DecisionPanel from "@/components/review/decision-panel";
import ReviewHeader from "@/components/review/review-header";
import styles from "@/components/review/review.module.scss";
import { api } from "@/convex/_generated/api";
import { Id } from "@/convex/_generated/dataModel";
import { useQuery } from "convex/react";
import Link from "next/link";
import { useParams } from "next/navigation";
import { useState } from "react";

/** One abstract: the review view plus requests, corrections, versions and audit log. */
export default function AdminAbstractPage() {
  const { id } = useParams<{ id: string }>();
  const abstractId = id as Id<"abstracts">;
  const detail = useQuery(api.abstracts.getForReview, { abstractId });
  const me = useQuery(api.users.me);
  const [previewFile, setPreviewFile] = useState<PreviewFile | null>(null);
  const { toast, show, dismiss } = useToast();

  return (
    <div className={adminStyles.stack}>
      <p className={adminStyles.backLink}>
        <Link href="/admin/abstracts/all">← All abstracts</Link>
      </p>
      {detail === undefined ? (
        <LoadingScreen variant="inline" what="abstract" />
      ) : detail === null ? (
        <div className={adminStyles.reviewState}>
          This abstract could not be found or is not available to review.
        </div>
      ) : (
        <div className={styles.workspace}>
          <div className={styles.main}>
            <ReviewHeader
              detail={detail}
              canViewUsers={me?.role === "super_admin"}
              onPreviewFile={setPreviewFile}
            />
            <AbstractPreview
              submitter={detail.owner}
              abstract={detail.abstract}
              affiliations={detail.affiliations}
              showWordCount
            />
            <AbstractWorkflowPanel detail={detail} />
          </div>
          <DecisionPanel
            key={detail.abstract._id}
            detail={detail}
            onDecided={() => show("Decision sent. The author has been emailed.")}
          />
        </div>
      )}
      <FilePreviewDrawer file={previewFile} onClose={() => setPreviewFile(null)} />
      <Toast toast={toast} onDismiss={dismiss} />
    </div>
  );
}
