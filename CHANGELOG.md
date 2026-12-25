# Changelog

Downloads are on the [Releases page](https://github.com/Shubair2003/forgeops/releases). Updating keeps your data.

## 1.0.4 (25 December 2026)

- **Search everything.** Press ⌘K (Ctrl+K on Windows), or / on any page, to find a page, skill, lab, Workbench tool, project, certification, application, company or interview question. Recent results are remembered.
- **Check a file in one step.** Paste or drop a file at the top of the Workbench. ForgeOps works out whether it's a Dockerfile, Compose file, Kubernetes manifests, Terraform, a workflow or plain YAML/JSON, and opens the right checker with it already checked. The checkers also accept dropped files.
- **Starred and recent tools** at the top of the Workbench. Star a tool from its page.
- **22 new Workbench tools**, ported from the Fernbox tools site with their tests:
  - *Generate:* Kubernetes Deployment, Ingress and Secret generators; `docker run` to Compose; cron schedule builder.
  - *Convert and decode:* JWT decoder and HS256 verifier; Base64; certificate reader (names, expiry, key, fingerprint); JSON ↔ YAML; pick from JSON with a path; compare JSON.
  - *Troubleshoot:* regex tester; access log summary; cron schedule explainer; timestamp converter; HTTP status codes.
  - *Also:* chmod calculator; hide secrets in text.
  - *Job change calculators:* old or new tax regime, EPF balance, gratuity, and last working day after notice. These are also linked from the Compensation page.
- **Tools are linked to skills.** Each skill's Practise step lists the Workbench tools for it (the permissions skill offers the chmod calculator, for example), and each tool links back to its skills.
- The Workbench page is split into sections, with a filter box.
- **Easier to find your way, after a side-by-side comparison with Fernbox:**
  - **Home** (was the Command Centre) leads with one *next step* and a Start button, then goal-shaped quick actions ("Practise interview questions", "Add a job application", "Check a file"…), then your progress. The empty chart waits until there are three days of data.
  - **A simpler sidebar:** 11 links instead of 20. The Planner is now Home's *Today's plan* tab, with previous and next day; old Planner links still work. The seven Career pages are one *Job search* entry with tabs.
  - **Tools show something straight away:** each tool opens with its sample filled in and the result showing, and checkers check their sample on arrival. *Clear* empties it.
  - **Download** next to Copy on every result, for example `deployment.yaml`, `compose.yaml` or `main.tf`.
  - **More tools like this** at the bottom of each tool page.
  - **Plain names:** Home, Job search, Job description check, Pay and offers, AI assistant, Today's plan, Progress charts. "Competency gate" wording is gone from messages.
- **Secrets are caught by their shape.** All five checkers now spot AWS keys, Azure storage keys and SAS links, GitHub, GitLab, Slack, Stripe, Google and npm tokens, bearer tokens, private keys and passwords in links or connection strings, even when the setting has an innocent name.
- **Fixes from a safety pass:**
  - A "YAML bomb" (aliases nested to use huge amounts of memory) made the Compose and Kubernetes checkers fail. It is now reported as a problem.
  - Converting YAML to JSON rounded long whole numbers such as 19-digit IDs. They now keep every digit.
  - The applications CSV export left text such as `=HYPERLINK(...)` as it was, which spreadsheet apps can run as a formula. Such cells now start with a `'`, which is removed again on import.

## 1.0.3 (23 December 2026)

- The GitHub page is reorganised for people deciding whether to download: download buttons, screenshots, install steps and common questions first; developer notes moved to [docs/DEVELOPMENT.md](docs/DEVELOPMENT.md).
- Bug reports and suggestions now use short forms.
- The Workbench says “1 error”, not “1 errors”.

## 1.0.2 (23 December 2026)

- **Light and dark mode.** A System / Light / Dark switch at the bottom of the sidebar and in Settings. System follows your computer and changes when it does; the window's title bar matches.
- Faint text and some colours were darkened to meet standard contrast in both themes.

## 1.0.1 (built, not published)

- **New installs start blank.** 1.0.0 came with one person's progress filled in, so a new install showed AZ-900 as passed, along with a job title and salary goals. Now every certification starts as “Not yet”, and a short welcome step asks where you are starting from. A certification can only be marked passed with a date.
- **Easier learning.** The Learning page starts with one “Start here” or “Continue” card. Each skill is three steps, Learn, Practise and Prove it, with the current one highlighted.

## 1.0.0 (23 December 2026)

- First release of the desktop app for Mac (Apple silicon) and Windows (64-bit).
