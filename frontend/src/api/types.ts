export interface MosqueSummary {
  slug: string;
  name: string;
  area: string;
  isDemo?: boolean;
}

export interface SubscriptionStatus {
  /** "demo" | "trial" | "active" | "grace" | "expired" | "admin" */
  state: string;
  isDemo: boolean;
  trialEndsAt: string | null;
  subscriptionEndsAt: string | null;
  graceEndsAt: string | null;
  daysRemaining: number | null;
  isLocked: boolean;
}

export interface SubscriptionPlan {
  id: number;
  code: string;
  name: string;
  tagline: string;
  monthlyPrice: number;
  yearlyPrice: number;
  trialDays: number;
  features: string[];
}

export interface PaymentInfo {
  bankName: string;
  bankAccountNumber: string;
  bankAccountHolder: string;
  contactEmail: string;
  contactWhatsApp: string;
  contactWhatsAppUrl: string;
  graceDays: number;
}

export interface DemoInfo {
  available: boolean;
  slug: string;
  mosqueName: string | null;
}

export interface SubscriptionPublic {
  plans: SubscriptionPlan[];
  payment: PaymentInfo;
  demo: DemoInfo;
}

export type BillingCycle = 'monthly' | 'yearly';

export interface CreateSubscriptionOrderPayload {
  mosqueName: string;
  area: string;
  address: string;
  contactName: string;
  contactEmail: string;
  contactPhone: string;
  billingCycle: BillingCycle;
  notes?: string | null;
  planCode?: string | null;
}

export interface SubscriptionOrderPublic {
  orderNumber: string;
  planName: string;
  mosqueName: string;
  billingCycle: BillingCycle;
  billingCycleLabel: string;
  amount: number;
  status: string;
  createdAt: string;
  payment: PaymentInfo;
}

export interface SubscriptionOrder {
  id: number;
  orderNumber: string;
  planId: number;
  planName: string;
  mosqueName: string;
  area: string;
  address: string;
  contactName: string;
  contactEmail: string;
  contactPhone: string;
  billingCycle: BillingCycle;
  billingCycleLabel: string;
  amount: number;
  notes: string | null;
  adminNotes: string | null;
  status: string;
  statusLabel: string;
  createdAt: string;
  updatedAt: string;
  paidAt: string | null;
  activatedAt: string | null;
  activatedMosqueId: number | null;
  activatedMosqueSlug: string | null;
  activatedMosqueName: string | null;
}

export interface UpdateOrderPayload {
  status?: string;
  adminNotes?: string | null;
}

export interface ActivateOrderPayload {
  mosqueId?: number | null;
  createMosque?: boolean;
  openingBalance?: number | null;
}

export interface ActivateOrderResponse {
  order: SubscriptionOrder;
  mosqueId: number;
  mosqueSlug: string;
  mosqueName: string;
  subscription: SubscriptionStatus;
}

export interface ExtendSubscriptionResponse {
  mosqueId: number;
  mosqueSlug: string;
  mosqueName: string;
  subscription: SubscriptionStatus;
}

export interface MySubscription {
  mosqueId: number;
  mosqueSlug: string;
  mosqueName: string;
  subscription: SubscriptionStatus;
}

export interface MosqueProfile extends MosqueSummary {
  address: string;
  phone: string | null;
  email: string | null;
  description: string | null;
  transparencyStatement: string | null;
  privacyNote: string | null;
  officeHours: string | null;
  reportingCycle: string | null;
  archiveNote: string | null;
  instagramLabel: string | null;
  instagramUrl: string | null;
  youtubeLabel: string | null;
  youtubeUrl: string | null;
  imageUrl: string | null;
  activePeriodKey: string | null;
  activePeriodLabel: string | null;
  lastPublishedAt: string | null;
}

export interface PublicTransaction {
  reference: string;
  txDate: string; // yyyy-MM-dd
  description: string;
  category: string;
  type: 'Pemasukan' | 'Pengeluaran';
  amount: number;
  publicNote: string | null;
  publishedAt: string | null;
}

