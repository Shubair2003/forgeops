<div align="center">

<img src="desktop/build/icon.png" width="96" alt="ForgeOps icon">

# ForgeOps

**A study and career planner for becoming a DevOps engineer, on your own computer.**

Learn the skills in order, practise them in hands-on labs, prepare for interviews and track your job applications, all in one app. No account, no cloud and no subscription.

[![Latest release](https://img.shields.io/github/v/release/Shubair2003/forgeops?label=download&color=f4813f)](https://github.com/Shubair2003/forgeops/releases/latest)
![Mac and Windows](https://img.shields.io/badge/runs%20on-Mac%20%7C%20Windows-5b6b8a)
[![MIT licence](https://img.shields.io/github/license/Shubair2003/forgeops?color=5b6b8a)](LICENSE)

### [⬇ Download for Mac](https://github.com/Shubair2003/forgeops/releases/latest/download/ForgeOps-mac-arm64.dmg) &nbsp;·&nbsp; [⬇ Download for Windows](https://github.com/Shubair2003/forgeops/releases/latest/download/ForgeOps-Setup-windows-x64.exe)

<sub>Mac with Apple silicon (M1 or newer) · Windows 10 or 11, 64-bit · [All releases](https://github.com/Shubair2003/forgeops/releases)</sub>

<br>

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="docs/images/learning-dark.png">
  <img src="docs/images/learning-light.png" alt="The Learning page: a Continue card for the current skill and the roadmap of skills grouped by area" width="900">
</picture>

</div>

## What you can do with it

| Feature | What it does |
|---|---|
| **📚 Learn in order** | A roadmap of 70 DevOps skills in 15 areas, from Linux and networking to Azure, Terraform, Kubernetes and monitoring. The app always shows the one skill to work on next. |
| **🧪 Practise hands-on** | 29 step-by-step labs, each with checks to confirm it worked and help when it doesn't. Labs that could cost money in the cloud warn you before you start. |
| **✅ Prove it** | A skill only counts as done when you can show it: a short checklist, a quiz and a completed lab. Reading or watching something never counts on its own. |
| **🎤 Prepare for interviews** | 125 interview questions with model answers. Practise, run timed mock interviews, and see due questions again before you forget them. |
| **🛠 Build projects** | Portfolio projects broken into milestones and tasks, with a checklist that only counts what you have evidence for. |
| **💼 Track your job search** | Applications, companies, interview stages, job-description gap analysis, resume versions and salary offers. |
| **🔧 32 DevOps tools** | Paste or drop a Dockerfile, Compose file, Kubernetes manifest, Terraform or YAML and ForgeOps picks the right checker. Plus generators for pipelines and Kubernetes, and a JWT decoder, certificate reader, regex tester, cron explainer, JSON tools, access log summary, subnet and chmod calculators. Each skill links to the tools that help with it. |
| **💰 Job change calculators** | Old or new tax regime, EPF, gratuity, and your last working day after notice (India, 2026-27 rules). |
| **🔎 Search everything** | Press ⌘K (Ctrl+K on Windows) to jump to any page, skill, lab, tool, question or application. |
| **🤖 Optional AI help** | Bring your own Anthropic or OpenAI-compatible key, or use a local Ollama model. Off by default. |

## How learning works

Every skill has the same three steps, and the page highlights the one you are on:

1. **Learn:** what you will be able to do, links to the official documentation, and a template for notes in your own words.
2. **Practise:** a hands-on lab and a small assignment.
3. **Prove it:** a checklist of things you can do without notes, and a quiz. Then mark the skill competent, and ForgeOps reminds you to revise it later.

<table>
  <tr>
    <td width="50%"><img src="docs/images/skill-dark.png" alt="A skill page showing the three steps: Learn, Practise and Prove it"><br><sub><b>A skill</b>, with the current step highlighted</sub></td>
    <td width="50%"><img src="docs/images/lab-dark.png" alt="A hands-on lab with numbered steps and validation checks"><br><sub><b>A lab</b>: steps, expected results and checks</sub></td>
  </tr>
  <tr>
    <td width="50%"><img src="docs/images/command-centre-dark.png" alt="The Command Centre with progress measures and today's priorities"><br><sub><b>Command Centre</b>: where you stand and what to do today</sub></td>
    <td width="50%"><img src="docs/images/workbench-dark.png" alt="The Dockerfile checker listing problems in a sample Dockerfile"><br><sub><b>Workbench</b>: the Dockerfile checker on a sample</sub></td>
  </tr>
</table>

<sub>Light mode, dark mode, or match your computer: the switch is at the bottom of the sidebar.</sub>

## Install

<details open>
<summary><b>Mac</b></summary>

1. Download **ForgeOps-mac-arm64.dmg** and open it.
2. Drag **ForgeOps** into **Applications**.
3. The first time only, right-click ForgeOps in Applications, choose **Open**, then **Open** again. macOS asks because the app isn't notarised by Apple, which needs a paid developer account.

</details>

<details>
<summary><b>Windows</b></summary>

1. Download **ForgeOps-Setup-windows-x64.exe** and run it.
2. If Windows SmartScreen says it protected your PC, choose **More info**, then **Run anyway**. It warns because the installer isn't code-signed.
3. The installer adds ForgeOps to the Start menu and the desktop. No administrator password is needed.

</details>

When ForgeOps first opens, a short welcome step asks where you are starting from: your target role, any certifications you have passed and how much time you have. You can skip it and fill it in later in Settings.

**To update**, install the new version over the old one. Your data is kept separately, and an update or uninstall never touches it.

## Your data stays on your computer

- Everything lives in one database on your computer: in `~/Library/Application Support/ForgeOps` on a Mac, in `%APPDATA%\ForgeOps` on Windows. **Help → Show Data Folder** opens it.
- There is no account and no tracking. The app window only talks to ForgeOps itself; links to websites open in your normal browser.
- Settings has one-click backups, a full export and import, and a database download.
- The AI assistant is off unless you turn it on. When you use it, your request and the context you pick (for example your skills or applications, but never your name, employer or pay) go to the provider you chose. Your key is stored encrypted.

## Questions

<details>
<summary><b>Is it free?</b></summary>

Yes, and open source under the [MIT licence](LICENSE). Some labs use cloud services that can cost money. Those labs say so, and ask you to confirm before you start.
</details>

<details>
<summary><b>Do I need to be online?</b></summary>

No. ForgeOps works offline. You only need the internet to open the documentation links, for cloud labs, and for the AI assistant if you turn it on.
</details>

<details>
<summary><b>What about Intel Macs, Linux or phones?</b></summary>

The installers are for Apple-silicon Macs and 64-bit Windows. On an Intel Mac or Linux you can run ForgeOps from source in your browser; see [docs/DEVELOPMENT.md](docs/DEVELOPMENT.md). There is no phone app: the labs need a computer anyway.
</details>

<details>
<summary><b>Is the roadmap only for Azure?</b></summary>

It is Azure-first, with AWS covered by mapping it to Azure concepts. You can add your own areas, skills and labs, or a whole new roadmap, from the app.
</details>

<details>
<summary><b>Something doesn't work</b></summary>

**Help → Show ForgeOps Log** shows what happened. Please [open an issue](https://github.com/Shubair2003/forgeops/issues/new/choose) with your system, the ForgeOps version and what you did. See also [docs/TROUBLESHOOTING.md](docs/TROUBLESHOOTING.md).
</details>

## About

ForgeOps is a personal project by Basheer Ahmed Shubair. I built it for my own use while working towards a DevOps role, and I'm sharing it as it is in case it helps someone on the same path. It isn't a product and comes with no warranty, but issues and suggestions are welcome.

Some things to know:
- The Windows installer has been built and checked, but not yet run on a Windows PC.
- The Workbench checkers are static analysis written for this app, not replacements for hadolint, `kubectl --dry-run=server` or `terraform validate`. When those tools are installed, ForgeOps runs them as well.
- Certification domain weights come from the Microsoft study guides. Check the current guide before you book an exam.
- The in-hand pay estimator uses Indian FY 2025-26 new-regime tax slabs and is an estimate, not tax advice.

## For developers

ForgeOps is a Next.js 16 app with TypeScript, Tailwind, SQLite (better-sqlite3 and Drizzle ORM), Recharts, Vitest and Playwright. The desktop app wraps it in Electron, which runs the bundled server on its own Node.js.

| Document | Contents |
|---|---|
| [docs/DEVELOPMENT.md](docs/DEVELOPMENT.md) | Run from source, commands, where the browser version keeps data |
| [docs/DESKTOP.md](docs/DESKTOP.md) | The desktop app: how it works, building and releasing it |
| [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md) | Structure, data flow, the rules each module enforces |
| [docs/DATABASE.md](docs/DATABASE.md) | Schema, relationships, migrations |
| [docs/BACKUP.md](docs/BACKUP.md) | Backup, restore, export, import, moving to another machine |
| [docs/TESTING.md](docs/TESTING.md) | Test suites and latest results |
| [docs/DEPLOYMENT.md](docs/DEPLOYMENT.md) | Running permanently, Docker, security notes |
| [docs/TROUBLESHOOTING.md](docs/TROUBLESHOOTING.md) | Common problems and fixes |
| [docs/ROADMAP.md](docs/ROADMAP.md) | Known limitations and future work |
| [CHANGELOG.md](CHANGELOG.md) | What changed in each release |
| [DEVELOPMENT_LOG.md](DEVELOPMENT_LOG.md) | How it was built, phase by phase |

## Licence

[MIT](LICENSE). Use it, change it and share it; keep the copyright notice.
