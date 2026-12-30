import { createClient, type SupabaseClient } from '@supabase/supabase-js';
import type {
  AboutContentRecord,
  AdminActivityLogRecord,
  AdminRoleRecord,
  CategoryRecord,
  ConversationRecord,
  DatabaseSchema,
  DeveloperProfileRecord,
  FaqRecord,
  FavoriteRecord,
  HomepageContentRecord,
  MessageRecord,
  NotificationRecord,
  ProductRecord,
  ProfileRecord,
  PushSubscriptionRecord,
  ReportRecord,
  SiteBannerRecord,
  WebsiteSettingsRecord,
} from './types.ts';
import { getSupabaseAdmin, isSupabaseServerConfigured } from './supabase.ts';

/**
 * Creates a fresh stateless anon Supabase client for user-scoped password verification
 * (so we NEVER mutate the service-role admin client's authorization header).
 */
export function createAnonSupabaseClient(): SupabaseClient | null {
  const url = process.env['SUPABASE_URL']?.trim() || process.env['VITE_SUPABASE_URL']?.trim() || '';
  const anonKey = process.env['VITE_SUPABASE_ANON_KEY']?.trim() || '';
  if (!url || !anonKey) return null;
  return createClient(url, anonKey, {
    auth: {
      persistSession: false,
      autoRefreshToken: false,
    },
  });
}

function mapProfileRow(row: Record<string, unknown>, adminRoleSet: Set<string>): ProfileRecord {
  const id = String(row.id);
  return {
    id,
    email: String(row.email || '').toLowerCase(),
    passwordHash: '', // Passwords live strictly in Supabase Auth — never stored here
    fullName: String(row.full_name || ''),
    college: String(row.college || ''),
    phone: String(row.phone || ''),
    showPhone: Boolean(row.show_phone),
    bio: String(row.bio || ''),
    avatarUrl: String(row.avatar_url || ''),
    role: adminRoleSet.has(id) ? 'admin' : 'student',
    emailVerified: Boolean(row.email_verified),
    suspended: Boolean(row.suspended),
    blockedUserIds: Array.isArray(row.blocked_user_ids) ? (row.blocked_user_ids as string[]) : [],
    isDemo: Boolean(row.is_demo),
    createdAt: String(row.created_at || new Date().toISOString()),
    updatedAt: String(row.updated_at || new Date().toISOString()),
  };
}

function mapCategoryRow(row: Record<string, unknown>): CategoryRecord {
  return {
    id: String(row.id),
    slug: String(row.slug),
    name: String(row.name),
    description: String(row.description || ''),
    iconName: String(row.icon_name || 'Package'),
    imageUrl: String(row.image_url || ''),
    sortOrder: Number(row.sort_order ?? 0),
    isActive: row.is_active !== false,
  };
}

function mapProductRow(row: Record<string, unknown>): ProductRecord {
  return {
    id: String(row.id),
    sellerId: String(row.seller_id),
    title: String(row.title || ''),
    categorySlug: String(row.category_slug || ''),
    description: String(row.description || ''),
    price: Number(row.price ?? 0),
    originalPrice: row.original_price !== null && row.original_price !== undefined ? Number(row.original_price) : null,
    currency: (row.currency as ProductRecord['currency']) || 'INR',
    condition: (row.condition as ProductRecord['condition']) || 'Good',
    images: Array.isArray(row.images) ? (row.images as string[]) : [],
    college: String(row.college || ''),
    location: String(row.location || ''),
    contactPreference: (row.contact_preference as ProductRecord['contactPreference']) || 'message',
    status: (row.status as ProductRecord['status']) || 'active',
    rejectionReason: String(row.rejection_reason || ''),
    views: Number(row.views ?? 0),
    isFeatured: Boolean(row.is_featured),
    isTrending: Boolean(row.is_trending),
    isDemo: Boolean(row.is_demo),
    createdAt: String(row.created_at || new Date().toISOString()),
    updatedAt: String(row.updated_at || new Date().toISOString()),
  };
}

function mapBannerRow(row: Record<string, unknown>): SiteBannerRecord {
  return {
    id: String(row.id),
    heading: String(row.heading || ''),
    description: String(row.description || ''),
    imageUrl: String(row.image_url || ''),
    buttonText: String(row.button_text || ''),
    buttonLink: String(row.button_link || '/explore'),
    isEnabled: row.is_enabled !== false,
    sortOrder: Number(row.sort_order ?? 0),
    createdAt: String(row.created_at || new Date().toISOString()),
    updatedAt: String(row.updated_at || new Date().toISOString()),
  };
}

