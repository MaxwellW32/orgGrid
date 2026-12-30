import type { ProjectStatus } from "@/lib/constants";

// How the Projects table is ordered (`?sort=` and `?dir=`), pure so it can be tested.

export const PROJECT_SORTS = [
  { key: "name", label: "Name" },
  { key: "status", label: "Status" },
  { key: "client", label: "Client" },
  { key: "manager", label: "Manager" },
] as const;
export type ProjectSort = (typeof PROJECT_SORTS)[number]["key"];
export type SortDir = "asc" | "desc";

type Sortable = { name: string; status: ProjectStatus; organizationName: string; managerName: string | null };

/** Work under way first, then what is coming, then what is finished. */
const STATUS_ORDER: Record<ProjectStatus, number> = { active: 0, planned: 1, closed: 2 };

export const sortFrom = (value: string | undefined): ProjectSort => PROJECT_SORTS.find((s) => s.key === value)?.key ?? "name";

/** Ties go by project name; a project with no manager is last in both directions. */
export function sortProjects<T extends Sortable>(projects: T[], sort: ProjectSort, dir: SortDir): T[] {
  const sign = dir === "desc" ? -1 : 1;
  const compare = (a: T, b: T): number => {
    if (sort === "status") return sign * (STATUS_ORDER[a.status] - STATUS_ORDER[b.status]);
    if (sort === "client") return sign * a.organizationName.localeCompare(b.organizationName);
    if (sort === "name") return sign * a.name.localeCompare(b.name);
    if (a.managerName === null || b.managerName === null) return Number(a.managerName === null) - Number(b.managerName === null);
    return sign * a.managerName.localeCompare(b.managerName);
  };
  return [...projects].sort((a, b) => compare(a, b) || a.name.localeCompare(b.name));
}
