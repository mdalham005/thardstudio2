import { count, eq, inArray, sql } from 'drizzle-orm';
import { db, isDbConfigured } from './index.ts';
import {
  aiProviders,
  aiSettings,
  apps,
  blogPosts,
  contactMessages,
  heroSettings,
  mediaItems,
  offerSettings,
  pricingPlans,
  sectionsItems,
  siteSettings,
  upcomingApps,
  users,
} from './schema.ts';
import {
  BUILTIN_AI_PROVIDERS,
  DEFAULT_AI_AUTOMATION_CONFIG,
  DEFAULT_FREE_FALLBACK_ORDER,
  DEFAULT_TASK_MODELS,
  PAID_ONLY_MODEL_IDS,
  PAID_ONLY_PROVIDER_SLUGS,
} from '../lib/aiDefaults.ts';
import {
  DEFAULT_ABOUT_US,
  DEFAULT_FOOTER_CONFIG,
  DEFAULT_HEADER_CONFIG,
  DEFAULT_PRIVACY_POLICY,
} from '../lib/siteDefaults.ts';

let seedPromise: Promise<void> | null = null;

export async function ensureSeeded(): Promise<void> {
  if (!isDbConfigured) {
    return;
  }
  if (!seedPromise) {
    seedPromise = runSeed().catch((err) => {
      seedPromise = null;
      throw err;
    });
  }
  return seedPromise;
}

