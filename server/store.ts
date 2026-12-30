import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import type {
  AboutContentRecord,
  CategoryRecord,
  DatabaseSchema,
  FaqRecord,
  HomepageContentRecord,
  ProductRecord,
  ProfileRecord,
  PublicProfile,
  SelfProfile,
  WebsiteSettingsRecord,
} from './types.ts';

const DATA_DIR = path.resolve(process.cwd(), 'data');
const DB_FILE = path.join(DATA_DIR, 'resellit-db.json');
export const UPLOADS_DIR = path.join(DATA_DIR, 'uploads');

export function createId(prefix: string): string {
  return `${prefix}_${crypto.randomUUID().replace(/-/g, '').slice(0, 14)}`;
}

// Realistic INR pricing map for migrating older USD-seeded demo listings
const DEMO_INR_MIGRATION: Record<string, { price: number; originalPrice: number }> = {
  prd_demo_laptop: { price: 42999, originalPrice: 84999 },
  prd_demo_books: { price: 1299, originalPrice: 3999 },
  prd_demo_headphones: { price: 3499, originalPrice: 7999 },
  prd_demo_notes: { price: 399, originalPrice: 850 },
  prd_demo_lamp: { price: 899, originalPrice: 1999 },
  prd_demo_racket: { price: 1199, originalPrice: 2799 },
};

function defaultWebsiteSettings(): WebsiteSettingsRecord {
  return {
    siteName: 'RESellit',
    tagline: 'Buy Smart. Sell Easy.',
    logoUrl: '',
    faviconUrl: '',
    contactEmail: 'shubhamkumar1232003@gmail.com',
    contactPhone: '',
    collegeInfo: 'Built for Indian College Campuses',
    defaultCurrency: 'INR',
    themeMode: 'dark',
    accentPreset: 'lime',
    animationIntensity: 'normal',
    maintenanceMode: false,
    maintenanceMessage:
      'RESellit is undergoing brief scheduled maintenance. Please check back shortly.',
    seoTitle: 'RESellit — Buy Smart. Sell Easy. | Indian Campus Marketplace',
    seoDescription:
      'Buy Smart. Sell Easy. RESellit is a student-to-student Indian college marketplace for books, handwritten notes, laptops, electronics, hostel essentials, and sports gear.',
    requireListingApproval: false,
    footerDescription:
      'Buy Smart. Sell Easy. A trusted campus marketplace built for Indian college students to buy, sell, and exchange essentials directly on campus.',
    footerCopyright: 'RESellit. Built for campus communities.',
    socialGithub: 'https://github.com/shubhamkumar1232003-sys',
    socialLinkedin: 'https://www.linkedin.com/in/shubham-kumar-bb24a1326',
    socialTwitter: '',
    socialInstagram: '',
    importantLinks: [
      { label: 'Explore Products', url: '/explore' },
      { label: 'Start Selling', url: '/sell' },
      { label: 'About Us', url: '/about' },
      { label: 'Help Center', url: '/help' },
    ],
    managedCampuses: [],
    removedCampuses: [],
    updatedAt: new Date().toISOString(),
  };
}

function defaultHomepageContent(): HomepageContentRecord {
  return {
    heroSubtitle: 'Buy Smart. Sell Easy.',
    heroHeading: 'Your Campus. Your Marketplace.',
    heroDescription:
      "Buy what you need. Sell what you don't. Discover smarter deals from students around you.",
    primaryCtaText: 'Explore Marketplace',
    primaryCtaLink: '/explore',
    secondaryCtaText: 'Start Selling',
    secondaryCtaLink: '/sell',
    heroBackgroundUrl: '',
    heroImageUrl: '',
    show3dSection: true,
    show3dObjects: true,
    showStatsSection: true,
    showCategoriesSection: true,
    showFeaturedSection: true,
    showRecentSection: true,
    showHowItWorksSection: true,
    showTrustSection: true,
    showBannersSection: true,
    showDeveloperSection: true,
    sectionOrder: [
      'hero',
      'banners',
      'categories',
      'featured',
      'recent',
      'how_it_works',
      'developer',
    ],
    trustItems: [
      {
        title: 'Student-focused marketplace',
        desc: 'Listings highlight campus name, pickup location, and semester relevance.',
      },
      {
        title: 'Transparent product info',
        desc: 'Standardized condition grades from New to Fair plus original MRP comparison in INR.',
      },
      {
        title: 'Private seller messaging',
        desc: 'Phone numbers and email stay hidden unless a seller chooses to share them.',
      },
      {
        title: 'Community reporting',
        desc: 'Report suspicious items or users directly for server-verified admin moderation.',
      },
    ],
    updatedAt: new Date().toISOString(),
  };
}

