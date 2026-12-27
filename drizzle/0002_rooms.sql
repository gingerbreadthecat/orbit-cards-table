CREATE TABLE orbit_rooms (
 space text NOT NULL, code text NOT NULL, version uuid NOT NULL DEFAULT gen_random_uuid(),
 rev bigint NOT NULL, packed text NOT NULL, listing jsonb, deadline bigint,
 expires timestamptz NOT NULL DEFAULT now()+interval '2 hours',
 PRIMARY KEY(space,code)
);
--> statement-breakpoint
CREATE TABLE orbit_seats (
 space text NOT NULL, token text NOT NULL, code text, seen bigint NOT NULL,
 online boolean NOT NULL, timeout_ms integer NOT NULL,
 requests text[] NOT NULL DEFAULT '{}', closed jsonb,
 PRIMARY KEY(space,token),
 FOREIGN KEY(space,code) REFERENCES orbit_rooms(space,code) ON DELETE CASCADE
);
--> statement-breakpoint
CREATE INDEX orbit_seats_room ON orbit_seats(space,code);
--> statement-breakpoint
ALTER TABLE orbit_rooms ENABLE ROW LEVEL SECURITY;
--> statement-breakpoint
ALTER TABLE orbit_seats ENABLE ROW LEVEL SECURITY;
--> statement-breakpoint
-- Lock just one room for a heartbeat. Don't return a hand or command history on a cache hit.
CREATE FUNCTION orbit_read(ns text, who text, target text, known bigint, req text, ms bigint)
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
 IF known=r.rev AND s.online AND (r.deadline IS NULL OR r.deadline>ms)
    AND NOT EXISTS(SELECT 1 FROM orbit_seats WHERE space=ns AND code=c
      AND seen+CASE WHEN online THEN 9000 ELSE timeout_ms END < ms) THEN
   IF ms-s.seen>=2000 THEN
     UPDATE orbit_seats SET seen=ms WHERE space=ns AND token=who;
     UPDATE orbit_rooms SET version=gen_random_uuid(),expires=now()+interval '2 hours'
       WHERE space=ns AND code=c;
   END IF;
   RETURN 'ok';
 END IF;
 SELECT jsonb_object_agg(token,seen) INTO clocks FROM orbit_seats WHERE space=ns AND code=c;
 RETURN jsonb_build_object('version',r.version,'packed',r.packed,'seen',clocks,
    'duplicate',req=ANY(s.requests))::text;
END $$;
--> statement-breakpoint
-- One statement commits the room, membership changes and idempotency records together.
CREATE FUNCTION orbit_save(ns text,c text,expected uuid,data jsonb,ms bigint)
RETURNS boolean LANGUAGE plpgsql AS $$
DECLARE p jsonb; k text; item jsonb;
BEGIN
 IF expected IS NULL THEN
   DELETE FROM orbit_rooms WHERE space=ns AND expires<=now();
   DELETE FROM orbit_seats WHERE space=ns AND code IS NULL AND seen+3600000<ms;
   INSERT INTO orbit_rooms(space,code,rev,packed) VALUES(ns,c,0,'') ON CONFLICT DO NOTHING;
   IF NOT FOUND THEN RETURN false; END IF;
 ELSE
   PERFORM 1 FROM orbit_rooms WHERE space=ns AND code=c AND version=expected AND expires>now() FOR UPDATE;
   IF NOT FOUND THEN RETURN false; END IF;
 END IF;
 FOR k,item IN SELECT * FROM jsonb_each(data->'closed') LOOP
   UPDATE orbit_seats SET code=NULL,closed=item,online=false,seen=(item->>'time')::bigint,requests='{}'
     WHERE space=ns AND token=k AND code=c;
 END LOOP;
 IF NOT data ? 'packed' THEN
   DELETE FROM orbit_rooms WHERE space=ns AND code=c;
   RETURN true;
 END IF;
 UPDATE orbit_rooms SET version=gen_random_uuid(),rev=(data->>'rev')::bigint,packed=data->>'packed',
    listing=data->'listing',deadline=(data->>'deadline')::bigint,expires=now()+interval '2 hours'
    WHERE space=ns AND code=c;
 FOR p IN SELECT * FROM jsonb_array_elements(data->'players') LOOP
   k:=p->>'key';
   INSERT INTO orbit_seats AS a(space,token,code,seen,online,timeout_ms,requests)
     VALUES(ns,k,c,(p->>'seen')::bigint,(p->>'online')::boolean,(data->>'timeout')::integer,
      ARRAY(SELECT jsonb_array_elements_text(p->'requests')))
   ON CONFLICT(space,token) DO UPDATE SET code=c,closed=NULL,seen=excluded.seen,
     online=excluded.online,timeout_ms=excluded.timeout_ms,
     requests=CASE WHEN a.code IS NULL THEN excluded.requests
       WHEN cardinality(excluded.requests)=0 THEN a.requests
       ELSE a.requests[greatest(1,cardinality(a.requests)-254):] || excluded.requests END
   WHERE a.code=c OR (a.closed IS NOT NULL AND a.seen+3600000<ms);
   IF NOT FOUND THEN RAISE unique_violation; END IF;
 END LOOP;
 RETURN true;
EXCEPTION WHEN unique_violation THEN RETURN false;
END $$;
