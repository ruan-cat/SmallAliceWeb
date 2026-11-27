import { defineEventHandler } from "nitro/h3";
import { listMagpieChatModels } from "../../services/magpie-models";

/**
 * 模型选择元数据下发接口。
 *
 * 优先读取喜鹊公网 /v1/models，钥匙留在服务端。
 * 响应不含 baseUrl 与任何凭据。前端只消费这一份列表。
 */
export default defineEventHandler(async () => ({
	success: true,
	code: 200,
	message: "操作成功",
	data: {
		models: await listMagpieChatModels(),
	},
}));
