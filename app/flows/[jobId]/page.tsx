"use client";

import Link from "next/link";
import { useParams } from "next/navigation";
import { useEffect, useState } from "react";
import FlowCharts from "../../_components/FlowCharts";
import { csvUrl, fetchJob, type AnalysisJob } from "../../_lib/useAnalysis";
export default function FlowsPage() {
  const { jobId } = useParams<{ jobId: string }>();
  const [job, setJob] = useState<AnalysisJob | null>(null);
  const [error, setError] = useState<string | null>(null);
  useEffect(() => {
    if (!jobId) return;
    fetchJob(jobId)
      .then(setJob)
      .catch((err) =>
        setError(err instanceof Error ? err.message : "Something went wrong.")
      );
  }, [jobId]);
  const summary = job?.conversion?.summary;

  return (
    <div className="flex flex-1 flex-col bg-surface text-ink">
      <header className="sticky top-0 z-10 flex items-center justify-between gap-4 rounded-b-3xl bg-surface px-6 py-4 shadow-neu">
        <Link href="/" className="text-xl leading-7 font-semibold text-brand">
          Packet2Flow
        </Link>
        <Link
          href="/"
          className="text-sm leading-5 font-semibold text-brand underline"
        >
          New analysis
        </Link>
      </header>

      <main className="mx-auto w-full max-w-5xl px-4 py-10">
        <div className="mb-6 flex flex-col gap-1">
          <h2 className="text-2xl leading-8 font-semibold text-ink-strong">
            Network flows
          </h2>
          <p className="truncate text-sm leading-5 text-ink-muted">
            {job
              ? job.files.map((f) => f.name).join(", ")
              : error
                ? ""
                : "Loading..."}
          </p>
        </div>

        {/* One of four things is shown: the error, "loading", "not converted", or the charts */}
        {error ? (
          <p className="rounded-3xl bg-surface p-6 text-sm text-danger shadow-neu">
            {error}
          </p>
        ) : !job ? (
          <p className="text-sm text-ink-muted">Loading the analysis...</p>
        ) : !summary ? (
          <p className="rounded-3xl bg-surface p-6 text-sm text-ink-muted shadow-neu">
            This capture hasn&apos;t been converted yet. Go back and press
            Convert to CSV first.
          </p>
        ) : (
          <div className="flex flex-col gap-4 rounded-3xl bg-surface p-6 shadow-neu">
            <FlowCharts summary={summary} />
            <ul className="flex flex-wrap gap-3 text-sm leading-5">
              {job.conversion?.csv_files?.map((name) => (
                <li key={name}>
                  <a
                    href={csvUrl(job.id, name)}
                    className="font-semibold text-brand underline"
                  >
                    Download {name}
                  </a>
                </li>
              ))}
            </ul>
          </div>
        )}
      </main>
    </div>
  );
}
