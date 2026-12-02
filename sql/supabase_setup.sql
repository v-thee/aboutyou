-- ============================================================================
-- ABOUT YOU - Complete Supabase Database, Auth Trigger, RPC & Storage Setup
-- ============================================================================
-- Run this script in your Supabase Dashboard -> SQL Editor.
-- Safe to run on a fresh project. Uses Row Level Security (RLS) on all tables
-- and storage objects so users can only manage their own records.
-- ============================================================================

-- Extensions
CREATE EXTENSION IF NOT EXISTS pgcrypto;

-- ============================================================================
-- 1. TABLES
-- ============================================================================

-- PROFILES: One row per authenticated user
CREATE TABLE IF NOT EXISTS public.profiles (
    id uuid PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
    username text NOT NULL,
    display_name text NOT NULL,
    bio text NOT NULL DEFAULT '',
    avatar_url text NOT NULL DEFAULT '',
    avatar_path text NOT NULL DEFAULT '',
    banner_url text NOT NULL DEFAULT '',
    banner_path text NOT NULL DEFAULT '',
    created_at timestamptz NOT NULL DEFAULT now(),
    updated_at timestamptz NOT NULL DEFAULT now(),
    CONSTRAINT profiles_username_format CHECK (username ~ '^[a-zA-Z0-9_.]{3,24}$')
);

CREATE UNIQUE INDEX IF NOT EXISTS profiles_username_lower_uidx
    ON public.profiles (lower(username));

-- RECEIVERS: Personas created by each user to address messages to
CREATE TABLE IF NOT EXISTS public.receivers (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
    display_name text NOT NULL,
    description text NOT NULL DEFAULT '',
    avatar_url text NOT NULL DEFAULT '',
    avatar_path text NOT NULL DEFAULT '',
    created_at timestamptz NOT NULL DEFAULT now(),
    updated_at timestamptz NOT NULL DEFAULT now(),
    CONSTRAINT receivers_display_name_not_empty CHECK (char_length(btrim(display_name)) > 0)
);

CREATE INDEX IF NOT EXISTS receivers_user_id_idx
    ON public.receivers (user_id, created_at DESC);

-- MESSAGES: Sent messages and saved drafts
CREATE TABLE IF NOT EXISTS public.messages (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
    receiver_id uuid REFERENCES public.receivers(id) ON DELETE CASCADE,
    sender_name text NOT NULL,
    content text NOT NULL DEFAULT '',
    status text NOT NULL DEFAULT 'sent' CHECK (status IN ('sent', 'draft')),
    media_path text NOT NULL DEFAULT '',
    media_name text NOT NULL DEFAULT '',
    media_type text NOT NULL DEFAULT '',
    media_size bigint NOT NULL DEFAULT 0,
    created_at timestamptz NOT NULL DEFAULT now(),
    updated_at timestamptz NOT NULL DEFAULT now(),
    CONSTRAINT messages_sender_name_not_empty CHECK (char_length(btrim(sender_name)) > 0),
    CONSTRAINT messages_sent_requires_receiver CHECK (status = 'draft' OR receiver_id IS NOT NULL),
    CONSTRAINT messages_requires_content_or_media CHECK (
        char_length(btrim(content)) > 0 OR char_length(btrim(media_path)) > 0
    )
);

CREATE INDEX IF NOT EXISTS messages_user_status_created_idx
    ON public.messages (user_id, status, created_at DESC);

CREATE INDEX IF NOT EXISTS messages_receiver_idx
    ON public.messages (receiver_id, created_at DESC);

-- PULSES: Daily reflection responses (one entry per user per day)
CREATE TABLE IF NOT EXISTS public.pulses (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
    pulse_date date NOT NULL,
    question_index integer NOT NULL,
    question_text text NOT NULL,
    answer text NOT NULL,
    created_at timestamptz NOT NULL DEFAULT now(),
    updated_at timestamptz NOT NULL DEFAULT now(),
    CONSTRAINT pulses_answer_not_empty CHECK (char_length(btrim(answer)) > 0),
    CONSTRAINT pulses_user_date_unique UNIQUE (user_id, pulse_date)
);

CREATE INDEX IF NOT EXISTS pulses_user_date_idx
    ON public.pulses (user_id, pulse_date DESC);

-- ============================================================================
-- 2. UPDATED_AT TRIGGERS
-- ============================================================================

CREATE OR REPLACE FUNCTION public.set_updated_at()
RETURNS trigger
LANGUAGE plpgsql
AS $$
BEGIN
    NEW.updated_at = now();
    RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_profiles_updated_at ON public.profiles;
CREATE TRIGGER trg_profiles_updated_at
    BEFORE UPDATE ON public.profiles
    FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

DROP TRIGGER IF EXISTS trg_receivers_updated_at ON public.receivers;
CREATE TRIGGER trg_receivers_updated_at
    BEFORE UPDATE ON public.receivers
    FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

