import { Award } from "lucide-react";
import Link from "next/link";
import { ActionForm } from "@/components/ui/action-form";
import { Badge, Button, Card, CardBody, CardHeader, Field, Input, PageHeader, ProgressBar } from "@/components/ui/primitives";
import { formatDate } from "@/lib/dates";
import { CERT_STATUS_LABEL, CERT_STATUS_TONE } from "@/lib/labels";
import { addCertificationAction } from "@/server/actions/interview";
import { listCertifications } from "@/server/services/certifications";

export const metadata = { title: "Certifications" };

export default function CertificationsPage() {
  const certs = listCertifications();
  return (
    <>
      <PageHeader crumbs={[{ label: "Command Centre", href: "/" }, { label: "Certifications" }]} title="Certifications" description="Each exam is broken into its domains, and each domain is mapped to roadmap skills. Coverage rises only as those skills become competent." />
      <div className="grid gap-5 lg:grid-cols-2 xl:grid-cols-3">
        {certs.map((c) => (
          <Card key={c.id}>
            <CardHeader
              title={
                <Link href={`/certifications/${c.code.toLowerCase()}`} className="flex items-center gap-2 hover:text-accent">
                  <Award size={16} className="text-accent" /> {c.code}
                </Link>
              }
              description={c.name}
              actions={<Badge tone={CERT_STATUS_TONE[c.status]}>{CERT_STATUS_LABEL[c.status]}</Badge>}
            />
            <CardBody className="space-y-3">
              {c.status === "passed" ? (
                <p className="text-[13px] text-fg-muted">{c.passedDate ? `Passed on ${formatDate(c.passedDate)}.` : "Recorded as passed. Add the pass date and credential link."}</p>
              ) : c.domains.length ? (
                <>
                  <ProgressBar value={c.skillsCompetent} max={c.skillsTotal} label="Mapped skills competent" tone="ok" />
                  <p className="text-[12.5px] text-fg-muted">
                    Weighted domain coverage <span className="num text-fg">{c.coverage ?? 0}%</span> · {c.questionCount} practice questions
                    {c.examDate ? ` · exam ${formatDate(c.examDate)}` : ""}
                  </p>
                </>
              ) : (
                <p className="text-[13px] text-fg-muted">No domains defined yet.</p>
              )}
              <Link href={`/certifications/${c.code.toLowerCase()}`} className="link text-[13px]">
                Open {c.code}
              </Link>
            </CardBody>
          </Card>
        ))}
        <Card>
          <CardHeader title="Track another certification" description="For example CKA, AWS SAA or Terraform Associate." />
          <CardBody>
            <ActionForm action={addCertificationAction} className="space-y-3">
              <div className="grid grid-cols-2 gap-3">
                <Field label="Exam code">
                  <Input name="code" required placeholder="CKA" />
                </Field>
                <Field label="Provider">
                  <Input name="provider" placeholder="CNCF" />
                </Field>
              </div>
              <Field label="Name">
                <Input name="name" required placeholder="Certified Kubernetes Administrator" />
              </Field>
              <Button type="submit">Add certification</Button>
            </ActionForm>
          </CardBody>
        </Card>
      </div>
    </>
  );
}
