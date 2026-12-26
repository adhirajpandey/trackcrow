CREATE INDEX "transaction_user_uuid_timestamp_id_idx" ON "transaction"("user_uuid", "timestamp", "id");
CREATE INDEX "transaction_user_uuid_recipient_id_timestamp_id_idx" ON "transaction"("user_uuid", "recipient_id", "timestamp", "id");
CREATE INDEX "recipient_identifier_recipient_id_createdAt_idx" ON "recipient_identifier"("recipient_id", "createdAt");
