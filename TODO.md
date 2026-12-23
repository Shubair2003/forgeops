# TODO

Priorities: **P1** should be done before relying on the feature · **P2** worth doing · **P3** nice to have.

## Outstanding

### Not verified
- [ ] **P1** Build and run the Docker image. The `Dockerfile` and `compose.yaml` were written without a Docker daemon available and have never been built.
- [ ] **P1** Call each AI provider for real (Anthropic, an OpenAI-compatible endpoint, Ollama). Only local stand-in servers have been used so far.
- [ ] **P1** Install and open the Windows desktop app on a Windows PC (`desktop/dist/ForgeOps-Setup-1.0.0-windows-x64.exe`). It was built on a Mac and its contents checked, but never run on Windows.
- [ ] **P2** Try the macOS LaunchAgent in `docs/DEPLOYMENT.md`. It is documented but was not loaded.
- [ ] **P2** Check the AZ-104 and AZ-400 domain names and weights against the current Microsoft study guides, and correct them on the certification pages if they have changed.
- [ ] **P2** Check the starter resource links still resolve. They point at official documentation but were not fetched during the build.
- [ ] **P2** Run the labs' commands end to end. They were written carefully but not executed: Terraform, kind, Helm and an Azure subscription were not available on the build machine.

### Limitations to lift
- [ ] **P2** Reorder roadmap areas and skills; move a skill between areas.
- [ ] **P2** Edit a custom lab after creating it.
- [ ] **P2** Real Kubernetes schema validation (kubeconform or `kubectl --dry-run`) alongside the static rules.
- [ ] **P3** Assistant conversations with history and streaming.
- [ ] **P3** Include evidence files in an archive export.
- [ ] **P3** IPv6 in the subnet calculator.
- [ ] **P3** Tables and images in the Markdown renderer.
- [ ] **P3** Screen-reader audit.

### Housekeeping
- [ ] **P2** Decide which system is the master copy for job applications: `applications/tracker.csv` or ForgeOps. The CSV was imported once; ForgeOps does not write back to it.
- [ ] **P2** Add ESLint. It was left out to save disk space on the build machine; `npm run typecheck` is the only static check.
- [ ] **P2** Use one copy of ForgeOps day to day. The browser version (`data/` in the repository) and the desktop app (`~/Library/Application Support/ForgeOps/data`) keep separate databases; the desktop app started with a copy of the browser version's data on 23 Dec 2026.
- [ ] **P3** Choose a licence before publishing the repository.

## Done
- [x] Repository, 38-table schema, migrations applied at start-up, starter content
- [x] Command Centre: measured progress, priorities with reasons, daily plan, weekly objectives, deadlines, trends
- [x] Learning Engine with competency gate, prerequisites, criteria, notes, resources, assignments, revision
- [x] Certifications with domain mapping and practice assessments
- [x] Lab Engine: 29 labs, attempts, validation, evidence, reflection, cost acknowledgement
- [x] Project Factory: 8 projects, milestones, dependent tasks, checklists, evidence-backed score, README generator
- [x] Interview Engine: 125 questions, seven session modes, spaced repetition, weak areas
- [x] Career Tracker: applications, companies, job descriptions, gap analysis, stages, resume, compensation, goals
- [x] Workbench: ten utilities, each labelled real tool or static analysis
- [x] Optional AI assistant with three providers and encrypted key storage
- [x] Export, import, backup and restore
- [x] Unit, database, integration, API and end-to-end tests
- [x] Documentation
- [x] Existing application tracker imported (124 rows)
- [x] Double-click launcher for macOS (`npm run app:mac`)
