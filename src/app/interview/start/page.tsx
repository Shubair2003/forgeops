import { SessionForm } from "@/components/session-form";
import { Card, CardBody, CardHeader, PageHeader } from "@/components/ui/primitives";

export const metadata = { title: "Start a session" };

export default async function StartPage({ searchParams }: { searchParams: Promise<{ mode?: string; category?: string }> }) {
  const sp = await searchParams;
  return (
    <>
      <PageHeader crumbs={[{ label: "Command Centre", href: "/" }, { label: "Interview prep", href: "/interview" }, { label: "Start a session" }]} title="Start a session" />
      <Card className="max-w-3xl">
        <CardHeader title="Session settings" description="Check the choices and start. Every answer updates that question's review date." />
        <CardBody>
          <SessionForm defaults={{ mode: sp.mode, category: sp.category }} />
        </CardBody>
      </Card>
    </>
  );
}