function defaultAboutContent(): AboutContentRecord {
  return {
    heading: 'Built to make campus buying smarter and selling effortless.',
    description:
      'Every semester, valuable textbooks, laptops, desk lamps, handwritten notes, and sports kits sit unused in hostel rooms while incoming students buy them brand new at full price. RESellit closes that loop with a fast, transparent marketplace designed specifically for Indian college communities.',
    mission:
      'Make academic, tech, and hostel essentials affordable and reusable for every student across campus.',
    vision:
      'A connected student network where useful gear stays in circulation and peer trading feels effortless and safe.',
    story:
      'Started from the everyday hostel problem of seniors leaving campus with great gear and freshers searching everywhere for honest deals.',
    whyResellit:
      'Zero commissions, INR-native pricing, built-in real-time chat, and server-verified moderation built specifically for college campuses.',
    benefits: [
      {
        title: 'Zero Listing Fees',
        body: 'Students keep 100% of every sale made directly with peers on campus.',
      },
      {
        title: 'Privacy by Default',
        body: 'Phone numbers and email addresses remain hidden unless you opt in to share them.',
      },
      {
        title: 'Verified Moderation',
        body: 'Community reporting connects directly to server-enforced admin moderation.',
      },
    ],
    images: [],
    teamMembers: [],
    updatedAt: new Date().toISOString(),
  };
}

function defaultFaqs(): FaqRecord[] {
  const now = new Date().toISOString();
  return [
    {
      id: 'faq_1',
      question: 'How do I complete a purchase safely?',
      answer:
        'Always message the seller inside RESellit first, then meet in a busy campus space (library plaza, student union, or hostel lobby) to inspect the item before paying.',
      sortOrder: 1,
      isActive: true,
      createdAt: now,
      updatedAt: now,
    },
    {
      id: 'faq_2',
      question: 'Are demo listings real products?',
      answer:
        'Sample seed listings are marked clearly with "Demo Listing" so you can always distinguish starter catalog items from live student submissions.',
      sortOrder: 2,
      isActive: true,
      createdAt: now,
      updatedAt: now,
    },
    {
      id: 'faq_3',
      question: 'How is my phone number protected?',
      answer:
        'By default your phone number and email are hidden on listings. You can opt in per listing and toggle visibility in your dashboard profile.',
      sortOrder: 3,
      isActive: true,
      createdAt: now,
      updatedAt: now,
    },
    {
      id: 'faq_4',
      question: 'How do I report a suspicious item or user?',
      answer:
        'Use the "Report listing" button on any product detail page or the flag icon inside any chat thread. Reports go straight to the admin moderation queue.',
      sortOrder: 4,
      isActive: true,
      createdAt: now,
      updatedAt: now,
    },
  ];
}

