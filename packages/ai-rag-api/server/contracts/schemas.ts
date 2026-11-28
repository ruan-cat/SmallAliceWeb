import { z } from "zod";

export const searchRequestSchema = z
	.object({
		query: z.string().trim().min(1).max(2000),
		limit: z.coerce.number().int().min(1).max(50).default(10),
		candidateLimit: z.coerce.number().int().min(1).max(100).optional(),
		finalLimit: z.coerce.number().int().min(1).max(50).optional(),
		k: z.coerce.number().int().min(1).max(1000).default(60),
		/** U1 请求级覆盖，越界取边界值：topK ∈ [1,20]、scoreThreshold ∈ [0,1]。 */
		topK: z.coerce
			.number()
			.transform((value) => (Number.isFinite(value) ? Math.min(Math.max(Math.trunc(value), 1), 20) : 5))
			.optional(),
		scoreThreshold: z.coerce
			.number()
			.transform((value) => (Number.isFinite(value) ? Math.min(Math.max(value, 0), 1) : undefined))
			.optional(),
	})
	.transform((input) => {
		const candidateLimit = input.candidateLimit ?? input.limit;
		const finalLimit = input.finalLimit ?? input.limit;
		/** topK 覆盖时同步收紧 limit/finalLimit，并抬高候选上限以维持 candidateLimit >= finalLimit。 */
		if (input.topK === undefined) return { ...input, candidateLimit, finalLimit };
		return {
			...input,
			limit: input.topK,
			candidateLimit: Math.max(candidateLimit, input.topK),
			finalLimit: input.topK,
		};
	})
	.refine((input) => input.candidateLimit >= input.finalLimit, {
		message: "candidateLimit 必须不小于 finalLimit",
		path: ["candidateLimit"],
	});

export const syncRequestSchema = z.object({
	dryRun: z.boolean().default(false),
});

export const syncRunsQuerySchema = z.object({
	limit: z.coerce.number().int().min(1).max(100).default(20),
	cursor: z.string().trim().min(1).optional(),
});

export const evaluationRunsQuerySchema = z.object({
	limit: z.coerce.number().int().min(1).max(100).default(20),
	cursor: z.string().trim().min(1).optional(),
});

export type SearchRequest = z.infer<typeof searchRequestSchema>;
export type SyncRequest = z.infer<typeof syncRequestSchema>;
export type SyncRunsQuery = z.infer<typeof syncRunsQuerySchema>;
export type EvaluationRunsQuery = z.infer<typeof evaluationRunsQuerySchema>;
