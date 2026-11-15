CREATE TABLE `progress_snapshots` (
	`date` text PRIMARY KEY NOT NULL,
	`overall` integer NOT NULL,
	`skills` integer NOT NULL,
	`labs` integer NOT NULL,
	`projects` integer NOT NULL,
	`interview` integer NOT NULL
);
