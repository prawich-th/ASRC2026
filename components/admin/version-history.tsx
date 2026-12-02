"use client";

import workflow from "@/components/abstract-workflow/workflow.module.scss";
import { api } from "@/convex/_generated/api";
import { diffVersions } from "@/lib/abstractDiff";
import { formatIct } from "@/lib/abstractWorkflow";
import { FunctionReturnType } from "convex/server";
import { Fragment, useState } from "react";
import styles from "./admin.module.scss";

type Version = FunctionReturnType<
  typeof api.abstractWorkflow.getAdminWorkflow
>["versions"][number];

const REASON_LABELS: Record<Version["reason"], string> = {
  submission: "Submitted",
  resubmission: "Resubmitted",
  correction: "Committee correction",
  baseline: "Snapshot of an earlier submission",
};

/** Every frozen version, newest first, with a diff between any two. */
export default function VersionHistory({
  versions,
}: {
  versions: ReadonlyArray<Version>;
}) {
  const [toVersion, setTo] = useState<number | null>(null);
  const [fromVersion, setFrom] = useState<number | null>(null);
  const latest = versions[0]?.version;
  const to = toVersion ?? latest;
  const from = fromVersion ?? versions[1]?.version;
  const after = versions.find((item) => item.version === to);
  const before = versions.find((item) => item.version === from);
  const changes = after && before ? diffVersions(before.content, after.content) : [];

  return (
    <section className={`${styles.card} ${styles.stack}`} aria-labelledby="versions-heading">
      <h2 id="versions-heading">Version history</h2>
      {versions.length === 0 ? (
        <p className={styles.helperText}>
          No versions yet. A version is saved on every submission,
          resubmission and applied correction.
        </p>
      ) : (
        <>
          <ol className={styles.versionList}>
            {versions.map((version) => (
              <li key={version._id}>
                <strong>Version {version.version}</strong>
                <span>{REASON_LABELS[version.reason]}</span>
                <span>{formatIct(version.createdAt)}</span>
                {version.version === latest ? (
                  <span className={workflow.badge}>Under review now</span>
                ) : null}
              </li>
            ))}
          </ol>
          {versions.length > 1 ? (
            <>
              <div className={styles.versionPicker}>
                <label>
                  Compare
                  <select
                    className={styles.select}
                    value={from}
                    onChange={(event) => setFrom(Number(event.target.value))}
                  >
                    {versions.map((version) => (
                      <option key={version._id} value={version.version}>
                        Version {version.version}
                      </option>
                    ))}
                  </select>
                </label>
                <label>
                  With
                  <select
                    className={styles.select}
                    value={to}
                    onChange={(event) => setTo(Number(event.target.value))}
                  >
                    {versions.map((version) => (
                      <option key={version._id} value={version.version}>
                        Version {version.version}
                      </option>
                    ))}
                  </select>
                </label>
              </div>
              {changes.length === 0 ? (
                <p className={styles.helperText}>No differences between these versions.</p>
              ) : (
                <div className={workflow.diff}>
                  {changes.map((change) => (
                    <div key={change.field} className={workflow.diffField}>
                      <h4>{change.field}</h4>
                      <p
                        className={`${workflow.diffBody} ${
                          change.separator === "\n" ? workflow.lines : ""
                        }`}
                      >
                        {change.tokens.map((token, index) => (
                          <Fragment key={index}>
                            {index > 0 ? change.separator : null}
                            {token.kind === "added" ? (
                              <ins aria-label={`Added: ${token.text}`}>{token.text}</ins>
                            ) : token.kind === "removed" ? (
                              <del aria-label={`Removed: ${token.text}`}>{token.text}</del>
                            ) : (
                              token.text
                            )}
                          </Fragment>
                        ))}
                      </p>
                    </div>
                  ))}
                </div>
              )}
            </>
          ) : null}
        </>
      )}
    </section>
  );
}
