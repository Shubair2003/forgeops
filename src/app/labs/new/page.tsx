import { ActionForm } from "@/components/ui/action-form";
import { Button, Card, CardBody, Field, Input, PageHeader, Select, Textarea } from "@/components/ui/primitives";
import { DIFFICULTIES, LAB_CATEGORIES } from "@/db/schema";
import { LAB_CATEGORY_LABEL } from "@/lib/labels";
import { titleCase } from "@/lib/utils";
import { createLabAction } from "@/server/actions/labs";
import { allSkillOptions } from "@/server/services/learning";

export const metadata = { title: "New lab" };

export default function NewLabPage() {
  const skills = allSkillOptions();
  return (
    <>
      <PageHeader crumbs={[{ label: "Command Centre", href: "/" }, { label: "Labs", href: "/labs" }, { label: "New lab" }]} title="Create a lab" description="Write a lab for something the starter set does not cover. A lab needs at least one step and one validation check." />
      <Card className="max-w-4xl">
        <CardBody className="pt-5">
          <ActionForm action={createLabAction} className="space-y-4">
            <Field label="Title">
              <Input name="title" required minLength={5} placeholder="For example: Blue-green deployment with two Container Apps revisions" />
            </Field>
            <div className="grid gap-3 sm:grid-cols-3">
              <Field label="Category">
                <Select name="category" defaultValue="other">
                  {LAB_CATEGORIES.map((c) => (
                    <option key={c} value={c}>
                      {LAB_CATEGORY_LABEL[c]}
                    </option>
                  ))}
                </Select>
              </Field>
              <Field label="Difficulty">
                <Select name="difficulty" defaultValue="medium">
                  {DIFFICULTIES.map((d) => (
                    <option key={d} value={d}>
                      {titleCase(d)}
                    </option>
                  ))}
                </Select>
              </Field>
              <Field label="Estimated minutes">
                <Input name="estMinutes" type="number" min={5} max={600} defaultValue={60} required />
              </Field>
            </div>
            <Field label="Summary">
              <Textarea name="summary" rows={2} />
            </Field>
            <div className="grid gap-3 sm:grid-cols-2">
              <Field label="Learning objectives" hint="one per line">
                <Textarea name="objectives" rows={3} required />
              </Field>
              <Field label="Prerequisites" hint="one per line">
                <Textarea name="prerequisites" rows={3} />
              </Field>
            </div>
            <Field label="Tools required" hint="one per line">
              <Textarea name="tools" rows={2} />
            </Field>
            <Field label="Steps" hint="blank line between steps · first line is the title · lines starting with “$ ” are commands">
              <Textarea name="steps" rows={10} required className="font-mono text-[12.5px]" placeholder={"Create the resource group\nEverything in this lab lives in one group.\n$ az group create -n rg-lab -l centralindia\n\nDeploy the app\nExplain what happens here.\n$ az containerapp up ..."} />
            </Field>
            <div className="grid gap-3 sm:grid-cols-2">
              <Field label="Expected results" hint="one per line">
                <Textarea name="expectedResults" rows={3} />
              </Field>
              <Field label="Validation checklist" hint="one per line, each checkable">
                <Textarea name="validation" rows={3} required />
              </Field>
            </div>
            <Field label="Troubleshooting" hint="one per line as: problem :: fix">
              <Textarea name="troubleshooting" rows={2} placeholder="Deployment times out :: Check the revision logs with az containerapp logs show" />
            </Field>
            <Field label="Cost note" hint="leave empty if the lab is free and local">
              <Input name="costNote" placeholder="What is billable and how to clean up" />
            </Field>
            <Field label="Skills this lab practises" hint="hold Ctrl or Cmd to select several">
              <select name="skillIds" multiple size={8} className="field h-auto">
                {skills.map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.category}: {s.name}
                  </option>
                ))}
              </select>
            </Field>
            <Button type="submit" variant="primary">
              Create lab
            </Button>
          </ActionForm>
        </CardBody>
      </Card>
    </>
  );
}