function defaultCategories(): CategoryRecord[] {
  return [
    {
      id: 'cat_books',
      slug: 'books',
      name: 'Books',
      description: 'Textbooks, reference manuals, competitive prep guides, and novels.',
      iconName: 'BookOpen',
      imageUrl: '',
      sortOrder: 1,
      isActive: true,
    },
    {
      id: 'cat_electronics',
      slug: 'electronics',
      name: 'Electronics',
      description: 'Laptops, monitors, tablets, calculators, and lab instruments.',
      iconName: 'Cpu',
      imageUrl: '',
      sortOrder: 2,
      isActive: true,
    },
    {
      id: 'cat_notes',
      slug: 'notes',
      name: 'Notes',
      description: 'Curated handwritten lecture notebooks, solved problem sets, and formula sheets.',
      iconName: 'FileText',
      imageUrl: '',
      sortOrder: 3,
      isActive: true,
    },
    {
      id: 'cat_accessories',
      slug: 'accessories',
      name: 'Accessories',
      description: 'Headphones, keyboards, backpacks, laptop sleeves, and desk gear.',
      iconName: 'Headphones',
      imageUrl: '',
      sortOrder: 4,
      isActive: true,
    },
    {
      id: 'cat_hostel',
      slug: 'hostel-essentials',
      name: 'Hostel Essentials',
      description: 'Study lamps, electric kettles, organizers, chairs, and room upgrades.',
      iconName: 'Home',
      imageUrl: '',
      sortOrder: 5,
      isActive: true,
    },
    {
      id: 'cat_sports',
      slug: 'sports',
      name: 'Sports',
      description: 'Rackets, cycles, dumbbells, running gear, and tournament kits.',
      iconName: 'Trophy',
      imageUrl: '',
      sortOrder: 6,
      isActive: true,
    },
  ];
}

