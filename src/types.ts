export type UserRole = 'student' | 'admin';
export type AdminLevel = 'super_admin' | 'moderator';
export type CurrencyCode = 'INR' | 'USD' | 'EUR';
export type ThemeMode = 'dark' | 'light';
export type AccentPreset = 'lime' | 'cyan' | 'amber' | 'violet';
export type AnimationIntensity = 'normal' | 'subtle' | 'minimal';

export type ProductCondition = 'New' | 'Like New' | 'Good' | 'Fair';
export type ContactPreference = 'message' | 'message_and_phone' | 'email';
export type ProductStatus = 'pending' | 'active' | 'rejected' | 'sold' | 'archived' | 'removed';

export interface PublicUser {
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

export interface SelfUser extends PublicUser {
  email: string;
  phone: string;
  showPhone: boolean;
  role: UserRole;
  adminLevel?: AdminLevel;
  suspended: boolean;
  blockedUserIds: string[];
}

export interface Category {
  id: string;
  slug: string;
  name: string;
  description: string;
  iconName: string;
  imageUrl: string;
  sortOrder: number;
  isActive: boolean;
  productCount: number;
}

export interface Product {
  id: string;
  sellerId: string;
  title: string;
  categorySlug: string;
  categoryName: string;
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
  favoriteCount: number;
  isFavorited: boolean;
  isFeatured: boolean;
  isTrending: boolean;
  isDemo: boolean;
  createdAt: string;
  updatedAt: string;
  seller: PublicUser;
}

export interface Message {
  id: string;
  conversationId: string;
  senderId: string;
  body: string;
  readBy: string[];
  createdAt: string;
  senderName?: string;
  senderAvatarUrl?: string;
  productId?: string;
  productTitle?: string;
  productImage?: string;
  productPrice?: number;
}

export interface ConversationReadPayload {
  conversationId: string;
  readerId: string;
  messageIds: string[];
  readAt: string;
}

export interface Conversation {
  id: string;
  productId: string;
  buyerId: string;
  sellerId: string;
  lastMessageAt: string;
  createdAt: string;
  unreadCount: number;
  lastMessage: Message | null;
  otherUser: PublicUser;
  product: {
    id: string;
    title: string;
    price: number;
    image: string;
    status: ProductStatus;
  } | null;
}

export interface DashboardOverview {
  stats: {
    activeListings: number;
    soldListings: number;
    pendingListings: number;
    archivedListings: number;
    totalViews: number;
    wishlistCount: number;
    totalConversations: number;
    buyerConversations: number;
    sellerConversations: number;
    unreadMessages: number;
    unreadNotifications: number;
  };
  recentConversations: Conversation[];
  recentNotifications: NotificationItem[];
  purchases: Conversation[];
  sales: Conversation[];
}

export interface NotificationItem {
  id: string;
  userId: string;
  type: 'message' | 'wishlist' | 'listing' | 'report' | 'verification' | 'system';
  title: string;
  body: string;
  linkPath: string;
  read: boolean;
  createdAt: string;
}

export interface ReportItem {
  id: string;
  reporterId: string;
  reporterName: string;
  targetType: 'product' | 'user';
  targetId: string;
  targetLabel: string;
  reason: string;
  details: string;
  status: 'open' | 'reviewed' | 'resolved' | 'dismissed';
  resolutionNote: string;
  actionTaken: string;
  createdAt: string;
  updatedAt: string;
}

export interface MarketplaceStats {
  activeListings: number;
  registeredStudents: number;
  campuses: number;
  demoListings: number;
}

export interface WebsiteLink {
  label: string;
  url: string;
}

export interface WebsiteSettings {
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
  updatedAt: string;
}

export interface HomepageContent {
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
  trustItems: Array<{ title: string; desc: string }>;
  updatedAt: string;
}

export interface AboutContent {
  heading: string;
  description: string;
  mission: string;
  vision: string;
  story: string;
  whyResellit: string;
  benefits: Array<{ title: string; body: string }>;
  images: string[];
  teamMembers: Array<{ name: string; role: string; bio: string; photoUrl: string }>;
  updatedAt: string;
}

export interface DeveloperProfile {
  id: string;
  fullName: string;
  designation: string;
  photoUrl: string;
  shortIntro: string;
  biography: string;
  skills: string[];
  projects: Array<{ title: string; description: string; url: string }>;
  githubUrl: string;
  linkedinUrl: string;
  portfolioUrl: string;
  email: string;
  isVisible: boolean;
  sortOrder: number;
  createdAt: string;
  updatedAt: string;
}

export interface SiteBanner {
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

export interface FaqItem {
  id: string;
  question: string;
  answer: string;
  sortOrder: number;
  isActive: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface AdminActivityLog {
  id: string;
  adminId: string | null;
  adminName: string;
  action: string;
  entityType: string;
  entityId: string;
  details: string;
  createdAt: string;
}

export interface SiteConfig {
  settings: WebsiteSettings;
  homepage: HomepageContent;
  about: AboutContent;
  banners: SiteBanner[];
  faqs: FaqItem[];
  developers: DeveloperProfile[];
}