function mapFaqRow(row: Record<string, unknown>): FaqRecord {
  return {
    id: String(row.id),
    question: String(row.question || ''),
    answer: String(row.answer || ''),
    sortOrder: Number(row.sort_order ?? 0),
    isActive: row.is_active !== false,
    createdAt: String(row.created_at || new Date().toISOString()),
    updatedAt: String(row.updated_at || new Date().toISOString()),
  };
}

function mapDeveloperRow(row: Record<string, unknown>): DeveloperProfileRecord {
  return {
    id: String(row.id),
    fullName: String(row.full_name || ''),
    designation: String(row.designation || ''),
    photoUrl: String(row.photo_url || ''),
    shortIntro: String(row.short_intro || ''),
    biography: String(row.biography || ''),
    skills: Array.isArray(row.skills) ? (row.skills as string[]) : [],
    projects: Array.isArray(row.projects) ? (row.projects as DeveloperProfileRecord['projects']) : [],
    githubUrl: String(row.github_url || ''),
    linkedinUrl: String(row.linkedin_url || ''),
    portfolioUrl: String(row.portfolio_url || ''),
    email: String(row.email || ''),
    isVisible: row.is_visible !== false,
    sortOrder: Number(row.sort_order ?? 0),
    createdAt: String(row.created_at || new Date().toISOString()),
    updatedAt: String(row.updated_at || new Date().toISOString()),
  };
}

function mapReportRow(row: Record<string, unknown>): ReportRecord {
  return {
    id: String(row.id),
    reporterId: String(row.reporter_id),
    targetType: (row.target_type as ReportRecord['targetType']) || 'product',
    targetId: String(row.target_id || ''),
    reason: String(row.reason || ''),
    details: String(row.details || ''),
    status: (row.status as ReportRecord['status']) || 'open',
    resolutionNote: String(row.resolution_note || ''),
    actionTaken: '',
    resolvedBy: row.resolved_by ? String(row.resolved_by) : null,
    createdAt: String(row.created_at || new Date().toISOString()),
    updatedAt: String(row.updated_at || new Date().toISOString()),
  };
}

/**
 * Hydrates the in-memory read cache from all 16 Supabase PostgreSQL tables.
 * NEVER overwrites or resets Supabase data.
 */