function buildInitialSeed(): DatabaseSchema {
  const now = Date.now();
  const hoursAgo = (h: number) => new Date(now - h * 3600_000).toISOString();
  const daysAgo = (d: number) => new Date(now - d * 86400_000).toISOString();

  const demoSellers: ProfileRecord[] = [
    {
      id: 'usr_demo_aarav',
      email: 'aarav.demo@resellit.campus',
      passwordHash: '',
      fullName: 'Aarav Mehta',
      college: 'IIT Delhi',
      phone: '',
      showPhone: false,
      bio: 'Final-year Computer Science student upgrading workstation gear before graduation.',
      avatarUrl: '',
      role: 'student',
      emailVerified: true,
      suspended: false,
      blockedUserIds: [],
      isDemo: true,
      createdAt: daysAgo(120),
      updatedAt: daysAgo(4),
    },
    {
      id: 'usr_demo_priya',
      email: 'priya.demo@resellit.campus',
      passwordHash: '',
      fullName: 'Priya Nair',
      college: 'BITS Pilani',
      phone: '',
      showPhone: false,
      bio: 'Mechanical Engineering senior selling clean semester notes and lab textbooks.',
      avatarUrl: '',
      role: 'student',
      emailVerified: true,
      suspended: false,
      blockedUserIds: [],
      isDemo: true,
      createdAt: daysAgo(95),
      updatedAt: daysAgo(2),
    },
    {
      id: 'usr_demo_kabir',
      email: 'kabir.demo@resellit.campus',
      passwordHash: '',
      fullName: 'Kabir Verma',
      college: 'NIT Surathkal',
      phone: '',
      showPhone: false,
      bio: 'Design club lead and audio enthusiast keeping hostel gear in spotless condition.',
      avatarUrl: '',
      role: 'student',
      emailVerified: true,
      suspended: false,
      blockedUserIds: [],
      isDemo: true,
      createdAt: daysAgo(80),
      updatedAt: daysAgo(1),
    },
    {
      id: 'usr_demo_ananya',
      email: 'ananya.demo@resellit.campus',
      passwordHash: '',
      fullName: 'Ananya Rao',
      college: 'IISc Bengaluru',
      phone: '',
      showPhone: false,
      bio: 'Varsity badminton player clearing out spare tournament rackets and dorm lighting.',
      avatarUrl: '',
      role: 'student',
      emailVerified: true,
      suspended: false,
      blockedUserIds: [],
      isDemo: true,
      createdAt: daysAgo(62),
      updatedAt: daysAgo(3),
    },
  ];

  const products: ProductRecord[] = [
    {
      id: 'prd_demo_laptop',
      sellerId: 'usr_demo_aarav',
      title: '14" Anodized Ultrabook Laptop (16GB / 512GB SSD)',
      categorySlug: 'electronics',
      description:
        'Clean aluminum ultrabook used for three semesters of coding and CAD work. Battery holds 8+ hours easily, includes original 65W USB-C charger and sleeve. Zero dents or screen scratches — available for campus meetup verification.',
      price: 42999,
      originalPrice: 84999,
      currency: 'INR',
      condition: 'Like New',
      images: ['/src/assets/images/product_laptop_ultrabook_1798218292350.jpg'],
      college: 'IIT Delhi',
      location: 'Nilgiri Hostel Lobby',
      contactPreference: 'message',
      status: 'active',
      rejectionReason: '',
      views: 214,
      isFeatured: true,
      isTrending: true,
      isDemo: true,
      createdAt: hoursAgo(6),
      updatedAt: hoursAgo(6),
    },
    {
      id: 'prd_demo_books',
      sellerId: 'usr_demo_priya',
      title: 'CS & Physics Hardcover Textbook Bundle (3 Volumes)',
      categorySlug: 'books',
      description:
        'Bundle of three core hardcover references: Quantum Mechanics: Principles & Applications, Advanced Data Structures, and Economic Theory & Analysis. Minimal pencil notes on margins, crisp bindings, no missing pages.',
      price: 1299,
      originalPrice: 3999,
      currency: 'INR',
      condition: 'Good',
      images: ['/src/assets/images/product_engineering_books_1798218293506.jpg'],
      college: 'BITS Pilani',
      location: 'Central Library Plaza',
      contactPreference: 'message',
      status: 'active',
      rejectionReason: '',
      views: 173,
      isFeatured: true,
      isTrending: true,
      isDemo: true,
      createdAt: hoursAgo(14),
      updatedAt: hoursAgo(14),
    },
    {
      id: 'prd_demo_headphones',
      sellerId: 'usr_demo_kabir',
      title: 'Matte Black ANC Wireless Over-Ear Headphones',
      categorySlug: 'accessories',
      description:
        'Studio-tuned active noise-canceling headphones with titanium hinges and memory-foam cushions. Great for library deep-work sessions. Comes with braided USB-C cable, audio jack, and hardshell travel case.',
      price: 3499,
      originalPrice: 7999,
      currency: 'INR',
      condition: 'Like New',
      images: ['/src/assets/images/product_wireless_headphones_1798218293613.jpg'],
      college: 'NIT Surathkal',
      location: 'Architecture Block Courtyard',
      contactPreference: 'message',
      status: 'active',
      rejectionReason: '',
      views: 289,
      isFeatured: true,
      isTrending: true,
      isDemo: true,
      createdAt: hoursAgo(22),
      updatedAt: hoursAgo(22),
    },
    {
      id: 'prd_demo_notes',
      sellerId: 'usr_demo_priya',
      title: 'ME 451 Heat Transfer Handwritten Spiral Notes',
      categorySlug: 'notes',
      description:
        'Complete semester spiral notebook (140 gridded pages) covering conduction, convection, P-h diagrams, truss force-balance reviews, and worked exam derivations. Clean blue fountain-pen handwriting indexed by week.',
      price: 399,
      originalPrice: 850,
      currency: 'INR',
      condition: 'New',
      images: ['/src/assets/images/product_study_notes_1798218291671.jpg'],
      college: 'BITS Pilani',
      location: 'Academic Block C',
      contactPreference: 'message',
      status: 'active',
      rejectionReason: '',
      views: 146,
      isFeatured: false,
      isTrending: true,
      isDemo: true,
      createdAt: hoursAgo(30),
      updatedAt: hoursAgo(30),
    },
    {
      id: 'prd_demo_lamp',
      sellerId: 'usr_demo_kabir',
      title: 'Minimalist Matte Aluminum Architect Desk Lamp',
      categorySlug: 'hostel-essentials',
      description:
        'Warm dimmable LED study lamp with articulated matte black aluminum arm and weighted base. Soft glare-free beam ideal for late-night hostel study tables. Includes ceramic coaster bonus.',
      price: 899,
      originalPrice: 1999,
      currency: 'INR',
      condition: 'Like New',
      images: ['/src/assets/images/product_desk_lamp_1798218292979.jpg'],
      college: 'NIT Surathkal',
      location: 'Tower Hostel Block 4',
      contactPreference: 'message',
      status: 'active',
      rejectionReason: '',
      views: 118,
      isFeatured: false,
      isTrending: false,
      isDemo: true,
      createdAt: hoursAgo(42),
      updatedAt: hoursAgo(42),
    },
    {
      id: 'prd_demo_racket',
      sellerId: 'usr_demo_ananya',
      title: 'Carbon-Fiber Badminton Racket + 2 Feather Shuttles',
      categorySlug: 'sports',
      description:
        'Lightweight 82g carbon-fiber frame strung at 26 lbs with fresh matte grip and two practice feather shuttles. Used lightly as a backup racket during inter-college qualifiers.',
      price: 1199,
      originalPrice: 2799,
      currency: 'INR',
      condition: 'Good',
      images: ['/src/assets/images/product_sports_racket_1798218294091.jpg'],
      college: 'IISc Bengaluru',
      location: 'Gymkhana Indoor Court',
      contactPreference: 'message',
      status: 'active',
      rejectionReason: '',
      views: 132,
      isFeatured: false,
      isTrending: true,
      isDemo: true,
      createdAt: hoursAgo(50),
      updatedAt: hoursAgo(50),
    },
  ];

  return {
    profiles: demoSellers,
    adminRoles: [],
    categories: defaultCategories(),
    products,
    favorites: [],
    conversations: [],
    messages: [],
    notifications: [],
    pushSubscriptions: [],
    reports: [],
    websiteSettings: defaultWebsiteSettings(),
    homepageContent: defaultHomepageContent(),
    aboutContent: defaultAboutContent(),
    developerProfiles: [], // Populated directly by owner via Admin Panel (no fake persona)
    siteBanners: [],
    faqs: defaultFaqs(),
    adminActivityLogs: [],
    sessions: [],
    actionTokens: [],
    contacts: [],
    adminClaim: {
      claimed: false,
      adminUserId: null,
      claimedAt: null,
    },
  };
}

