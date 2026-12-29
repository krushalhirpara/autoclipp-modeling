import { z } from "zod";
import { Timestamp, FieldValue } from "firebase-admin/firestore";
export const id = z.string().regex(/^[a-zA-Z0-9_-]{1,128}$/);
const str = z.string(),
  money = z.int().nonnegative(),
  time = z.union([
    z.instanceof(Timestamp),
    z.custom<FieldValue>((v) => v instanceof FieldValue),
  ]),
  owned = { userId: id },
  created = { createdAt: time },
  dated = { ...created, updatedAt: time };
export const categories = [
  "uploads",
  "avatars",
  "textile-designs",
  "model-images",
  "catalogues",
] as const;
export const upload = z
  .object({
    originalFileName: str
      .min(1)
      .max(180)
      .regex(/^[^/\\\x00-\x1f]+\.(jpe?g|png|webp)$/i),
    mimeType: z.enum(["image/jpeg", "image/png", "image/webp"]),
    fileSize: z.int().positive(),
    assetType: z.enum(categories),
    requestId: z.uuid(),
  })
  .strict();
export const schemas = {
  users: z.object({
    uid: id,
    fullName: str,
    email: str,
    photoURL: str,
    role: z.enum(["user", "admin"]),
    accountStatus: z.enum(["active", "disabled"]),
    emailVerified: z.boolean(),
    ...dated,
    lastLoginAt: time,
  }),
  wallets: z.object({
    ...owned,
    balance: money,
    totalPurchased: money,
    totalUsed: money,
    totalRefunded: money,
    updatedAt: time,
  }),
  creditTransactions: z.object({
    ...owned,
    transactionId: id,
    transactionType: z.enum([
      "add",
      "deduct",
      "reserve",
      "refund",
      "trial",
      "capture",
    ]),
    amount: money,
    balanceBefore: money,
    balanceAfter: money,
    description: str,
    referenceId: str,
    idempotencyKey: str,
    ...created,
  }),
  projects: z.object({
    ...owned,
    projectId: id,
    title: str,
    description: str,
    toolType: str,
    status: str,
    ...dated,
  }),
  generations: z.object({
    ...owned,
    generationId: id,
    projectId: id,
    toolType: str,
    aiProvider: str,
    prompt: str,
    inputAssetIds: id.array(),
    outputAssetIds: id.array(),
    generationStatus: str,
    creditsUsed: money,
    errorMessage: str.nullable(),
    ...created,
    completedAt: time.nullable(),
  }),
  assets: upload.extend({
    ...owned,
    assetId: id,
    storageSize: z.int().positive().optional(),
    assetType: z.enum([...categories, "generations", "projects"]),
    projectId: id.nullable(),
    generationId: id.nullable(),
    objectKey: str,
    bucketName: str,
    width: money,
    height: money,
    uploadStatus: z.enum(["pending", "ready", "deleting"]),
    ...dated,
  }),
  payments: z.object({
    ...owned,
    orderId: id,
    paymentId: str,
    amount: money,
    currency: str.length(3),
    status: str,
    ...created,
    verifiedAt: time.nullable(),
  }),
  pricingPlans: z.object({
    name: str,
    price: money,
    currency: str,
    credits: money,
    features: str.array(),
    isActive: z.boolean(),
  }),
  aiTools: z.object({
    name: str,
    slug: id,
    category: str,
    creditCost: money,
    isActive: z.boolean(),
  }),
  supportTickets: z.object({
    ...owned,
    subject: str,
    message: str,
    status: str,
    ...dated,
  }),
  settings: z.object({
    websiteSettings: z.object({}).loose(),
    creditSettings: z.object({}).loose(),
    generationSettings: z.object({}).loose(),
    storageSettings: z.object({}).loose(),
  }),
  activityLogs: z.object({
    ...owned,
    action: str,
    resourceType: str,
    resourceId: str,
    ...created,
  }),
};
export type Database = {
  [K in keyof typeof schemas]: z.infer<(typeof schemas)[K]>;
};
