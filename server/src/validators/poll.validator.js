import { z } from 'zod';

const pollOptionSchema = z.object({
  optionId: z.string().min(1).optional(),
  label: z.string().trim().min(1).max(200),
  teluguLabel: z.string().trim().optional(),
  description: z.string().trim().optional(),
  image: z.string().optional(),
  symbol: z.string().optional(),
  color: z.string().optional(),
  displayOrder: z.number().int().optional()
});

export const createPollSchema = {
  body: z.object({
    title: z.string().trim().min(3).max(200),
    language: z.enum(['en', 'te']).default('en'),
    slug: z.string().trim().optional(),
    description: z.string().trim().optional(),
    coverImage: z.string().optional(),
    categoryId: z.string().nullable().optional(),
    constituencyKey: z.string().optional(),
    options: z.array(pollOptionSchema).min(2),
    tags: z.array(z.string()).default([]),
    visibility: z.enum(['PUBLIC', 'PRIVATE', 'UNLISTED']).default('PUBLIC'),
    allowAnonymous: z.boolean().default(true),
    allowMultipleSelections: z.boolean().default(false),
    resultVisibility: z.enum(['PUBLIC', 'AFTER_VOTE', 'ADMIN_ONLY']).default('PUBLIC'),
    featured: z.boolean().default(false),
    startDate: z.string().datetime().nullable().optional(),
    endDate: z.string().datetime().nullable().optional()
  })
};

export const updatePollSchema = {
  body: createPollSchema.body.partial()
};

export const castVoteSchema = {
  body: z.object({
    selectedOptionIds: z.array(z.string().min(1)).min(1),
    anonymousIdentifier: z.string().optional()
  })
};

export const schedulePollSchema = {
  body: z.object({
    startDate: z.string().datetime(),
    endDate: z.string().datetime().nullable().optional()
  })
};
