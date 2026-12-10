import { defineSchema, defineTable } from 'convex/server';
import { v } from 'convex/values';
import { listingFields, role, status } from './lib/fields';
export default defineSchema({
  users: defineTable({
    tokenIdentifier: v.string(),
    subject: v.string(),
    issuer: v.string(),
    displayName: v.string(),
    verifiedEmail: v.optional(v.string()),
    role,
    trusted: v.boolean(),
    updatedAt: v.number(),
  })
    .index('identity', ['tokenIdentifier'])
    .index('issuerSubject', ['issuer', 'subject']),
  tools: defineTable({
    ...listingFields,
    ownerId: v.id('users'),
    archivedAt: v.optional(v.number()),
    updatedAt: v.number(),
  })
    .index('owner', ['ownerId'])
    .index('visibleCategory', ['archivedAt', 'category']),
  loans: defineTable({
    toolId: v.id('tools'),
    lenderId: v.id('users'),
    borrowerId: v.id('users'),
    toolNameSnapshot: v.string(),
    startDate: v.string(),
    endDate: v.string(),
    startAt: v.number(),
    endExclusiveAt: v.number(),
    status,
    version: v.number(),
    clientRequestKey: v.string(),
    reason: v.optional(v.string()),
    returnedAt: v.optional(v.number()),
    returnedBy: v.optional(v.id('users')),
  })
    .index('toolStatusStart', ['toolId', 'status', 'startDate'])
    .index('toolStatusEnd', ['toolId', 'status', 'endExclusiveAt'])
    .index('borrowerKey', ['borrowerId', 'clientRequestKey'])
    .index('lender', ['lenderId'])
    .index('borrower', ['borrowerId']),
  automationEvents: defineTable({
    eventId: v.string(),
    loanId: v.id('loans'),
    loanVersion: v.number(),
    type: status,
    recipientId: v.id('users'),
    payloadVersion: v.number(),
    status: v.union(v.literal('pending'), v.literal('processing'), v.literal('succeeded')),
    leaseToken: v.optional(v.string()),
    leaseUntil: v.optional(v.number()),
    attempts: v.number(),
    nextAttemptAt: v.number(),
  })
    .index('event', ['eventId'])
    .index('pending', ['status', 'nextAttemptAt'])
    .index('loan', ['loanId']),
  integrationReceipts: defineTable({
    direction: v.union(v.literal('workflow'), v.literal('dispatch')),
    keyId: v.string(),
    nonce: v.string(),
    expiresAt: v.number(),
  })
    .index('by_direction_keyId_nonce', ['direction', 'keyId', 'nonce'])
    .index('by_expiresAt', ['expiresAt']),
  auditEntries: defineTable({
    actorId: v.optional(v.id('users')),
    action: v.string(),
    target: v.string(),
    at: v.number(),
  }).index('target', ['target']),
});
