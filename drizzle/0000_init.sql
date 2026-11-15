CREATE TABLE `activity_log` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`at` text NOT NULL,
	`type` text NOT NULL,
	`summary` text NOT NULL,
	`skill_id` integer,
	`category` text DEFAULT '' NOT NULL,
	`ref_type` text DEFAULT '' NOT NULL,
	`ref_id` integer,
	`minutes` integer,
	FOREIGN KEY (`skill_id`) REFERENCES `skills`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE INDEX `activity_at_idx` ON `activity_log` (`at`);--> statement-breakpoint
CREATE INDEX `activity_skill_idx` ON `activity_log` (`skill_id`);--> statement-breakpoint
CREATE TABLE `ai_settings` (
	`id` integer PRIMARY KEY NOT NULL,
	`enabled` integer DEFAULT false NOT NULL,
	`provider` text DEFAULT 'anthropic' NOT NULL,
	`model` text DEFAULT '' NOT NULL,
	`base_url` text DEFAULT '' NOT NULL,
	`api_key_enc` text,
	`updated_at` text NOT NULL
);
--> statement-breakpoint
CREATE TABLE `applications` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`company_id` integer NOT NULL,
	`role` text NOT NULL,
	`status` text DEFAULT 'wishlist' NOT NULL,
	`location` text DEFAULT '' NOT NULL,
	`work_mode` text DEFAULT '' NOT NULL,
	`source` text DEFAULT '' NOT NULL,
	`url` text DEFAULT '' NOT NULL,
	`salary_listed` text DEFAULT '' NOT NULL,
	`expected_ctc_lpa` real,
	`offered_fixed_lpa` real,
	`offered_variable_lpa` real,
	`fit` integer,
	`tier` text DEFAULT '' NOT NULL,
	`date_added` text NOT NULL,
	`date_applied` text,
	`next_step` text DEFAULT '' NOT NULL,
	`next_action_date` text,
	`notes` text DEFAULT '' NOT NULL,
	`resume_version_id` integer,
	`updated_at` text NOT NULL,
	FOREIGN KEY (`company_id`) REFERENCES `companies`(`id`) ON UPDATE no action ON DELETE cascade,
	FOREIGN KEY (`resume_version_id`) REFERENCES `resume_versions`(`id`) ON UPDATE no action ON DELETE set null
);
--> statement-breakpoint
CREATE INDEX `applications_status_idx` ON `applications` (`status`);--> statement-breakpoint
CREATE INDEX `applications_company_idx` ON `applications` (`company_id`);--> statement-breakpoint
CREATE INDEX `applications_url_idx` ON `applications` (`url`);--> statement-breakpoint
CREATE TABLE `assessment_answers` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`attempt_id` integer NOT NULL,
	`question_id` integer NOT NULL,
	`selected_index` integer,
	`answer_text` text DEFAULT '' NOT NULL,
	`result` text NOT NULL,
	`rubric_hits` text DEFAULT '[]' NOT NULL,
	`time_sec` integer,
	`created_at` text NOT NULL,
	FOREIGN KEY (`attempt_id`) REFERENCES `assessment_attempts`(`id`) ON UPDATE no action ON DELETE cascade,
	FOREIGN KEY (`question_id`) REFERENCES `questions`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE UNIQUE INDEX `answers_attempt_question_idx` ON `assessment_answers` (`attempt_id`,`question_id`);--> statement-breakpoint