class JsonDatabase {
  private data: DatabaseSchema;
  private saveTimer: NodeJS.Timeout | null = null;

  constructor() {
    fs.mkdirSync(DATA_DIR, { recursive: true });
    fs.mkdirSync(UPLOADS_DIR, { recursive: true });
    this.data = this.load();
  }

  private migrateExisting(parsed: Partial<DatabaseSchema>): DatabaseSchema {
    const fallback = buildInitialSeed();
    let migrated = false;

    const profiles = Array.isArray(parsed.profiles) ? parsed.profiles : fallback.profiles;

    // Sync adminRoles for any existing admin user without overwriting their data
    const adminRoles = Array.isArray(parsed.adminRoles) ? [...parsed.adminRoles] : [];
    for (const p of profiles) {
      if (p.role === 'admin' && !adminRoles.some((r) => r.userId === p.id)) {
        adminRoles.push({
          userId: p.id,
          role: 'super_admin',
          grantedBy: null,
          createdAt: p.createdAt || new Date().toISOString(),
        });
        migrated = true;
      }
    }

    // Upgrade categories with iconName, imageUrl, isActive
    const rawCats = Array.isArray(parsed.categories) && parsed.categories.length > 0
      ? parsed.categories
      : defaultCategories();
    const iconLookup: Record<string, string> = {
      books: 'BookOpen',
      electronics: 'Cpu',
      notes: 'FileText',
      accessories: 'Headphones',
      'hostel-essentials': 'Home',
      sports: 'Trophy',
    };
    const categories: CategoryRecord[] = rawCats.map((c, idx) => {
      const needsPatch = c.iconName === undefined || c.imageUrl === undefined || c.isActive === undefined;
      if (needsPatch) migrated = true;
      return {
        id: c.id,
        slug: c.slug,
        name: c.name,
        description: c.description || '',
        iconName: c.iconName || iconLookup[c.slug] || 'Package',
        imageUrl: c.imageUrl || '',
        sortOrder: typeof c.sortOrder === 'number' ? c.sortOrder : idx + 1,
        isActive: typeof c.isActive === 'boolean' ? c.isActive : true,
      };
    });

    // Migrate products: add currency='INR', rejectionReason, isFeatured, and convert legacy USD demo prices
    const rawProducts = Array.isArray(parsed.products) ? parsed.products : fallback.products;
    const products: ProductRecord[] = rawProducts.map((p) => {
      const updated = { ...p };
      if (!updated.currency) {
        if (updated.isDemo && DEMO_INR_MIGRATION[updated.id]) {
          updated.price = DEMO_INR_MIGRATION[updated.id].price;
          updated.originalPrice = DEMO_INR_MIGRATION[updated.id].originalPrice;
        }
        updated.currency = 'INR';
        migrated = true;
      }
      if (typeof updated.rejectionReason !== 'string') {
        updated.rejectionReason = '';
        migrated = true;
      }
      if (typeof updated.isFeatured !== 'boolean') {
        updated.isFeatured = Boolean(updated.isTrending);
        migrated = true;
      }
      return updated;
    });

    const reports = Array.isArray(parsed.reports)
      ? parsed.reports.map((r) => ({
          ...r,
          actionTaken: typeof r.actionTaken === 'string' ? r.actionTaken : '',
        }))
      : [];

    const db: DatabaseSchema = {
      profiles,
      adminRoles,
      categories,
      products,
      favorites: Array.isArray(parsed.favorites) ? parsed.favorites : [],
      conversations: Array.isArray(parsed.conversations) ? parsed.conversations : [],
      messages: Array.isArray(parsed.messages) ? parsed.messages : [],
      notifications: Array.isArray(parsed.notifications) ? parsed.notifications : [],
      pushSubscriptions: Array.isArray(parsed.pushSubscriptions) ? parsed.pushSubscriptions : [],
      reports,
      websiteSettings: parsed.websiteSettings
        ? {
            ...defaultWebsiteSettings(),
            ...parsed.websiteSettings,
            managedCampuses: Array.isArray(parsed.websiteSettings.managedCampuses)
              ? parsed.websiteSettings.managedCampuses.filter((c) => typeof c === 'string' && c.trim().length > 0)
              : [],
            removedCampuses: Array.isArray(parsed.websiteSettings.removedCampuses)
              ? parsed.websiteSettings.removedCampuses.filter((c) => typeof c === 'string' && c.trim().length > 0)
              : [],
          }
        : defaultWebsiteSettings(),
      homepageContent: parsed.homepageContent
        ? { ...defaultHomepageContent(), ...parsed.homepageContent }
        : defaultHomepageContent(),
      aboutContent: parsed.aboutContent
        ? { ...defaultAboutContent(), ...parsed.aboutContent }
        : defaultAboutContent(),
      developerProfiles: Array.isArray(parsed.developerProfiles) ? parsed.developerProfiles : [],
      siteBanners: Array.isArray(parsed.siteBanners) ? parsed.siteBanners : [],
      faqs: Array.isArray(parsed.faqs) && parsed.faqs.length > 0 ? parsed.faqs : defaultFaqs(),
      adminActivityLogs: Array.isArray(parsed.adminActivityLogs) ? parsed.adminActivityLogs : [],
      sessions: Array.isArray(parsed.sessions) ? parsed.sessions : [],
      actionTokens: Array.isArray(parsed.actionTokens) ? parsed.actionTokens : [],
      contacts: Array.isArray(parsed.contacts) ? parsed.contacts : [],
      adminClaim: parsed.adminClaim ?? fallback.adminClaim,
    };

    if (migrated || !parsed.websiteSettings || !parsed.homepageContent || !parsed.aboutContent) {
      this.writeSync(db);
    }
    return db;
  }

