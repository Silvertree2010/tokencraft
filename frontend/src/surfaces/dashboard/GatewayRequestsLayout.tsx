import { Link, NavLink, Outlet, useMatch } from "react-router-dom";
import { ArrowUpRight } from "lucide-react";
import { withProject } from "@/lib/gateway";
import { useOrg } from "@/lib/org";
import { useProject } from "@/surfaces/projects/ProjectScope";
import { WorkspaceHeader, sectionLinkClass, sectionNavClass } from "./WorkspacePage";

export default function GatewayRequestsLayout() {
  const { withScope } = useOrg();
  const { project, scope } = useProject();
  const history = useMatch("/dashboard/:accountId?/requests");

  return (
    <div className="mx-auto max-w-7xl space-y-5">
      <WorkspaceHeader title="Requests" actions={history && scope && project?.role !== "billing_viewer" && (
        <Link className="inline-flex min-h-8 items-center gap-1 text-sm font-medium text-muted hover:text-brand hover:underline"
          to={withProject("/routing", scope.project_id, scope.account_id)}>
          Routing diagnostics <ArrowUpRight className="h-3 w-3" aria-hidden />
        </Link>
      )} />
      <nav aria-label="Requests navigation" className={sectionNavClass}>
        <NavLink to={withProject(withScope("/requests"), project?.id)} end className={sectionLinkClass}>History</NavLink>
        {project?.role !== "billing_viewer" && (
          <NavLink to={withProject(withScope("/requests/library"), project?.id)} end className={sectionLinkClass}>Library</NavLink>
        )}
        {project?.role === "admin" && (
          <NavLink to={withProject(withScope("/requests/exports"), project.id)} end className={sectionLinkClass}>Exports</NavLink>
        )}
        <NavLink to={withProject(withScope("/requests/generation"), project?.id)} end className={sectionLinkClass}>Generation jobs</NavLink>
      </nav>
      <Outlet />
    </div>
  );
}
