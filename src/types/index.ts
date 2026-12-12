export type ProductCategory =
  | 'Spatial'
  | 'Audio'
  | 'Computing'
  | 'Wearables'
  | 'Home'
  | 'Accessories';

export type Model3DType =
  | 'spatial-visor'
  | 'studio-headphones'
  | 'precision-laptop'
  | 'titanium-watch'
  | 'acoustic-cylinder'
  | 'desk-monolith';

export type UserRole = 'customer' | 'admin';

export interface AuthUser {
  id: number;
  name: string;
  email: string;
  phone: string;
  role: UserRole;
  tier: string;
  isActive?: boolean;
  createdAt?: string;
}

export interface ProductFinish {
  id: string;
  name: string;
  hex: string;
  metalness: number;
  roughness: number;
}

export interface ProductSpec {
  label: string;
  value: string;
}

export interface ProductReview {
  id: string;
  author: string;
  role: string;
  rating: number;
  date: string;
  comment: string;
}

export interface Product {
  id: string;
  slug: string;
  name: string;
  tagline: string;
  category: ProductCategory;
  price: number;
  compareAtPrice?: number;
  badge?: string;
  rating: number;
  reviewCount: number;
  stock: number;
  lowStockThreshold?: number;
  sku: string;
  isFeatured?: boolean;
  isTrending?: boolean;
  has3DModel: boolean;
  model3DType: Model3DType;
  heroImage: string;
  gallery: {
    src: string;
    alt: string;
    caption: string;
  }[];
  finishes: ProductFinish[];
  capacities?: string[];
  description: string;
  highlights: string[];
  specs: ProductSpec[];
  reviews: ProductReview[];
}

export interface Collection {
  id: string;
  slug: ProductCategory;
  title: string;
  subtitle: string;
  description: string;
  image: string;
  itemCount: number;
  accentLabel: string;
}

export interface BagItem {
  id?: number;
  productId: string;
  finishId: string;
  capacity?: string;
  quantity: number;
  product?: Product;
}

export interface IndianAddress {
  id?: number;
  customerName: string;
  mobile: string;
  houseFlat: string;
  street: string;
  area: string;
  city: string;
  state: string;
  pinCode: string;
  country: string;
}

export type IndianPaymentMethod = 'UPI' | 'DEBIT_CARD' | 'CREDIT_CARD' | 'COD';
export type PaymentState = 'Pending' | 'Successful' | 'Failed' | 'Refunded';

export interface OrderRecord {
  id: string;
  orderNumber: string;
  date: string;
  status: string;
  paymentMethod: IndianPaymentMethod;
  paymentStatus: PaymentState;
  transactionRef?: string;
  subtotal: number;
  shippingFee: number;
  gstAmount: number;
  total: number;
  items: {
    productId: string;
    name: string;
    finishName: string;
    capacity?: string;
    quantity: number;
    price: number;
    image: string;
  }[];
  shippingAddress: string;
  addressDetails?: IndianAddress;
}

export interface AutomationWorkflowDef {
  key: string;
  workflowId: string;
  name: string;
  description: string;
  webhookPath: string;
  n8nRegistered: boolean;
}

export interface AutomationExecution {
  id: number;
  workflowKey: string;
  workflowName: string;
  n8nWorkflowId: string;
  n8nExecutionId?: string | null;
  status: 'pending' | 'success' | 'failed';
  source: string;
  durationMs?: number | null;
  requestPayload?: Record<string, unknown>;
  responsePayload?: Record<string, unknown>;
  errorMessage?: string | null;
  createdAt: string;
}

export interface SecurityScenarioRun {
  id: number;
  scenarioKey: 'webhook_spoofing' | 'replay_attack' | 'prompt_injection';
  mode: 'vulnerable' | 'secured';
  attackDetected: boolean;
  blocked: boolean;
  httpStatus: number;
  summary: string;
  evidence: Record<string, unknown>;
  createdAt: string;
}

export interface AdminAnalyticsResponse {
  totalRevenue: number;
  totalOrders: number;
  paidOrders: number;
  failedPayments: number;
  totalCustomers: number;
  lowStockProducts: number;
  totalUnitsInStock: number;
  revenueSeries: {
    label: string;
    revenue: number;
    orders: number;
  }[];
  categoryStock: {
    category: string;
    units: number;
    pct: number;
  }[];
  recentAuditLogs: {
    id: number;
    actor: string;
    action: string;
    target: string;
    detail: string;
    createdAt: string;
  }[];
}
