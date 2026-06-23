-- 私信会话修复脚本（兼容 MySQL 5.7+）
-- 说明：只修复数据，不依赖 teacher_id 字段，不使用 CTE / 窗口函数

START TRANSACTION;

-- 0) 临时移除唯一索引，避免修复过程中中间态冲突
ALTER TABLE conversations DROP INDEX UNQ_CONV;

-- 1) 修正 A 侧角色类型（按实际用户表存在性）
UPDATE conversations c
LEFT JOIN sp_students ss
  ON (CAST(ss.id AS CHAR) = CAST(c.user_a_id AS CHAR)
      OR CAST(ss.student_id AS CHAR) = CAST(c.user_a_id AS CHAR))
LEFT JOIN sp_teacher tt
  ON CAST(tt.id AS CHAR) = CAST(c.user_a_id AS CHAR)
SET c.user_a_type = CASE
  WHEN ss.id IS NOT NULL THEN 'student'
  WHEN tt.id IS NOT NULL THEN 'teacher'
  ELSE c.user_a_type
END
WHERE c.status = 1;

-- 2) 修正 B 侧角色类型
UPDATE conversations c
LEFT JOIN sp_students ss
  ON (CAST(ss.id AS CHAR) = CAST(c.user_b_id AS CHAR)
      OR CAST(ss.student_id AS CHAR) = CAST(c.user_b_id AS CHAR))
LEFT JOIN sp_teacher tt
  ON CAST(tt.id AS CHAR) = CAST(c.user_b_id AS CHAR)
SET c.user_b_type = CASE
  WHEN ss.id IS NOT NULL THEN 'student'
  WHEN tt.id IS NOT NULL THEN 'teacher'
  ELSE c.user_b_type
END
WHERE c.status = 1;

-- 3) 修正会话类型
UPDATE conversations
SET type = CASE
  WHEN user_a_type = 'student' AND user_b_type = 'student' THEN 'student_student'
  ELSE 'teacher_student'
END
WHERE status = 1;

-- 4) 规范双方顺序（与后端 normalizePair 一致）
CREATE TEMPORARY TABLE tmp_conv_norm AS
SELECT
  id,
  CASE
    WHEN CONCAT(CAST(user_a_type AS CHAR), '_', CAST(user_a_id AS CHAR))
       <= CONCAT(CAST(user_b_type AS CHAR), '_', CAST(user_b_id AS CHAR))
    THEN user_a_type ELSE user_b_type
  END AS n_user_a_type,
  CASE
    WHEN CONCAT(CAST(user_a_type AS CHAR), '_', CAST(user_a_id AS CHAR))
       <= CONCAT(CAST(user_b_type AS CHAR), '_', CAST(user_b_id AS CHAR))
    THEN user_a_id ELSE user_b_id
  END AS n_user_a_id,
  CASE
    WHEN CONCAT(CAST(user_a_type AS CHAR), '_', CAST(user_a_id AS CHAR))
       <= CONCAT(CAST(user_b_type AS CHAR), '_', CAST(user_b_id AS CHAR))
    THEN user_b_type ELSE user_a_type
  END AS n_user_b_type,
  CASE
    WHEN CONCAT(CAST(user_a_type AS CHAR), '_', CAST(user_a_id AS CHAR))
       <= CONCAT(CAST(user_b_type AS CHAR), '_', CAST(user_b_id AS CHAR))
    THEN user_b_id ELSE user_a_id
  END AS n_user_b_id
FROM conversations
WHERE status = 1;

UPDATE conversations c
JOIN tmp_conv_norm t ON t.id = c.id
SET
  c.user_a_type = t.n_user_a_type,
  c.user_a_id   = t.n_user_a_id,
  c.user_b_type = t.n_user_b_type,
  c.user_b_id   = t.n_user_b_id
WHERE c.status = 1;

DROP TEMPORARY TABLE tmp_conv_norm;

-- 5) 选出每个“二人唯一键”的保留会话（最新一条）
CREATE TEMPORARY TABLE tmp_keep_ids AS
SELECT
  c1.id AS keep_id,
  c1.type,
  c1.user_a_type,
  c1.user_a_id,
  c1.user_b_type,
  c1.user_b_id
FROM conversations c1
LEFT JOIN conversations c2
  ON c2.status = 1
 AND c2.type = c1.type
 AND c2.user_a_type = c1.user_a_type
 AND CAST(c2.user_a_id AS CHAR) = CAST(c1.user_a_id AS CHAR)
 AND c2.user_b_type = c1.user_b_type
 AND CAST(c2.user_b_id AS CHAR) = CAST(c1.user_b_id AS CHAR)
 AND (
      COALESCE(c2.last_message_time, c2.update_time, c2.create_time)
        > COALESCE(c1.last_message_time, c1.update_time, c1.create_time)
      OR (
        COALESCE(c2.last_message_time, c2.update_time, c2.create_time)
          = COALESCE(c1.last_message_time, c1.update_time, c1.create_time)
        AND c2.id > c1.id
      )
 )
WHERE c1.status = 1
  AND c2.id IS NULL;

-- 6) 生成重复会话映射（dup -> keep）
CREATE TEMPORARY TABLE tmp_dup_map AS
SELECT
  d.id AS dup_id,
  k.keep_id
FROM conversations d
JOIN tmp_keep_ids k
  ON d.status = 1
 AND d.type = k.type
 AND d.user_a_type = k.user_a_type
 AND CAST(d.user_a_id AS CHAR) = CAST(k.user_a_id AS CHAR)
 AND d.user_b_type = k.user_b_type
 AND CAST(d.user_b_id AS CHAR) = CAST(k.user_b_id AS CHAR)
 AND d.id <> k.keep_id;

-- 7) 把重复会话的消息并到保留会话
UPDATE messages m
JOIN tmp_dup_map dm ON CAST(m.conversation_id AS CHAR) = CAST(dm.dup_id AS CHAR)
SET m.conversation_id = dm.keep_id;

-- 8) 删除重复会话（消息已迁移）
DELETE c
FROM conversations c
JOIN tmp_dup_map dm ON CAST(c.id AS CHAR) = CAST(dm.dup_id AS CHAR);

DROP TEMPORARY TABLE tmp_dup_map;
DROP TEMPORARY TABLE tmp_keep_ids;

-- 9) 重算活跃会话最近消息
UPDATE conversations c
LEFT JOIN (
  SELECT m1.conversation_id, m1.id, m1.content, m1.create_time
  FROM messages m1
  JOIN (
    SELECT conversation_id, MAX(create_time) AS max_time
    FROM messages
    WHERE is_deleted = 0
    GROUP BY conversation_id
  ) t
    ON CAST(t.conversation_id AS CHAR) = CAST(m1.conversation_id AS CHAR)
   AND t.max_time = m1.create_time
) lm
  ON CAST(lm.conversation_id AS CHAR) = CAST(c.id AS CHAR)
SET
  c.last_message_id = lm.id,
  c.last_message_content = COALESCE(lm.content, c.last_message_content),
  c.last_message_time = lm.create_time
WHERE c.status = 1;

COMMIT;

-- 10) 恢复唯一索引（硬保证二人唯一会话）
ALTER TABLE conversations
ADD UNIQUE KEY UNQ_CONV (type, user_a_type, user_a_id, user_b_type, user_b_id);