export interface CategoryAmount {
  name: string;
  amount: number;
  percent: number;
}

export interface CashflowPoint {
  periodKey: string;
  label: string;
  shortLabel: string;
  income: number;
  expense: number;
  openingBalance: number;
  closingBalance: number;
}

export interface Overview {
  mosque: MosqueSummary;
  periodKey: string;
  periodLabel: string;
  openingBalance: number;
  totalIncome: number;
  totalExpense: number;
  closingBalance: number;
  monthTxCount: number;
  cashflow: CashflowPoint[];
  incomeByCategory: CategoryAmount[];
  expenseByCategory: CategoryAmount[];
  recentTransactions: PublicTransaction[];
  lastPublishedAt: string | null;
}

export interface TransactionList {
  items: PublicTransaction[];
  totalPublished: number;
}

export interface TransactionDetail {
  transaction: PublicTransaction;
  category: string;
  publicNote: string | null;
  mosque: MosqueSummary;
  publishedAt: string | null;
  reportMonthKey: string | null;
  reportMonthLabel: string | null;
}

// ---------------------------------------------------------------- public portal content (banners, gallery, QRIS)
export interface PublicAnnouncement {
  id: number;
  title: string;
  subtitle: string | null;
  imageUrl: string;
  linkUrl: string | null;
}

export interface PublicPhoto {
  id: number;
  imageUrl: string;
  caption: string | null;
  isCover: boolean;
}

export interface PublicQris {
  imageUrl: string;
  merchantName: string;
  isDemo: boolean;
}

export interface PublicPortalContent {
  announcements: PublicAnnouncement[];
  photos: PublicPhoto[];
  coverImageUrl: string | null;
  qris: PublicQris | null;
}

export interface QrisDonationPayload {
  amount: number;
  purpose: 'Sedekah' | 'Infak';
  donorName?: string | null;
  note?: string | null;
}

export interface QrisDonationReceipt {
  reference: string;
  transactionReference: string | null;
  amount: number;
  purpose: string;
  status: string;
  createdAt: string;
  message: string;
}

export interface PeriodOption {
  periodKey: string;
  label: string;
}

export interface ReportOptions {
  monthly: PeriodOption[];
  annual: PeriodOption[];
  defaultPeriodKey: string | null;
}

export interface Report {
  mode: 'monthly' | 'annual';
  periodKey: string;
  label: string;
  sheetTitle: string;
  periodLine: string;
  mosqueName: string;
  mosqueArea: string;
  openingBalance: number;
  totalIncome: number;
  totalExpense: number;
  closingBalance: number;
  incomeByCategory: CategoryAmount[];
  expenseByCategory: CategoryAmount[];
  cashflow: CashflowPoint[];
  cashflowTitle: string;
  publishedAt: string;
  documentNumber: string;
  approvedByName: string;
  approvedByRole: string;
  txCount: number;
}

// ---------------------------------------------------------------- admin
export interface AdminUser {
  id: number;
  name: string;
  email: string;
  role: string;
  mosqueSlug: string;
  mosqueName: string;
  mosqueArea: string;
}

export interface LoginResponse {
  token: string;
  expiresAt: string;
  user: AdminUser;
}

export interface AdminCategory {
  id: number;
  name: string;
  type: 'Pemasukan' | 'Pengeluaran';
}

export interface AdminTransaction {
  id: number;
  reference: string;
  txDate: string;
  description: string;
  categoryId: number;
  category: string;
  type: 'Pemasukan' | 'Pengeluaran';
  amount: number;
  publicNote: string | null;
  internalNote: string | null;
  donorName: string | null;
  status: 'pending' | 'published';
  createdAt: string;
  publishedAt: string | null;
}

