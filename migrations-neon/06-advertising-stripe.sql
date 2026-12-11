-- 06: Stripe advertising payments, additive. Apply to development first.
CREATE TABLE advertising_payments (
 request_id text PRIMARY KEY REFERENCES advertising_requests(id) ON DELETE RESTRICT,
 stripe_price text NOT NULL, live_mode boolean NOT NULL, return_origin text NOT NULL,
 billing_email text NOT NULL, checkout_expires bigint NOT NULL, created_at timestamptz NOT NULL DEFAULT now(),
 session_id text UNIQUE, payment_intent text UNIQUE,
 state text NOT NULL DEFAULT 'creating' CHECK(state IN ('creating','open','paid','expired','refunded','review')),
 refunded_cents bigint NOT NULL DEFAULT 0 CHECK(refunded_cents BETWEEN 0 AND 900),
 paid_at timestamptz, updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE TABLE advertising_payment_events (
 event_id text PRIMARY KEY, request_id text NOT NULL REFERENCES advertising_payments(request_id),
 received_at timestamptz NOT NULL DEFAULT now()
);

-- All reservation changes serialize on one advisory lock. No checkout or payment can exceed capacity.
CREATE FUNCTION bgr_ad_approve(p_id text,p_start text,p_reason text) RETURNS boolean LANGUAGE plpgsql AS $$
DECLARE stop_day text; r advertising_requests%ROWTYPE;
BEGIN
 PERFORM pg_advisory_xact_lock(hashtextextended('bgr-ad-capacity-v1',0));
 IF p_start !~ '^\d{4}-\d{2}-\d{2}$' OR p_start::date < (now() AT TIME ZONE 'UTC')::date + 1 THEN RETURN false; END IF;
 stop_day:=to_char(p_start::date+30,'YYYY-MM-DD');
 SELECT * INTO r FROM advertising_requests WHERE id=p_id AND status='pending' FOR UPDATE;
 IF NOT FOUND OR NOT EXISTS(SELECT 1 FROM game_owners WHERE game_id=r.game_id AND account_id=r.account_id) OR NOT EXISTS(SELECT 1 FROM accounts WHERE id=r.account_id AND disabled_at IS NULL AND email_verified_at IS NOT NULL) THEN RETURN false; END IF;
 IF NOT EXISTS(SELECT 1 FROM public_game_details WHERE game_id=r.game_id AND listing_status='published' AND published_at IS NOT NULL AND published_at<=bgr_utc_now()) THEN RETURN false; END IF;
 IF (SELECT count(*) FROM advertising_requests WHERE status IN ('approved','active') AND starts_at<stop_day AND ends_at>p_start)>=5 OR EXISTS(SELECT 1 FROM advertising_requests WHERE game_id=r.game_id AND status IN ('approved','active') AND starts_at<stop_day AND ends_at>p_start) THEN RETURN false; END IF;
 UPDATE advertising_requests SET status='approved',starts_at=p_start,ends_at=stop_day,reason=p_reason WHERE id=p_id;
 RETURN true;
END $$;

CREATE FUNCTION bgr_ad_begin(p_id text,p_account text,p_price text,p_live boolean,p_origin text) RETURNS SETOF advertising_payments LANGUAGE plpgsql AS $$
DECLARE r advertising_requests%ROWTYPE; p advertising_payments%ROWTYPE; expires bigint;
BEGIN
 PERFORM pg_advisory_xact_lock(hashtextextended('bgr-ad-capacity-v1',0));
 SELECT * INTO r FROM advertising_requests WHERE id=p_id AND account_id=p_account AND status='approved' FOR UPDATE;
 IF NOT FOUND OR NOT EXISTS(SELECT 1 FROM game_owners WHERE game_id=r.game_id AND account_id=r.account_id) OR NOT EXISTS(SELECT 1 FROM accounts WHERE id=r.account_id AND disabled_at IS NULL AND email_verified_at IS NOT NULL) THEN RETURN; END IF;
 IF NOT EXISTS(SELECT 1 FROM public_game_details WHERE game_id=r.game_id AND listing_status='published' AND published_at IS NOT NULL AND published_at<=bgr_utc_now()) THEN RETURN; END IF;
 SELECT * INTO p FROM advertising_payments WHERE request_id=p_id;
 IF FOUND THEN
  IF p.live_mode=p_live AND p.stripe_price=p_price AND p.return_origin=p_origin AND p.state IN ('creating','open') THEN RETURN NEXT p; END IF;
  RETURN;
 END IF;
 expires:=floor(extract(epoch FROM now()))::bigint+3600;
 IF r.starts_at IS NULL OR r.ends_at IS NULL OR expires>=extract(epoch FROM (r.starts_at::date::timestamp AT TIME ZONE 'UTC')) THEN RETURN; END IF;
 INSERT INTO advertising_payments(request_id,stripe_price,live_mode,return_origin,billing_email,checkout_expires) VALUES(p_id,p_price,p_live,p_origin,r.billing_email,expires) RETURNING * INTO p;
 RETURN NEXT p;
END $$;

CREATE FUNCTION bgr_ad_cancel(p_id text,p_reason text) RETURNS boolean LANGUAGE plpgsql AS $$
BEGIN
 PERFORM pg_advisory_xact_lock(hashtextextended('bgr-ad-capacity-v1',0));
 UPDATE advertising_requests SET status='cancelled',reason=p_reason WHERE id=p_id AND status IN ('pending','approved') AND NOT EXISTS(SELECT 1 FROM advertising_payments WHERE request_id=p_id AND state NOT IN ('expired','refunded'));
 RETURN FOUND;
END $$;

-- A signed, freshly retrieved Stripe session is the source of truth. Duplicate and old
-- events cannot downgrade a paid order. Attach the session even if webhook wins the race.
CREATE FUNCTION bgr_ad_sync(p_id text,p_session text,p_intent text,p_state text,p_live boolean,p_event text) RETURNS boolean LANGUAGE plpgsql AS $$
DECLARE p advertising_payments%ROWTYPE; r advertising_requests%ROWTYPE;
BEGIN
 PERFORM pg_advisory_xact_lock(hashtextextended('bgr-ad-capacity-v1',0));
 SELECT * INTO p FROM advertising_payments WHERE request_id=p_id FOR UPDATE;
 IF NOT FOUND OR p.live_mode<>p_live OR (p.session_id IS NOT NULL AND p.session_id<>p_session) OR (p.payment_intent IS NOT NULL AND p_intent<>'' AND p.payment_intent<>p_intent) OR p_state NOT IN ('open','paid','expired','review') THEN RETURN false; END IF;
 IF p_event<>'' AND EXISTS(SELECT 1 FROM advertising_payment_events WHERE event_id=p_event AND request_id=p_id) THEN RETURN true; END IF;
 SELECT * INTO r FROM advertising_requests WHERE id=p_id FOR UPDATE;
 UPDATE advertising_payments SET session_id=p_session,payment_intent=coalesce(payment_intent,nullif(p_intent,'')),updated_at=now() WHERE request_id=p_id;
 IF p.state NOT IN ('paid','refunded','review','expired') OR (p.state='review' AND p.paid_at IS NULL AND p_state='paid') THEN
  IF p_state='paid' AND p_intent<>'' THEN
   IF r.status='approved' AND r.starts_at IS NOT NULL AND r.ends_at IS NOT NULL AND EXISTS(SELECT 1 FROM game_owners WHERE game_id=r.game_id AND account_id=r.account_id) AND EXISTS(SELECT 1 FROM public_game_details WHERE game_id=r.game_id AND listing_status='published' AND published_at IS NOT NULL AND published_at<=bgr_utc_now()) THEN
    UPDATE advertising_requests SET status='active' WHERE id=p_id;
    UPDATE advertising_payments SET state='paid',paid_at=now() WHERE request_id=p_id;
   ELSE
    UPDATE advertising_payments SET state='review',paid_at=now() WHERE request_id=p_id;
   END IF;
  ELSIF p_state='expired' THEN
   UPDATE advertising_payments SET state='expired' WHERE request_id=p_id;
   UPDATE advertising_requests SET status='cancelled',reason='Checkout expired. Submit a new request to reserve dates.' WHERE id=p_id AND status='approved';
  ELSIF p_state='review' THEN
   UPDATE advertising_payments SET state='review' WHERE request_id=p_id;
  ELSE
   UPDATE advertising_payments SET state='open' WHERE request_id=p_id;
  END IF;
 ELSIF p.state='expired' AND p_state='paid' THEN
  -- Stripe says money was received after a terminal local state: keep payment for manual reconciliation, never resell automatically.
  UPDATE advertising_payments SET state='review',paid_at=now() WHERE request_id=p_id;
 END IF;
 IF p_event<>'' THEN INSERT INTO advertising_payment_events(event_id,request_id) VALUES(p_event,p_id) ON CONFLICT DO NOTHING; END IF;
 RETURN true;
END $$;

CREATE FUNCTION bgr_ad_refund(p_intent text,p_live boolean,p_amount bigint,p_event text) RETURNS boolean LANGUAGE plpgsql AS $$
DECLARE p advertising_payments%ROWTYPE;
BEGIN
 PERFORM pg_advisory_xact_lock(hashtextextended('bgr-ad-capacity-v1',0));
 SELECT * INTO p FROM advertising_payments WHERE payment_intent=p_intent AND live_mode=p_live FOR UPDATE;
 IF NOT FOUND OR p_amount NOT BETWEEN 0 AND 900 THEN RETURN false; END IF;
 IF p_event<>'' AND EXISTS(SELECT 1 FROM advertising_payment_events WHERE event_id=p_event AND request_id=p.request_id) THEN RETURN true; END IF;
 UPDATE advertising_payments SET refunded_cents=greatest(refunded_cents,p_amount),state=CASE WHEN p_amount=900 THEN 'refunded' ELSE state END,updated_at=now() WHERE request_id=p.request_id;
 IF p_amount=900 THEN UPDATE advertising_requests SET status='cancelled',reason='Stripe confirmed a full refund.' WHERE id=p.request_id AND status IN ('approved','active'); END IF;
 IF p_event<>'' THEN INSERT INTO advertising_payment_events(event_id,request_id) VALUES(p_event,p.request_id) ON CONFLICT DO NOTHING; END IF;
 RETURN true;
END $$;

CREATE FUNCTION bgr_ad_expire_unpaid() RETURNS bigint LANGUAGE plpgsql AS $$
DECLARE n bigint;
BEGIN
 PERFORM pg_advisory_xact_lock(hashtextextended('bgr-ad-capacity-v1',0));
 UPDATE advertising_requests SET status='cancelled',reason='Reservation expired before checkout. Submit a new request to choose new dates.' WHERE status='approved' AND starts_at<=to_char(now() AT TIME ZONE 'UTC','YYYY-MM-DD') AND NOT EXISTS(SELECT 1 FROM advertising_payments p WHERE p.request_id=advertising_requests.id);
 GET DIAGNOSTICS n=ROW_COUNT;
 RETURN n;
END $$;
