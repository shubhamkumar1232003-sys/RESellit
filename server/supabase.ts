import { createClient, type SupabaseClient } from '@supabase/supabase-js';

let adminClient: SupabaseClient | null = null;
const ensuredBuckets = new Set<string>();

export type SupabaseBucketName =
  | 'product-images'
  | 'avatars'
  | 'site-assets'
  | 'developer-photos';

const BUCKET_CONFIGS: Record<
  SupabaseBucketName,
  { public: boolean; fileSizeLimit: number; allowedMimeTypes: string[] }
> = {
  'product-images': {
    public: true,
    fileSizeLimit: 2 * 1024 * 1024,
    allowedMimeTypes: ['image/jpeg', 'image/png', 'image/webp'],
  },
  avatars: {
    public: true,
    fileSizeLimit: 2 * 1024 * 1024,
    allowedMimeTypes: ['image/jpeg', 'image/png', 'image/webp'],
  },
  'site-assets': {
    public: true,
    fileSizeLimit: 3 * 1024 * 1024,
    allowedMimeTypes: ['image/jpeg', 'image/png', 'image/webp', 'image/x-icon'],
  },
  'developer-photos': {
    public: true,
    fileSizeLimit: 2 * 1024 * 1024,
    allowedMimeTypes: ['image/jpeg', 'image/png', 'image/webp'],
  },
};

export function isSupabaseServerConfigured(): boolean {
  const url = process.env['VITE_SUPABASE_URL']?.trim() || process.env['SUPABASE_URL']?.trim() || '';
  const serviceKey = process.env['SUPABASE_SERVICE_ROLE_KEY']?.trim() || '';
  return Boolean(url && serviceKey);
}

/**
 * Server-side Supabase service client.
 * Reads SUPABASE_SERVICE_ROLE_KEY exclusively from process.env — NEVER import from src/.
 */
export function getSupabaseAdmin(): SupabaseClient | null {
  if (!isSupabaseServerConfigured()) return null;
  if (!adminClient) {
    const url = process.env['SUPABASE_URL']?.trim() || process.env['VITE_SUPABASE_URL']?.trim() || '';
    const serviceKey = process.env['SUPABASE_SERVICE_ROLE_KEY']?.trim() || '';
    adminClient = createClient(url, serviceKey, {
      auth: {
        persistSession: false,
        autoRefreshToken: false,
      },
    });
  }
  return adminClient;
}

export async function ensureSupabaseBucket(bucket: SupabaseBucketName): Promise<string | null> {
  if (ensuredBuckets.has(bucket)) return null;
  const supabase = getSupabaseAdmin();
  if (!supabase) return 'Supabase server credentials are not configured.';

  const { data: buckets, error: listError } = await supabase.storage.listBuckets();
  if (listError) return listError.message;
  if (buckets?.some((b) => b.id === bucket || b.name === bucket)) {
    ensuredBuckets.add(bucket);
    return null;
  }

  const cfg = BUCKET_CONFIGS[bucket];
  const { error: createError } = await supabase.storage.createBucket(bucket, {
    public: cfg.public,
    fileSizeLimit: cfg.fileSizeLimit,
    allowedMimeTypes: cfg.allowedMimeTypes,
  });
  if (createError && !createError.message.toLowerCase().includes('already exists')) {
    return createError.message;
  }
  ensuredBuckets.add(bucket);
  return null;
}

export async function uploadBufferToSupabaseStorage(params: {
  bucket: SupabaseBucketName;
  objectPath: string;
  buffer: Buffer;
  contentType: string;
}): Promise<{ publicUrl?: string; error?: string }> {
  const supabase = getSupabaseAdmin();
  if (!supabase) return { error: 'Supabase server credentials are not configured.' };

  const bucketErr = await ensureSupabaseBucket(params.bucket);
  if (bucketErr) return { error: bucketErr };

  const { error } = await supabase.storage.from(params.bucket).upload(params.objectPath, params.buffer, {
    contentType: params.contentType,
    cacheControl: '31536000',
    upsert: false,
  });
  if (error) {
    return { error: error.message };
  }
  const { data } = supabase.storage.from(params.bucket).getPublicUrl(params.objectPath);
  return { publicUrl: data.publicUrl };
}

export async function deleteFromSupabaseStorageByUrl(publicUrl: string): Promise<void> {
  const supabase = getSupabaseAdmin();
  if (!supabase || !publicUrl) return;
  try {
    const marker = '/storage/v1/object/public/';
    const idx = publicUrl.indexOf(marker);
    if (idx === -1) return;
    const rest = publicUrl.slice(idx + marker.length);
    const slash = rest.indexOf('/');
    if (slash <= 0) return;
    const bucket = rest.slice(0, slash);
    const objPath = rest.slice(slash + 1).split('?')[0];
    if (!bucket || !objPath) return;
    await supabase.storage.from(bucket).remove([objPath]);
  } catch {
    // Non-fatal cleanup
  }
}

export async function checkSupabaseReadiness(): Promise<{
  configured: boolean;
  bucketsReady: string[];
  bucketsMissing: string[];
  tablesReady: string[];
  tablesMissing: string[];
  tableErrors: Record<string, string>;
  error?: string;
}> {
  if (!isSupabaseServerConfigured()) {
    return {
      configured: false,
      bucketsReady: [],
      bucketsMissing: [],
      tablesReady: [],
      tablesMissing: [],
      tableErrors: {},
    };
  }
  const supabase = getSupabaseAdmin()!;
  const allBuckets = Object.keys(BUCKET_CONFIGS) as SupabaseBucketName[];
  const bucketsReady: string[] = [];
  const bucketsMissing: string[] = [];
  try {
    const { data: listed, error } = await supabase.storage.listBuckets();
    if (error) {
      return {
        configured: true,
        bucketsReady: [],
        bucketsMissing: allBuckets,
        tablesReady: [],
        tablesMissing: [],
        tableErrors: {},
        error: error.message,
      };
    }
    const existingIds = new Set((listed || []).map((b) => b.id || b.name));
    for (const b of allBuckets) {
      if (existingIds.has(b)) bucketsReady.push(b);
      else bucketsMissing.push(b);
    }
  } catch (err) {
    return {
      configured: true,
      bucketsReady: [],
      bucketsMissing: allBuckets,
      tablesReady: [],
      tablesMissing: [],
      tableErrors: {},
      error: err instanceof Error ? err.message : 'Bucket check failed',
    };
  }

  const expectedTables = [
    'profiles',
    'admin_roles',
    'categories',
    'products',
    'favorites',
    'conversations',
    'messages',
    'notifications',
    'reports',
    'website_settings',
    'homepage_content',
    'about_content',
    'developer_profiles',
    'site_banners',
    'faqs',
    'admin_activity_logs',
  ];
  const tablesReady: string[] = [];
  const tablesMissing: string[] = [];
  const tableErrors: Record<string, string> = {};
  for (const tbl of expectedTables) {
    const { error } = await supabase.from(tbl).select('*').limit(1);
    if (error) {
      tablesMissing.push(tbl);
      tableErrors[tbl] = `${error.code || 'ERR'}: ${error.message}`;
    } else {
      tablesReady.push(tbl);
    }
  }
  return { configured: true, bucketsReady, bucketsMissing, tablesReady, tablesMissing, tableErrors };
}