export interface AdminOverview {
  mosque: MosqueSummary;
  user: AdminUser;
  pendingCount: number;
  publishedThisMonthCount: number;
  closingBalance: number;
  periodKey: string;
  periodLabel: string;
  pending: AdminTransaction[];
  recentPublished: AdminTransaction[];
  lastPublishedAt: string | null;
  categories: AdminCategory[];
}

export interface CreateTransactionPayload {
  description: string;
  type: 'Pemasukan' | 'Pengeluaran';
  categoryId: number;
  amount: number;
  publicNote?: string | null;
  txDate?: string | null;
}

export interface ApproveResponse {
  transaction: AdminTransaction;
  pendingCount: number;
  publishedThisMonthCount: number;
  closingBalance: number;
  lastPublishedAt: string | null;
  periodKey: string;
  periodLabel: string;
}

// ---------------------------------------------------------------- system admin (mosques & users)
export interface AdminMosque {
  id: number;
  slug: string;
  name: string;
  area: string;
  address: string;
  phone: string | null;
  email: string | null;
  description: string | null;
  officeHours: string | null;
  userCount: number;
  transactionCount: number;
  publishedTransactionCount: number;
  pendingTransactionCount: number;
  latestPeriodKey: string | null;
  closingBalance: number;
  lastPublishedAt: string | null;
  subscription: SubscriptionStatus;
}

export interface CreateMosquePayload {
  name: string;
  area: string;
  address: string;
  phone?: string | null;
  email?: string | null;
  description?: string | null;
  officeHours?: string | null;
  openingBalance?: number | null;
}

export interface UpdateMosquePayload {
  name: string;
  area: string;
  address: string;
  phone?: string | null;
  email?: string | null;
  description?: string | null;
  officeHours?: string | null;
}

export interface AdminManagedUser {
  id: number;
  name: string;
  email: string;
  role: string;
  mosqueId: number;
  mosqueName: string;
  mosqueSlug: string;
  mosqueArea: string;
  createdAt: string;
}

export interface CreateUserPayload {
  name: string;
  email: string;
  password: string;
  role: string;
  mosqueId: number;
}

export interface UpdateUserPayload {
  name: string;
  email: string;
  password?: string | null;
  role: string;
  mosqueId: number;
}

export const BENDAHARA_ROLE = 'Bendahara DKM';
export const KETUA_ROLE = 'Ketua DKM';
export const SYSTEM_ADMIN_ROLE = 'Admin Sistem';
export const ADMIN_ROLES = [BENDAHARA_ROLE, KETUA_ROLE, SYSTEM_ADMIN_ROLE] as const;
export const CONTENT_MANAGER_ROLES = [KETUA_ROLE, SYSTEM_ADMIN_ROLE] as const;

// ---------------------------------------------------------------- portal content management (Ketua DKM & Admin Sistem)
export interface AdminAnnouncement {
  id: number;
  title: string;
  subtitle: string | null;
  imageUrl: string;
  linkUrl: string | null;
  isActive: boolean;
  sortOrder: number;
  createdAt: string;
}

export interface AdminPhoto {
  id: number;
  imageUrl: string;
  caption: string | null;
  isCover: boolean;
  sortOrder: number;
  createdAt: string;
}

export interface AdminQris {
  imageUrl: string | null;
  merchantName: string | null;
}

export interface AdminQrisDonation {
  id: number;
  reference: string;
  donorName: string | null;
  amount: number;
  purpose: string;
  note: string | null;
  status: string;
  transactionId: number | null;
  transactionReference: string | null;
  transactionStatus: string | null;
  createdAt: string;
  verifiedAt: string | null;
}

export interface AdminPortalContent {
  mosqueId: number;
  mosqueSlug: string;
  mosqueName: string;
  isDemo: boolean;
  announcements: AdminAnnouncement[];
  photos: AdminPhoto[];
  qris: AdminQris;
  donations: AdminQrisDonation[];
}

export interface UpdatePhotoPayload {
  caption?: string | null;
  isCover: boolean;
}