async function runSeed(): Promise<void> {
  await db.execute(
    sql`ALTER TABLE custom_pages ADD COLUMN IF NOT EXISTS cover_size text NOT NULL DEFAULT 'md'`,
  );
  await db.execute(
    sql`ALTER TABLE custom_pages ADD COLUMN IF NOT EXISTS linked_app_id integer`,
  );
  await db.execute(
    sql`ALTER TABLE blog_posts ADD COLUMN IF NOT EXISTS linked_app_id integer`,
  );
  await db.execute(
    sql`ALTER TABLE apps ADD COLUMN IF NOT EXISTS hero_title text NOT NULL DEFAULT ''`,
  );
  await db.execute(
    sql`ALTER TABLE apps ADD COLUMN IF NOT EXISTS full_description text NOT NULL DEFAULT ''`,
  );
  await db.execute(
    sql`ALTER TABLE apps ADD COLUMN IF NOT EXISTS changelogs_json jsonb NOT NULL DEFAULT '[]'::jsonb`,
  );
  await db.execute(
    sql`ALTER TABLE apps ADD COLUMN IF NOT EXISTS privacy_policy text NOT NULL DEFAULT ''`,
  );
  await db.execute(
    sql`ALTER TABLE apps ADD COLUMN IF NOT EXISTS data_deletion_info text NOT NULL DEFAULT ''`,
  );
  await db.execute(
    sql`ALTER TABLE apps ADD COLUMN IF NOT EXISTS support_email text NOT NULL DEFAULT ''`,
  );
  await db.execute(
    sql`ALTER TABLE apps ADD COLUMN IF NOT EXISTS linked_page_slug text NOT NULL DEFAULT ''`,
  );
  await db.execute(
    sql`ALTER TABLE apps ADD COLUMN IF NOT EXISTS video_url text NOT NULL DEFAULT ''`,
  );
  await db.execute(
    sql`ALTER TABLE apps ADD COLUMN IF NOT EXISTS feature_image_url text NOT NULL DEFAULT ''`,
  );
  await db.execute(
    sql`ALTER TABLE apps ADD COLUMN IF NOT EXISTS privacy_enabled boolean NOT NULL DEFAULT false`,
  );
  await db.execute(
    sql`ALTER TABLE apps ADD COLUMN IF NOT EXISTS privacy_slug text NOT NULL DEFAULT 'privacy'`,
  );
  await db.execute(
    sql`ALTER TABLE apps ADD COLUMN IF NOT EXISTS data_deletion_enabled boolean NOT NULL DEFAULT false`,
  );
  await db.execute(
    sql`ALTER TABLE apps ADD COLUMN IF NOT EXISTS data_deletion_slug text NOT NULL DEFAULT 'delete-account'`,
  );
  await db.execute(
    sql`ALTER TABLE site_settings ADD COLUMN IF NOT EXISTS app_ads_txt text NOT NULL DEFAULT ''`,
  );
  await db.execute(
    sql`ALTER TABLE site_settings ADD COLUMN IF NOT EXISTS ads_txt text NOT NULL DEFAULT ''`,
  );
  await db.execute(
    sql`ALTER TABLE site_settings ADD COLUMN IF NOT EXISTS robots_txt text NOT NULL DEFAULT ''`,
  );
  await db.execute(
    sql`ALTER TABLE site_settings ADD COLUMN IF NOT EXISTS waitlist_visible boolean NOT NULL DEFAULT true`,
  );
  await db.execute(
    sql`ALTER TABLE site_settings ADD COLUMN IF NOT EXISTS apps_waitlist_visible boolean NOT NULL DEFAULT true`,
  );
  await db.execute(
    sql`ALTER TABLE site_settings ADD COLUMN IF NOT EXISTS admin_ips_json jsonb NOT NULL DEFAULT '[]'::jsonb`,
  );
  await db.execute(
    sql`ALTER TABLE site_settings ADD COLUMN IF NOT EXISTS saved_categories_json jsonb NOT NULL DEFAULT '[]'::jsonb`,
  );
  await db.execute(
    sql`ALTER TABLE site_visits ADD COLUMN IF NOT EXISTS ip_address text`,
  );
  await db.execute(
    sql`ALTER TABLE site_visits ADD COLUMN IF NOT EXISTS device_type text`,
  );
  await db.execute(
    sql`ALTER TABLE site_visits ADD COLUMN IF NOT EXISTS browser text`,
  );
  await db.execute(
    sql`ALTER TABLE site_visits ADD COLUMN IF NOT EXISTS country text`,
  );
  await db.execute(
    sql`ALTER TABLE site_settings ADD COLUMN IF NOT EXISTS notification_settings_json jsonb`,
  );
  await db.execute(
    sql`ALTER TABLE site_settings ADD COLUMN IF NOT EXISTS about_us_json jsonb`,
  );
  await db.execute(
    sql`ALTER TABLE hero_settings ADD COLUMN IF NOT EXISTS floating_card_app_id integer`,
  );
  await db.execute(
    sql`ALTER TABLE offer_settings ADD COLUMN IF NOT EXISTS app_id integer`,
  );
  await db.execute(
    sql`ALTER TABLE users ADD COLUMN IF NOT EXISTS avatar_url text`,
  );
  await db.execute(
    sql`ALTER TABLE upcoming_apps ADD COLUMN IF NOT EXISTS linked_app_id integer`,
  );
  await db.execute(
    sql`CREATE TABLE IF NOT EXISTS app_download_clicks (
      id serial PRIMARY KEY,
      app_id integer NOT NULL,
      app_slug text NOT NULL,
      app_name text NOT NULL,
      store_label text NOT NULL,
      store_key text NOT NULL,
      target_url text NOT NULL,
      source_path text NOT NULL DEFAULT '/',
      ip_address text,
      device_type text,
      browser text,
      country text,
      clicked_at timestamp NOT NULL DEFAULT now()
    )`,
  );
  await db.execute(
    sql`CREATE TABLE IF NOT EXISTS beta_subscribers (
      id serial PRIMARY KEY,
      email text NOT NULL,
      name text NOT NULL DEFAULT '',
      upcoming_app_id integer,
      app_name text NOT NULL DEFAULT '',
      platform text NOT NULL DEFAULT 'Android',
      created_at timestamp NOT NULL DEFAULT now()
    )`,
  );
  await db.execute(
    sql`CREATE TABLE IF NOT EXISTS url_redirects (
      id serial PRIMARY KEY,
      from_path text NOT NULL UNIQUE,
      to_path text NOT NULL,
      status_code integer NOT NULL DEFAULT 301,
      hits integer NOT NULL DEFAULT 0,
      created_at timestamp NOT NULL DEFAULT now()
    )`,
  );
  await db.execute(
    sql`CREATE TABLE IF NOT EXISTS ai_providers (
      id serial PRIMARY KEY,
      slug text NOT NULL UNIQUE,
      name text NOT NULL,
      provider_type text NOT NULL DEFAULT 'openai_compatible',
      base_url text NOT NULL DEFAULT '',
      enabled boolean NOT NULL DEFAULT true,
      is_default boolean NOT NULL DEFAULT false,
      priority integer NOT NULL DEFAULT 10,
      default_light_model text NOT NULL,
      default_standard_model text NOT NULL,
      default_advanced_model text NOT NULL,
      models_json jsonb NOT NULL DEFAULT '[]'::jsonb,
      rate_limit_rpm integer NOT NULL DEFAULT 30,
      status text NOT NULL DEFAULT 'ready',
      last_error text,
      created_at timestamp NOT NULL DEFAULT now(),
      updated_at timestamp NOT NULL DEFAULT now()
    )`,
  );
  await db.execute(
    sql`CREATE TABLE IF NOT EXISTS ai_credentials (
      id serial PRIMARY KEY,
      provider_id integer NOT NULL REFERENCES ai_providers(id) ON DELETE CASCADE,
      label text NOT NULL,
      encrypted_api_key text NOT NULL,
      key_iv text NOT NULL,
      key_auth_tag text NOT NULL,
      key_last4 text NOT NULL,
      enabled boolean NOT NULL DEFAULT true,
      priority integer NOT NULL DEFAULT 1,
      daily_token_limit integer NOT NULL DEFAULT 250000,
      tokens_used_today integer NOT NULL DEFAULT 0,
      last_reset_date text NOT NULL DEFAULT '',
      error_count integer NOT NULL DEFAULT 0,
      cooldown_until timestamp,
      last_used_at timestamp,
      last_error text,
      created_at timestamp NOT NULL DEFAULT now(),
      updated_at timestamp NOT NULL DEFAULT now()
    )`,
  );
  await db.execute(
    sql`CREATE TABLE IF NOT EXISTS ai_usage_logs (
      id serial PRIMARY KEY,
      provider_slug text NOT NULL,
      credential_id integer,
      model text NOT NULL,
      task_type text NOT NULL,
      complexity text NOT NULL DEFAULT 'light',
      prompt_tokens integer NOT NULL DEFAULT 0,
      completion_tokens integer NOT NULL DEFAULT 0,
      total_tokens integer NOT NULL DEFAULT 0,
      estimated_cost_usd text NOT NULL DEFAULT '0.000000',
      cached boolean NOT NULL DEFAULT false,
      latency_ms integer NOT NULL DEFAULT 0,
      status text NOT NULL DEFAULT 'success',
      error_message text,
      created_at timestamp NOT NULL DEFAULT now()
    )`,
  );
  await db.execute(
    sql`CREATE TABLE IF NOT EXISTS ai_cache_entries (
      id serial PRIMARY KEY,
      cache_key text NOT NULL UNIQUE,
      task_type text NOT NULL,
      content_hash text NOT NULL,
      model text NOT NULL,
      response_text text NOT NULL,
      prompt_tokens_saved integer NOT NULL DEFAULT 0,
      hits integer NOT NULL DEFAULT 0,
      expires_at timestamp NOT NULL,
      created_at timestamp NOT NULL DEFAULT now()
    )`,
  );
  await db.execute(
    sql`CREATE TABLE IF NOT EXISTS seo_audit_reports (
      id serial PRIMARY KEY,
      overall_score integer NOT NULL DEFAULT 0,
      analyzed_count integer NOT NULL DEFAULT 0,
      critical_count integer NOT NULL DEFAULT 0,
      warning_count integer NOT NULL DEFAULT 0,
      passed_count integer NOT NULL DEFAULT 0,
      duplicate_titles_count integer NOT NULL DEFAULT 0,
      duplicate_descriptions_count integer NOT NULL DEFAULT 0,
      robots_status text NOT NULL DEFAULT 'ok',
      sitemap_status text NOT NULL DEFAULT 'ok',
      structured_data_status text NOT NULL DEFAULT 'ok',
      summary_json jsonb NOT NULL DEFAULT '{}'::jsonb,
      created_at timestamp NOT NULL DEFAULT now()
    )`,
  );
  await db.execute(
    sql`CREATE TABLE IF NOT EXISTS page_seo_scores (
      id serial PRIMARY KEY,
      report_id integer NOT NULL REFERENCES seo_audit_reports(id) ON DELETE CASCADE,
      entity_type text NOT NULL,
      entity_id integer,
      url text NOT NULL,
      title text NOT NULL,
      score integer NOT NULL DEFAULT 0,
      word_count integer NOT NULL DEFAULT 0,
      focus_keyword text NOT NULL DEFAULT '',
      keyword_density text NOT NULL DEFAULT '0.0%',
      meta_title_length integer NOT NULL DEFAULT 0,
      meta_description_length integer NOT NULL DEFAULT 0,
      h1_count integer NOT NULL DEFAULT 0,
      h2_count integer NOT NULL DEFAULT 0,
      missing_alt_count integer NOT NULL DEFAULT 0,
      internal_links_count integer NOT NULL DEFAULT 0,
      has_canonical boolean NOT NULL DEFAULT true,
      has_og_tags boolean NOT NULL DEFAULT true,
      has_schema boolean NOT NULL DEFAULT true,
      is_thin_content boolean NOT NULL DEFAULT false,
      is_outdated boolean NOT NULL DEFAULT false,
      issues_json jsonb NOT NULL DEFAULT '[]'::jsonb,
      recommendations_json jsonb NOT NULL DEFAULT '[]'::jsonb,
      ai_enhanced boolean NOT NULL DEFAULT false,
      content_hash text NOT NULL DEFAULT '',
      updated_at timestamp NOT NULL DEFAULT now()
    )`,
  );
  await db.execute(
    sql`CREATE TABLE IF NOT EXISTS ai_recommendations (
      id serial PRIMARY KEY,
      category text NOT NULL,
      title text NOT NULL,
      reason text NOT NULL,
      seo_benefit text NOT NULL,
      priority text NOT NULL DEFAULT 'medium',
      suggested_action text NOT NULL,
      keywords_json jsonb NOT NULL DEFAULT '[]'::jsonb,
      related_content_json jsonb NOT NULL DEFAULT '[]'::jsonb,
      status text NOT NULL DEFAULT 'open',
      source text NOT NULL DEFAULT 'deterministic',
      created_at timestamp NOT NULL DEFAULT now(),
      updated_at timestamp NOT NULL DEFAULT now()
    )`,
  );
  await db.execute(
    sql`CREATE TABLE IF NOT EXISTS ai_blog_ideas (
      id serial PRIMARY KEY,
      title text NOT NULL,
      focus_keyword text NOT NULL,
      secondary_keywords_json jsonb NOT NULL DEFAULT '[]'::jsonb,
      search_intent text NOT NULL DEFAULT 'informational',
      suggested_category text NOT NULL DEFAULT 'Guides',
      slug text NOT NULL,
      meta_description text NOT NULL,
      headings_json jsonb NOT NULL DEFAULT '[]'::jsonb,
      outline_json jsonb NOT NULL DEFAULT '[]'::jsonb,
      related_internal_links_json jsonb NOT NULL DEFAULT '[]'::jsonb,
      why_publish text NOT NULL,
      trend_relevance text NOT NULL DEFAULT '',
      trend_source text NOT NULL DEFAULT 'site_content_analysis',
      is_verified_trend boolean NOT NULL DEFAULT false,
      opportunity_score integer NOT NULL DEFAULT 70,
      is_favorite boolean NOT NULL DEFAULT false,
      status text NOT NULL DEFAULT 'idea',
      draft_post_id integer,
      created_at timestamp NOT NULL DEFAULT now()
    )`,
  );
  await db.execute(
    sql`CREATE TABLE IF NOT EXISTS website_health_reports (
      id serial PRIMARY KEY,
      health_score integer NOT NULL DEFAULT 100,
      security_score integer NOT NULL DEFAULT 100,
      uptime_status text NOT NULL DEFAULT 'healthy',
      avg_response_ms integer NOT NULL DEFAULT 0,
      db_latency_ms integer NOT NULL DEFAULT 0,
      broken_links_count integer NOT NULL DEFAULT 0,
      http_errors_count integer NOT NULL DEFAULT 0,
      missing_meta_count integer NOT NULL DEFAULT 0,
      outdated_deps_count integer NOT NULL DEFAULT 0,
      checks_json jsonb NOT NULL DEFAULT '[]'::jsonb,
      created_at timestamp NOT NULL DEFAULT now()
    )`,
  );
  await db.execute(
    sql`CREATE TABLE IF NOT EXISTS security_alerts (
      id serial PRIMARY KEY,
      severity text NOT NULL DEFAULT 'medium',
      category text NOT NULL,
      title text NOT NULL,
      description text NOT NULL,
      recommended_fix text NOT NULL,
      requires_approval boolean NOT NULL DEFAULT true,
      status text NOT NULL DEFAULT 'open',
      resolved_by text,
      created_at timestamp NOT NULL DEFAULT now(),
      updated_at timestamp NOT NULL DEFAULT now()
    )`,
  );
  await db.execute(
    sql`CREATE TABLE IF NOT EXISTS ai_activity_logs (
      id serial PRIMARY KEY,
      actor_user_id integer,
      actor_email text NOT NULL DEFAULT 'system',
      action text NOT NULL,
      task_type text NOT NULL,
      summary text NOT NULL,
      status text NOT NULL DEFAULT 'success',
      tokens_used integer NOT NULL DEFAULT 0,
      metadata_json jsonb NOT NULL DEFAULT '{}'::jsonb,
      created_at timestamp NOT NULL DEFAULT now()
    )`,
  );
  await db.execute(
    sql`CREATE TABLE IF NOT EXISTS ai_settings (
      id serial PRIMARY KEY,
      default_provider_slug text NOT NULL DEFAULT 'gemini',
      fallback_order_json jsonb NOT NULL DEFAULT '["gemini","groq","cerebras","sambanova","mistral","github-models","huggingface","openrouter","cohere","nvidia-nim","zhipu"]'::jsonb,
      task_models_json jsonb NOT NULL DEFAULT '{}'::jsonb,
      daily_token_budget integer NOT NULL DEFAULT 150000,
      monthly_cost_budget_usd text NOT NULL DEFAULT '15.00',
      max_response_tokens integer NOT NULL DEFAULT 1200,
      cache_ttl_minutes integer NOT NULL DEFAULT 720,
      dedupe_window_seconds integer NOT NULL DEFAULT 60,
      enable_ai_for_simple_tasks boolean NOT NULL DEFAULT false,
      automation_config_json jsonb NOT NULL DEFAULT '{}'::jsonb,
      updated_at timestamp NOT NULL DEFAULT now()
    )`,
  );
  await db.execute(
    sql`CREATE TABLE IF NOT EXISTS ai_tasks (
      id serial PRIMARY KEY,
      task_key text NOT NULL,
      idempotency_key text NOT NULL UNIQUE,
      task_type text NOT NULL,
      title text NOT NULL,
      original_prompt text NOT NULL DEFAULT '',
      optimized_prompt text NOT NULL DEFAULT '',
      selected_provider_slug text NOT NULL DEFAULT 'gemini',
      selected_model text NOT NULL DEFAULT 'gemini-helium',
      current_provider_slug text NOT NULL DEFAULT 'gemini',
      current_model text NOT NULL DEFAULT 'gemini-helium',
      completed_steps_json jsonb NOT NULL DEFAULT '[]'::jsonb,
      current_step text NOT NULL DEFAULT '',
      remaining_steps_json jsonb NOT NULL DEFAULT '[]'::jsonb,
      output_json jsonb NOT NULL DEFAULT '{}'::jsonb,
      config_json jsonb NOT NULL DEFAULT '{}'::jsonb,
      total_prompt_tokens integer NOT NULL DEFAULT 0,
      total_completion_tokens integer NOT NULL DEFAULT 0,
      total_tokens integer NOT NULL DEFAULT 0,
      estimated_cost_usd text NOT NULL DEFAULT '0.000000',
      retry_count integer NOT NULL DEFAULT 0,
      max_retries integer NOT NULL DEFAULT 3,
      error_history_json jsonb NOT NULL DEFAULT '[]'::jsonb,
      status text NOT NULL DEFAULT 'pending',
      draft_post_id integer,
      actor_email text NOT NULL DEFAULT 'admin',
      created_at timestamp NOT NULL DEFAULT now(),
      updated_at timestamp NOT NULL DEFAULT now()
    )`,
  );
  await db.execute(
    sql`CREATE TABLE IF NOT EXISTS ai_task_checkpoints (
      id serial PRIMARY KEY,
      task_id integer NOT NULL REFERENCES ai_tasks(id) ON DELETE CASCADE,
      step_key text NOT NULL,
      provider_slug text NOT NULL,
      model text NOT NULL,
      content_json jsonb NOT NULL DEFAULT '{}'::jsonb,
      tokens_used integer NOT NULL DEFAULT 0,
      created_at timestamp NOT NULL DEFAULT now()
    )`,
  );
  await db.execute(
    sql`CREATE TABLE IF NOT EXISTS ai_image_prompts (
      id serial PRIMARY KEY,
      post_id integer,
      title text NOT NULL,
      purpose text NOT NULL DEFAULT 'featured_image',
      visual_style text NOT NULL DEFAULT 'Editorial photography',
      aspect_ratio text NOT NULL DEFAULT '16:9',
      source_context text NOT NULL DEFAULT '',
      generated_prompt text NOT NULL DEFAULT '',
      edited_prompt text NOT NULL DEFAULT '',
      provider_slug text NOT NULL DEFAULT 'gemini',
      model text NOT NULL DEFAULT 'gemini-3.1-flash-lite-image',
      image_url text,
      estimated_cost_usd text NOT NULL DEFAULT '0.000000',
      status text NOT NULL DEFAULT 'prompt_ready',
      created_at timestamp NOT NULL DEFAULT now(),
      updated_at timestamp NOT NULL DEFAULT now()
    )`,
  );
  await db.execute(
    sql`CREATE TABLE IF NOT EXISTS ad_units (
      id serial PRIMARY KEY,
      key text NOT NULL UNIQUE,
      name text NOT NULL,
      ad_type text NOT NULL DEFAULT 'html',
      placement text NOT NULL DEFAULT 'post_inline',
      code text NOT NULL DEFAULT '',
      render_mode text NOT NULL DEFAULT 'iframe',
      device_target text NOT NULL DEFAULT 'all',
      enabled boolean NOT NULL DEFAULT true,
      label text NOT NULL DEFAULT 'Advertisement',
      show_label boolean NOT NULL DEFAULT true,
      align text NOT NULL DEFAULT 'center',
      max_width integer NOT NULL DEFAULT 0,
      min_height integer NOT NULL DEFAULT 0,
      notes text NOT NULL DEFAULT '',
      created_at timestamp NOT NULL DEFAULT now(),
      updated_at timestamp NOT NULL DEFAULT now()
    )`,
  );
  await db.execute(
    sql`ALTER TABLE ad_units ADD COLUMN IF NOT EXISTS device_target text NOT NULL DEFAULT 'all'`,
  );
  await db.execute(
    sql`CREATE TABLE IF NOT EXISTS ad_events (
      id serial PRIMARY KEY,
      ad_unit_key text NOT NULL,
      event_type text NOT NULL,
      page_path text NOT NULL DEFAULT '/',
      page_type text NOT NULL DEFAULT 'other',
      device_type text NOT NULL DEFAULT 'desktop',
      created_at timestamp NOT NULL DEFAULT now()
    )`,
  );
  await db.execute(
    sql`CREATE INDEX IF NOT EXISTS idx_ad_events_key_created ON ad_events (ad_unit_key, created_at)`,
  );
  await db.execute(
    sql`CREATE INDEX IF NOT EXISTS idx_ad_events_created ON ad_events (created_at)`,
  );
  const [{ value: siteCount }] = await db.select({ value: count() }).from(siteSettings);
  // Demo content (apps, posts, messages, ...) is inserted ONLY on a brand-new install.
  // Once the site has been initialised, anything the admin deletes must stay deleted.
  const isFirstRun = siteCount === 0;
  if (siteCount === 0) {
    await db.insert(siteSettings).values({
      brandName: 'Thard Studio',
      tagline: 'Discover, explore & enjoy daily!',
      description:
        'Thard Studio creates innovative, user-friendly apps that make everyday life smarter, easier, and enjoyable. Discover, explore & enjoy daily!',
      logoUrl: null,
      seoTitle: 'Thard Studio — Apps That Make Everyday Life Smarter and Easier',
      seoDescription:
        'Thard Studio creates innovative, user-friendly apps that make everyday life smarter, easier, and enjoyable. Discover, explore & enjoy daily!',
      navLinksJson: [
        { label: 'Our apps', href: '#apps' },
        { label: 'How we work', href: '#how-we-work' },
        { label: 'Services', href: '#services' },
        { label: 'Pricing', href: '#pricing' },
        { label: 'FAQ', href: '#faq' },
        { label: 'Blog', href: '/blog' },
      ],
      footerLinksJson: [
        {
          title: 'Apps',
          links: [
            { label: 'PulseDaily', href: '#apps' },
            { label: 'SpendWise', href: '#apps' },
            { label: 'CalmNotes', href: '#apps' },
            { label: 'SleepTide', href: '#apps' },
          ],
        },
        {
          title: 'Studio',
          links: [
            { label: 'About Us', href: '/about' },
            { label: 'How we work', href: '#how-we-work' },
            { label: 'Services', href: '#services' },
            { label: 'Pricing', href: '#pricing' },
            { label: 'Blog', href: '/blog' },
          ],
        },
        {
          title: 'Connect',
          links: [
            { label: 'Contact us', href: '#contact' },
            { label: 'FAQ', href: '#faq' },
            { label: 'Privacy Policy', href: '/privacy-policy' },
          ],
        },
      ],
      socialLinksJson: [
        { platform: 'X', url: 'https://x.com/thardstudio' },
        { platform: 'Instagram', url: 'https://instagram.com/thardstudio' },
        { platform: 'GitHub', url: 'https://github.com/thardstudio' },
        { platform: 'LinkedIn', url: 'https://linkedin.com/company/thardstudio' },
      ],
      pricingVisible: true,
      headerConfigJson: DEFAULT_HEADER_CONFIG,
      footerConfigJson: DEFAULT_FOOTER_CONFIG,
      privacyPolicyJson: DEFAULT_PRIVACY_POLICY,
      aboutUsJson: DEFAULT_ABOUT_US,
      appAdsTxt: '',
    });
  } else {
    const [existingSite] = await db.select().from(siteSettings).limit(1);
    if (existingSite) {
      const updates: Partial<typeof siteSettings.$inferInsert> = {};
      if (!existingSite.headerConfigJson) updates.headerConfigJson = DEFAULT_HEADER_CONFIG;
      if (!existingSite.footerConfigJson) updates.footerConfigJson = DEFAULT_FOOTER_CONFIG;
      if (!existingSite.privacyPolicyJson) updates.privacyPolicyJson = DEFAULT_PRIVACY_POLICY;
      if (!existingSite.aboutUsJson) updates.aboutUsJson = DEFAULT_ABOUT_US;

      let nextFooterCols = existingSite.footerLinksJson;
      const hasPrivacyInFooter = nextFooterCols.some((g) =>
        g.links.some((l) => l.href === '/privacy-policy' || l.href === '/privacy'),
      );
      if (!hasPrivacyInFooter && nextFooterCols.length > 0) {
        nextFooterCols = nextFooterCols.map((col, idx) =>
          idx === nextFooterCols.length - 1
            ? {
                ...col,
                links: [...col.links, { label: 'Privacy Policy', href: '/privacy-policy' }],
              }
            : col,
        );
        updates.footerLinksJson = nextFooterCols;
      }

      const hasAboutInFooter = nextFooterCols.some((g) =>
        g.links.some((l) => l.href === '/about' || l.href === '/about-us'),
      );
      if (!hasAboutInFooter && nextFooterCols.length > 0) {
        const studioIdx = nextFooterCols.findIndex((g) => g.title.trim().toLowerCase() === 'studio');
        const targetIdx = studioIdx >= 0 ? studioIdx : nextFooterCols.length > 1 ? 1 : 0;
        nextFooterCols = nextFooterCols.map((col, idx) =>
          idx === targetIdx
            ? {
                ...col,
                links: [{ label: 'About Us', href: '/about' }, ...col.links],
              }
            : col,
        );
        updates.footerLinksJson = nextFooterCols;
      }

      if (Object.keys(updates).length > 0) {
        const { eq } = await import('drizzle-orm');
        await db
          .update(siteSettings)
          .set({ ...updates, updatedAt: new Date() })
          .where(eq(siteSettings.id, existingSite.id));
      }
    }
  }

  const [{ value: heroCount }] = await db.select({ value: count() }).from(heroSettings);
  if (heroCount === 0) {
    await db.insert(heroSettings).values({
      line1: 'Apps that make',
      line2Gradient: 'everyday life',
      line3: 'smarter and easier',
      paragraph:
        'Thard Studio creates innovative, user-friendly apps that make everyday life smarter, easier, and enjoyable. Discover, explore & enjoy daily!',
      primaryBtnLabel: 'Explore our apps',
      primaryBtnHref: '#apps',
      secondaryBtnLabel: 'View on Play Store',
      secondaryBtnHref: 'https://play.google.com/store/apps',
      perksJson: ['Free to download', 'No sign-up required', 'Updated regularly'],
      ratingScore: '5.0 / 5.0',
      ratingLabel: 'Loved by our users',
      phoneAppName: 'PulseDaily',
      phoneStatLabel: 'Daily Momentum',
      phoneStatValue: '94%',
      phoneItemsJson: [
        { title: 'Morning focus sprint', subtitle: '08:30 · Completed', metric: '45m' },
        { title: 'Hydration & walk', subtitle: '12:15 · On track', metric: '6/8' },
        { title: 'Evening journal', subtitle: '21:00 · Scheduled', metric: '10m' },
      ],
      floatingCardAppId: null,
      floatingCardAppName: 'CalmNotes',
      floatingCardText:
        'Organize groceries, ideas, and daily reminders in one calm space.',
    });
  }

  const [{ value: offerCount }] = await db.select({ value: count() }).from(offerSettings);
  if (offerCount === 0) {
    const endsAt = new Date(Date.now() + 14 * 24 * 60 * 60 * 1000);
    await db.insert(offerSettings).values({
      enabled: true,
      appId: null,
      text: 'PulseDaily 2.4 just launched with interactive lock-screen widgets and offline sync',
      linkLabel: 'Get the app',
      linkHref: '#apps',
      endsAt,
    });
  }

  const [{ value: appsCount }] = await db.select({ value: count() }).from(apps);
  if (isFirstRun && appsCount === 0) {
    await db.insert(apps).values([
      {
        name: 'PulseDaily',
        slug: 'pulsedaily',
        category: 'Habits & Focus',
        shortDescription:
          'Build lasting routines with gentle reminders, streak protection, and calm daily planning.',
        fullDescription:
          'PulseDaily helps you turn small daily intentions into effortless routines—without loud alarms or manipulative streaks.\n\n- **Zero forced account**: Start tracking habits in seconds directly on your device.\n- **Interactive lock-screen widgets**: Check off morning routines with one tap.\n- **Offline-first privacy**: All routines remain yours and sync only when you choose.',
        iconKey: 'flame',
        iconUrl: null,
        accentColor: '#7c3aed',
        screenshotsJson: ['/src/assets/images/app_showcase_screens_1797594593048.jpg'],
        changelogsJson: [
          {
            version: 'v2.4.0',
            releaseDate: '2026-05-01',
            notes: 'Added interactive lock-screen widgets, faster offline sync, and smoother weekly habit insights.',
          },
        ],
        appStoreUrl: 'https://apps.apple.com',
        playStoreUrl: 'https://play.google.com',
        supportEmail: 'support@thardstudio.com',
        featuredInHero: true,
        sortOrder: 1,
      },
      {
        name: 'SpendWise',
        slug: 'spendwise',
        category: 'Personal Finance',
        shortDescription:
          'Track everyday expenses in two taps with instant category budgets and zero bank logins.',
        iconKey: 'wallet',
        iconUrl: null,
        accentColor: '#f58a4f',
        screenshotsJson: ['/src/assets/images/app_showcase_screens_1797594593048.jpg'],
        appStoreUrl: 'https://apps.apple.com',
        playStoreUrl: 'https://play.google.com',
        featuredInHero: true,
        sortOrder: 2,
      },
      {
        name: 'CalmNotes',
        slug: 'calmnotes',
        category: 'Notes & Lists',
        shortDescription:
          'Capture quick thoughts, checklists, and voice memos in an uncluttered workspace.',
        iconKey: 'notebook',
        iconUrl: null,
        accentColor: '#db2777',
        screenshotsJson: ['/src/assets/images/app_showcase_screens_1797594593048.jpg'],
        appStoreUrl: 'https://apps.apple.com',
        playStoreUrl: 'https://play.google.com',
        featuredInHero: true,
        sortOrder: 3,
      },
      {
        name: 'SleepTide',
        slug: 'sleeptide',
        category: 'Wellness & Audio',
        shortDescription:
          'Blend spatial rain, warm ambient tones, and gentle wake-up chimes for deeper rest.',
        iconKey: 'moon',
        iconUrl: null,
        accentColor: '#4f46e5',
        screenshotsJson: ['/src/assets/images/app_showcase_screens_1797594593048.jpg'],
        appStoreUrl: 'https://apps.apple.com',
        playStoreUrl: 'https://play.google.com',
        featuredInHero: true,
        sortOrder: 4,
      },
    ]);
  }

  const [{ value: upcomingCount }] = await db.select({ value: count() }).from(upcomingApps);
  if (isFirstRun && upcomingCount === 0) {
    await db.insert(upcomingApps).values([
      {
        linkedAppId: null,
        name: 'FocusLoop',
        slug: 'focusloop',
        tagline:
          'Pomodoro timer and ambient noise blocks built for distraction-free study sessions.',
        testingStage: 'Closed Testing',
        platform: 'Android · Google Play',
        iconKey: 'zap',
        iconUrl: null,
        accentColor: '#7c3aed',
        targetRelease: 'Coming Q2',
        spotsNote: '35 of 100 tester seats open',
        ctaLabel: 'Join Closed Test',
        ctaUrl: '#contact',
        googleGroupLabel: '1. Join Google Group',
        googleGroupUrl: 'https://groups.google.com',
        playStoreLabel: '2. Open Play Store Link',
        playStoreUrl: 'https://play.google.com/apps/testing',
        popupNote:
          'First join the Google Group using your Play Store email, then tap the Play Store link to opt in and download.',
        visible: true,
        sortOrder: 1,
      },
      {
        linkedAppId: null,
        name: 'DayBrief',
        slug: 'daybrief',
        tagline:
          'A calm morning digest pairing your calendar events with three daily priorities.',
        testingStage: 'Private Beta',
        platform: 'Android · Google Play',
        iconKey: 'calendar',
        iconUrl: null,
        accentColor: '#f58a4f',
        targetRelease: 'Beta Wave 2',
        spotsNote: 'Invite access via Google Group',
        ctaLabel: 'Join Closed Test',
        ctaUrl: '#contact',
        googleGroupLabel: '1. Join Google Group',
        googleGroupUrl: 'https://groups.google.com',
        playStoreLabel: '2. Open Play Store Link',
        playStoreUrl: 'https://play.google.com/apps/testing',
        popupNote:
          'Join the closed tester Google Group first, then use the Play Store link to become a tester and download.',
        visible: true,
        sortOrder: 2,
      },
    ]);
  }

  const [{ value: secCount }] = await db.select({ value: count() }).from(sectionsItems);
  if (isFirstRun && secCount === 0) {
    await db.insert(sectionsItems).values([
      {
        sectionType: 'how_we_work',
        stepLabel: '01',
        title: 'Everyday Idea & Research',
        description:
          'We start by observing real daily friction—the tiny routines people repeat every morning and evening—and strip away everything unnecessary.',
        iconKey: 'lightbulb',
        sortOrder: 1,
      },
      {
        sectionType: 'how_we_work',
        stepLabel: '02',
        title: 'Crafted Design & Native Build',
        description:
          'Every gesture, micro-interaction, and typography scale is prototyped on real phones before writing fast, privacy-first iOS and Android code.',
        iconKey: 'layers',
        sortOrder: 2,
      },
      {
        sectionType: 'how_we_work',
        stepLabel: '03',
        title: 'Launch, Listen & Polish',
        description:
          'Shipping is only day one. We ship thoughtful updates every month shaped directly by community feedback and real-world usage.',
        iconKey: 'rocket',
        sortOrder: 3,
      },
      {
        sectionType: 'services',
        stepLabel: '01',
        title: 'Product & App UI/UX Design',
        description:
          'End-to-end mobile interface systems, interactive prototypes, and Apple/Google store visual kits tailored for high retention.',
        iconKey: 'palette',
        sortOrder: 1,
      },
      {
        sectionType: 'services',
        stepLabel: '02',
        title: 'iOS & Android Development',
        description:
          'Smooth 60fps native and cross-platform apps with offline-first storage, clean APIs, and App Store / Play Store submission.',
        iconKey: 'smartphone',
        sortOrder: 2,
      },
      {
        sectionType: 'services',
        stepLabel: '03',
        title: 'Maintenance & Continuous Care',
        description:
          'OS compatibility updates, performance tuning, analytics insights, and rapid feature iterations for growing product teams.',
        iconKey: 'shield',
        sortOrder: 3,
      },
      {
        sectionType: 'faq',
        stepLabel: null,
        title: 'Are Thard Studio apps free to download and use?',
        description:
          'Yes! Every Thard Studio consumer app is free to download on both the App Store and Google Play, with core daily features available right away—no forced sign-up required.',
        iconKey: null,
        sortOrder: 1,
      },
      {
        sectionType: 'faq',
        stepLabel: null,
        title: 'Do I need to create an account to use your apps?',
        description:
          'No. We design our apps to work immediately on your device so you can start tracking habits, notes, or budgets within seconds.',
        iconKey: null,
        sortOrder: 2,
      },
      {
        sectionType: 'faq',
        stepLabel: null,
        title: 'Can teams hire Thard Studio to design and build a custom app?',
        description:
          'Yes. Alongside our flagship consumer apps, we partner with founders and growing brands to design, engineer, and maintain iOS and Android products.',
        iconKey: null,
        sortOrder: 3,
      },
      {
        sectionType: 'faq',
        stepLabel: null,
        title: 'How often do you release updates?',
        description:
          'We ship quality improvements and new features regularly—typically every 2 to 4 weeks—based directly on user feedback.',
        iconKey: null,
        sortOrder: 4,
      },
      {
        sectionType: 'faq',
        stepLabel: null,
        title: 'How do you handle user privacy?',
        description:
          'Your data belongs to you. We never sell personal data, keep cloud sync optional, and store sensitive entries locally or encrypted in transit.',
        iconKey: null,
        sortOrder: 5,
      },
    ]);
  }

  const [{ value: planCount }] = await db.select({ value: count() }).from(pricingPlans);
  if (isFirstRun && planCount === 0) {
    await db.insert(pricingPlans).values([
      {
        name: 'Design Sprint',
        audience: 'For early-stage ideas & MVPs',
        price: '$2,900',
        period: 'per 2-week sprint',
        description:
          'Rapidly turn a concept into a clickable mobile prototype and developer-ready design system.',
        featuresJson: [
          'Complete iOS & Android UI kit',
          'Interactive Figma prototype',
          'Up to 18 core app screens',
          'App Store icon & visual direction',
        ],
        ctaLabel: 'Book a sprint',
        ctaHref: '#contact',
        highlighted: false,
        sortOrder: 1,
      },
      {
        name: 'Full App Build',
        audience: 'For founders launching v1.0',
        price: '$7,500',
        period: 'per project',
        description:
          'From concept to App Store & Google Play launch with custom backend APIs and analytics.',
        featuresJson: [
          'Everything in Design Sprint',
          'iOS & Android production build',
          'Cloud sync, auth & push notifications',
          'Store submission & launch QA',
        ],
        ctaLabel: 'Start your app',
        ctaHref: '#contact',
        highlighted: true,
        sortOrder: 2,
      },
      {
        name: 'Studio Care',
        audience: 'For live apps scaling daily',
        price: '$2,400',
        period: 'per month',
        description:
          'Dedicated ongoing engineering, OS updates, crash monitoring, and monthly feature releases.',
        featuresJson: [
          'Bi-weekly feature & polish releases',
          'iOS & Android OS upgrade readiness',
          'Performance & crash diagnostics',
          'Priority Slack & email support',
        ],
        ctaLabel: 'Partner with us',
        ctaHref: '#contact',
        highlighted: false,
        sortOrder: 3,
      },
    ]);
  }

  const [{ value: blogCount }] = await db.select({ value: count() }).from(blogPosts);
  if (isFirstRun && blogCount === 0) {
    const now = Date.now();
    await db.insert(blogPosts).values([
      {
        title: 'Why Calm Interfaces Win Daily Habit Apps',
        slug: 'why-calm-interfaces-win-daily-habit-apps',
        category: 'Product Design',
        excerpt:
          'How removing visual clutter, gamified guilt, and mandatory sign-ups helped PulseDaily double 30-day retention.',
        content: JSON.stringify({
          version: 2,
          pageStyle: {
            containerWidth: 'medium',
            headerAlign: 'left',
            pageBg: 'white',
            topPadding: 36,
            bottomPadding: 56,
            blockGap: 22,
            showCover: true,
            coverAspect: '16/10',
            coverRounded: 'xl',
          },
          meta: {
            coverAlt: 'Minimalist wooden desk with smartphone running PulseDaily calm habit tracker',
            labels: ['Guide', 'UX Craft'],
            seoTags: [
              'calm UI design',
              'daily habit app UX',
              'PulseDaily retention',
              'mobile product design',
            ],
            canonicalUrl: '',
            noIndex: false,
          },
          blocks: [
            {
              id: 'blk_p1_intro',
              type: 'text',
              heading: 'Designing for 7:00 AM clarity',
              headingSize: 'lg',
              body: 'Most productivity apps treat every morning like an emergency dashboard. Bright red badges, loud streak warnings, and five-step onboarding wizards create friction before a user has even finished their coffee.\n\nAt **Thard Studio**, we follow a simple principle: *an everyday tool should feel like a quiet desk, not a cockpit*.',
              fontSize: 'base',
              style: {
                textAlign: 'left',
                marginTop: 0,
                marginBottom: 0,
                paddingX: 0,
                paddingY: 0,
                bgColor: 'transparent',
                textColor: '',
                borderRadius: 16,
                border: false,
              },
            },
            {
              id: 'blk_p1_split',
              type: 'image_text',
              heading: 'Three rules we use across every app',
              body: '- **Zero forced sign-up**: Open the app and log your first habit, note, or expense in under three seconds.\n- **Warm, legible hierarchy**: High-contrast typography paired with generous spacing reduces cognitive fatigue.\n- **Gentle feedback loops**: Celebrate consistency without punishing a single missed day.',
              imageUrl: '/src/assets/images/blog_habit_design_1797594592921.jpg',
              alt: 'PulseDaily mobile habit check-in layout on minimalist desk',
              caption: 'PulseDaily morning routine view with low-friction check-ins.',
              layout: 'image-right',
              imageRatio: 40,
              verticalAlign: 'center',
              gap: 24,
              imageRounded: 16,
              style: {
                textAlign: 'left',
                marginTop: 4,
                marginBottom: 4,
                paddingX: 22,
                paddingY: 22,
                bgColor: '#fff9f6',
                textColor: '',
                borderRadius: 20,
                border: true,
              },
            },
            {
              id: 'blk_p1_quote',
              type: 'quote',
              quote:
                'The best mobile utility disappears into your routine—until you realize how much smoother your week feels.',
              author: 'Maya Lin, Lead Product Designer',
              accent: 'orange',
              style: {
                textAlign: 'left',
                marginTop: 4,
                marginBottom: 4,
                paddingX: 0,
                paddingY: 0,
                bgColor: 'transparent',
                textColor: '',
                borderRadius: 16,
                border: false,
              },
            },
            {
              id: 'blk_p1_outro',
              type: 'text',
              heading: 'Why users come back organically',
              headingSize: 'md',
              body: 'When we shipped PulseDaily 2.0 with these principles, organic word-of-mouth referrals jumped immediately because people genuinely enjoyed opening the app each morning.',
              fontSize: 'base',
              style: {
                textAlign: 'left',
                marginTop: 0,
                marginBottom: 0,
                paddingX: 0,
                paddingY: 0,
                bgColor: 'transparent',
                textColor: '',
                borderRadius: 16,
                border: false,
              },
            },
          ],
        }),
        coverImage: '/src/assets/images/blog_habit_design_1797594592921.jpg',
        authorName: 'Maya Lin',
        authorAvatar: '/src/assets/images/studio_team_avatar_1797594593930.jpg',
        seoTitle: 'Why Calm Interfaces Win Daily Habit Apps | Thard Studio',
        seoDescription:
          'How removing visual clutter and mandatory sign-ups creates higher daily retention in mobile apps.',
        status: 'published',
        publishedAt: new Date(now - 2 * 24 * 60 * 60 * 1000),
      },
      {
        title: 'Inside Our 4-Week Mobile Sketch-to-Store Workflow',
        slug: 'inside-our-4-week-mobile-sketch-to-store-workflow',
        category: 'Engineering',
        excerpt:
          'A behind-the-scenes look at how we take an everyday utility from paper grid sketches to smooth iOS and Android builds.',
        content: JSON.stringify({
          version: 2,
          pageStyle: {
            containerWidth: 'medium',
            headerAlign: 'left',
            pageBg: 'white',
            topPadding: 36,
            bottomPadding: 56,
            blockGap: 22,
            showCover: true,
            coverAspect: '16/10',
            coverRounded: 'xl',
          },
          meta: {
            coverAlt: 'Product designer sketching mobile wireframes and UI flows on grid notebook',
            labels: ['Engineering', 'Workflow'],
            seoTags: [
              'mobile app workflow',
              'iOS and Android development',
              'mobile prototyping',
              'app launch checklist',
            ],
            canonicalUrl: '',
            noIndex: false,
          },
          blocks: [
            {
              id: 'blk_p2_intro',
              type: 'text',
              heading: 'From grid paper to pocket',
              headingSize: 'lg',
              body: 'Every Thard Studio release begins away from code editors. We sketch core flows on grid paper first because paper forces honesty: if a screen feels cramped at marker scale, it will feel overwhelming on a phone.',
              fontSize: 'base',
              style: {
                textAlign: 'left',
                marginTop: 0,
                marginBottom: 0,
                paddingX: 0,
                paddingY: 0,
                bgColor: 'transparent',
                textColor: '',
                borderRadius: 16,
                border: false,
              },
            },
            {
              id: 'blk_p2_split',
              type: 'image_text',
              heading: 'Week-by-week shipping rhythm',
              body: '1. **Week 1 — Core loop**: Define the single action users repeat daily and strip secondary tabs.\n2. **Week 2 — Tactile prototype**: Test thumb reachability, gesture physics, and dark/light surface balance on physical devices.\n3. **Week 3 — Offline-first build**: Implement local persistence first so taps feel instant even on subway rides.\n4. **Week 4 — Store polish**: Craft clear screenshots, accessibility labels, and reduced-motion fallbacks.',
              imageUrl: '/src/assets/images/blog_mobile_craft_1797594592096.jpg',
              alt: 'Designer refining mobile screen flows on studio desk',
              caption: 'Wireframe validation before native implementation.',
              layout: 'image-left',
              imageRatio: 40,
              verticalAlign: 'center',
              gap: 24,
              imageRounded: 16,
              style: {
                textAlign: 'left',
                marginTop: 4,
                marginBottom: 4,
                paddingX: 22,
                paddingY: 22,
                bgColor: '#f5f3ff',
                textColor: '',
                borderRadius: 20,
                border: true,
              },
            },
            {
              id: 'blk_p2_cta',
              type: 'cta',
              title: 'Want us to build your next mobile app?',
              description:
                'Explore our transparent 2-week Design Sprint and Full App Build studio packages.',
              buttonLabel: 'Explore Studio Services',
              buttonUrl: '/#pricing',
              buttonAlign: 'left',
              style: {
                textAlign: 'left',
                marginTop: 4,
                marginBottom: 0,
                paddingX: 24,
                paddingY: 22,
                bgColor: '#f8fafc',
                textColor: '',
                borderRadius: 20,
                border: true,
              },
            },
          ],
        }),
        coverImage: '/src/assets/images/blog_mobile_craft_1797594592096.jpg',
        authorName: 'Maya Lin',
        authorAvatar: '/src/assets/images/studio_team_avatar_1797594593930.jpg',
        seoTitle: 'Inside Our 4-Week Mobile Sketch-to-Store Workflow | Thard Studio',
        seoDescription:
          'See how Thard Studio takes mobile apps from early wireframes to polished iOS and Android releases.',
        status: 'published',
        publishedAt: new Date(now - 6 * 24 * 60 * 60 * 1000),
      },
      {
        title: 'Crafting Tactile Audio & Focus Timers in SleepTide',
        slug: 'crafting-tactile-audio-and-focus-timers-in-sleeptide',
        category: 'Studio News',
        excerpt:
          'How subtle ambient soundscapes and warm visual pacing help users wind down and focus without screen fatigue.',
        content: JSON.stringify({
          version: 2,
          pageStyle: {
            containerWidth: 'medium',
            headerAlign: 'left',
            pageBg: 'white',
            topPadding: 36,
            bottomPadding: 56,
            blockGap: 22,
            showCover: true,
            coverAspect: '16/10',
            coverRounded: 'xl',
          },
          meta: {
            coverAlt: 'Headphones, espresso cup, and smartphone running SleepTide focus audio',
            labels: ['Android & iOS', 'Release Notes'],
            seoTags: [
              'SleepTide app',
              'ambient focus soundscapes',
              'sleep timer mobile UI',
              'gapless mobile audio',
            ],
            canonicalUrl: '',
            noIndex: false,
          },
          blocks: [
            {
              id: 'blk_p3_intro',
              type: 'text',
              heading: 'Soundscapes built for rest and deep work',
              headingSize: 'lg',
              body: "SleepTide started as an internal experiment: we wanted a sound mixer that didn't blind you at midnight with neon sliders or bury simple rain loops behind subscription popups.",
              fontSize: 'base',
              style: {
                textAlign: 'left',
                marginTop: 0,
                marginBottom: 0,
                paddingX: 0,
                paddingY: 0,
                bgColor: 'transparent',
                textColor: '',
                borderRadius: 16,
                border: false,
              },
            },
            {
              id: 'blk_p3_split',
              type: 'image_text',
              heading: 'Key engineering highlights',
              body: '- **Gapless spatial audio**: Seamless cross-fades with near-zero battery drain.\n- **Warm dim-first UI**: Soft twilight palettes designed for dark bedrooms.\n- **Smart fade-out timers**: Audio gently tapers off over three minutes rather than stopping abruptly.',
              imageUrl: '/src/assets/images/blog_focus_flow_1797594592072.jpg',
              alt: 'SleepTide focus timer and ambient workspace setup',
              caption: 'Designed for calm focus sprints and late-night wind-down.',
              layout: 'image-right',
              imageRatio: 50,
              verticalAlign: 'center',
              gap: 24,
              imageRounded: 16,
              style: {
                textAlign: 'left',
                marginTop: 4,
                marginBottom: 4,
                paddingX: 22,
                paddingY: 22,
                bgColor: '#fff9f6',
                textColor: '',
                borderRadius: 20,
                border: true,
              },
            },
            {
              id: 'blk_p3_closing',
              type: 'text',
              heading: '',
              headingSize: 'md',
              body: 'Discover, explore & enjoy daily—whether you are starting a morning focus sprint or winding down for sleep.',
              fontSize: 'base',
              style: {
                textAlign: 'left',
                marginTop: 0,
                marginBottom: 0,
                paddingX: 0,
                paddingY: 0,
                bgColor: 'transparent',
                textColor: '',
                borderRadius: 16,
                border: false,
              },
            },
          ],
        }),
        coverImage: '/src/assets/images/blog_focus_flow_1797594592072.jpg',
        authorName: 'Maya Lin',
        authorAvatar: '/src/assets/images/studio_team_avatar_1797594593930.jpg',
        seoTitle: 'Crafting Tactile Audio & Focus Timers in SleepTide | Thard Studio',
        seoDescription:
          'Explore the design and engineering behind SleepTide’s gapless ambient audio and restful UI.',
        status: 'published',
        publishedAt: new Date(now - 12 * 24 * 60 * 60 * 1000),
      },
      {
        title: 'What We Learned Launching Four Consumer Apps in One Year',
        slug: 'what-we-learned-launching-four-consumer-apps',
        category: 'Studio News',
        excerpt:
          'Lessons on scope discipline, App Store storytelling, and listening to everyday feedback across our app suite.',
        content: JSON.stringify({
          version: 2,
          pageStyle: {
            containerWidth: 'wide',
            headerAlign: 'left',
            pageBg: 'white',
            topPadding: 36,
            bottomPadding: 56,
            blockGap: 24,
            showCover: true,
            coverAspect: '16/9',
            coverRounded: 'xl',
          },
          meta: {
            coverAlt: 'Thard Studio four mobile app showcase screens side by side',
            labels: ['Case Study', 'App Suite'],
            seoTags: ['mobile app design', 'product craft', 'thard studio', 'consumer apps'],
            canonicalUrl: '',
            noIndex: false,
          },
          blocks: [
            {
              id: 'blk_showcase_intro',
              type: 'text',
              heading: 'Small apps, high craft',
              headingSize: 'lg',
              body: 'Launching **PulseDaily**, **SpendWise**, **CalmNotes**, and **SleepTide** taught us that users reward focus over feature sprawl. Each app solves one slice of daily life cleanly—and that clarity makes every update faster to ship.',
              fontSize: 'lg',
              style: {
                textAlign: 'left',
                marginTop: 0,
                marginBottom: 4,
                paddingX: 0,
                paddingY: 0,
                bgColor: 'transparent',
                textColor: '',
                borderRadius: 16,
                border: false,
              },
            },
            {
              id: 'blk_showcase_split_1',
              type: 'image_text',
              heading: '1. Pair visuals cleanly with your story',
              body: 'Instead of stacking every image above a wall of text, pairing a focused screenshot or studio photo beside concise takeaways keeps readers engaged across mobile and desktop screens.\n\n- **40% / 60% split layout** with middle alignment\n- **Warm studio surface** with 24px internal padding',
              imageUrl: '/src/assets/images/blog_habit_design_1797594592921.jpg',
              alt: 'Daily habit app interface design',
              caption: 'Calm daily overview screen from PulseDaily.',
              layout: 'image-left',
              imageRatio: 40,
              verticalAlign: 'center',
              gap: 24,
              imageRounded: 16,
              style: {
                textAlign: 'left',
                marginTop: 4,
                marginBottom: 4,
                paddingX: 24,
                paddingY: 24,
                bgColor: '#fff9f6',
                textColor: '',
                borderRadius: 22,
                border: true,
              },
            },
            {
              id: 'blk_showcase_split_2',
              type: 'image_text',
              heading: '2. Flip image placement to build rhythm',
              body: 'Alternating image placement from left to right gives long-form updates natural visual pacing. Every block lets you control **margin**, **padding**, **alignment**, and **background color** independently.',
              imageUrl: '/src/assets/images/blog_mobile_craft_1797594592096.jpg',
              alt: 'Mobile engineering workflow sketches',
              caption: 'Sketch-to-store iteration notes.',
              layout: 'image-right',
              imageRatio: 50,
              verticalAlign: 'center',
              gap: 24,
              imageRounded: 16,
              style: {
                textAlign: 'left',
                marginTop: 4,
                marginBottom: 4,
                paddingX: 24,
                paddingY: 24,
                bgColor: '#f5f3ff',
                textColor: '',
                borderRadius: 22,
                border: true,
              },
            },
            {
              id: 'blk_showcase_quote',
              type: 'quote',
              quote:
                'Clarity isn’t just what you include on a screen—it’s the breathing room and rhythm around every idea.',
              author: 'Maya Lin, Lead Product Designer',
              accent: 'orange',
              style: {
                textAlign: 'center',
                marginTop: 8,
                marginBottom: 8,
                paddingX: 0,
                paddingY: 0,
                bgColor: 'transparent',
                textColor: '',
                borderRadius: 16,
                border: false,
              },
            },
            {
              id: 'blk_showcase_cta',
              type: 'cta',
              title: 'Try our apps in daily life',
              description:
                'Explore all four releases or join closed testing for our upcoming utilities.',
              buttonLabel: 'Browse all apps',
              buttonUrl: '/apps',
              buttonAlign: 'center',
              style: {
                textAlign: 'center',
                marginTop: 4,
                marginBottom: 0,
                paddingX: 28,
                paddingY: 28,
                bgColor: '#111827',
                textColor: '',
                borderRadius: 22,
                border: true,
              },
            },
          ],
        }),
        coverImage: '/src/assets/images/app_showcase_screens_1797594593048.jpg',
        authorName: 'Maya Lin',
        authorAvatar: '/src/assets/images/studio_team_avatar_1797594593930.jpg',
        seoTitle: 'What We Learned Launching Four Consumer Apps | Thard Studio',
        seoDescription:
          'Studio lessons on focus, design systems, and shipping user-friendly mobile apps.',
        status: 'published',
        publishedAt: new Date(now - 20 * 24 * 60 * 60 * 1000),
      },
      {
        title: 'Why Offline-First Apps Feel Twice as Fast',
        slug: 'why-offline-first-apps-feel-twice-as-fast',
        category: 'Engineering',
        excerpt:
          'How local persistence and zero-latency gesture feedback keep everyday utilities reliable anywhere.',
        content: JSON.stringify({
          version: 2,
          pageStyle: {
            containerWidth: 'medium',
            headerAlign: 'left',
            pageBg: 'white',
            topPadding: 36,
            bottomPadding: 56,
            blockGap: 22,
            showCover: true,
            coverAspect: '16/10',
            coverRounded: 'xl',
          },
          meta: {
            coverAlt: 'Mobile developer workspace demonstrating fast offline-first app interactions',
            labels: ['Engineering', 'Performance'],
            seoTags: [
              'offline first mobile apps',
              'local storage performance',
              'fast mobile UX',
              'thard studio engineering',
            ],
            canonicalUrl: '',
            noIndex: false,
            showLabelsPublic: false,
            showExcerptPublic: true,
          },
          blocks: [
            {
              id: 'blk_p5_intro',
              type: 'text',
              heading: 'Speed starts before the network',
              headingSize: 'lg',
              body: 'Nothing breaks flow faster than a spinning loader while jotting down a quick expense or habit check-in. Every **Thard Studio** release commits edits locally first and syncs quietly in the background.',
              fontSize: 'base',
              style: {
                textAlign: 'left',
                marginTop: 0,
                marginBottom: 0,
                paddingX: 0,
                paddingY: 0,
                bgColor: 'transparent',
                textColor: '',
                borderRadius: 16,
                border: false,
              },
            },
            {
              id: 'blk_p5_split',
              type: 'image_text',
              heading: 'Built for subways and flights',
              body: '- **Instant cold launch**: Open directly to your active checklist or note.\n- **Conflict-safe sync**: Automatic merges when connectivity returns.\n- **Zero battery spikes**: Batched background updates preserve battery life.',
              imageUrl: '/src/assets/images/blog_habit_design_1797594592921.jpg',
              alt: 'Mobile app working offline cleanly on a studio desk',
              caption: 'Local-first persistence ensures reliable offline performance.',
              layout: 'image-right',
              imageRatio: 40,
              verticalAlign: 'center',
              gap: 24,
              imageRounded: 16,
              fontSize: 'base',
              style: {
                textAlign: 'left',
                marginTop: 4,
                marginBottom: 4,
                paddingX: 22,
                paddingY: 22,
                bgColor: '#fff9f6',
                textColor: '',
                borderRadius: 20,
                border: true,
              },
            },
          ],
        }),
        coverImage: '/src/assets/images/blog_mobile_craft_1797594592096.jpg',
        authorName: 'Maya Lin',
        authorAvatar: '/src/assets/images/studio_team_avatar_1797594593930.jpg',
        seoTitle: 'Why Offline-First Apps Feel Twice as Fast | Thard Studio',
        seoDescription:
          'How local-first mobile persistence delivers instant speed and offline reliability.',
        status: 'published',
        publishedAt: new Date(now - 26 * 24 * 60 * 60 * 1000),
      },
    ]);
  }

  const [{ value: mediaCount }] = await db.select({ value: count() }).from(mediaItems);
  if (isFirstRun && mediaCount === 0) {
    await db.insert(mediaItems).values([
      {
        filename: 'blog_habit_design.jpg',
        url: '/src/assets/images/blog_habit_design_1797594592921.jpg',
        mimeType: 'image/jpeg',
        sizeBytes: 245000,
        altText: 'Minimalist desk with smartphone running PulseDaily',
      },
      {
        filename: 'blog_mobile_craft.jpg',
        url: '/src/assets/images/blog_mobile_craft_1797594592096.jpg',
        mimeType: 'image/jpeg',
        sizeBytes: 268000,
        altText: 'Product designer sketching mobile UI wireframes',
      },
      {
        filename: 'blog_focus_flow.jpg',
        url: '/src/assets/images/blog_focus_flow_1797594592072.jpg',
        mimeType: 'image/jpeg',
        sizeBytes: 231000,
        altText: 'Headphones, espresso, and phone in calm workspace',
      },
      {
        filename: 'app_showcase_screens.jpg',
        url: '/src/assets/images/app_showcase_screens_1797594593048.jpg',
        mimeType: 'image/jpeg',
        sizeBytes: 218000,
        altText: 'Three smartphones showcasing Thard Studio apps',
      },
      {
        filename: 'studio_team_avatar.jpg',
        url: '/src/assets/images/studio_team_avatar_1797594593930.jpg',
        mimeType: 'image/jpeg',
        sizeBytes: 142000,
        altText: 'Thard Studio founder portrait',
      },
    ]);
  }

  const [{ value: msgCount }] = await db.select({ value: count() }).from(contactMessages);
  if (isFirstRun && msgCount === 0) {
    await db.insert(contactMessages).values([
      {
        name: 'Elena Rostova',
        email: 'elena@northstar.co',
        subject: 'Custom iOS & Android companion app',
        message:
          'Hi Thard Studio team! We love the polish in CalmNotes and would love to discuss a 6-week build for our wellness brand.',
        isRead: false,
      },
      {
        name: 'Marcus Chen',
        email: 'marcus@brightleaf.io',
        subject: 'PulseDaily team feedback',
        message:
          'Just wanted to say PulseDaily 2.4 widgets are super crisp. Our whole product group uses it daily!',
        isRead: true,
      },
    ]);
  }

  const [{ value: userCount }] = await db.select({ value: count() }).from(users);
  if (isFirstRun && userCount === 0) {
    await db.insert(users).values({
      name: 'Studio Admin',
      email: 'admin@example.com',
      role: 'admin',
      avatarUrl: '/src/assets/images/studio_team_avatar_1797594593930.jpg',
    });
  }

  // Sync built-in free/open-source AI providers and purge paid-only providers & models
  await db
    .delete(aiProviders)
    .where(inArray(aiProviders.slug, [...PAID_ONLY_PROVIDER_SLUGS]));

  for (const p of BUILTIN_AI_PROVIDERS) {
    await db
      .insert(aiProviders)
      .values({
        slug: p.slug,
        name: p.name,
        providerType: p.providerType,
        baseUrl: p.baseUrl,
        enabled: p.enabled,
        isDefault: p.isDefault,
        priority: p.priority,
        defaultLightModel: p.defaultLightModel,
        defaultStandardModel: p.defaultStandardModel,
        defaultAdvancedModel: p.defaultAdvancedModel,
        modelsJson: p.modelsJson,
        rateLimitRpm: p.rateLimitRpm,
        status: 'ready',
      })
      .onConflictDoNothing({ target: aiProviders.slug });
  }

  // Refresh existing gemini / groq / openrouter rows if they still carry removed paid-only models
  const paidModelSet = new Set<string>(PAID_ONLY_MODEL_IDS);
  const existingProviders = await db.select().from(aiProviders);
  for (const row of existingProviders) {
    const seedMatch = BUILTIN_AI_PROVIDERS.find((b) => b.slug === row.slug);
    if (!seedMatch) continue;
    const hasPaidModel =
      (row.modelsJson || []).some((m) => paidModelSet.has(m.id)) ||
      paidModelSet.has(row.defaultLightModel) ||
      paidModelSet.has(row.defaultStandardModel) ||
      paidModelSet.has(row.defaultAdvancedModel);
    if (hasPaidModel) {
      await db
        .update(aiProviders)
        .set({
          name: seedMatch.name,
          priority: seedMatch.priority,
          defaultLightModel: seedMatch.defaultLightModel,
          defaultStandardModel: seedMatch.defaultStandardModel,
          defaultAdvancedModel: seedMatch.defaultAdvancedModel,
          modelsJson: seedMatch.modelsJson,
          updatedAt: new Date(),
        })
        .where(eq(aiProviders.id, row.id));
    }
  }

  const paidSlugSet = new Set<string>(PAID_ONLY_PROVIDER_SLUGS);
  const [{ value: aiSettingsCount }] = await db.select({ value: count() }).from(aiSettings);
  if (aiSettingsCount === 0) {
    await db.insert(aiSettings).values({
      defaultProviderSlug: 'gemini',
      fallbackOrderJson: [...DEFAULT_FREE_FALLBACK_ORDER],
      taskModelsJson: DEFAULT_TASK_MODELS,
      dailyTokenBudget: 150000,
      monthlyCostBudgetUsd: '15.00',
      maxResponseTokens: 1200,
      cacheTtlMinutes: 720,
      dedupeWindowSeconds: 60,
      enableAiForSimpleTasks: false,
      automationConfigJson: DEFAULT_AI_AUTOMATION_CONFIG as unknown as Record<
        string,
        { enabled: boolean; intervalHours: number; lastRunAt: string | null; lastStatus: string | null }
      >,
    });
  } else {
    const [existingSettings] = await db.select().from(aiSettings).limit(1);
    if (existingSettings) {
      let needsUpdate = false;
      const nextDefault = paidSlugSet.has(existingSettings.defaultProviderSlug)
        ? 'gemini'
        : existingSettings.defaultProviderSlug;
      if (nextDefault !== existingSettings.defaultProviderSlug) needsUpdate = true;

      const cleanedFallback = (existingSettings.fallbackOrderJson || []).filter(
        (slug) => !paidSlugSet.has(slug),
      );
      const mergedFallback = Array.from(
        new Set([...cleanedFallback, ...DEFAULT_FREE_FALLBACK_ORDER]),
      );
      if (
        mergedFallback.length !== (existingSettings.fallbackOrderJson || []).length ||
        mergedFallback.some((s, i) => s !== (existingSettings.fallbackOrderJson || [])[i])
      ) {
        needsUpdate = true;
      }

      const nextTaskModels: Record<
        string,
        { complexity: 'light' | 'standard' | 'advanced'; providerSlug: string; model: string }
      > = {};
      const existingTaskModels = existingSettings.taskModelsJson || {};
      for (const [k, v] of Object.entries(existingTaskModels)) {
        if (k === 'image_generation') {
          needsUpdate = true;
          continue;
        }
        if (paidSlugSet.has(v.providerSlug) || paidModelSet.has(v.model)) {
          needsUpdate = true;
          nextTaskModels[k] = DEFAULT_TASK_MODELS[k] || {
            complexity: v.complexity,
            providerSlug: 'gemini',
            model: v.complexity === 'light' ? 'gemini-3.5-flash-lite' : 'gemini-helium',
          };
        } else {
          nextTaskModels[k] = v;
        }
      }

      if (needsUpdate) {
        await db
          .update(aiSettings)
          .set({
            defaultProviderSlug: nextDefault,
            fallbackOrderJson: mergedFallback,
            taskModelsJson: nextTaskModels,
            updatedAt: new Date(),
          })
          .where(eq(aiSettings.id, existingSettings.id));
      }
    }
  }
}
