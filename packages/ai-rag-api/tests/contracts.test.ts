import { describe, expect, test } from "vitest";
import { z } from "zod";
import {
	handleSearchRequest,
	handleSyncRequest,
	handleSyncRunsRequest,
	searchRequestSchema,
	syncRequestSchema,
	syncRunsQuerySchema,
} from "../server/contracts/handlers";
import { assertKnowledgeSyncAuth } from "../server/contracts/auth";
import { chatRequestSchema, handleChatRequest } from "../server/contracts/chat";
import { ApiHttpError, getStatusCode, toErrorResponse } from "../server/contracts/errors";

describe("ai-rag-api HTTP contracts", () => {
	test("schemas validate search and sync input", () => {
		expect(searchRequestSchema.parse({ query: "RAG" })).toMatchObject({
			query: "RAG",
			limit: 10,
			k: 60,
		});
		expect(searchRequestSchema.parse({ query: "RAG", limit: "5" })).toMatchObject({
			limit: 5,
			candidateLimit: 5,
			finalLimit: 5,
		});
		expect(
			searchRequestSchema.parse({
				query: "RAG",
				candidateLimit: "20",
				finalLimit: "5",
			}),
		).toMatchObject({
			candidateLimit: 20,
			finalLimit: 5,
		});
		expect(() =>
			searchRequestSchema.parse({
				query: "RAG",
				candidateLimit: 5,
				finalLimit: 20,
			}),
		).toThrow(z.ZodError);
		expect(() => searchRequestSchema.parse({ query: "RAG", candidateLimit: 101 })).toThrow(z.ZodError);
		expect(syncRequestSchema.parse({})).toEqual({ dryRun: false });
		expect(syncRunsQuerySchema.parse({ limit: "3" })).toMatchObject({
			limit: 3,
		});
		expect(() => searchRequestSchema.parse({ query: " " })).toThrow(z.ZodError);
	});

	test("U1 chat schema 接受 topK/scoreThreshold，越界 clamp 到边界", () => {
		expect(chatRequestSchema.parse({ message: "RAG", topK: 10 }).topK).toBe(10);
		expect(chatRequestSchema.parse({ message: "RAG", topK: 100 }).topK).toBe(20);
		expect(chatRequestSchema.parse({ message: "RAG", topK: 0 }).topK).toBe(1);
		expect(chatRequestSchema.parse({ message: "RAG", scoreThreshold: 1.5 }).scoreThreshold).toBe(1);
		expect(chatRequestSchema.parse({ message: "RAG", scoreThreshold: -3 }).scoreThreshold).toBe(0);
	});

	test("U1 search schema clamp topK/scoreThreshold 而非拒绝", () => {
		expect(searchRequestSchema.parse({ query: "RAG", topK: 100 })).toMatchObject({
			topK: 20,
			finalLimit: 20,
			candidateLimit: 20,
		});
		expect(searchRequestSchema.parse({ query: "RAG", scoreThreshold: 2 })).toMatchObject({
			scoreThreshold: 1,
		});
		expect(searchRequestSchema.parse({ query: "RAG", topK: 0 })).toMatchObject({ topK: 1 });
	});

	test("auth distinguishes missing and invalid controlled credentials", () => {
		expect(() => assertKnowledgeSyncAuth("POST", {}, { syncToken: "sync", cronSecret: "cron" })).toThrowError(
			new ApiHttpError(401, "UNAUTHORIZED", "缺少同步凭据"),
		);
		expect(() =>
			assertKnowledgeSyncAuth("POST", { authorization: "Bearer wrong" }, { syncToken: "sync", cronSecret: "cron" }),
		).toThrowError(new ApiHttpError(403, "FORBIDDEN", "同步凭据无效"));
		expect(
			assertKnowledgeSyncAuth("GET", { Authorization: "Bearer cron" }, { syncToken: "sync", cronSecret: "cron" }),
		).toMatchObject({ kind: "cron" });
		expect(
			assertKnowledgeSyncAuth("POST", { authorization: "Bearer sync" }, { syncToken: "sync", cronSecret: "cron" }),
		).toMatchObject({ kind: "sync-token" });
	});

	test("error mapping preserves HTTP status", () => {
		const conflict = new ApiHttpError(409, "SYNC_IN_PROGRESS", "同步正在进行");
		expect(getStatusCode(conflict)).toBe(409);
		expect(toErrorResponse(conflict, "fallback")).toEqual({
			success: false,
			code: 409,
			message: "同步正在进行",
			data: null,
		});
		expect(getStatusCode(new Error("unexpected"))).toBe(500);
	});

	test("search handler validates, calls injected search, and returns source href", async () => {
		const result = await handleSearchRequest(
			{ query: "RAG", limit: 2 },
			{
				search: async () => [
					{
						id: "chunk-1",
						content: "内容",
						score: 0.8,
						sourcePath: "docs/docx/guide.md",
						headingPath: ["指南"],
						headingIndex: 0,
						headingAnchor: "rag-heading-x",
						chunkIndex: 0,
						imageUrls: [],
					},
				],
			},
		);
		expect(result).toMatchObject({ status: 200, body: { success: true } });
		const responseBody = result.body;
		if (!responseBody.success) throw new Error("检索成功响应应包含数据");
		expect(responseBody.data.items[0]).toMatchObject({
			sourceUrl: "/docx/guide.html",
			sourceHref: "/docx/guide.html#rag-heading-x",
		});
	});

	test("sync handler enforces auth and maps conflicts", async () => {
		const deps = {
			sync: async () => {
				throw new ApiHttpError(409, "SYNC_IN_PROGRESS", "同步正在进行");
			},
		};
		const denied = await handleSyncRequest({}, { method: "POST", headers: {} }, deps, {
			syncToken: "sync",
			cronSecret: "cron",
		});
		expect(denied).toMatchObject({ status: 401, body: { code: 401 } });
		const conflict = await handleSyncRequest({}, { method: "POST", headers: { authorization: "Bearer sync" } }, deps, {
			syncToken: "sync",
			cronSecret: "cron",
		});
		expect(conflict).toMatchObject({
			status: 409,
			body: { code: 409, success: false },
		});
	});

	test("sync-runs handler parses query and returns injected records", async () => {
		const result = await handleSyncRunsRequest(
			{ limit: "1" },
			{ listRuns: async ({ limit }) => [{ id: "run-1", limit }] },
		);
		expect(result).toEqual({
			status: 200,
			body: {
				success: true,
				code: 200,
				message: "ok",
				data: { items: [{ id: "run-1", limit: 1 }] },
			},
		});
	});

	test("U1 阈值开启且全部低于阈值时返回流式拒答（普通调用）", async () => {
		let streamed = false;
		const result = await handleChatRequest(
			{ message: "RAG", topK: 10, scoreThreshold: 0.8 },
			{
				retrieve: async () => [
					{
						id: "chunk-1",
						content: "低分内容",
						score: 0.2,
						sourcePath: "docs/docx/guide.md",
						headingPath: [],
						headingIndex: 0,
						headingAnchor: "a",
						chunkIndex: 0,
						imageUrls: [],
					},
				],
				stream: () => {
					streamed = true;
					return new Response('0:"不应调用"\n', { headers: { "x-vercel-ai-data-stream": "v1" } });
				},
			},
		);
		expect(result).toBeInstanceOf(Response);
		expect(streamed).toBe(false);
		if (!(result instanceof Response)) throw new Error("拒答应返回流式 Response");
		expect(result.headers.get("x-vercel-ai-data-stream")).toBe("v1");
		expect(await result.text()).toContain("根据现有资料无法回答");
	});

	test("U1 阈值开启且全部低于阈值时返回流式拒答（带 abortSignal 的流式调用）", async () => {
		const result = await handleChatRequest(
			{ message: "RAG" },
			{
				retrieve: Object.assign(async () => [], { defaultScoreThreshold: 0.6 }),
				stream: () => new Response('0:"不应调用"\n'),
			},
			{ abortSignal: new AbortController().signal },
		);
		expect(result).toBeInstanceOf(Response);
		if (!(result instanceof Response)) throw new Error("拒答应返回流式 Response");
		expect(result.headers.get("x-vercel-ai-data-stream")).toBe("v1");
		expect(await result.text()).toContain("根据现有资料无法回答");
	});
});