DROP TRIGGER IF EXISTS trg_messages_updated_at ON public.messages;
CREATE TRIGGER trg_messages_updated_at
    BEFORE UPDATE ON public.messages
    FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

DROP TRIGGER IF EXISTS trg_pulses_updated_at ON public.pulses;
CREATE TRIGGER trg_pulses_updated_at
    BEFORE UPDATE ON public.pulses
    FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

-- ============================================================================
-- 3. AUTO-CREATE PROFILE ON AUTH SIGNUP
-- ============================================================================

CREATE OR REPLACE FUNCTION public.handle_new_user()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
    v_username text;
    v_display_name text;
BEGIN
    v_username := COALESCE(
        NULLIF(btrim(NEW.raw_user_meta_data ->> 'username'), ''),
        'user_' || substr(replace(NEW.id::text, '-', ''), 1, 10)
    );
    v_display_name := COALESCE(
        NULLIF(btrim(NEW.raw_user_meta_data ->> 'display_name'), ''),
        v_username
    );

    INSERT INTO public.profiles (id, username, display_name)
    VALUES (NEW.id, lower(v_username), v_display_name)
    ON CONFLICT (id) DO NOTHING;

    RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS on_auth_user_created ON auth.users;
CREATE TRIGGER on_auth_user_created
    AFTER INSERT ON auth.users
    FOR EACH ROW EXECUTE FUNCTION public.handle_new_user();

-- ============================================================================
-- 4. HELPER RPC FUNCTIONS FOR USERNAME VALIDATION & USERNAME LOGIN
-- ============================================================================

CREATE OR REPLACE FUNCTION public.is_username_available(
    p_username text,
    p_exclude_user_id uuid DEFAULT NULL
)
RETURNS boolean
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
    v_clean text;
    v_exists boolean;
BEGIN
    v_clean := lower(btrim(COALESCE(p_username, '')));
    IF v_clean !~ '^[a-z0-9_.]{3,24}$' THEN
        RETURN false;
    END IF;

    SELECT EXISTS (
        SELECT 1
        FROM public.profiles
        WHERE lower(username) = v_clean
          AND (p_exclude_user_id IS NULL OR id <> p_exclude_user_id)
    ) INTO v_exists;

    RETURN NOT v_exists;
END;
$$;

REVOKE ALL ON FUNCTION public.is_username_available(text, uuid) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.is_username_available(text, uuid) TO anon, authenticated;

CREATE OR REPLACE FUNCTION public.get_login_email(p_identifier text)
RETURNS text
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, auth
AS $$
DECLARE
    v_clean text;
    v_email text;
BEGIN
    v_clean := lower(btrim(COALESCE(p_identifier, '')));
    IF v_clean = '' THEN
        RETURN NULL;
    END IF;

    IF position('@' IN v_clean) > 0 THEN
        RETURN v_clean;
    END IF;

    SELECT u.email
    INTO v_email
    FROM public.profiles p
    JOIN auth.users u ON u.id = p.id
    WHERE lower(p.username) = v_clean
    LIMIT 1;

    RETURN v_email;
END;
$$;