CREATE INDEX `answers_question_idx` ON `assessment_answers` (`question_id`);--> statement-breakpoint
CREATE TABLE `assessment_attempts` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`mode` text NOT NULL,
	`title` text NOT NULL,
	`category` text,
	`skill_id` integer,
	`certification_id` integer,
	`question_ids` text DEFAULT '[]' NOT NULL,
	`time_limit_sec` integer,
	`started_at` text NOT NULL,
	`finished_at` text,
	`duration_sec` integer,
	`score` real,
	`max_score` real,
	`passed` integer,
	FOREIGN KEY (`skill_id`) REFERENCES `skills`(`id`) ON UPDATE no action ON DELETE set null,
	FOREIGN KEY (`certification_id`) REFERENCES `certifications`(`id`) ON UPDATE no action ON DELETE set null
);
--> statement-breakpoint
CREATE INDEX `attempts_skill_idx` ON `assessment_attempts` (`skill_id`);--> statement-breakpoint
CREATE TABLE `career_goals` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`kind` text DEFAULT 'goal' NOT NULL,
	`area` text DEFAULT 'career' NOT NULL,
	`title` text NOT NULL,
	`notes` text DEFAULT '' NOT NULL,
	`target_date` text,
	`achieved_date` text,
	`status` text DEFAULT 'active' NOT NULL,
	`position` integer DEFAULT 0 NOT NULL,
	`created_at` text NOT NULL
);
--> statement-breakpoint
CREATE TABLE `categories` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`roadmap_id` integer NOT NULL,
	`slug` text NOT NULL,
	`name` text NOT NULL,
	`description` text DEFAULT '' NOT NULL,
	`position` integer DEFAULT 0 NOT NULL,
	FOREIGN KEY (`roadmap_id`) REFERENCES `roadmaps`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE UNIQUE INDEX `categories_slug_unique` ON `categories` (`slug`);--> statement-breakpoint
CREATE INDEX `categories_roadmap_idx` ON `categories` (`roadmap_id`);--> statement-breakpoint
CREATE TABLE `cert_domain_skills` (
	`domain_id` integer NOT NULL,
	`skill_id` integer NOT NULL,
	PRIMARY KEY(`domain_id`, `skill_id`),
	FOREIGN KEY (`domain_id`) REFERENCES `cert_domains`(`id`) ON UPDATE no action ON DELETE cascade,
	FOREIGN KEY (`skill_id`) REFERENCES `skills`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE TABLE `cert_domains` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`certification_id` integer NOT NULL,
	`name` text NOT NULL,
	`weight_min` integer,
	`weight_max` integer,
	`position` integer DEFAULT 0 NOT NULL,
	FOREIGN KEY (`certification_id`) REFERENCES `certifications`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE INDEX `cert_domains_cert_idx` ON `cert_domains` (`certification_id`);--> statement-breakpoint
CREATE TABLE `certifications` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`code` text NOT NULL,
	`name` text NOT NULL,
	`provider` text DEFAULT 'Microsoft' NOT NULL,
	`status` text DEFAULT 'planned' NOT NULL,
	`exam_date` text,
	`passed_date` text,
	`expires_date` text,
	`score` integer,
	`credential_url` text DEFAULT '' NOT NULL,
	`study_guide_url` text DEFAULT '' NOT NULL,
	`notes` text DEFAULT '' NOT NULL,
	`position` integer DEFAULT 0 NOT NULL
);
--> statement-breakpoint
CREATE UNIQUE INDEX `certifications_code_unique` ON `certifications` (`code`);--> statement-breakpoint
CREATE TABLE `companies` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`name` text NOT NULL,
	`type` text DEFAULT 'other' NOT NULL,
	`website` text DEFAULT '' NOT NULL,
	`location` text DEFAULT '' NOT NULL,
	`notes` text DEFAULT '' NOT NULL,
	`created_at` text NOT NULL
);
--> statement-breakpoint
CREATE UNIQUE INDEX `companies_name_unique` ON `companies` (`name`);--> statement-breakpoint
CREATE TABLE `compensation_records` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`kind` text NOT NULL,
	`effective_date` text NOT NULL,
	`label` text DEFAULT '' NOT NULL,
	`fixed_lpa` real NOT NULL,
	`variable_lpa` real DEFAULT 0 NOT NULL,
	`notes` text DEFAULT '' NOT NULL,
	`created_at` text NOT NULL
);
--> statement-breakpoint
CREATE TABLE `evidence` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`kind` text DEFAULT 'link' NOT NULL,
	`title` text NOT NULL,
	`url` text DEFAULT '' NOT NULL,
	`file_name` text,
	`mime` text,
	`note` text DEFAULT '' NOT NULL,
	`source` text DEFAULT 'user' NOT NULL,
	`lab_attempt_id` integer,
	`project_id` integer,
	`milestone_id` integer,
	`requirement_id` integer,
	`skill_id` integer,
	`created_at` text NOT NULL,
	FOREIGN KEY (`lab_attempt_id`) REFERENCES `lab_attempts`(`id`) ON UPDATE no action ON DELETE cascade,
	FOREIGN KEY (`project_id`) REFERENCES `projects`(`id`) ON UPDATE no action ON DELETE cascade,
	FOREIGN KEY (`milestone_id`) REFERENCES `project_milestones`(`id`) ON UPDATE no action ON DELETE cascade,
	FOREIGN KEY (`requirement_id`) REFERENCES `project_requirements`(`id`) ON UPDATE no action ON DELETE cascade,
	FOREIGN KEY (`skill_id`) REFERENCES `skills`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE INDEX `evidence_attempt_idx` ON `evidence` (`lab_attempt_id`);--> statement-breakpoint
