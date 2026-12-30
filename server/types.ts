export type UserRole = 'student' | 'admin';
export type AdminLevel = 'super_admin' | 'moderator';

export type CurrencyCode = 'INR' | 'USD' | 'EUR';
export type ThemeMode = 'dark' | 'light';
export type AccentPreset = 'lime' | 'cyan' | 'amber' | 'violet';
export type AnimationIntensity = 'normal' | 'subtle' | 'minimal';

export type ProductCondition = 'New' | 'Like New' | 'Good' | 'Fair';

export type ContactPreference = 'message' | 'message_and_phone' | 'email';

export type ProductStatus = 'pending' | 'active' | 'rejected' | 'sold' | 'archived' | 'removed';

export type ReportTargetType = 'product' | 'user';

export type ReportStatus = 'open' | 'reviewed' | 'resolved' | 'dismissed';

export interface ProfileRecord {
  id: string;
  email: string;
  passwordHash: string;
  fullName: string;
  college: string;
  phone: string;
  showPhone: boolean;
  bio: string;
  avatarUrl: string;
  role: UserRole;
  emailVerified: boolean;
  suspended: boolean;
  blockedUserIds: string[];
  isDemo: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface AdminRoleRecord {
  userId: string;
  role: AdminLevel;
  grantedBy: string | null;
  createdAt: string;
}

export interface PublicProfile {
  id: string;
  fullName: string;
  college: string;
  bio: string;
  avatarUrl: string;
  emailVerified: boolean;
  isDemo: boolean;
  createdAt: string;
  phone?: string;
  email?: string;
}

export interface SelfProfile extends PublicProfile {
  email: string;
  phone: string;
  showPhone: boolean;
  role: UserRole;
  adminLevel?: AdminLevel;
  suspended: boolean;
  blockedUserIds: string[];
}

export interface CategoryRecord {
  id: string;
  slug: string;
  name: string;
  description: string;
  iconName: string;
  imageUrl: string;
  sortOrder: number;
  isActive: boolean;
}

export interface ProductRecord {
  id: string;
  sellerId: string;
  title: string;
  categorySlug: string;
  description: string;
  price: number;
  originalPrice: number | null;
  currency: CurrencyCode;
  condition: ProductCondition;
  images: string[];
  college: string;
  location: string;
  contactPreference: ContactPreference;
  status: ProductStatus;
  rejectionReason: string;
  views: number;
  isFeatured: boolean;
  isTrending: boolean;
  isDemo: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface FavoriteRecord {
  id: string;
  userId: string;
  productId: string;
  createdAt: string;
}

export interface ConversationRecord {
  id: string;
  productId: string;
  buyerId: string;
  sellerId: string;
  lastMessageAt: string;
  createdAt: string;
}

export interface MessageRecord {
  id: string;
  conversationId: string;
  senderId: string;
  body: string;
  readBy: string[];
  createdAt: string;
}

export interface NotificationRecord {
  id: string;
  userId: string;
  type: 'message' | 'wishlist' | 'listing' | 'report' | 'verification' | 'system';
  title: string;
  body: string;
  linkPath: string;
  read: boolean;
  createdAt: string;
}

export interface ReportRecord {
  id: string;
  reporterId: string;
  targetType: ReportTargetType;
  targetId: string;
  reason: string;
  details: string;
  status: ReportStatus;
  resolutionNote: string;
  actionTaken: string;
  resolvedBy: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface WebsiteLink {
  label: string;
  url: string;
}

export interface WebsiteSettingsRecord {
  siteName: string;
  tagline: string;
  logoUrl: string;
  faviconUrl: string;
  contactEmail: string;
  contactPhone: string;
  collegeInfo: string;
  defaultCurrency: CurrencyCode;
  themeMode: ThemeMode;
  accentPreset: AccentPreset;
  animationIntensity: AnimationIntensity;
  maintenanceMode: boolean;
  maintenanceMessage: string;
  seoTitle: string;
  seoDescription: string;
  requireListingApproval: boolean;
  footerDescription: string;
  footerCopyright: string;
  socialGithub: string;
  socialLinkedin: string;
  socialTwitter: string;
  socialInstagram: string;
  importantLinks: WebsiteLink[];
  managedCampuses?: string[];
  removedCampuses?: string[];
  updatedAt: string;
}

export interface TrustItem {
  title: string;
  desc: string;
}

export interface HomepageContentRecord {
  heroSubtitle: string;
  heroHeading: string;
  heroDescription: string;
  primaryCtaText: string;
  primaryCtaLink: string;
  secondaryCtaText: string;
  secondaryCtaLink: string;
  heroBackgroundUrl: string;
  heroImageUrl: string;
  show3dSection: boolean;
  show3dObjects: boolean;
  showStatsSection: boolean;
  showCategoriesSection: boolean;
  showFeaturedSection: boolean;
  showRecentSection: boolean;
  showHowItWorksSection: boolean;
  showTrustSection: boolean;
  showBannersSection: boolean;
  showDeveloperSection: boolean;
  sectionOrder: string[];
  trustItems: TrustItem[];
  updatedAt: string;
}

export interface BenefitItem {
  title: string;
  body: string;
}

export interface TeamMember {
  name: string;
  role: string;
  bio: string;
  photoUrl: string;
}

export interface AboutContentRecord {
  heading: string;
  description: string;
  mission: string;
  vision: string;
  story: string;
  whyResellit: string;
  benefits: BenefitItem[];
  images: string[];
  teamMembers: TeamMember[];
  updatedAt: string;
}

export interface DeveloperProject {
  title: string;
  description: string;
  url: string;
}

export interface DeveloperProfileRecord {
  id: string;
  fullName: string;
  designation: string;
  photoUrl: string;
  shortIntro: string;
  biography: string;
  skills: string[];
  projects: DeveloperProject[];
  githubUrl: string;
  linkedinUrl: string;
  portfolioUrl: string;
  email: string;
  isVisible: boolean;
  sortOrder: number;
  createdAt: string;
  updatedAt: string;
}

export interface SiteBannerRecord {
  id: string;
  heading: string;
  description: string;
  imageUrl: string;
  buttonText: string;
  buttonLink: string;
  isEnabled: boolean;
  sortOrder: number;
  createdAt: string;
  updatedAt: string;
}

export interface FaqRecord {
  id: string;
  question: string;
  answer: string;
  sortOrder: number;
  isActive: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface AdminActivityLogRecord {
  id: string;
  adminId: string | null;
  adminName: string;
  action: string;
  entityType: string;
  entityId: string;
  details: string;
  createdAt: string;
}

export interface SessionRecord {
  tokenHash: string;
  userId: string;
  expiresAt: string;
  createdAt: string;
}

export interface ActionTokenRecord {
  tokenHash: string;
  userId: string;
  purpose: 'email_verify' | 'password_reset';
  expiresAt: string;
  createdAt: string;
}

export interface ContactSubmission {
  id: string;
  name: string;
  email: string;
  subject: string;
  message: string;
  createdAt: string;
}

export interface AdminClaimState {
  claimed: boolean;
  adminUserId: string | null;
  claimedAt: string | null;
}

export interface PushSubscriptionRecord {
  id: string;
  userId: string;
  endpoint: string;
  p256dh: string;
  auth: string;
  userAgent: string;
  createdAt: string;
  updatedAt: string;
}

export interface DatabaseSchema {
  profiles: ProfileRecord[];
  adminRoles: AdminRoleRecord[];
  categories: CategoryRecord[];
  products: ProductRecord[];
  favorites: FavoriteRecord[];
  conversations: ConversationRecord[];
  messages: MessageRecord[];
  notifications: NotificationRecord[];
  pushSubscriptions: PushSubscriptionRecord[];
  reports: ReportRecord[];
  websiteSettings: WebsiteSettingsRecord;
  homepageContent: HomepageContentRecord;
  aboutContent: AboutContentRecord;
  developerProfiles: DeveloperProfileRecord[];
  siteBanners: SiteBannerRecord[];
  faqs: FaqRecord[];
  adminActivityLogs: AdminActivityLogRecord[];
  sessions: SessionRecord[];
  actionTokens: ActionTokenRecord[];
  contacts: ContactSubmission[];
  adminClaim: AdminClaimState;
}
