CREATE TABLE "orbit_snapshots" (
	"id" text PRIMARY KEY NOT NULL,
	"payload" text NOT NULL,
	"version" uuid DEFAULT gen_random_uuid() NOT NULL,
	"expires" timestamp with time zone NOT NULL
);
