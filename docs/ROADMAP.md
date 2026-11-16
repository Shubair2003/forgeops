# Future development

What is not done, in rough priority order. Nothing here is required for the app to be useful today.

## Known limitations

| Area | Limitation |
|---|---|
| Docker | Dockerfile and compose file are untested: no image has been built |
| AI providers | Verified against local stand-in servers only, not the real services |
| Assistant | Single question and answer. No conversation history, no streaming |
| Roadmap editing | Areas and skills can be added and edited but not reordered or moved |
| Labs | Custom labs can be created and deleted but not edited after creation |
| Checkers | Dockerfile, Compose, Kubernetes and Terraform rules are static analysis, not full schema validation |
| CIDR | IPv4 only |
| Evidence | Files are stored locally and are not part of the JSON export |
| Notes | Markdown rendering covers headings, lists, code, bold, italics and links. No tables or images |
| Accessibility | Built with labels, focus styles and keyboard-operable controls, but not audited with a screen reader |
| Sync | Single machine. No sync with Notion or between devices |
| Tax estimate | FY 2025-26 new-regime slabs, hard-coded |

## Next

1. **Build and verify the Docker image**, then add the result to the deployment guide.
2. **Verify each AI provider against the real service** with a key, and record the model versions tested.
3. **Edit and reorder**: drag to reorder roadmap areas and skills, edit custom labs, move a skill between areas.
4. **Kubernetes schema validation**: bundle `kubeconform` schemas or call `kubectl --dry-run=client` when a cluster context exists, and label the result as a real tool.
5. **Review calendar**: a month view of due question reviews, skill revisions and deadlines.
6. **Mock interview timer per question** and a spoken-answer mode that records duration only.

## Later

- Assistant conversations with history stored locally, and streaming responses.
- Marking written answers with the assistant against the rubric, shown beside the self-mark and never replacing it.
- Import questions from interview notes pasted on an application.
- Two-way sync of applications with a CSV file on disk, for use alongside another tracker.
- Per-skill time tracking with a start and stop timer.
- Include evidence files in an archive export (zip of JSON plus uploads).
- IPv6 in the subnet calculator.
- More starter content: Ansible, GCP, Azure Functions, Argo CD, and a CKA certification track.
- Light theme review: the dark theme was the design target and has had more attention.
- Tax slabs as editable data with the financial year shown.

## Ideas to resist

- **Points, streaks and badges.** The app's value is that every number is a count of checkable work.
- **Automatic competence from time spent.** Hours are not evidence.
- **Running lab commands from the browser.** The safety model depends on the user running every command themselves.
