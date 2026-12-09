import { z } from 'zod';

const questionOptionSchema = z.object({
  optionId: z.string().min(1).optional(),
  text: z.string().trim().min(1),
  teluguText: z.string().trim().optional(),
  symbol: z.string().trim().optional(),
  color: z.string().trim().optional(),
  image: z.string().optional(),
  displayOrder: z.number().int().optional()
});

export const questionSchema = z.object({
  questionId: z.string().min(1).optional(),
  questionText: z.string().trim().min(2),
  teluguText: z.string().trim().optional(),
  category: z.string().trim().optional(),
  description: z.string().trim().optional(),
  questionType: z
    .enum([
      'SINGLE_CHOICE',
      'MULTIPLE_CHOICE',
      'YES_NO',
      'RATING',
      'LIKERT',
      'SHORT_TEXT',
      'LONG_TEXT',
      'NUMBER',
      'DROPDOWN',
      'RANKING',
      'DATE',
      'IMAGE_CHOICE',
      'MATRIX'
    ])
    .default('SINGLE_CHOICE'),
  options: z.array(questionOptionSchema).default([]),
  required: z.boolean().default(true),
  displayOrder: z.number().int().optional(),
  minimumSelections: z.number().int().nullable().optional(),
  maximumSelections: z.number().int().nullable().optional(),
  minimumValue: z.number().nullable().optional(),
  maximumValue: z.number().nullable().optional(),
  validationRules: z.record(z.any()).optional(),
  conditionalLogic: z.record(z.any()).nullable().optional(),
  image: z.string().optional(),
  isCustom: z.boolean().optional(),
  settings: z.record(z.any()).optional()
});

export const createSurveySchema = {
  body: z.object({
    title: z.string().trim().min(3).max(200),
    language: z.enum(['en', 'te']).default('en'),
    slug: z.string().trim().optional(),
    description: z.string().trim().optional(),
    shortDescription: z.string().trim().optional(),
    coverImage: z.string().optional(),
    categoryId: z.string().nullable().optional(),
    surveyType: z
      .enum([
        'CONSTITUENCY_SINGLE',
        'CONSTITUENCY_MULTI',
        'PARTY_PREFERENCE',
        'GOVERNANCE_PULSE',
        'GENERAL',
        'POLITICAL',
        'COMMON_TALKS'
      ])
      .optional(),
    questions: z.array(questionSchema).default([]),
    tags: z.array(z.string()).default([]),
    visibility: z.enum(['PUBLIC', 'PRIVATE', 'UNLISTED']).default('PUBLIC'),
    targetAudience: z.record(z.any()).optional(),
    eligibilityRules: z.record(z.any()).optional(),
    startDate: z.string().nullable().optional(),
    endDate: z.string().nullable().optional(),
    decisionSummary: z.string().trim().max(3000).optional(),
    conclusionStatus: z.enum(['PENDING', 'CONCLUDED']).optional(),
    allowAnonymous: z.boolean().default(true),
    allowMultipleResponses: z.boolean().default(false),
    allowPartialResponses: z.boolean().default(true),
    showResults: z.boolean().default(false),
    featured: z.boolean().default(false),
    estimatedTime: z.string().optional()
  })
};

export const updateSurveySchema = {
  body: createSurveySchema.body.partial()
};

export const addQuestionSchema = {
  body: questionSchema
};

export const updateQuestionSchema = {
  body: questionSchema.partial()
};

export const reorderQuestionsSchema = {
  body: z.object({
    orderedQuestionIds: z.array(z.string().min(1)).min(1)
  })
};

export const scheduleSurveySchema = {
  body: z.object({
    startDate: z.string().min(1),
    endDate: z.string().nullable().optional()
  })
};

export const questionTemplateSchema = {
  body: z.object({
    questionText: z.string().trim().min(2).max(500),
    teluguText: z.string().trim().optional(),
    language: z.enum(['en', 'te']).default('en'),
    category: z.string().trim().optional(),
    questionType: z
      .enum(['SINGLE_CHOICE', 'MULTIPLE_CHOICE', 'YES_NO', 'RATING', 'LIKERT', 'SHORT_TEXT', 'DROPDOWN'])
      .default('SINGLE_CHOICE'),
    options: z.array(questionOptionSchema).default([]),
    isPartyOptionQuestion: z.boolean().optional(),
    tags: z.array(z.string()).default([])
  })
};

export const surveyDecisionSchema = {
  body: z.object({
    decisionSummary: z.string().trim().min(2).max(3000),
    conclusionStatus: z.enum(['PENDING', 'CONCLUDED']).default('CONCLUDED')
  })
};

const answerItemSchema = z.object({
  questionId: z.string().min(1),
  selectedOptionIds: z.array(z.string()).optional(),
  textAnswer: z.string().max(5000).optional(),
  numericAnswer: z.number().nullable().optional(),
  ratingAnswer: z.number().nullable().optional(),
  rankingAnswer: z.array(z.string()).optional()
});

export const saveSurveyResponseSchema = {
  body: z.object({
    answers: z.array(answerItemSchema).default([]),
    selectedParty: z
      .object({
        id: z.string().optional(),
        name: z.string().optional(),
        code: z.string().optional()
      })
      .optional(),
    constituencyKey: z.string().optional(),
    location: z.record(z.any()).optional(),
    anonymousIdentifier: z.string().optional(),
    idempotencyKey: z.string().optional(),
    consentReference: z.string().optional(),
    submitImmediately: z.boolean().optional()
  })
};
