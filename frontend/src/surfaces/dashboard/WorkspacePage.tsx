import type { ReactNode } from "react";

export function WorkspaceHeader({ title, description, actions }: {
  title: ReactNode;
  description?: string;
  actions?: ReactNode;
}) {
  return (
    <header className="flex flex-wrap items-end justify-between gap-3">
      <div className="min-w-0">
        <h1 className="wrap-break-word font-display text-3xl leading-tight font-extrabold tracking-tight sm:text-4xl">{title}</h1>
        {description && <p className="mt-1 max-w-prose text-sm leading-6 text-muted sm:text-base">{description}</p>}
      </div>
      {actions && <div className="flex flex-wrap items-center gap-2">{actions}</div>}
    </header>
  );
}

export const sectionNavClass = "flex flex-wrap items-end gap-x-3 gap-y-1 border-b border-border sm:gap-x-5";
export const sectionLinkClass = "inline-flex min-h-10 items-center gap-1.5 border-b-2 border-transparent px-1 text-sm font-semibold text-muted transition-colors hover:border-line-strong hover:text-fg aria-[current=page]:border-brand aria-[current=page]:text-brand";
