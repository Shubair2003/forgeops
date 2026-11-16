# Database

SQLite through `better-sqlite3`, with the schema defined in `src/db/schema.ts` using Drizzle ORM. The file is `data/forgeops.db` unless `FORGEOPS_DATA_DIR` or `FORGEOPS_DB_PATH` says otherwise. It runs in WAL mode with foreign keys enforced.

## Conventions

- Dates are ISO text: `YYYY-MM-DD` for calendar dates, full ISO-8601 for timestamps. They sort correctly as text and are readable in exports and in the `sqlite3` shell.
- Lists and structured values (lab steps, question options, rubric points) are JSON text columns.
- Starter rows carry a stable `slug` or `key`. User-created rows are flagged `is_custom` or have a null `key`.
- Deleting a parent removes its children (`ON DELETE CASCADE`) except where a child should survive (`SET NULL`), for example a task whose milestone is deleted.

## Tables

### Profile and settings
| Table | Purpose |
|---|---|
| `profile` | The single user (row id 1): role, target, clouds, study hours, focus area |
| `ai_settings` | Assistant on/off, provider, model, base URL, encrypted API key (row id 1) |
| `meta` | Seed version and seed timestamp |

### Learning
| Table | Purpose |
|---|---|
| `roadmaps` | A named learning path |
| `categories` | An area within a roadmap (Linux, Terraform, …) |
| `skills` | A skill, with user state: status, self-rating, notes, review schedule |
| `skill_prerequisites` | Skill depends on skill |
| `skill_criteria` | Measurable completion criteria with done state |
| `resources` | Learning links per skill, with read state |
| `learning_milestones` | Assignments and milestones per skill |
| `certifications` | Tracked exams with status and dates |
| `cert_domains` | Exam domains with weight ranges |
| `cert_domain_skills` | Domain covers skill |

### Labs
| Table | Purpose |
|---|---|
| `labs` | Lab definition: steps, validation, troubleshooting, cost note |
| `lab_skills` | Lab practises skill |
| `lab_prerequisites` | Lab should follow lab |
| `lab_attempts` | One run of a lab: steps done, checks ticked, reflection, rating, duration |

### Projects
| Table | Purpose |
|---|---|
| `projects` | Portfolio project with status, links, architecture text |
| `project_requirements` | Checklist rows in five sections, with weight, evidence flag and resume wording |
| `project_milestones` | Ordered milestones |
| `milestone_labs` | Lab builds toward milestone |
| `tasks` | Work items, usually inside a milestone |
| `task_dependencies` | Task depends on task |
| `evidence` | A link, file or note attached to a lab attempt, project, milestone, requirement or skill |

### Interview
| Table | Purpose |
|---|---|
| `questions` | Question bank with model answers and rubrics |
| `question_progress` | Spaced-repetition state per answered question |
| `assessment_attempts` | A session: mode, questions, score, pass flag |
| `assessment_answers` | One answer within a session |
| `weak_areas` | Summary of weak categories and skills, rebuilt after each assessment and lab |

### Career
| Table | Purpose |
|---|---|
| `companies` | Employers |
| `applications` | Job applications, including offered pay |
| `job_descriptions` | Advert text and the skills extracted from it |
| `interview_stages` | Rounds for an application |
| `resume_versions` | Which resume exists and which is current |
| `resume_bullets` | Bullets accepted into the bank |
| `career_goals` | Goals and milestones |
| `compensation_records` | Current, target and expected pay over time |

### Planning and history
| Table | Purpose |
|---|---|
| `plan_items` | Daily plan entries |
| `weekly_objectives` | Objectives per week |
| `activity_log` | Append-only record of completed work; per-skill practice history is read from here |
| `progress_snapshots` | One row per day of measured progress, for the trend chart |

## Relationships

```mermaid
erDiagram
  roadmaps ||--o{ categories : has
  categories ||--o{ skills : has
  skills ||--o{ skill_criteria : "measured by"
  skills ||--o{ resources : has
  skills ||--o{ learning_milestones : has
  skills }o--o{ skills : "prerequisite of"
  certifications ||--o{ cert_domains : has
  cert_domains }o--o{ skills : covers
  labs }o--o{ skills : practises
  labs ||--o{ lab_attempts : "attempted as"
  projects ||--o{ project_requirements : has
  projects ||--o{ project_milestones : has
  project_milestones ||--o{ tasks : contains
  project_milestones }o--o{ labs : "built by"
  tasks }o--o{ tasks : "depends on"
  lab_attempts ||--o{ evidence : produces
  project_requirements ||--o{ evidence : "proved by"
  project_milestones ||--o{ evidence : "proved by"
  skills ||--o{ questions : "assessed by"
  questions ||--o| question_progress : schedules
  assessment_attempts ||--o{ assessment_answers : contains
  questions ||--o{ assessment_answers : "answered in"
  companies ||--o{ applications : receives
  applications ||--o| job_descriptions : has
  applications ||--o{ interview_stages : has
  resume_versions ||--o{ applications : "used in"
```

## Migrations

Migrations are plain SQL in `drizzle/`, generated from the schema and applied automatically whenever the app or a script opens the database.

To change the schema:

1. Edit `src/db/schema.ts`.
2. Run `npm run db:generate -- --name short_description`.
3. Read the generated SQL. Drizzle rebuilds a table when SQLite cannot alter it in place: check that no data would be lost.
4. Add any new table to `TABLES` in `src/server/services/data.ts`, parents before children.
5. Run `npm test`.

Back up before applying a migration to real data (`npm run db:backup`). Never edit a migration file after it has been applied anywhere.

## Inspecting the data directly

```bash
sqlite3 data/forgeops.db ".tables"
```

```bash
sqlite3 -header -column data/forgeops.db "SELECT status, COUNT(*) FROM skills GROUP BY status"
```

Stop the app or use read-only queries: writing from another process while the app is running is safe under WAL mode, but the app will not notice changes to cached page state until the next request.
