/**
 * Dashboard → Requests: the organization's REAL generation history (`GET /v1/jobs`),
 * newest first with keyset "load more". Each row is a job: outputs (CDN thumbnails),
 * status + fan-out progress, model, and the price estimate.
 */

import { useEffect, useState } from "react";
import { RefreshCw } from "lucide-react";
import { Badge, Button, Card, Select } from "@/components/ui";
import { BatchBadge } from "@/components/BatchBadge";
import { OutputThumb } from "@/components/OutputThumb";
import { OutputLightbox, sessionRequestLoader } from "@/components/OutputLightbox";
import { useOrg } from "@/lib/org";
import { api, ApiError, type ApiJob } from "@/lib/api";
import { MODEL_BY_SLUG, MODELS } from "@/lib/catalog";
import { gatewayEnabled } from "@/lib/gateway";
import { WorkspaceHeader } from "./WorkspacePage";

const LIVE_MODELS = MODELS.filter((m) => m.live);

export default function Requests() {
  const { current, loading } = useOrg();
  if (loading) return <p role="status" className="text-sm text-muted">Loading organization…</p>;
  if (!current) return <p className="text-sm text-muted">Choose an organization to view generation jobs.</p>;
  return <GenerationJobs key={current.account_id} accountId={current.account_id} />;
}

