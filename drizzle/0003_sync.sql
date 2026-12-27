-- Lock just one room for a heartbeat. Don't return a hand or command history on a cache hit.
CREATE OR REPLACE FUNCTION orbit_read(ns text, who text, target text, known bigint, req text, ms bigint)
RETURNS text LANGUAGE plpgsql AS $$
DECLARE r orbit_rooms; s orbit_seats; c text; clocks jsonb;
BEGIN
 SELECT * INTO s FROM orbit_seats WHERE space=ns AND token=who;
 IF s.closed IS NOT NULL AND s.seen+3600000>=ms THEN
   RETURN jsonb_build_object('closed',s.closed)::text;
 END IF;
 c:=coalesce(s.code,target);
 IF c IS NULL THEN RETURN '{}'; END IF;
 SELECT * INTO r FROM orbit_rooms WHERE space=ns AND code=c AND expires>now() FOR UPDATE;
 IF NOT FOUND THEN
   IF s.code IS NOT NULL THEN
     DELETE FROM orbit_rooms WHERE space=ns AND code=c AND expires<=now();
     RETURN 'retry';
   END IF;
   RETURN '{}';
 END IF;
 SELECT * INTO s FROM orbit_seats WHERE space=ns AND token=who;
 IF (s.closed IS NOT NULL AND s.seen+3600000>=ms) OR (s.code IS NOT NULL AND s.code<>c) THEN RETURN 'retry'; END IF;
 IF known IS NOT NULL AND s.online AND (r.deadline IS NULL OR r.deadline>ms)
    AND NOT EXISTS(SELECT 1 FROM orbit_seats WHERE space=ns AND code=c
      AND seen+CASE WHEN online THEN 9000 ELSE timeout_ms END < ms) THEN
   IF ms-s.seen>=2000 THEN
     UPDATE orbit_seats SET seen=ms WHERE space=ns AND token=who;
     UPDATE orbit_rooms SET version=gen_random_uuid(),expires=now()+interval '2 hours'
       WHERE space=ns AND code=c RETURNING version INTO r.version;
   END IF;
   IF known=r.rev THEN RETURN 'ok'; END IF;
 END IF;
 SELECT jsonb_object_agg(token,seen) INTO clocks FROM orbit_seats WHERE space=ns AND code=c;
 RETURN jsonb_build_object('version',r.version,'packed',r.packed,'seen',clocks,
    'duplicate',req=ANY(s.requests))::text;
END $$;
