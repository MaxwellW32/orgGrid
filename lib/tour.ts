import { APP_NAME } from "@/lib/constants";
import { canPickScope, navFor, type Viewer } from "@/lib/permissions";

// The walkthrough a person gets the first time they open the app (components/tour.tsx), one step per menu item
// worth knowing on day one. A step whose menu item the role doesn't have is dropped, so it never points at nothing.

/** The one step about something other than a menu item: the client and project pickers (components/scope-picker.tsx). */
export const PICKERS = "#pickers";

export type TourStep = { href: string; title: string; text: string };

const HOME: Record<Viewer["role"], string> = {
  admin: "All staffing requests, waiting and decided, with actions to approve or decline the ones waiting.",
  hr: "All staffing requests, waiting and decided, with actions to approve or decline the ones waiting.",
  manager: "Your projects, what each has to deliver and by when, then your team's week.",
  staff: "Your open tasks, then the project you are on and what it has to deliver.",
};

export function tourFor(viewer: Viewer): TourStep[] {
  const books = viewer.role === "hr" || viewer.role === "admin";
  const steps: TourStep[] = [
    { href: "/home", title: `Welcome to ${APP_NAME}`, text: `This is Home. ${HOME[viewer.role]}` },
    { href: PICKERS, title: "One client at a time", text: `Pick a client, or one of its projects, and the pages from Home to Reports show only that.${books ? " To add a client, choose “View all clients”." : ""}` },
    { href: "/my-tasks", title: "Your work", text: "Every task that is yours. Change its status here as you go, so nobody has to ask." },
    { href: "/plan", title: "One week at a time", text: "Who is on what this week. The arrows go to other weeks, and “Full schedule” shows several side by side." },
    { href: "/requests", title: "Asking for people", text: "The people you asked for, and what HR decided." },
    { href: "/organizations", title: "Our clients", text: "Every client, its projects and who leads them. Open one to see its organization chart." },
    { href: "/projects", title: "Every project", text: `Who leads each project and how far it is, sorted the way you like.${canPickScope(viewer) ? " With a client picked, its projects only." : ""} Open one to see its deliverables, tasks and team.` },
    { href: "/find", title: "Find the right person", text: `Pick the skills and dates you need to see who is free, then ${books ? "book them" : "ask HR for them"} from the same page.` },
    { href: "/people", title: "Everyone here", text: "Look someone up to see what they know and what they are on. Keep your own skills up to date on your profile." },
    { href: `/reports/people/${viewer.userId}`, title: "Your record", text: "What you delivered, week by week, and whether it was on time." },
    { href: "/admin", title: "Set people up", text: "Add people and invite them, change roles, and see every change anyone made." },
  ];
  const menu = new Set(navFor(viewer).map((item) => item.href));
  if (canPickScope(viewer)) menu.add(PICKERS);
  return steps.filter((step) => menu.has(step.href));
}