CREATE INDEX `evidence_project_idx` ON `evidence` (`project_id`);--> statement-breakpoint
CREATE INDEX `evidence_req_idx` ON `evidence` (`requirement_id`);--> statement-breakpoint
CREATE TABLE `interview_stages` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`application_id` integer NOT NULL,
	`name` text NOT NULL,
	`scheduled_at` text,
	`status` text DEFAULT 'scheduled' NOT NULL,
	`outcome` text DEFAULT 'pending' NOT NULL,
	`notes` text DEFAULT '' NOT NULL,
	`questions_asked` text DEFAULT '' NOT NULL,
	FOREIGN KEY (`application_id`) REFERENCES `applications`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE INDEX `stages_application_idx` ON `interview_stages` (`application_id`);--> statement-breakpoint
CREATE TABLE `job_descriptions` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`application_id` integer,
	`title` text DEFAULT '' NOT NULL,
	`raw_text` text NOT NULL,
	`extracted_skills` text DEFAULT '[]' NOT NULL,
	`min_years` integer,
	`created_at` text NOT NULL,
	FOREIGN KEY (`application_id`) REFERENCES `applications`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE UNIQUE INDEX `job_descriptions_application_id_unique` ON `job_descriptions` (`application_id`);--> statement-breakpoint
CREATE TABLE `lab_attempts` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`lab_id` integer NOT NULL,
	`status` text DEFAULT 'in_progress' NOT NULL,
	`started_at` text NOT NULL,
	`completed_at` text,
	`duration_minutes` integer,
	`steps_done` text DEFAULT '[]' NOT NULL,
	`checklist` text DEFAULT '{}' NOT NULL,
	`reflection` text DEFAULT '' NOT NULL,
	`self_rating` integer,
	`notes` text DEFAULT '' NOT NULL,
	FOREIGN KEY (`lab_id`) REFERENCES `labs`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE INDEX `lab_attempts_lab_idx` ON `lab_attempts` (`lab_id`);--> statement-breakpoint
