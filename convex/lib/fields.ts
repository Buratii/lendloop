import { v } from 'convex/values';

export const categories = ['Hand tools', 'Power tools', 'Garden', 'Other'] as const;
export const conditions = ['Like new', 'Good', 'Fair'] as const;
export const category = v.union(
  v.literal('Hand tools'),
  v.literal('Power tools'),
  v.literal('Garden'),
  v.literal('Other'),
);
export const condition = v.union(v.literal('Like new'), v.literal('Good'), v.literal('Fair'));
export const role = v.union(v.literal('user'), v.literal('admin'));
export const status = v.union(
  v.literal('pending'),
  v.literal('approved'),
  v.literal('declined'),
  v.literal('cancelled'),
  v.literal('returned'),
);
export const listingFields = { name: v.string(), category, condition, description: v.string() };
export const profileFields = {
  _id: v.id('users'),
  displayName: v.string(),
  role,
  trusted: v.boolean(),
};
export const availability = v.union(
  v.literal('available'),
  v.literal('borrowed'),
  v.literal('reserved'),
  v.literal('overdue'),
);
export const listingView = v.object({
  ...listingFields,
  _id: v.id('tools'),
  ownerId: v.id('users'),
  ownerName: v.string(),
  trusted: v.boolean(),
  archived: v.boolean(),
  availability,
});
export const loanView = v.object({
  _id: v.id('loans'),
  toolId: v.id('tools'),
  toolNameSnapshot: v.string(),
  lenderId: v.id('users'),
  borrowerId: v.id('users'),
  lenderName: v.string(),
  borrowerName: v.string(),
  startDate: v.string(),
  endDate: v.string(),
  status,
  reason: v.optional(v.string()),
  returnedAt: v.optional(v.number()),
  previousLoanOverdue: v.boolean(),
});
