import { Link } from "react-router-dom";
import { ArrowUpRight } from "lucide-react";
import { Badge, Card } from "@/components/ui";
import { ModelIcon } from "@/components/ModelArt";
import { MODALITY_LABEL, type Model } from "@/lib/catalog";

export function ModelCard({ model, metric }: {
  model: Model;
  metric?: { label: string; value: string };
}) {
  return (
    <Link to={`/models/${model.slug}`} className="group block rounded-2xl focus-visible:outline-solid focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand">
      <Card className="flex h-full flex-col gap-3 p-4 group-hover:border-brand/55 group-hover:bg-bg motion-safe:transition-colors">
        <div className="flex items-center justify-between gap-2">
          <div className="flex min-w-0 items-center gap-2.5">
            <ModelIcon model={model} />
            <span className="truncate text-sm font-medium text-muted">{model.provider}</span>
          </div>
          <ArrowUpRight className="h-4 w-4 shrink-0 text-muted group-hover:text-brand motion-safe:transition-transform motion-safe:group-hover:-translate-y-0.5 motion-safe:group-hover:translate-x-0.5" aria-hidden="true" />
        </div>
        <div className="grow space-y-1.5">
          <h3 className="font-display text-lg font-bold leading-tight group-hover:text-brand">{model.name}</h3>
          <p className="line-clamp-2 text-sm leading-5 text-muted">{model.tagline}</p>
        </div>
        <div className="flex flex-wrap items-center gap-1.5">
          <Badge className="text-xs">{MODALITY_LABEL[model.modality]}</Badge>
          {model.status === "new" && <Badge className="text-xs" tone="green">New</Badge>}
          {model.status === "preview" && <Badge className="text-xs" tone="amber">Preview</Badge>}
        </div>
        {metric && (
          <dl className="flex flex-wrap items-baseline justify-between gap-x-3 border-t border-border pt-3 text-sm">
            <dt className="text-muted">{metric.label}</dt>
            <dd className="font-medium tabular-nums">{metric.value}</dd>
          </dl>
        )}
      </Card>
    </Link>
  );
}