  private load(): DatabaseSchema {
    if (!fs.existsSync(DB_FILE)) {
      const seed = buildInitialSeed();
      this.writeSync(seed);
      return seed;
    }
    try {
      const raw = fs.readFileSync(DB_FILE, 'utf-8');
      const parsed = JSON.parse(raw) as Partial<DatabaseSchema>;
      return this.migrateExisting(parsed);
    } catch (err) {
      const backupPath = `${DB_FILE}.corrupt-${Date.now()}.bak`;
      try {
        fs.copyFileSync(DB_FILE, backupPath);
        console.error(
          `Failed to parse database file; backed up original to ${backupPath} and refusing to silently overwrite:`,
          err,
        );
      } catch (backupErr) {
        console.error('Failed to read database file and backup also failed:', err, backupErr);
      }
      throw new Error(
        'Database file could not be parsed. Refusing to overwrite existing accounts; inspect the backup file.',
      );
    }
  }

  private writeSync(snapshot: DatabaseSchema): void {
    const tmpFile = `${DB_FILE}.tmp`;
    const serialized = JSON.stringify(snapshot, null, 2);
    const fd = fs.openSync(tmpFile, 'w');
    try {
      fs.writeFileSync(fd, serialized, 'utf-8');
      fs.fsyncSync(fd);
    } finally {
      fs.closeSync(fd);
    }
    fs.renameSync(tmpFile, DB_FILE);
  }

