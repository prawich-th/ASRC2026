"use client";

import AbstractView from "@/components/abstract-workflow/abstract-view";
import styles from "@/components/abstract-workflow/abstract-view.module.scss";
import DashboardShell from "@/components/dashboard/dashboard-shell";
import LoadingScreen from "@/components/layout/loading-screen";
import { api } from "@/convex/_generated/api";
import { Id } from "@/convex/_generated/dataModel";
import { useMutation, useQuery } from "convex/react";
import Link from "next/link";
import { useParams } from "next/navigation";

export default function AbstractViewPage() {
  return (
    <DashboardShell>
      <AbstractViewData />
    </DashboardShell>
  );
}

function AbstractViewData() {
  const params = useParams<{ id: string }>();
  const abstractId = params.id as Id<"abstracts">;
  const me = useQuery(api.users.me);
  const detail = useQuery(api.abstracts.getMineById, { abstractId });
  const requests = useQuery(api.abstractWorkflow.listMyChangeRequests, { abstractId });
  const withdraw = useMutation(api.abstractWorkflow.withdraw);
  const requestCorrection = useMutation(api.abstractWorkflow.requestCorrection);
  const requestWithdrawal = useMutation(api.abstractWorkflow.requestWithdrawal);

  if (detail === undefined) {
    return <LoadingScreen variant="inline" what="your abstract" />;
  }
  if (!detail) {
    return (
      <div className={styles.panel}>
        <div className={styles.statusBody}>
          <h2 className={styles.label}>Abstract not found</h2>
          <p>The abstract may have been removed, or you may not have permission to view it.</p>
          <Link href="/profile/abstracts">Back to my abstracts</Link>
        </div>
      </div>
    );
  }
  return (
    <AbstractView
      detail={detail}
      me={me}
      requests={requests}
      onWithdraw={(reason) => withdraw({ abstractId, reason })}
      onRequestCorrection={(message) => requestCorrection({ abstractId, message })}
      onRequestWithdrawal={(message) => requestWithdrawal({ abstractId, message })}
    />
  );
}