CREATE TABLE `lab_prerequisites` (
	`lab_id` integer NOT NULL,
	`required_lab_id` integer NOT NULL,
	PRIMARY KEY(`lab_id`, `required_lab_id`),
	FOREIGN KEY (`lab_id`) REFERENCES `labs`(`id`) ON UPDATE no action ON DELETE cascade,
	FOREIGN KEY (`required_lab_id`) REFERENCES `labs`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE TABLE `lab_skills` (
	`lab_id` integer NOT NULL,
	`skill_id` integer NOT NULL,
	PRIMARY KEY(`lab_id`, `skill_id`),
	FOREIGN KEY (`lab_id`) REFERENCES `labs`(`id`) ON UPDATE no action ON DELETE cascade,
	FOREIGN KEY (`skill_id`) REFERENCES `skills`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE TABLE `labs` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`slug` text NOT NULL,
	`title` text NOT NULL,
	`category` text NOT NULL,
	`difficulty` text DEFAULT 'easy' NOT NULL,
	`est_minutes` integer DEFAULT 60 NOT NULL,
	`summary` text DEFAULT '' NOT NULL,
	`prerequisites` text DEFAULT '[]' NOT NULL,
	`objectives` text DEFAULT '[]' NOT NULL,
	`tools` text DEFAULT '[]' NOT NULL,
	`steps` text DEFAULT '[]' NOT NULL,
	`expected_results` text DEFAULT '[]' NOT NULL,
	`validation` text DEFAULT '[]' NOT NULL,
	`troubleshooting` text DEFAULT '[]' NOT NULL,
	`cost_note` text DEFAULT '' NOT NULL,
	`runs_locally` integer DEFAULT true NOT NULL,
	`is_custom` integer DEFAULT false NOT NULL,
	`position` integer DEFAULT 0 NOT NULL,
	`created_at` text NOT NULL
);
--> statement-breakpoint
CREATE UNIQUE INDEX `labs_slug_unique` ON `labs` (`slug`);--> statement-breakpoint
CREATE TABLE `learning_milestones` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`skill_id` integer NOT NULL,
	`kind` text DEFAULT 'assignment' NOT NULL,
	`title` text NOT NULL,
	`description` text DEFAULT '' NOT NULL,
	`status` text DEFAULT 'todo' NOT NULL,
	`due_date` text,
	`completed_at` text,
	`submission` text DEFAULT '' NOT NULL,
	FOREIGN KEY (`skill_id`) REFERENCES `skills`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE INDEX `lm_skill_idx` ON `learning_milestones` (`skill_id`);--> statement-breakpoint
CREATE TABLE `meta` (
	`key` text PRIMARY KEY NOT NULL,
	`value` text NOT NULL
);
--> statement-breakpoint
CREATE TABLE `milestone_labs` (
	`milestone_id` integer NOT NULL,
	`lab_id` integer NOT NULL,
	PRIMARY KEY(`milestone_id`, `lab_id`),
	FOREIGN KEY (`milestone_id`) REFERENCES `project_milestones`(`id`) ON UPDATE no action ON DELETE cascade,
	FOREIGN KEY (`lab_id`) REFERENCES `labs`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE TABLE `plan_items` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`date` text NOT NULL,
	`title` text NOT NULL,
	`kind` text DEFAULT 'custom' NOT NULL,
	`reason` text DEFAULT '' NOT NULL,
	`href` text DEFAULT '' NOT NULL,
	`ref_key` text DEFAULT '' NOT NULL,
	`minutes` integer,
	`source` text DEFAULT 'manual' NOT NULL,
	`done` integer DEFAULT false NOT NULL,
	`done_at` text,
	`position` integer DEFAULT 0 NOT NULL
);
--> statement-breakpoint
CREATE INDEX `plan_date_idx` ON `plan_items` (`date`);--> statement-breakpoint
CREATE TABLE `profile` (
	`id` integer PRIMARY KEY NOT NULL,
	`name` text DEFAULT '' NOT NULL,
	`current_role` text DEFAULT '' NOT NULL,
	`employer` text DEFAULT '' NOT NULL,
	`target_role` text DEFAULT '' NOT NULL,
	`location` text DEFAULT '' NOT NULL,
	`primary_cloud` text DEFAULT 'Azure' NOT NULL,
	`secondary_clouds` text DEFAULT '[]' NOT NULL,
	`career_start` text,
	`weekly_study_hours` real DEFAULT 8 NOT NULL,
	`notice_period_days` integer,
	`long_term_goal` text DEFAULT '' NOT NULL,
	`focus_category_id` integer,
	`updated_at` text NOT NULL
);
--> statement-breakpoint
CREATE TABLE `project_milestones` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`project_id` integer NOT NULL,
	`key` text,
	`title` text NOT NULL,
	`description` text DEFAULT '' NOT NULL,
	`status` text DEFAULT 'todo' NOT NULL,
	`due_date` text,
	`completed_at` text,
	`position` integer DEFAULT 0 NOT NULL,
	FOREIGN KEY (`project_id`) REFERENCES `projects`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE INDEX `pm_project_idx` ON `project_milestones` (`project_id`);--> statement-breakpoint
CREATE TABLE `project_requirements` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`project_id` integer NOT NULL,
	`key` text,
	`section` text DEFAULT 'requirement' NOT NULL,
	`text` text NOT NULL,
	`weight` integer DEFAULT 1 NOT NULL,
	`requires_evidence` integer DEFAULT false NOT NULL,
	`auto_key` text,
	`bullet` text DEFAULT '' NOT NULL,
	`tags` text DEFAULT '[]' NOT NULL,
	`done` integer DEFAULT false NOT NULL,
	`done_at` text,
	`position` integer DEFAULT 0 NOT NULL,
	FOREIGN KEY (`project_id`) REFERENCES `projects`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE INDEX `req_project_idx` ON `project_requirements` (`project_id`);--> statement-breakpoint
CREATE TABLE `projects` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`slug` text NOT NULL,
	`title` text NOT NULL,
	`summary` text DEFAULT '' NOT NULL,
	`kind` text DEFAULT 'custom' NOT NULL,
	`status` text DEFAULT 'planned' NOT NULL,
	`repo_url` text DEFAULT '' NOT NULL,
	`live_url` text DEFAULT '' NOT NULL,
	`architecture` text DEFAULT '' NOT NULL,
	`implementation` text DEFAULT '' NOT NULL,
	`stack` text DEFAULT '[]' NOT NULL,
	`why_it_matters` text DEFAULT '' NOT NULL,
	`target_date` text,
	`started_at` text,
	`completed_at` text,
	`position` integer DEFAULT 0 NOT NULL,
	`created_at` text NOT NULL
);
--> statement-breakpoint
CREATE UNIQUE INDEX `projects_slug_unique` ON `projects` (`slug`);--> statement-breakpoint
CREATE TABLE `question_progress` (
	`question_id` integer PRIMARY KEY NOT NULL,
	`reps` integer DEFAULT 0 NOT NULL,
	`lapses` integer DEFAULT 0 NOT NULL,
	`streak` integer DEFAULT 0 NOT NULL,
	`interval_days` integer DEFAULT 0 NOT NULL,
	`due_at` text NOT NULL,
	`last_result` text NOT NULL,
	`last_answered_at` text NOT NULL,
	FOREIGN KEY (`question_id`) REFERENCES `questions`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE TABLE `questions` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`slug` text,
	`category` text NOT NULL,
	`skill_id` integer,
	`difficulty` text DEFAULT 'medium' NOT NULL,
	`type` text DEFAULT 'written' NOT NULL,
	`prompt` text NOT NULL,
	`options` text,
	`correct_index` integer,
	`model_answer` text DEFAULT '' NOT NULL,
	`rubric` text DEFAULT '[]' NOT NULL,
	`tags` text DEFAULT '[]' NOT NULL,
	`is_custom` integer DEFAULT false NOT NULL,
	`created_at` text NOT NULL,
	FOREIGN KEY (`skill_id`) REFERENCES `skills`(`id`) ON UPDATE no action ON DELETE set null
);
--> statement-breakpoint
CREATE UNIQUE INDEX `questions_slug_unique` ON `questions` (`slug`);--> statement-breakpoint
CREATE INDEX `questions_category_idx` ON `questions` (`category`);--> statement-breakpoint
CREATE INDEX `questions_skill_idx` ON `questions` (`skill_id`);--> statement-breakpoint
CREATE TABLE `resources` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`skill_id` integer NOT NULL,
	`title` text NOT NULL,
	`url` text DEFAULT '' NOT NULL,
	`kind` text DEFAULT 'docs' NOT NULL,
	`completed` integer DEFAULT false NOT NULL,
	`completed_at` text,
	`notes` text DEFAULT '' NOT NULL,
	FOREIGN KEY (`skill_id`) REFERENCES `skills`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE INDEX `resources_skill_idx` ON `resources` (`skill_id`);--> statement-breakpoint
