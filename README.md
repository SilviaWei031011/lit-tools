# LitTools · 文学文献检索

帮助文学系学生从作家、作品或研究主题出发，跨来源寻找文献线索，了解**本次检索样本**的研究分布。

**在线使用：[打开 LitTools](https://littools-literary-search.proud-mite-6410.chatgpt.site)**

公开版无需安装或登录。输入 `Virginia Woolf`、`鲁迅`、`Beloved memory` 等关键词，选择来源即可检索。

## 能做什么

- 聚合 OpenAlex、Crossref 题录；Semantic Scholar 为可选来源。
- 分别显示来源成功、限流或故障，某一来源失败仍保留其他结果。
- 每个来源最多取回相关性排序的前 100 条；按 DOI 与保守的题名、年份、作者规则合并重复项，保留来源链接。
- 在当前结果中按关键词、年份、来源和开放获取标记筛选；查看年份与常见出版物分布。
- 下载筛选后的 CSV / JSONL，在浏览器内生成文件。
- 保留 Python 本地命令行、可选 Gradio 界面、AI 辅助笔记与综述草稿。

## 如何理解结果

**这是文献发现工具，不是完整的研究计量数据库。** 各来源匹配数不能相加；统计只使用本次取回并筛选的候选题录，可能包含原著、书评、同名作者和无关记录。跨源默认按来源顺序排列，没有假称统一的相关性评分。

中文人文学科、学位论文、地区期刊的收录可能不全。未查到题录不等于没有研究。请结合学校图书馆、知网、万方、国家哲学社会科学文献中心及专业书目，并尝试作家/作品的原文名、译名、别名。工具不绕过数据库登录或付费限制。

公开网站不抓取或转载论文全文和摘要。开放获取标记表示上游报告可免费阅读，不等于拥有转载许可。AI 功能只供本机使用，无法替代阅读原文或生成可直接引用的证据。

## 本地运行网站

需要 Node.js 22.13+（建议使用受支持的 Node 22/24 LTS）和 npm。

```bash
npm ci
npm run dev
```

打开终端显示的本地地址。应用采用 React / Vinext 和 Cloudflare Workers；网站检索通过 `POST /api/search` 访问固定的官方 API，不需要 AI 模型。

```bash
npm test
npm run typecheck
npm run build
npm start
```

默认匿名接入 OpenAlex 和 Crossref。可选配置参见 [.env.example](.env.example)；托管时应在服务器设置秘密变量，切勿把密钥放进浏览器代码或提交到 Git。

## 本地运行 Python 工具

需要 Python 3.10+。

```bash
python -m venv .venv
# macOS / Linux
source .venv/bin/activate
# Windows PowerShell: .venv\Scripts\Activate.ps1
python -m pip install -e .
littools search "Virginia Woolf" --source all --limit 100
```

每次 CLI 检索会在 `outputs/` 下创建独立目录，包含去重后的 `results.csv`、`results.jsonl`、`results.md`。可用 `--output-dir PATH` 显式指定目录；`--limit` 为每来源 1–500 条。来源失败会输出明确提示；全部失败以非零状态退出。Python 搜索 API 本身不写共享文件。

```bash
littools search "鲁迅" --source crossref --limit 50 --output-dir outputs/luxun
# 兼容旧入口
python main.py "Virginia Woolf"
```

可选本机界面：

```bash
python -m pip install -e '.[web]'
python -m littools.web.app
```

Gradio 仅绑定 `127.0.0.1:7870`，请勿直接公开这个带 AI 操作的本机界面。引文网络功能仅支持另行提供、含 `references` 的本地 JSONL；公开检索不会自动生成引文网络。

## 可选 AI 笔记（本机）

复制 `config.example.yaml` 为 `config.yaml`，选择本地兼容接口或自行配置的 OpenAI / DeepSeek 接口。默认从当前工作目录读取配置；也可用 `LITTOOLS_CONFIG` 指定配置路径。密钥可从环境变量读取；云模型可能产生费用，笔记内容会发送给你选择的模型服务。

```bash
littools notes --input_jsonl outputs/luxun/results.jsonl --output_dir notes/generated --topic "现代文学"
littools review --input_dir notes/generated --output notes/literature_review.md --max_files 10
```

当前搜索导出只有题录，没有摘要。基于这些记录生成的笔记会明确缺失证据，不能从标题编造论文观点、方法或引文。若自行补充摘要或笔记，请先确认使用权限。每次笔记最多 100 条，综述最多 20 份；请求失败不会保存为成功笔记。

## 开发、许可与部署

- [开发与部署](docs/DEPLOYMENT.md)：运行环境、限额、缓存和自托管。
- [检查与修复记录](docs/AUDIT.md)：从原型到公开版的主要修复、验证范围。
- [第三方来源与许可](THIRD_PARTY_NOTICES.md)：依赖、官方 API、历史代码来源边界。
- [贡献指南](CONTRIBUTING.md) · [安全报告](SECURITY.md)

项目自有代码按 [MIT](LICENSE) 开源。第三方软件、题录数据、摘要及论文分别适用其各自条款；本项目的 MIT 许可不会重新授权这些内容。
