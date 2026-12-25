import { SectionTabs } from "@/components/section-tabs";
import { CAREER_TABS } from "@/lib/nav";

/** Job search: one sidebar entry, with its pages as tabs. */
export default function CareerLayout({ children }: { children: React.ReactNode }) {
  return (
    <>
      <SectionTabs label="Job search" tabs={CAREER_TABS} />
      {children}
    </>
  );
}