CREATE TABLE `resume_bullets` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`text` text NOT NULL,
	`source_type` text DEFAULT 'manual' NOT NULL,
	`source_id` integer,
	`tags` text DEFAULT '[]' NOT NULL,
	`created_at` text NOT NULL
);
--> statement-breakpoint
CREATE TABLE `resume_versions` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`label` text NOT NULL,
	`target_role` text DEFAULT '' NOT NULL,
	`file_url` text DEFAULT '' NOT NULL,
	`notes` text DEFAULT '' NOT NULL,
	`is_current` integer DEFAULT false NOT NULL,
	`created_at` text NOT NULL
);
--> statement-breakpoint
CREATE TABLE `roadmaps` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`slug` text NOT NULL,
	`name` text NOT NULL,
	`description` text DEFAULT '' NOT NULL,
	`is_default` integer DEFAULT false NOT NULL,
	`created_at` text NOT NULL
);
--> statement-breakpoint
CREATE UNIQUE INDEX `roadmaps_slug_unique` ON `roadmaps` (`slug`);--> statement-breakpoint
CREATE TABLE `skill_criteria` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`skill_id` integer NOT NULL,
	`text` text NOT NULL,
	`position` integer DEFAULT 0 NOT NULL,
	`done` integer DEFAULT false NOT NULL,
	`done_at` text,
	`evidence_note` text DEFAULT '' NOT NULL,
	FOREIGN KEY (`skill_id`) REFERENCES `skills`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE INDEX `criteria_skill_idx` ON `skill_criteria` (`skill_id`);--> statement-breakpoint
