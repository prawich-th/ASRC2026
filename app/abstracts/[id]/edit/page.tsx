"use client";

import AbstractEditor from "@/components/abstract-editor/abstract-editor";
import Button from "@/components/form/button";
import Footer from "@/components/layout/footer";
import LoadingScreen from "@/components/layout/loading-screen";
import { api } from "@/convex/_generated/api";
import { Id } from "@/convex/_generated/dataModel";
import { getAbstractStatusLabel } from "@/lib/abstractDisplay";
import { useConvexAuth, useQuery } from "convex/react";
import Link from "next/link";
import { useParams, useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import styles from "../../abstracts.module.scss";

export default function EditAbstractPage() {
  const params = useParams<{ id: string }>();
  const router = useRouter();
  const { isAuthenticated, isLoading } = useConvexAuth();
  const abstractId = params.id as Id<"abstracts">;
  const detail = useQuery(
    api.abstracts.getMineById,
    isAuthenticated ? { abstractId } : "skip",
  );
  const me = useQuery(api.users.me);
  // "Resubmit" on the detail page opens the editor on its review step.
  const [openOnReview] = useState(
    () =>
      typeof window !== "undefined" &&
      new URLSearchParams(window.location.search).get("step") === "review",
  );

  useEffect(() => {
    if (!isLoading && !isAuthenticated) {
      router.replace("/login");
    }
  }, [isLoading, isAuthenticated, router]);

  if (isLoading || !isAuthenticated || detail === undefined || !me) {
    return <LoadingScreen what="your abstract" />;
  }

  const isRevision = detail?.abstract.status === "revision_requested";
  const isEditable = detail?.abstract.status === "draft" || isRevision;

  return (
    <div className={styles.page}>
      <section className={styles.banner}>
        <div className={styles.bannerInner}>
          <h1>{isRevision ? "Revise abstract" : "Edit abstract"}</h1>
          <p>
            {isRevision
              ? "Address the committee feedback, then resubmit for review."
              : "Your draft saves automatically. Submit when you are ready."}
          </p>
        </div>
      </section>
      <main className={styles.main}>
        <div className={styles.inner}>
          {!detail ? (
            <section className={styles.card}>
              <h2>Abstract not found</h2>
              <p className={styles.helperText}>
                The abstract may have been removed or you may not have
                permission to edit it.
              </p>
              <div className={styles.actions}>
                <Link href="/profile/abstracts">
                  <Button className="primary" type="button">
                    Back to my abstracts
                  </Button>
                </Link>
              </div>
            </section>
          ) : !isEditable ? (
            <section className={styles.card}>
              <h2>{getAbstractStatusLabel(detail.abstract.status)}</h2>
              <p className={styles.helperText}>
                This abstract is locked. To fix a mistake, open it and use
                Request a correction.
              </p>
              <div className={styles.actions}>
                <Link href={`/abstracts/${detail.abstract._id}`}>
                  <Button className="primary" type="button">
                    View abstract
                  </Button>
                </Link>
              </div>
            </section>
          ) : (
            <AbstractEditor
              key={detail.abstract._id}
              detail={detail}
              me={me}
              initialStep={openOnReview ? "review" : undefined}
            />
          )}
        </div>
      </main>
      <Footer />
    </div>
  );
}