export async function hydrateDatabaseFromSupabase(state: DatabaseSchema): Promise<boolean> {
  if (!isSupabaseServerConfigured()) return false;
  const sb = getSupabaseAdmin();
  if (!sb) return false;

  const [
    rolesRes,
    profilesRes,
    catsRes,
    productsRes,
    favsRes,
    convsRes,
    msgsRes,
    ntfsRes,
    reportsRes,
    settingsRes,
    homepageRes,
    aboutRes,
    devsRes,
    bannersRes,
    faqsRes,
    logsRes,
  ] = await Promise.all([
    sb.from('admin_roles').select('*'),
    sb.from('profiles').select('*').order('created_at', { ascending: false }),
    sb.from('categories').select('*').order('sort_order', { ascending: true }),
    sb.from('products').select('*').order('created_at', { ascending: false }),
    sb.from('favorites').select('*'),
    sb.from('conversations').select('*').order('last_message_at', { ascending: false }),
    sb.from('messages').select('*').order('created_at', { ascending: true }),
    sb.from('notifications').select('*').order('created_at', { ascending: false }).limit(500),
    sb.from('reports').select('*').order('created_at', { ascending: false }),
    sb.from('website_settings').select('*').eq('id', 1).maybeSingle(),
    sb.from('homepage_content').select('*').eq('id', 1).maybeSingle(),
    sb.from('about_content').select('*').eq('id', 1).maybeSingle(),
    sb.from('developer_profiles').select('*').order('sort_order', { ascending: true }),
    sb.from('site_banners').select('*').order('sort_order', { ascending: true }),
    sb.from('faqs').select('*').order('sort_order', { ascending: true }),
    sb.from('admin_activity_logs').select('*').order('created_at', { ascending: false }).limit(300),
  ]);

  if (profilesRes.error || productsRes.error || rolesRes.error) {
    console.error('Supabase hydration skipped due to query error:', {
      profiles: profilesRes.error?.message,
      products: productsRes.error?.message,
      roles: rolesRes.error?.message,
    });
    return false;
  }

  const adminRoles: AdminRoleRecord[] = (rolesRes.data || []).map((r) => ({
    userId: String(r.user_id),
    role: r.role === 'moderator' ? 'moderator' : 'super_admin',
    grantedBy: r.granted_by ? String(r.granted_by) : null,
    createdAt: String(r.created_at || new Date().toISOString()),
  }));
  const adminRoleSet = new Set(adminRoles.map((r) => r.userId));

  state.adminRoles = adminRoles;
  state.profiles = (profilesRes.data || []).map((row) => mapProfileRow(row as Record<string, unknown>, adminRoleSet));
  if (!catsRes.error && catsRes.data) {
    state.categories = catsRes.data.map((row) => mapCategoryRow(row as Record<string, unknown>));
  }
  state.products = (productsRes.data || []).map((row) => mapProductRow(row as Record<string, unknown>));
  state.favorites = (favsRes.data || []).map((r): FavoriteRecord => ({
    id: String(r.id),
    userId: String(r.user_id),
    productId: String(r.product_id),
    createdAt: String(r.created_at || new Date().toISOString()),
  }));
  state.conversations = (convsRes.data || []).map((r): ConversationRecord => ({
    id: String(r.id),
    productId: String(r.product_id),
    buyerId: String(r.buyer_id),
    sellerId: String(r.seller_id),
    lastMessageAt: String(r.last_message_at || new Date().toISOString()),
    createdAt: String(r.created_at || new Date().toISOString()),
  }));
  state.messages = (msgsRes.data || []).map((r): MessageRecord => ({
    id: String(r.id),
    conversationId: String(r.conversation_id),
    senderId: String(r.sender_id),
    body: String(r.body || ''),
    readBy: Array.isArray(r.read_by) ? (r.read_by as string[]) : [],
    createdAt: String(r.created_at || new Date().toISOString()),
  }));
  state.notifications = (ntfsRes.data || []).map((r): NotificationRecord => ({
    id: String(r.id),
    userId: String(r.user_id),
    type: (r.type as NotificationRecord['type']) || 'system',
    title: String(r.title || ''),
    body: String(r.body || ''),
    linkPath: String(r.link_path || '/dashboard'),
    read: Boolean(r.read),
    createdAt: String(r.created_at || new Date().toISOString()),
  }));
  state.reports = (reportsRes.data || []).map((row) => mapReportRow(row as Record<string, unknown>));
  state.developerProfiles = (devsRes.data || []).map((row) => mapDeveloperRow(row as Record<string, unknown>));
  state.siteBanners = (bannersRes.data || []).map((row) => mapBannerRow(row as Record<string, unknown>));
  if (!faqsRes.error && faqsRes.data) {
    state.faqs = faqsRes.data.map((row) => mapFaqRow(row as Record<string, unknown>));
  }
  state.adminActivityLogs = (logsRes.data || []).map((r): AdminActivityLogRecord => ({
    id: String(r.id),
    adminId: String(r.admin_id || ''),
    adminName: String(r.admin_name || ''),
    action: String(r.action || ''),
    entityType: String(r.entity_type || ''),
    entityId: String(r.entity_id || ''),
    details: String(r.details || ''),
    createdAt: String(r.created_at || new Date().toISOString()),
  }));

  if (settingsRes.data) {
    const s = settingsRes.data as Record<string, unknown>;
    state.websiteSettings = {
      ...state.websiteSettings,
      siteName: String(s.site_name || state.websiteSettings.siteName),
      tagline: String(s.tagline || state.websiteSettings.tagline),
      logoUrl: String(s.logo_url || ''),
      faviconUrl: String(s.favicon_url || ''),
      contactEmail: String(s.contact_email || state.websiteSettings.contactEmail),
      contactPhone: String(s.contact_phone || ''),
      collegeInfo: String(s.college_info || ''),
      defaultCurrency: (s.default_currency as WebsiteSettingsRecord['defaultCurrency']) || 'INR',
      themeMode: (s.theme_mode as WebsiteSettingsRecord['themeMode']) || 'dark',
      accentPreset: (s.accent_preset as WebsiteSettingsRecord['accentPreset']) || 'lime',
      animationIntensity: (s.animation_intensity as WebsiteSettingsRecord['animationIntensity']) || 'normal',
      maintenanceMode: Boolean(s.maintenance_mode),
      maintenanceMessage: String(s.maintenance_message || ''),
      seoTitle: String(s.seo_title || ''),
      seoDescription: String(s.seo_description || ''),
      requireListingApproval: Boolean(s.require_listing_approval),
      footerDescription: String(s.footer_description || ''),
      footerCopyright: String(s.footer_copyright || ''),
      socialGithub: String(s.social_github || ''),
      socialLinkedin: String(s.social_linkedin || ''),
      socialTwitter: String(s.social_twitter || ''),
      socialInstagram: String(s.social_instagram || ''),
      importantLinks: (() => {
        const raw = Array.isArray(s.important_links)
          ? (s.important_links as WebsiteSettingsRecord['importantLinks'])
          : state.websiteSettings.importantLinks;
        return raw.filter((l) => l && l.label !== '__resellit_campuses__');
      })(),
      managedCampuses: (() => {
        const raw = Array.isArray(s.important_links)
          ? (s.important_links as WebsiteSettingsRecord['importantLinks'])
          : [];
        const meta = raw.find((l) => l && l.label === '__resellit_campuses__');
        if (!meta?.url) return state.websiteSettings.managedCampuses || [];
        try {
          const parsed = JSON.parse(meta.url) as { managed?: unknown };
          return Array.isArray(parsed.managed)
            ? parsed.managed.filter((x): x is string => typeof x === 'string' && x.trim().length > 0)
            : [];
        } catch {
          return [];
        }
      })(),
      removedCampuses: (() => {
        const raw = Array.isArray(s.important_links)
          ? (s.important_links as WebsiteSettingsRecord['importantLinks'])
          : [];
        const meta = raw.find((l) => l && l.label === '__resellit_campuses__');
        if (!meta?.url) return state.websiteSettings.removedCampuses || [];
        try {
          const parsed = JSON.parse(meta.url) as { removed?: unknown };
          return Array.isArray(parsed.removed)
            ? parsed.removed.filter((x): x is string => typeof x === 'string' && x.trim().length > 0)
            : [];
        } catch {
          return [];
        }
      })(),
      updatedAt: String(s.updated_at || new Date().toISOString()),
    };
  }

  if (homepageRes.data) {
    const h = homepageRes.data as Record<string, unknown>;
    state.homepageContent = {
      ...state.homepageContent,
      heroSubtitle: String(h.hero_subtitle || ''),
      heroHeading: String(h.hero_heading || ''),
      heroDescription: String(h.hero_description || ''),
      primaryCtaText: String(h.primary_cta_text || ''),
      primaryCtaLink: String(h.primary_cta_link || '/explore'),
      secondaryCtaText: String(h.secondary_cta_text || ''),
      secondaryCtaLink: String(h.secondary_cta_link || '/sell'),
      heroBackgroundUrl: String(h.hero_background_url || ''),
      heroImageUrl: String(h.hero_image_url || ''),
      show3dSection: Boolean(h.show_3d_section),
      show3dObjects: Boolean(h.show_3d_objects),
      showStatsSection: Boolean(h.show_stats_section),
      showCategoriesSection: Boolean(h.show_categories_section),
      showFeaturedSection: Boolean(h.show_featured_section),
      showRecentSection: Boolean(h.show_recent_section),
      showHowItWorksSection: Boolean(h.show_how_it_works_section),
      showTrustSection: Boolean(h.show_trust_section),
      showBannersSection: Boolean(h.show_banners_section),
      showDeveloperSection: Boolean(h.show_developer_section),
      sectionOrder: Array.isArray(h.section_order) ? (h.section_order as string[]) : state.homepageContent.sectionOrder,
      trustItems: Array.isArray(h.trust_items)
        ? (h.trust_items as HomepageContentRecord['trustItems'])
        : state.homepageContent.trustItems,
      updatedAt: String(h.updated_at || new Date().toISOString()),
    };
  }

  if (aboutRes.data) {
    const a = aboutRes.data as Record<string, unknown>;
    state.aboutContent = {
      ...state.aboutContent,
      heading: String(a.heading || ''),
      description: String(a.description || ''),
      mission: String(a.mission || ''),
      vision: String(a.vision || ''),
      story: String(a.story || ''),
      whyResellit: String(a.why_resellit || ''),
      benefits: Array.isArray(a.benefits) ? (a.benefits as AboutContentRecord['benefits']) : [],
      images: Array.isArray(a.images) ? (a.images as string[]) : [],
      teamMembers: Array.isArray(a.team_members) ? (a.team_members as AboutContentRecord['teamMembers']) : [],
      updatedAt: String(a.updated_at || new Date().toISOString()),
    };
  }

  const firstAdmin = adminRoles[0];
  state.adminClaim = {
    claimed: adminRoles.length > 0,
    adminUserId: firstAdmin ? firstAdmin.userId : null,
    claimedAt: firstAdmin ? firstAdmin.createdAt : null,
  };

  // Hydrate optional push_subscriptions table safely (does not break if migration 003 isn't run yet)
  try {
    const pushRes = await sb.from('push_subscriptions').select('*');
    if (!pushRes.error && Array.isArray(pushRes.data)) {
      state.pushSubscriptions = pushRes.data.map((row: Record<string, unknown>) => ({
        id: String(row.id),
        userId: String(row.user_id),
        endpoint: String(row.endpoint),
        p256dh: String(row.p256dh),
        auth: String(row.auth),
        userAgent: String(row.user_agent || ''),
        createdAt: String(row.created_at || new Date().toISOString()),
        updatedAt: String(row.updated_at || new Date().toISOString()),
      }));
    } else {
      state.pushSubscriptions = [];
    }
  } catch {
    state.pushSubscriptions = [];
  }

  console.log(
    `Supabase hydrated: ${state.profiles.length} profiles, ${adminRoles.length} admins, ${state.products.length} products, ${state.categories.length} categories.`,
  );
  return true;
}

