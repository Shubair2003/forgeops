import { describe, expect, it } from "vitest";
import { SAMPLES } from "@/lib/workbench/catalog";
import { detectFile } from "@/lib/workbench/detect";

describe("detecting what was pasted", () => {
  it("recognises each checker's own sample", () => {
    expect(detectFile(SAMPLES.dockerfile)?.tool).toBe("dockerfile");
    expect(detectFile(SAMPLES.compose)?.tool).toBe("compose");
    expect(detectFile(SAMPLES.kubernetes)?.tool).toBe("kubernetes");
    expect(detectFile(SAMPLES.terraform)?.tool).toBe("terraform");
    expect(detectFile(SAMPLES.yaml)?.tool).toBe("yaml");
  });
  it("uses the file name first", () => {
    expect(detectFile("anything", "Dockerfile")?.tool).toBe("dockerfile");
    expect(detectFile("anything", "build/api.Dockerfile")?.tool).toBe("dockerfile");
    expect(detectFile("services: {}", "docker-compose.prod.yml")?.tool).toBe("compose");
    expect(detectFile("x = 1", "main.tf")?.tool).toBe("terraform");
  });
  it("tells a workflow from plain YAML, and JSON goes to the YAML tool", () => {
    expect(detectFile("name: ci\non:\n  push:\njobs:\n  build:\n    runs-on: ubuntu-latest\n")?.tool).toBe("github-actions");
    expect(detectFile('{"a": 1}')?.tool).toBe("yaml");
    expect(detectFile("a: 1\nb: [1, 2]\n")?.tool).toBe("yaml");
  });
  it("a YAML file that mentions FROM is not a Dockerfile", () => {
    expect(detectFile("build:\n  FROM: alpine\nsteps:\n  - run: make\n")?.tool).toBe("yaml");
  });
  it("gives up on plain prose or nothing", () => {
    expect(detectFile("")).toBeNull();
    expect(detectFile("just some words here")).toBeNull();
  });
});
