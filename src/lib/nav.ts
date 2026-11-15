/** Single source of truth for navigation. The end-to-end tests walk this list. */
export type NavItem = { href: string; label: string; icon: string };
export type NavGroup = { label: string; items: NavItem[] };

export const NAV: NavGroup[] = [
  {
    label: "",
    items: [
      { href: "/", label: "Command Centre", icon: "dashboard" },
      { href: "/plan", label: "Planner", icon: "plan" },
    ],
  },
  {
    label: "Learn",
    items: [
      { href: "/learning", label: "Learning", icon: "learning" },
      { href: "/certifications", label: "Certifications", icon: "cert" },
      { href: "/labs", label: "Labs", icon: "labs" },
    ],
  },
  {
    label: "Build",
    items: [{ href: "/projects", label: "Projects", icon: "projects" }],
  },
  {
    label: "Interview",
    items: [
      { href: "/interview", label: "Interview prep", icon: "interview" },
      { href: "/interview/questions", label: "Question bank", icon: "questions" },
    ],
  },
  {
    label: "Career",
    items: [
      { href: "/career", label: "Overview", icon: "career" },
      { href: "/career/applications", label: "Applications", icon: "applications" },
      { href: "/career/companies", label: "Companies", icon: "companies" },
      { href: "/career/jd", label: "JD analyser", icon: "jd" },
      { href: "/career/resume", label: "Resume", icon: "resume" },
      { href: "/career/compensation", label: "Compensation", icon: "comp" },
      { href: "/career/goals", label: "Goals", icon: "goals" },
    ],
  },
  {
    label: "Tools",
    items: [
      { href: "/workbench", label: "Workbench", icon: "workbench" },
      { href: "/assistant", label: "Assistant", icon: "assistant" },
    ],
  },
  {
    label: "",
    items: [{ href: "/settings", label: "Settings", icon: "settings" }],
  },
];

export const ALL_NAV_ITEMS: NavItem[] = NAV.flatMap((g) => g.items);