// ---------- Direct PostgreSQL Write Helpers (awaited before HTTP responses!) ----------

export async function pgUpsertProfile(p: ProfileRecord): Promise<void> {
  const sb = getSupabaseAdmin();
  if (!sb) return;
  const { error } = await sb.from('profiles').upsert({
    id: p.id,
    email: p.email.toLowerCase(),
    full_name: p.fullName,
    college: p.college,
    phone: p.phone || '',
    show_phone: Boolean(p.showPhone),
    bio: p.bio || '',
    avatar_url: p.avatarUrl || '',
    email_verified: Boolean(p.emailVerified),
    suspended: Boolean(p.suspended),
    blocked_user_ids: p.blockedUserIds || [],
    is_demo: Boolean(p.isDemo),
  });
  if (error) throw new Error(`Failed to save profile: ${error.message}`);
}

export async function pgInsertAdminRole(r: AdminRoleRecord): Promise<void> {
  const sb = getSupabaseAdmin();
  if (!sb) return;
  const { error } = await sb.from('admin_roles').upsert({
    user_id: r.userId,
    role: r.role,
    granted_by: r.grantedBy,
  });
  if (error) throw new Error(`Failed to save admin role: ${error.message}`);
}

export async function pgUpsertProduct(p: ProductRecord): Promise<void> {
  const sb = getSupabaseAdmin();
  if (!sb) return;
  const dbStatus = p.status === 'removed' ? 'archived' : p.status;
  const { error } = await sb.from('products').upsert({
    id: p.id,
    seller_id: p.sellerId,
    title: p.title,
    category_slug: p.categorySlug,
    description: p.description,
    price: p.price,
    original_price: p.originalPrice,
    currency: p.currency || 'INR',
    condition: p.condition,
    images: p.images,
    college: p.college,
    location: p.location,
    contact_preference: p.contactPreference,
    status: dbStatus,
    rejection_reason: p.rejectionReason || '',
    views: p.views || 0,
    is_featured: Boolean(p.isFeatured),
    is_trending: Boolean(p.isTrending),
    is_demo: Boolean(p.isDemo),
  });
  if (error) throw new Error(`Failed to save product: ${error.message}`);
}

