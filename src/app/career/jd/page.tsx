import { JdAnalyser } from "@/components/jd-analyser";
import { PageHeader } from "@/components/ui/primitives";

export const metadata = { title: "Job description check" };

export default function JdPage() {
  return (
    <>
      <PageHeader crumbs={[{ label: "Home", href: "/" }, { label: "Job search", href: "/career" }, { label: "Job description check" }]} title="Job description check" description="Paste any job description to see which of its skills you can already prove, which you are working on and which are gaps. Extraction uses a fixed skill dictionary, so it works offline and without AI." />
      <JdAnalyser />
    </>
  );
}
