-- =====================================================================
-- RESellit — Incremental Migration 002
-- Safe, non-destructive upgrade for Real-Time Messaging, Read Receipts,
-- Conversation Uniqueness, Performance Indexes & Notification Security.
-- Safe to run multiple times (idempotent). Preserves all existing data.
-- =====================================================================

-- 1. Enable Supabase Realtime on messaging & notification tables
DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM pg_publication WHERE pubname = 'supabase_realtime') THEN
    IF NOT EXISTS (
      SELECT 1 FROM pg_publication_tables
      WHERE pubname = 'supabase_realtime' AND schemaname = 'public' AND tablename = 'messages'
    ) THEN
      ALTER PUBLICATION supabase_realtime ADD TABLE public.messages;
    END IF;

    IF NOT EXISTS (
      SELECT 1 FROM pg_publication_tables
      WHERE pubname = 'supabase_realtime' AND schemaname = 'public' AND tablename = 'conversations'
    ) THEN
      ALTER PUBLICATION supabase_realtime ADD TABLE public.conversations;
    END IF;

    IF NOT EXISTS (
      SELECT 1 FROM pg_publication_tables
      WHERE pubname = 'supabase_realtime' AND schemaname = 'public' AND tablename = 'notifications'
    ) THEN
      ALTER PUBLICATION supabase_realtime ADD TABLE public.notifications;
    END IF;
  END IF;
END $$;

-- 2. Prevent duplicate conversations for the exact same buyer + seller + product
--    (Safe partial check: only creates index if no duplicates already exist)
DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_indexes
    WHERE schemaname = 'public' AND indexname = 'uq_conversations_product_buyer_seller'
  ) THEN
    IF NOT EXISTS (
      SELECT 1
      FROM public.conversations
      GROUP BY product_id, buyer_id, seller_id
      HAVING COUNT(*) > 1
    ) THEN
      CREATE UNIQUE INDEX uq_conversations_product_buyer_seller
        ON public.conversations (product_id, buyer_id, seller_id);
    END IF;
  END IF;
END $$;

-- 3. Performance indexes for Dashboard Overview, Conversations & Notifications
CREATE INDEX IF NOT EXISTS idx_conversations_buyer_last
  ON public.conversations (buyer_id, last_message_at DESC);

CREATE INDEX IF NOT EXISTS idx_conversations_seller_last
  ON public.conversations (seller_id, last_message_at DESC);

CREATE INDEX IF NOT EXISTS idx_conversations_product
  ON public.conversations (product_id);

CREATE INDEX IF NOT EXISTS idx_messages_sender_created
  ON public.messages (sender_id, created_at DESC);

CREATE INDEX IF NOT EXISTS idx_notifications_user_created
  ON public.notifications (user_id, created_at DESC);

-- 4. Strengthen RLS policies without weakening existing protections
-- Ensure participants can update read receipts (read_by) ONLY inside conversations they belong to
DROP POLICY IF EXISTS "messages_participants_update_read" ON public.messages;
CREATE POLICY "messages_participants_update_read" ON public.messages
  FOR UPDATE
  USING (
    EXISTS (
      SELECT 1 FROM public.conversations c
      WHERE c.id = conversation_id
        AND auth.uid() IN (c.buyer_id, c.seller_id)
    )
  )
  WITH CHECK (
    EXISTS (
      SELECT 1 FROM public.conversations c
      WHERE c.id = conversation_id
        AND auth.uid() IN (c.buyer_id, c.seller_id)
    )
  );

-- Allow participants to update last_message_at when sending a message
DROP POLICY IF EXISTS "conversations_participants_update" ON public.conversations;
CREATE POLICY "conversations_participants_update" ON public.conversations
  FOR UPDATE
  USING (auth.uid() IN (buyer_id, seller_id))
  WITH CHECK (auth.uid() IN (buyer_id, seller_id));

-- Allow users to delete only their own notifications
DROP POLICY IF EXISTS "notifications_own_delete" ON public.notifications;
CREATE POLICY "notifications_own_delete" ON public.notifications
  FOR DELETE
  USING (auth.uid() = user_id);

-- 5. Safe least-privilege GRANTs for authenticated Supabase Realtime & RLS access
GRANT SELECT, INSERT, UPDATE ON public.conversations TO authenticated;
GRANT SELECT, INSERT, UPDATE ON public.messages TO authenticated;
GRANT SELECT, UPDATE, DELETE ON public.notifications TO authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.products TO authenticated;
GRANT SELECT, INSERT, DELETE ON public.favorites TO authenticated;
