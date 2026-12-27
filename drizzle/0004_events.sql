-- PostgreSQL delivers notifications only after the room transaction commits.
CREATE FUNCTION orbit_announce() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
 IF TG_OP='DELETE' THEN
   IF OLD.space='live' THEN PERFORM pg_notify('orbit_changes',OLD.code||':0'); END IF;
 ELSIF NEW.space='live' AND NEW.rev IS DISTINCT FROM OLD.rev THEN
   PERFORM pg_notify('orbit_changes',NEW.code||':'||NEW.rev::text);
 END IF;
 RETURN NULL;
END $$;
--> statement-breakpoint
CREATE TRIGGER orbit_announce AFTER UPDATE OF rev OR DELETE ON orbit_rooms
 FOR EACH ROW EXECUTE FUNCTION orbit_announce();
