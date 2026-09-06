# LitTools · 文学文献检索

从作家、作品和具体选题出发，发现跨来源的文学研究题录，并明确哪些资料还没有查到。

**在线使用：[打开 LitTools](https://littools-literary-search.qrong.chatgpt.site)** · **源码：[SilviaWei031011/lit-tools](https://github.com/SilviaWei031011/lit-tools)**

网站无需安装或登录。当前优先支持外国文学与比较文学的公开题录发现；不声称覆盖所有文学研究或完整中文数据库。

## 新版检索流程

1. 分别填写作家／作品、具体作品及研究选题，例如 `Virginia Woolf` + `Mrs Dalloway` + `time`。选题与发表年份会直接发送给数据库，而不是在前 100 条里再次筛选。
2. 可以增加两个替代的作家／作品组合（例如其他译名或拼写）。每组独立检索，沿用同一个选题。工具不自动编造译名，也不会自动翻译选题。
3. 默认自动检索 **Crossref、OpenAIRE、DOAJ**；可选 OpenAlex、Semantic Scholar。每来源每组首次取回 50 条，再点击该组“继续获取”检索下一批。来源失败时可重试，保留此前结果。
4. 查看每组的累计获取量、来源匹配数、查询顺序和是否仍有后续。来源数、匹配数存在重叠，不能直接相加。
5. 到谷歌学术、MLA、JSTOR、Project MUSE、知网等原站补查，再导入自行导出的 RIS / BibTeX 题录。文件只在浏览器内解析，不上传服务器。
6. 保守去重、保留出处，导出 CSV / RIS / JSONL 或检索记录。标记署名与输入作家同名的条目，供人工检查是否原著；不自动删除。

**谷歌学术属于原站检索入口，不是已自动聚合的来源。** 官方不提供批量访问；本项目不爬取其结果、不绕过验证码，也不使用未授权的抓取接口。用户可从原站“引用”导出 BibTeX 后导入。[官方说明](https://scholar.google.com/intl/en/scholar/help.html)

## 来源覆盖与排序

| 自动来源                 | 主要用途                             | 当前排序与边界                                                |
| ------------------------ | ------------------------------------ | ------------------------------------------------------------- |
| Crossref                 | 出版物 DOI 与题录补充                | 按题名匹配相关性；没有题名关键词的研究可能漏检；使用游标续查  |
| OpenAIRE                 | 补充大学论文库等研究成果，可能无 DOI | 来源相关性；当前编号分页可获取前 10,000 条，之后需缩小条件    |
| DOAJ                     | 开放获取期刊文章，补充人文学科期刊   | 来源默认顺序，**不是已验证的相关性排名**；接口窗口前 1,000 条 |
| OpenAlex（可选）         | 通用学术发现与开放获取线索           | 相关性含文本匹配及引用量因素；游标续查，匿名额度可能耗尽      |
| Semantic Scholar（可选） | 通用学术发现补充                     | 相关性；该接口窗口前 1,000 条，匿名访问常有限流               |

MLA 等专业数据库、中文订阅数据库和 Google Scholar 的原站入口**不计入自动检索完成数**。图书馆订阅和平台许可决定其使用范围。即便一个查询到达末页，也不意味着找全了这个选题的所有研究。

结果交错展示不同来源，没有虚构跨来源的统一相关性分数。页面内筛选、排序和统计仅作用于**已取回／导入的题录**；“下一页”只翻本页已有记录，来源卡上的“继续获取”才请求数据库。年份统计不是研究趋势或领域完整分布。原著、书评、跨学科研究、同名条目均需逐篇核实。

## 用真实文献检验

提供 8 篇经出版社／学术期刊页面核实的研究作为已知文献集，以及可复跑的在线检索脚本。它包括研究章节、题名未出现目标作家的研究及 DOI 别名，避免只测容易命中的标题。

- [验证方法、命中与漏检](docs/BENCHMARK.md)
- [机器可读运行结果](docs/benchmark-results.json)
- [已知题录及来源链接](tests/fixtures/literature-benchmark.json)

这不是图书馆专家审核的标准全集，已知文献命中率不能当作整体召回率。来源限流单独记录；新增题录数量也不等于新增相关论文数量。

公开网站不转载论文全文和摘要。开放获取标记表示上游报告可免费阅读，不等于转载许可。Python 本机工具与 AI 草稿能力保留；本轮新增来源、分页和导入工作流位于网站版本，未声称 Python 命令行已具有同等能力。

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

默认匿名接入 Crossref、OpenAIRE 和 DOAJ；可选 OpenAlex、Semantic Scholar。可选配置参见 [.env.example](.env.example)；托管时应在服务器设置秘密变量，切勿把密钥放进浏览器代码或提交到 Git。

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
