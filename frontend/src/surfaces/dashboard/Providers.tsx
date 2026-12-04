import { DispatchControls } from "./DispatchControls";
import { useOrg } from "@/lib/org";
import { ProviderManagement } from "@/surfaces/projects/providers/ProviderManagement";
import { ProjectProviderKeys } from "@/surfaces/projects/ProjectProviderKeys";
import { WorkspaceHeader } from "./WorkspacePage";
import { ProjectDisclosure } from "@/surfaces/projects/ProjectDisclosure";
import { useProject } from "@/surfaces/projects/ProjectScope";

export default function Providers() {
  const { current } = useOrg();
  const { projects } = useProject();
  if (!current) return <div className="mx-auto max-w-7xl space-y-5"><WorkspaceHeader title="Providers" />
    <p className="text-sm text-muted">Choose an organization to manage providers.</p>
  </div>;

  const scope = { account_id: current.account_id };
  const canManage = current.role === "owner" || current.role === "admin";

  return (
    <div className="mx-auto max-w-7xl space-y-5">
      <WorkspaceHeader title="Providers" />
      {canManage ? (
        <ProviderManagement key={current.account_id} scope={scope} projects={projects}>
          <ProjectDisclosure title="Provider credentials" description="Organization defaults" defer>
            <ProjectProviderKeys scope={scope} />
          </ProjectDisclosure>
          <ProjectDisclosure title="Dispatch policy" description="Pause or resume new provider claims" defer>
            <DispatchControls accountId={scope.account_id} />
          </ProjectDisclosure>
        </ProviderManagement>
      ) : <p className="text-sm text-muted">Organization owners and admins can manage providers.</p>}
    </div>
  );
}
