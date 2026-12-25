CREATE TABLE IF NOT EXISTS pilot_barriers (
 day TEXT NOT NULL, bucket TEXT NOT NULL, channel TEXT NOT NULL, reason TEXT NOT NULL,
 PRIMARY KEY(day,bucket)
);