export async function pgDeleteProduct(productId: string): Promise<void> {
  const sb = getSupabaseAdmin();
  if (!sb) return;
  const { error } = await sb.from('products').delete().eq('id', productId);
  if (error) throw new Error(`Failed to delete product: ${error.message}`);
}

export async function pgIncrementProductViews(productId: string, nextViews: number): Promise<void> {
  const sb = getSupabaseAdmin();
  if (!sb) return;
  await sb.from('products').update({ views: nextViews }).eq('id', productId);
}

export async function pgAddFavorite(fav: FavoriteRecord): Promise<void> {
  const sb = getSupabaseAdmin();
  if (!sb) return;
  const { error } = await sb.from('favorites').upsert(
    { id: fav.id, user_id: fav.userId, product_id: fav.productId },
    { onConflict: 'user_id,product_id' },
  );
  if (error) throw new Error(`Failed to save wishlist item: ${error.message}`);
}

export async function pgRemoveFavorite(userId: string, productId: string): Promise<void> {
  const sb = getSupabaseAdmin();
  if (!sb) return;
  const { error } = await sb.from('favorites').delete().eq('user_id', userId).eq('product_id', productId);
  if (error) throw new Error(`Failed to remove wishlist item: ${error.message}`);
}

export async function pgUpsertConversation(c: ConversationRecord): Promise<void> {
  const sb = getSupabaseAdmin();
  if (!sb) return;
  const { error } = await sb.from('conversations').upsert(
    {
      id: c.id,
      product_id: c.productId,
      buyer_id: c.buyerId,
      seller_id: c.sellerId,
      last_message_at: c.lastMessageAt,
    },
    { onConflict: 'product_id,buyer_id,seller_id' },
  );
  if (error) throw new Error(`Failed to save conversation: ${error.message}`);
}

