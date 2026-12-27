-- Email change verification tokens
ALTER TYPE "AccountTokenType" ADD VALUE 'EMAIL_CHANGE';

ALTER TABLE "account_tokens"
ADD COLUMN "new_email" VARCHAR(255);
