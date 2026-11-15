import { EmptyState, LinkButton } from "@/components/ui/primitives";

export default function NotFound() {
  return (
    <div className="py-16">
      <EmptyState title="Page not found" action={<LinkButton href="/" variant="primary">Back to Command Centre</LinkButton>}>
        That page does not exist, or the item it pointed to has been deleted.
      </EmptyState>
    </div>
  );
}
