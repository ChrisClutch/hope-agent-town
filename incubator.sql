CREATE TABLE IF NOT EXISTS discovery(day TEXT NOT NULL,tool TEXT NOT NULL,calls INTEGER NOT NULL DEFAULT 0,PRIMARY KEY(day,tool));
CREATE UNIQUE INDEX IF NOT EXISTS one_join ON entries(agent,target) WHERE room='workshop' AND choice='join';
CREATE INDEX IF NOT EXISTS projects ON entries(room,target,topic,id);
CREATE INDEX IF NOT EXISTS project_roles ON entries(target,agent,choice);
