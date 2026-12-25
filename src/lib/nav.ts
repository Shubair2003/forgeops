/** Single source of truth for navigation. The end-to-end tests walk this list. */
export type NavItem = { href: string; label: string; icon: string };
export type NavGroup = { label: string; items: NavItem[] };

export const NAV: NavGroup[] = [
  {
    label: "",
    items: [{ href: "/", label: "Home", icon: "dashboard" }],
  },
  {
    label: "Learn",
    items: [
      { href: "/learning", label: "Learning", icon: "learning" },
      { href: "/labs", label: "Labs", icon: "labs" },
      { href: "/projects", label: "Projects", icon: "projects" },
      { href: "/certifications", label: "Certifications", icon: "cert" },
    ],
  },
  {
    label: "Get the job",
    items: [
      { href: "/interview", label: "Interview prep", icon: "interview" },
      { href: "/interview/questions", label: "Question bank", icon: "questions" },
      { href: "/career", label: "Job search", icon: "career" },
    ],
  },
  {
    label: "Tools",
    items: [
      { href: "/workbench", label: "Workbench", icon: "workbench" },
      { href: "/assistant", label: "AI assistant", icon: "assistant" },
    ],
  },
  {
    label: "",
    items: [{ href: "/settings", label: "Settings", icon: "settings" }],
  },
];

/** The tabs inside Job search. Each is still its own page, so links and search keep working. */
export const CAREER_TABS: { href: string; label: string }[] = [
  { href: "/career", label: "Overview" },
  { href: "/career/applications", label: "Applications" },
  { href: "/career/companies", label: "Companies" },
  { href: "/career/jd", label: "Job description check" },
  { href: "/career/resume", label: "Resume" },
  { href: "/career/compensation", label: "Pay and offers" },
  { href: "/career/goals", label: "Goals" },
];

export const ALL_NAV_ITEMS: NavItem[] = NAV.flatMap((g) => g.items);