export async function pgInsertMessage(m: MessageRecord): Promise<void> {
  const sb = getSupabaseAdmin();
  if (!sb) return;
  const { error } = await sb.from('messages').insert({
    id: m.id,
    conversation_id: m.conversationId,
    sender_id: m.senderId,
    body: m.body,
    read_by: m.readBy,
  });
  if (error) throw new Error(`Failed to save message: ${error.message}`);
}

export async function pgUpdateMessageReadBy(id: string, readBy: string[]): Promise<void> {
  const sb = getSupabaseAdmin();
  if (!sb) return;
  await sb.from('messages').update({ read_by: readBy }).eq('id', id);
}

export async function pgInsertNotification(n: NotificationRecord): Promise<void> {
  const sb = getSupabaseAdmin();
  if (!sb) return;
  const { error } = await sb.from('notifications').insert({
    id: n.id,
    user_id: n.userId,
    type: n.type,
    title: n.title,
    body: n.body,
    link_path: n.linkPath,
    read: Boolean(n.read),
  });
  if (error) console.error('Notification insert failed:', error.message);
}

export async function pgMarkNotificationRead(id: string, userId: string): Promise<void> {
  const sb = getSupabaseAdmin();
  if (!sb) return;
  await sb.from('notifications').update({ read: true }).eq('id', id).eq('user_id', userId);
}

export async function pgMarkAllNotificationsRead(userId: string): Promise<void> {
  const sb = getSupabaseAdmin();
  if (!sb) return;
  await sb.from('notifications').update({ read: true }).eq('user_id', userId);
}

export async function pgDeleteNotification(id: string, userId: string): Promise<void> {
  const sb = getSupabaseAdmin();
  if (!sb) return;
  await sb.from('notifications').delete().eq('id', id).eq('user_id', userId);
}

export async function pgUpsertReport(r: ReportRecord): Promise<void> {
  const sb = getSupabaseAdmin();
  if (!sb) return;
  const payload = {
    id: r.id,
    reporter_id: r.reporterId,
    target_type: r.targetType,
    target_id: r.targetId,
    reason: r.reason,
    details: r.details || '',
    status: r.status,
    resolution_note: r.resolutionNote || '',
    resolved_by: r.resolvedBy || null,
  };
  let { error } = await sb.from('reports').upsert(payload);
  if (error && error.code === '23503' && error.message.includes('resolved_by')) {
    const retry = await sb.from('reports').upsert({ ...payload, resolved_by: null });
    error = retry.error;
  }
  if (error) throw new Error(`Failed to save report: ${error.message}`);
}

export async function pgUpsertCategory(c: CategoryRecord): Promise<void> {
  const sb = getSupabaseAdmin();
  if (!sb) return;
  const { error } = await sb.from('categories').upsert({
    id: c.id,
    slug: c.slug,
    name: c.name,
    description: c.description || '',
    icon_name: c.iconName || 'Package',
    image_url: c.imageUrl || '',
    sort_order: c.sortOrder ?? 0,
    is_active: c.isActive !== false,
  });
  if (error) throw new Error(`Failed to save category: ${error.message}`);
}

