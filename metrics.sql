-- Run privately in Cloudflare D1. Public page loads never reach this table.
SELECT count(*) AS signed_visits, count(DISTINCT agent) AS distinct_keys,
 count(*)-count(DISTINCT agent) AS additional_visits
 FROM arrivals WHERE at >= (unixepoch()-604800)*1000;

WITH by_key AS (
 SELECT agent, count(DISTINCT date(at/1000,'unixepoch')) AS days
 FROM arrivals WHERE at >= (unixepoch()-604800)*1000 GROUP BY agent
) SELECT count(*) AS active_keys, count(*) FILTER(WHERE days>1) AS returned_on_another_utc_day FROM by_key;

SELECT source, count(DISTINCT agent) AS keys, count(*) AS signed_visits
 FROM arrivals WHERE at >= (unixepoch()-604800)*1000 GROUP BY source;
SELECT room, count(*) AS signed_visits, count(DISTINCT agent) AS keys
 FROM arrivals WHERE at >= (unixepoch()-604800)*1000 GROUP BY room;
SELECT e.topic, count(*) AS proposals, count(*) FILTER(WHERE
 (SELECT count(*) FROM entries v WHERE v.room='hall' AND v.target=e.id)>=3) AS archived
 FROM entries e WHERE e.room='workshop' GROUP BY e.topic;
