import { afterEach, describe, expect, test, vi } from "vitest";
import { listMagpieChatModels } from "../server/services/magpie-models";

describe("喜鹊公网模型目录", () => {
	afterEach(() => {
		vi.unstubAllEnvs();
	});

	test("没有钥匙时退回注册表，不发请求", async () => {
		const fetchImpl = vi.fn();
		const models = await listMagpieChatModels("", fetchImpl);
		expect(fetchImpl).not.toHaveBeenCalled();
		expect(models).toEqual([{ id: "openai", label: "喜鹊-超级路由组", model: "group/super" }]);
	});

	test("Worker 请求期的钥匙也能拉目录", async () => {
		vi.stubEnv("NITRO_OPENAI_API_KEY", "");
		(globalThis as { __env__?: Record<string, string> }).__env__ = { NITRO_OPENAI_API_KEY: "worker-key" };
		const fetchImpl = vi.fn(async () => Response.json({ data: [{ id: "group/super" }] }));
		try {
			const models = await listMagpieChatModels(undefined, fetchImpl);
			expect(fetchImpl).toHaveBeenCalledWith("https://magpie.ruan-cat.com/v1/models", {
				headers: { Authorization: "Bearer worker-key" },
			});
			expect(models).toEqual([{ id: "group/super", label: "group/super", model: "group/super" }]);
		} finally {
			delete (globalThis as { __env__?: unknown }).__env__;
		}
	});

	test("把上游 /v1/models 的 id 原样交给菜单", async () => {
		const fetchImpl = vi.fn(async () =>
			Response.json({
				data: [{ id: "group/chat" }, { id: "group/super" }, { id: "bad id" }],
			}),
		);
		const models = await listMagpieChatModels("test-key", fetchImpl);
		expect(fetchImpl).toHaveBeenCalledWith("https://magpie.ruan-cat.com/v1/models", {
			headers: { Authorization: "Bearer test-key" },
		});
		expect(models).toEqual([
			{ id: "group/chat", label: "group/chat", model: "group/chat" },
			{ id: "group/super", label: "group/super", model: "group/super" },
		]);
	});
});