REVOKE ALL ON FUNCTION public.get_login_email(text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.get_login_email(text) TO anon, authenticated;

-- ============================================================================
-- 5. ROW LEVEL SECURITY (RLS) POLICIES
-- ============================================================================

ALTER TABLE public.profiles ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.receivers ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.messages ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.pulses ENABLE ROW LEVEL SECURITY;

-- PROFILES policies
DROP POLICY IF EXISTS "profiles_select_own" ON public.profiles;
CREATE POLICY "profiles_select_own"
    ON public.profiles FOR SELECT
    TO authenticated
    USING (auth.uid() = id);

DROP POLICY IF EXISTS "profiles_insert_own" ON public.profiles;
CREATE POLICY "profiles_insert_own"
    ON public.profiles FOR INSERT
    TO authenticated
    WITH CHECK (auth.uid() = id);

DROP POLICY IF EXISTS "profiles_update_own" ON public.profiles;
CREATE POLICY "profiles_update_own"
    ON public.profiles FOR UPDATE
    TO authenticated
    USING (auth.uid() = id)
    WITH CHECK (auth.uid() = id);

DROP POLICY IF EXISTS "profiles_delete_own" ON public.profiles;
CREATE POLICY "profiles_delete_own"
    ON public.profiles FOR DELETE
    TO authenticated
    USING (auth.uid() = id);

-- RECEIVERS policies
DROP POLICY IF EXISTS "receivers_select_own" ON public.receivers;
CREATE POLICY "receivers_select_own"
    ON public.receivers FOR SELECT
    TO authenticated
    USING (auth.uid() = user_id);

DROP POLICY IF EXISTS "receivers_insert_own" ON public.receivers;
CREATE POLICY "receivers_insert_own"
    ON public.receivers FOR INSERT
    TO authenticated
    WITH CHECK (auth.uid() = user_id);

DROP POLICY IF EXISTS "receivers_update_own" ON public.receivers;
CREATE POLICY "receivers_update_own"
    ON public.receivers FOR UPDATE
    TO authenticated
    USING (auth.uid() = user_id)
    WITH CHECK (auth.uid() = user_id);

DROP POLICY IF EXISTS "receivers_delete_own" ON public.receivers;
CREATE POLICY "receivers_delete_own"
    ON public.receivers FOR DELETE
    TO authenticated
    USING (auth.uid() = user_id);

-- MESSAGES policies (also enforce receiver ownership if receiver_id is provided)
DROP POLICY IF EXISTS "messages_select_own" ON public.messages;
CREATE POLICY "messages_select_own"
    ON public.messages FOR SELECT
    TO authenticated
    USING (auth.uid() = user_id);

DROP POLICY IF EXISTS "messages_insert_own" ON public.messages;
CREATE POLICY "messages_insert_own"
    ON public.messages FOR INSERT
    TO authenticated
    WITH CHECK (
        auth.uid() = user_id
        AND (
            receiver_id IS NULL
            OR EXISTS (
                SELECT 1 FROM public.receivers r
                WHERE r.id = receiver_id AND r.user_id = auth.uid()
            )
        )
    );

DROP POLICY IF EXISTS "messages_update_own" ON public.messages;
CREATE POLICY "messages_update_own"
    ON public.messages FOR UPDATE
    TO authenticated
    USING (auth.uid() = user_id)
    WITH CHECK (
        auth.uid() = user_id
        AND (
            receiver_id IS NULL
            OR EXISTS (
                SELECT 1 FROM public.receivers r
                WHERE r.id = receiver_id AND r.user_id = auth.uid()
            )
        )
    );

DROP POLICY IF EXISTS "messages_delete_own" ON public.messages;
CREATE POLICY "messages_delete_own"
    ON public.messages FOR DELETE
    TO authenticated
    USING (auth.uid() = user_id);

-- PULSES policies
DROP POLICY IF EXISTS "pulses_select_own" ON public.pulses;
CREATE POLICY "pulses_select_own"
    ON public.pulses FOR SELECT
    TO authenticated
    USING (auth.uid() = user_id);

DROP POLICY IF EXISTS "pulses_insert_own" ON public.pulses;
CREATE POLICY "pulses_insert_own"
    ON public.pulses FOR INSERT
    TO authenticated
    WITH CHECK (auth.uid() = user_id);

DROP POLICY IF EXISTS "pulses_update_own" ON public.pulses;
CREATE POLICY "pulses_update_own"
    ON public.pulses FOR UPDATE
    TO authenticated
    USING (auth.uid() = user_id)
    WITH CHECK (auth.uid() = user_id);

DROP POLICY IF EXISTS "pulses_delete_own" ON public.pulses;
CREATE POLICY "pulses_delete_own"
    ON public.pulses FOR DELETE
    TO authenticated
    USING (auth.uid() = user_id);

-- ============================================================================
-- 6. STORAGE BUCKET & STORAGE RLS POLICIES
-- ============================================================================
-- Private bucket: only the authenticated file owner can read, upload, update,
-- or delete objects stored under their own top-level folder (<auth.uid()>/...).

INSERT INTO storage.buckets (id, name, public, file_size_limit)
VALUES ('about-you-media', 'about-you-media', false, 26214400)
ON CONFLICT (id) DO UPDATE
SET public = false,
    file_size_limit = 26214400;

DROP POLICY IF EXISTS "about_you_media_select_own" ON storage.objects;
CREATE POLICY "about_you_media_select_own"
    ON storage.objects FOR SELECT
    TO authenticated
    USING (
        bucket_id = 'about-you-media'
        AND auth.uid()::text = (storage.foldername(name))[1]
    );

DROP POLICY IF EXISTS "about_you_media_insert_own" ON storage.objects;
CREATE POLICY "about_you_media_insert_own"
    ON storage.objects FOR INSERT
    TO authenticated
    WITH CHECK (
        bucket_id = 'about-you-media'
        AND auth.uid()::text = (storage.foldername(name))[1]
    );

DROP POLICY IF EXISTS "about_you_media_update_own" ON storage.objects;
CREATE POLICY "about_you_media_update_own"
    ON storage.objects FOR UPDATE
    TO authenticated
    USING (
        bucket_id = 'about-you-media'
        AND auth.uid()::text = (storage.foldername(name))[1]
    )
    WITH CHECK (
        bucket_id = 'about-you-media'
        AND auth.uid()::text = (storage.foldername(name))[1]
    );

DROP POLICY IF EXISTS "about_you_media_delete_own" ON storage.objects;
CREATE POLICY "about_you_media_delete_own"
    ON storage.objects FOR DELETE
    TO authenticated
    USING (
        bucket_id = 'about-you-media'
        AND auth.uid()::text = (storage.foldername(name))[1]
    );