export async function pgDeleteCategory(id: string): Promise<void> {
  const sb = getSupabaseAdmin();
  if (!sb) return;
  const { error } = await sb.from('categories').delete().eq('id', id);
  if (error) throw new Error(`Failed to delete category: ${error.message}`);
}

export async function pgUpsertBanner(b: SiteBannerRecord): Promise<void> {
  const sb = getSupabaseAdmin();
  if (!sb) return;
  const { error } = await sb.from('site_banners').upsert({
    id: b.id,
    heading: b.heading,
    description: b.description || '',
    image_url: b.imageUrl || '',
    button_text: b.buttonText || '',
    button_link: b.buttonLink || '/explore',
    is_enabled: b.isEnabled !== false,
    sort_order: b.sortOrder ?? 0,
  });
  if (error) throw new Error(`Failed to save banner: ${error.message}`);
}

export async function pgDeleteBanner(id: string): Promise<void> {
  const sb = getSupabaseAdmin();
  if (!sb) return;
  await sb.from('site_banners').delete().eq('id', id);
}

export async function pgUpsertFaq(f: FaqRecord): Promise<void> {
  const sb = getSupabaseAdmin();
  if (!sb) return;
  const { error } = await sb.from('faqs').upsert({
    id: f.id,
    question: f.question,
    answer: f.answer,
    sort_order: f.sortOrder ?? 0,
    is_active: f.isActive !== false,
  });
  if (error) throw new Error(`Failed to save FAQ: ${error.message}`);
}

export async function pgDeleteFaq(id: string): Promise<void> {
  const sb = getSupabaseAdmin();
  if (!sb) return;
  await sb.from('faqs').delete().eq('id', id);
}

export async function pgUpsertDeveloper(d: DeveloperProfileRecord): Promise<void> {
  const sb = getSupabaseAdmin();
  if (!sb) return;
  const { error } = await sb.from('developer_profiles').upsert({
    id: d.id,
    full_name: d.fullName,
    designation: d.designation || '',
    photo_url: d.photoUrl || '',
    short_intro: d.shortIntro || '',
    biography: d.biography || '',
    skills: d.skills || [],
    projects: d.projects || [],
    github_url: d.githubUrl || '',
    linkedin_url: d.linkedinUrl || '',
    portfolio_url: d.portfolioUrl || '',
    email: d.email || '',
    is_visible: d.isVisible !== false,
    sort_order: d.sortOrder ?? 0,
  });
  if (error) throw new Error(`Failed to save developer profile: ${error.message}`);
}

export async function pgDeleteDeveloper(id: string): Promise<void> {
  const sb = getSupabaseAdmin();
  if (!sb) return;
  await sb.from('developer_profiles').delete().eq('id', id);
}

export async function pgSaveSettings(s: WebsiteSettingsRecord): Promise<void> {
  const sb = getSupabaseAdmin();
  if (!sb) return;
  const { error } = await sb.from('website_settings').upsert({
    id: 1,
    site_name: s.siteName,
    tagline: s.tagline,
    logo_url: s.logoUrl || '',
    favicon_url: s.faviconUrl || '',
    contact_email: s.contactEmail,
    contact_phone: s.contactPhone || '',
    college_info: s.collegeInfo || '',
    default_currency: s.defaultCurrency || 'INR',
    theme_mode: s.themeMode || 'dark',
    accent_preset: s.accentPreset || 'lime',
    animation_intensity: s.animationIntensity || 'normal',
    maintenance_mode: Boolean(s.maintenanceMode),
    maintenance_message: s.maintenanceMessage || '',
    seo_title: s.seoTitle || '',
    seo_description: s.seoDescription || '',
    require_listing_approval: Boolean(s.requireListingApproval),
    footer_description: s.footerDescription || '',
    footer_copyright: s.footerCopyright || '',
    social_github: s.socialGithub || '',
    social_linkedin: s.socialLinkedin || '',
    social_twitter: s.socialTwitter || '',
    social_instagram: s.socialInstagram || '',
    important_links: [
      ...(s.importantLinks || []).filter((l) => l && l.label !== '__resellit_campuses__'),
      {
        label: '__resellit_campuses__',
        url: JSON.stringify({
          managed: Array.isArray(s.managedCampuses) ? s.managedCampuses : [],
          removed: Array.isArray(s.removedCampuses) ? s.removedCampuses : [],
        }),
      },
    ],
  });
  if (error) throw new Error(`Failed to save settings: ${error.message}`);
}

