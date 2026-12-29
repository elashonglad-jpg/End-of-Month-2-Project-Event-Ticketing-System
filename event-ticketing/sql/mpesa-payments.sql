-- Run after schema.sql and ticket-types.sql when enabling M-Pesa (Daraja) payments.
-- Keeps the existing payment statuses: pending, confirmed, failed.
BEGIN;
ALTER TABLE payments ADD COLUMN IF NOT EXISTS checkout_request_id VARCHAR(100);
ALTER TABLE payments ADD COLUMN IF NOT EXISTS mpesa_receipt VARCHAR(100);
ALTER TABLE payments ADD COLUMN IF NOT EXISTS callback_data JSONB;
ALTER TABLE payments ADD COLUMN IF NOT EXISTS result_code INTEGER;
ALTER TABLE payments ADD COLUMN IF NOT EXISTS result_desc TEXT;
ALTER TABLE payments ADD COLUMN IF NOT EXISTS phone VARCHAR(20);
CREATE INDEX IF NOT EXISTS payments_checkout_request_id_idx ON payments(checkout_request_id);
CREATE INDEX IF NOT EXISTS payments_booking_id_idx ON payments(booking_id);
COMMIT;