CREATE TABLE `skill_prerequisites` (
	`skill_id` integer NOT NULL,
	`prerequisite_id` integer NOT NULL,
	PRIMARY KEY(`skill_id`, `prerequisite_id`),
	FOREIGN KEY (`skill_id`) REFERENCES `skills`(`id`) ON UPDATE no action ON DELETE cascade,
	FOREIGN KEY (`prerequisite_id`) REFERENCES `skills`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE TABLE `skills` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`category_id` integer NOT NULL,
	`slug` text NOT NULL,
	`name` text NOT NULL,
	`level` text DEFAULT 'beginner' NOT NULL,
	`description` text DEFAULT '' NOT NULL,
	`objectives` text DEFAULT '[]' NOT NULL,
	`position` integer DEFAULT 0 NOT NULL,
	`is_custom` integer DEFAULT false NOT NULL,
	`status` text DEFAULT 'not_started' NOT NULL,
	`self_rating` integer DEFAULT 0 NOT NULL,
	`notes` text DEFAULT '' NOT NULL,
	`status_changed_at` text,
	`last_practised_at` text,
	`last_reviewed_at` text,
	`next_review_at` text,
	`review_interval_days` integer DEFAULT 0 NOT NULL,
	`created_at` text NOT NULL,
	FOREIGN KEY (`category_id`) REFERENCES `categories`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE UNIQUE INDEX `skills_slug_unique` ON `skills` (`slug`);--> statement-breakpoint
CREATE INDEX `skills_category_idx` ON `skills` (`category_id`);--> statement-breakpoint
CREATE INDEX `skills_status_idx` ON `skills` (`status`);--> statement-breakpoint
CREATE TABLE `task_dependencies` (
	`task_id` integer NOT NULL,
	`depends_on_task_id` integer NOT NULL,
	PRIMARY KEY(`task_id`, `depends_on_task_id`),
	FOREIGN KEY (`task_id`) REFERENCES `tasks`(`id`) ON UPDATE no action ON DELETE cascade,
	FOREIGN KEY (`depends_on_task_id`) REFERENCES `tasks`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE TABLE `tasks` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`project_id` integer,
	`milestone_id` integer,
	`skill_id` integer,
	`key` text,
	`title` text NOT NULL,
	`details` text DEFAULT '' NOT NULL,
	`status` text DEFAULT 'todo' NOT NULL,
	`priority` integer DEFAULT 2 NOT NULL,
	`due_date` text,
	`completed_at` text,
	`position` integer DEFAULT 0 NOT NULL,
	`created_at` text NOT NULL,
	FOREIGN KEY (`project_id`) REFERENCES `projects`(`id`) ON UPDATE no action ON DELETE cascade,
	FOREIGN KEY (`milestone_id`) REFERENCES `project_milestones`(`id`) ON UPDATE no action ON DELETE set null,
	FOREIGN KEY (`skill_id`) REFERENCES `skills`(`id`) ON UPDATE no action ON DELETE set null
);
--> statement-breakpoint
CREATE INDEX `tasks_project_idx` ON `tasks` (`project_id`);--> statement-breakpoint
CREATE INDEX `tasks_status_idx` ON `tasks` (`status`);--> statement-breakpoint
CREATE TABLE `weak_areas` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`scope` text NOT NULL,
	`category` text DEFAULT '' NOT NULL,
	`skill_id` integer,
	`accuracy` real NOT NULL,
	`sample_size` integer NOT NULL,
	`reason` text DEFAULT '' NOT NULL,
	`status` text DEFAULT 'open' NOT NULL,
	`detected_at` text NOT NULL,
	`updated_at` text NOT NULL,
	FOREIGN KEY (`skill_id`) REFERENCES `skills`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE UNIQUE INDEX `weak_scope_idx` ON `weak_areas` (`scope`,`category`,`skill_id`);--> statement-breakpoint
CREATE TABLE `weekly_objectives` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`week_start` text NOT NULL,
	`title` text NOT NULL,
	`done` integer DEFAULT false NOT NULL,
	`done_at` text,
	`position` integer DEFAULT 0 NOT NULL
);
--> statement-breakpoint
CREATE INDEX `weekly_week_idx` ON `weekly_objectives` (`week_start`);