function GenerationJobs({ accountId }: { accountId: string }) {
  const [query, setQuery] = useState<{ model: string; after?: string; revision: number }>({ model: "all", revision: 0 });
  const [jobs, setJobs] = useState<ApiJob[]>([]);
  const [nextAfter, setNextAfter] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [selected, setSelected] = useState<{ job: ApiJob; index: number } | null>(null);
  const { model, after } = query;

  useEffect(() => {
    const controller = new AbortController();
    const signal = AbortSignal.any([controller.signal, AbortSignal.timeout(15_000)]);
    setLoading(true);
    setError("");
    api.listJobs(accountId, { model: query.model === "all" ? undefined : query.model, after: query.after }, signal)
      .then((page) => {
        signal.throwIfAborted();
        setJobs((previous) => query.after ? [...previous, ...page.jobs] : page.jobs);
        setNextAfter(page.next_after);
      })
      .catch((failure) => {
        if (!controller.signal.aborted) setError(failure instanceof ApiError ? failure.message : "Couldn’t load generation jobs.");
      })
      .finally(() => {
        if (!controller.signal.aborted) setLoading(false);
      });
    return () => controller.abort();
  }, [accountId, query]);

  function refresh(nextModel: string) {
    setJobs([]);
    setNextAfter(null);
    setLoading(true);
    setQuery(({ revision }) => ({ model: nextModel, revision: revision + 1 }));
  }

  return (
    <div className="space-y-4">
      {gatewayEnabled
        ? <div><h2 className="text-xl font-semibold">Generation jobs</h2><p className="text-sm text-muted">Generation jobs for the selected organization.</p></div>
        : <WorkspaceHeader title="Requests" />}

      <div className="flex flex-wrap items-center gap-3">
        <Select aria-label="Model" className="max-w-64" value={model} onValueChange={refresh}>
          <option value="all">All models</option>
          {LIVE_MODELS.map((m) => (
            <option key={m.slug} value={m.slug}>
              {m.name}
            </option>
          ))}
        </Select>
        <Button type="button" variant="outline" size="sm" onClick={() => refresh(model)} disabled={loading}>
          <RefreshCw className="h-4 w-4" aria-hidden /> Refresh
        </Button>
        {jobs.length > 0 && (
          <span className="ml-auto text-sm text-muted">
            {jobs.length} {jobs.length === 1 ? "job" : "jobs"} shown
          </span>
        )}
      </div>

      <Card className="overflow-hidden">
        {error && <div role="alert" className="flex flex-wrap items-center gap-3 border-b border-border p-4 text-sm">
          <p className="text-rose-700 dark:text-rose-300">{error}</p>
          <Button type="button" size="sm" variant="outline" onClick={() => {
            setLoading(true);
            setQuery(({ revision }) => ({ model, after, revision: revision + 1 }));
          }}>Retry jobs</Button>
        </div>}
        {loading && jobs.length === 0 ? (
          <p role="status" className="px-5 py-8 text-sm text-muted">Loading jobs…</p>
        ) : jobs.length === 0 ? (
          !error && <p role="status" className="px-5 py-8 text-sm text-muted">
            {model === "all" ? "No generation jobs yet." : "No generation jobs for this model."}
          </p>
        ) : (
          <div className="scrollbar-thin overflow-x-auto" role="region" aria-label="Generation jobs table" tabIndex={0}>
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b border-border text-left text-xs text-muted">
                  <th className="py-2 pl-5 pr-3 font-medium">Output</th>
                  <th className="px-3 py-2 font-medium">Job</th>
                  <th className="px-3 py-2 font-medium">Model</th>
                  <th className="px-3 py-2 font-medium">Source</th>
                  <th className="px-3 py-2 font-medium">Status</th>
                  <th className="hidden px-3 py-2 font-medium sm:table-cell">Kind</th>
                  <th className="py-2 pl-3 pr-5 text-right font-medium">Est. cost</th>
                </tr>
              </thead>
              <tbody>
                {jobs.map((j) => (
                  <tr
                    key={j.id}
                    onClick={() => setSelected({ job: j, index: 0 })}
                    title="View details"
                    className="cursor-pointer border-b border-border/60 last:border-0 hover:bg-surface2/40"
                  >
                    <td className="py-3 pl-5 pr-3">
                      <div className="flex items-center gap-2">
                        <div className="flex -space-x-2">
                          {j.outputs.slice(0, 3).map((o, i) => (
                            <button
                              key={o.index}
                              type="button"
                              onClick={(e) => {
                                e.stopPropagation();
                                setSelected({ job: j, index: i });
                              }}
                            >
                              <OutputThumb output={o} />
                            </button>
                          ))}
                          {j.outputs.length === 0 && <div className="h-10 w-10 rounded-lg bg-surface2" />}
                        </div>
                        <BatchBadge count={j.progress?.total ?? j.outputs.length} className="relative z-10 -ml-3.5 ring-2 ring-bg" />
                      </div>
                    </td>
                    <td className="px-3 py-3">
                      <button type="button" className="font-mono text-[13px] text-fg hover:underline"
                        onClick={(event) => { event.stopPropagation(); setSelected({ job: j, index: 0 }); }}
                        aria-label={`Inspect job ${j.id}`}>{j.id}</button>
                      <div className="text-xs text-muted">{new Date(j.created_at).toLocaleString()}</div>
                    </td>
                    <td className="px-3 py-3 font-mono text-xs text-muted">{j.model}</td>
                    <td className="px-3 py-3">
                      <div className="flex flex-col gap-1">
                        <Badge tone={j.source === "api_key" ? "brand" : "muted"}>
                          {j.source === "api_key" ? "API key" : j.source}
                        </Badge>
                        <span className="font-mono text-[11px] text-muted">
                          {j.api_shape === "any" ? "Primitive" : "Model-specific"}
                        </span>
                      </div>
                    </td>
                    <td className="px-3 py-3">
                      <JobStatusBadge job={j} />
                    </td>
                    <td className="hidden px-3 py-3 text-xs text-muted sm:table-cell">{j.modality.replace(/_/g, " ")}</td>
                    <td className="py-3 pl-3 pr-5 text-right font-medium text-fg">
                      ${(j.estimated_micros / 1_000_000).toFixed(4)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
        {nextAfter && !error && (
          <div className="border-t border-border px-5 py-3">
            <Button type="button" variant="outline" size="sm" onClick={() => {
              setLoading(true);
              setQuery((previous) => ({ ...previous, after: nextAfter }));
            }} disabled={loading}>
              {loading ? "Loading…" : "Load more"}
            </Button>
          </div>
        )}
      </Card>

      {selected && (
        <OutputLightbox
          job={selected.job}
          modelName={MODEL_BY_SLUG[selected.job.model]?.name ?? selected.job.model}
          initialIndex={selected.index}
          loadRequest={sessionRequestLoader(accountId)}
          onClose={() => setSelected(null)}
        />
      )}
    </div>
  );
}

export function JobStatusBadge({ job }: { job: ApiJob }) {
  const badge =
    job.status === "succeeded" ? (
      <Badge tone="green">succeeded</Badge>
    ) : job.status === "failed" ? (
      <Badge tone="red">failed</Badge>
    ) : job.status === "running" ? (
      <Badge tone="amber">running</Badge>
    ) : job.status === "queued" ? (
      <Badge tone="brand">queued</Badge>
    ) : (
      <Badge>{job.status}</Badge>
    );
  return (
    <span className="inline-flex items-center gap-2">
      {badge}
      {job.progress && (
        <span className="text-xs text-muted">
          {job.progress.succeeded}/{job.progress.total}
        </span>
      )}
    </span>
  );
}
