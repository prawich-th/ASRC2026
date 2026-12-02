"use client";

import AbstractPreview from "@/components/abstract-editor/abstract-preview";
import { Toast, useToast } from "@/components/abstract-workflow/toast";
import FilePreviewDrawer, { PreviewFile } from "@/components/admin/file-preview-drawer";
import { useDebouncedSearch } from "@/components/admin/use-url-filters";
import LoadingScreen from "@/components/layout/loading-screen";
import DecisionPanel from "@/components/review/decision-panel";
import ReviewHeader from "@/components/review/review-header";
import ReviewQueue, { EMPTY_TAB_MESSAGES } from "@/components/review/review-queue";
import styles from "@/components/review/review.module.scss";
import { api } from "@/convex/_generated/api";
import { Id } from "@/convex/_generated/dataModel";
import type { AbstractResearchCategory } from "@/lib/abstractForm";
import { REVIEW_TABS, ReviewDecision, ReviewTab } from "@/lib/review";
import { useQuery } from "convex/react";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { Suspense, useState } from "react";

const DECISION_TOASTS: Record<ReviewDecision, string> = {
  accepted: "Accepted. The author has been emailed.",
  sent_back: "Sent back for edits. The author has been emailed.",
  rejected: "Rejected. The author has been emailed.",
};

export default function ReviewPage() {
  return (
    <Suspense fallback={<LoadingScreen variant="inline" what="review queue" />}>
      <ReviewWorkspace />
    </Suspense>
  );
}

function ReviewWorkspace() {
  const router = useRouter();
  const pathname = usePathname();
  const params = useSearchParams();
  // `?id=528459&tab=pending`: the six-digit code, so links read well.
  const tabParam = params.get("tab");
  const tab: ReviewTab = REVIEW_TABS.includes(tabParam as ReviewTab)
    ? (tabParam as ReviewTab)
    : "pending";
  const codeParam = params.get("id") ?? undefined;

  const [committedSearch, setCommittedSearch] = useState("");
  const [search, setSearch] = useDebouncedSearch(committedSearch, setCommittedSearch);
  const [researchCategory, setResearchCategory] = useState<AbstractResearchCategory | "">("");
  const [previewFile, setPreviewFile] = useState<PreviewFile | null>(null);
  const { toast, show, dismiss } = useToast();

  const me = useQuery(api.users.me);
  const counts = useQuery(api.reviews.queueCounts, {});
  const items = useQuery(api.reviews.queue, {
    tab,
    search: committedSearch || undefined,
    researchCategory: researchCategory || undefined,
  });

  const index = items
    ? Math.max(0, items.findIndex((item) => item.code === codeParam))
    : -1;
  const selected = items?.[index];
  const detail = useQuery(
    api.abstracts.getForReview,
    selected ? { abstractId: selected._id as Id<"abstracts"> } : "skip",
  );

  function navigate(next: { tab?: ReviewTab; code?: string | null }) {
    const query = new URLSearchParams(params.toString());
    if (next.tab) query.set("tab", next.tab);
    if (next.code === null) query.delete("id");
    else if (next.code) query.set("id", next.code);
    router.replace(`${pathname}?${query.toString()}`, { scroll: false });
  }

  function step(offset: number) {
    if (!items || items.length === 0) return;
    const target = items[(index + offset + items.length) % items.length];
    navigate({ code: target.code });
  }

  function handleDecided(decision: ReviewDecision) {
    show(DECISION_TOASTS[decision]);
    // The decided abstract leaves this tab; move on to its neighbour.
    if (!items) return;
    const neighbour = items[index + 1] ?? items[index - 1];
    navigate({ code: neighbour?.code ?? null });
  }

  const canViewUsers = me?.role === "super_admin";

  return (
    <div className={styles.workspace}>
      <ReviewQueue
        items={items}
        selectedId={selected?._id}
        tab={tab}
        counts={counts}
        search={search}
        researchCategory={researchCategory}
        onTabChange={(value) => navigate({ tab: value, code: null })}
        onSearchChange={setSearch}
        onResearchCategoryChange={setResearchCategory}
        onSelect={(id) => {
          const item = items?.find((entry) => entry._id === id);
          if (item) navigate({ code: item.code });
        }}
      />

      {items === undefined || (selected && detail === undefined) ? (
        <div className={styles.main}>
          <LoadingScreen variant="inline" what="abstract" />
        </div>
      ) : !selected || !detail ? (
        <div className={`${styles.main} ${styles.panel} ${styles.emptyMain}`}>
          <p>
            {committedSearch || researchCategory
              ? "No abstracts match the search."
              : EMPTY_TAB_MESSAGES[tab]}
          </p>
        </div>
      ) : (
        <>
          <div className={styles.main}>
            <ReviewHeader
              detail={detail}
              position={{ index, total: items.length }}
              onPrevious={() => step(-1)}
              onNext={() => step(1)}
              canViewUsers={canViewUsers}
              onPreviewFile={setPreviewFile}
            />
            <AbstractPreview
              submitter={detail.owner}
              abstract={detail.abstract}
              affiliations={detail.affiliations}
              showWordCount
            />
          </div>
          <DecisionPanel
            key={detail.abstract._id}
            detail={detail}
            onDecided={handleDecided}
          />
        </>
      )}
      <FilePreviewDrawer file={previewFile} onClose={() => setPreviewFile(null)} />
      <Toast toast={toast} onDismiss={dismiss} />
    </div>
  );
}
