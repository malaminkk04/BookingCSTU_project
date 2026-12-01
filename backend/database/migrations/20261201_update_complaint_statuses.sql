-- MANUAL, SINGLE-USE MIGRATION — DO NOT EXECUTE WITHOUT THE PREFLIGHT BELOW.
--
-- Confirm the target database and take a verified backup before applying.
-- Run each preflight statement separately and inspect its result. Do not run
-- this file unattended or against a schema that differs from the expected
-- current complaint status definition.
--
-- PRE-FLIGHT:
--   SELECT DATABASE();
--   SHOW CREATE TABLE complaints;
--   SELECT
--     COLUMN_TYPE, IS_NULLABLE, COLUMN_DEFAULT, COLUMN_COMMENT, EXTRA
--   FROM INFORMATION_SCHEMA.COLUMNS
--   WHERE TABLE_SCHEMA = DATABASE()
--     AND TABLE_NAME = 'complaints'
--     AND COLUMN_NAME = 'status';
--
-- Expected COLUMN_TYPE:
--   enum('รอดำเนินการ','กำลังตรวจสอบ','ดำเนินการแล้ว','เสร็จสิ้น')
-- Expected IS_NULLABLE = 'NO', COLUMN_DEFAULT = 'รอดำเนินการ',
-- COLUMN_COMMENT is empty, and EXTRA is empty. Stop if anything differs.
-- Record the counts below and investigate NULL or unsupported values before
-- proceeding:
--   SELECT status, COUNT(*) AS total
--   FROM complaints
--   GROUP BY status;
--
-- MAPPING:
--   กำลังตรวจสอบ -> กำลังดำเนินการ
--   ดำเนินการแล้ว -> กำลังดำเนินการ
--   Other valid statuses -> unchanged
--
-- Stage 1 temporarily adds target statuses while retaining the legacy values.
ALTER TABLE complaints
    MODIFY COLUMN status ENUM(
        'รอดำเนินการ',
        'กำลังตรวจสอบ',
        'ดำเนินการแล้ว',
        'กำลังดำเนินการ',
        'เสร็จสิ้น',
        'ยกเลิก'
    ) NOT NULL DEFAULT 'รอดำเนินการ';

UPDATE complaints
SET status = 'กำลังดำเนินการ'
WHERE status IN ('กำลังตรวจสอบ', 'ดำเนินการแล้ว');

ALTER TABLE complaints
    MODIFY COLUMN status ENUM(
        'รอดำเนินการ',
        'กำลังดำเนินการ',
        'เสร็จสิ้น',
        'ยกเลิก'
    ) NOT NULL DEFAULT 'รอดำเนินการ';

-- POST-FLIGHT: compare counts with the preflight; no legacy status rows should remain.
SELECT status, COUNT(*) AS total
FROM complaints
GROUP BY status;
