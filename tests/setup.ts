import { vi } from "vitest";

// Route handlers call revalidatePath, which only works inside a running Next.js server.
vi.mock("next/cache", () => ({ revalidatePath: () => undefined, revalidateTag: () => undefined }));
