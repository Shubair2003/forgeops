import { JdAnalyser } from "@/components/jd-analyser";
import { PageHeader } from "@/components/ui/primitives";

export const metadata = { title: "JD analyser" };

export default function JdPage() {
  return (
    <>
      <PageHeader crumbs={[{ label: "Command Centre", href: "/" }, { label: "Career", href: "/career" }, { label: "JD analyser" }]} title="Job description analyser" description="Paste any job description to see which of its skills you can already prove, which you are working on and which are gaps. Extraction uses a fixed skill dictionary, so it works offline and without AI." />
      <JdAnalyser />
    </>
  );
}