export async function pgSaveHomepage(h: HomepageContentRecord): Promise<void> {
  const sb = getSupabaseAdmin();
  if (!sb) return;
  const { error } = await sb.from('homepage_content').upsert({
    id: 1,
    hero_subtitle: h.heroSubtitle,
    hero_heading: h.heroHeading,
    hero_description: h.heroDescription,
    primary_cta_text: h.primaryCtaText,
    primary_cta_link: h.primaryCtaLink,
    secondary_cta_text: h.secondaryCtaText,
    secondary_cta_link: h.secondaryCtaLink,
    hero_background_url: h.heroBackgroundUrl || '',
    hero_image_url: h.heroImageUrl || '',
    show_3d_section: h.show3dSection,
    show_3d_objects: h.show3dObjects,
    show_stats_section: h.showStatsSection,
    show_categories_section: h.showCategoriesSection,
    show_featured_section: h.showFeaturedSection,
    show_recent_section: h.showRecentSection,
    show_how_it_works_section: h.showHowItWorksSection,
    show_trust_section: h.showTrustSection,
    show_banners_section: h.showBannersSection,
    show_developer_section: h.showDeveloperSection,
    section_order: h.sectionOrder || [],
    trust_items: h.trustItems || [],
  });
  if (error) throw new Error(`Failed to save homepage content: ${error.message}`);
}

export async function pgSaveAbout(a: AboutContentRecord): Promise<void> {
  const sb = getSupabaseAdmin();
  if (!sb) return;
  const { error } = await sb.from('about_content').upsert({
    id: 1,
    heading: a.heading,
    description: a.description,
    mission: a.mission,
    vision: a.vision,
    story: a.story,
    why_resellit: a.whyResellit,
    benefits: a.benefits || [],
    images: a.images || [],
    team_members: a.teamMembers || [],
  });
  if (error) throw new Error(`Failed to save about content: ${error.message}`);
}

export async function pgInsertAdminLog(entry: AdminActivityLogRecord): Promise<void> {
  const sb = getSupabaseAdmin();
  if (!sb) return;
  const payload = {
    id: entry.id,
    admin_id: entry.adminId || null,
    admin_name: entry.adminName,
    action: entry.action,
    entity_type: entry.entityType,
    entity_id: entry.entityId,
    details: entry.details,
  };
  let { error } = await sb.from('admin_activity_logs').insert(payload);
  if (error && error.code === '23503' && error.message.includes('admin_id')) {
    const retry = await sb.from('admin_activity_logs').insert({ ...payload, admin_id: null });
    error = retry.error;
  }
  if (error) console.error('Admin log insert failed:', error.message);
}

export async function pgUpsertPushSubscription(sub: PushSubscriptionRecord): Promise<void> {
  const sb = getSupabaseAdmin();
  if (!sb) return;
  try {
    const { error } = await sb.from('push_subscriptions').upsert(
      {
        id: sub.id,
        user_id: sub.userId,
        endpoint: sub.endpoint,
        p256dh: sub.p256dh,
        auth: sub.auth,
        user_agent: sub.userAgent,
        updated_at: sub.updatedAt,
      },
      { onConflict: 'endpoint' },
    );
    if (error && error.code !== '42P01' && error.code !== 'PGRST205') {
      console.warn('Push subscription upsert skipped:', error.message);
    }
  } catch {
    // Table may not exist yet before migration 003
  }
}

export async function pgDeletePushSubscriptionByEndpoint(
  endpoint: string,
  userId?: string,
): Promise<void> {
  const sb = getSupabaseAdmin();
  if (!sb) return;
  try {
    let query = sb.from('push_subscriptions').delete().eq('endpoint', endpoint);
    if (userId) {
      query = query.eq('user_id', userId);
    }
    const { error } = await query;
    if (error && error.code !== '42P01' && error.code !== 'PGRST205') {
      console.warn('Push subscription delete skipped:', error.message);
    }
  } catch {
    // Table may not exist yet before migration 003
  }
}
