import type { Profile } from "../types/profile";
import { Workspace as TeacherWorkspace } from "../teacher/workspace";
import { StudentWorkspace } from "../student/workspace";
import { ManagementWorkspace } from "../admin/workspace";

export function RoleWorkspace({ profile, exit }: { profile: Profile; exit: () => void }) {
  if (profile.Role === "training" || profile.Role === "admin") return <ManagementWorkspace profile={profile} exit={exit} />;
  if (profile.Role === "student") return <StudentWorkspace profile={profile} exit={exit} />;
  return <TeacherWorkspace profile={profile} exit={exit} />;
}