  get state(): DatabaseSchema {
    return this.data;
  }

  commit(): void {
    if (this.saveTimer) clearTimeout(this.saveTimer);
    this.saveTimer = setTimeout(() => {
      try {
        this.writeSync(this.data);
      } catch (err) {
        console.error('Failed to persist database snapshot:', err);
      }
      this.saveTimer = null;
    }, 80);
  }

  commitNow(): void {
    if (this.saveTimer) {
      clearTimeout(this.saveTimer);
      this.saveTimer = null;
    }
    this.writeSync(this.data);
  }
}

export const store = new JsonDatabase();

export function toPublicProfile(
  profile: ProfileRecord,
  options?: { includeEmail?: boolean; includePhone?: boolean },
): PublicProfile {
  const pub: PublicProfile = {
    id: profile.id,
    fullName: profile.fullName,
    college: profile.college,
    bio: profile.bio,
    avatarUrl: profile.avatarUrl,
    emailVerified: profile.emailVerified,
    isDemo: profile.isDemo,
    createdAt: profile.createdAt,
  };
  if (options?.includePhone && profile.showPhone && profile.phone) {
    pub.phone = profile.phone;
  }
  if (options?.includeEmail && profile.email) {
    pub.email = profile.email;
  }
  return pub;
}

export function toSelfProfile(profile: ProfileRecord): SelfProfile {
  const roleRec = store.state.adminRoles.find((r) => r.userId === profile.id);
  return {
    id: profile.id,
    email: profile.email,
    fullName: profile.fullName,
    college: profile.college,
    phone: profile.phone,
    showPhone: profile.showPhone,
    bio: profile.bio,
    avatarUrl: profile.avatarUrl,
    role: profile.role,
    adminLevel: roleRec?.role,
    emailVerified: profile.emailVerified,
    suspended: profile.suspended,
    blockedUserIds: profile.blockedUserIds,
    isDemo: profile.isDemo,
    createdAt: profile.createdAt,
  };
}
