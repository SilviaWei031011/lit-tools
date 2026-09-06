# 已知文学文献检索验证

2026-09-06，在本机直接调用与网站相同的官方 API 适配器。测试四个来源：Crossref、OpenAIRE、DOAJ、OpenAlex。每个来源每个查询最多取两页，每页 50 条；这是固定预算的已知文献测试，不是完整检索。

## 测试结果

**8 篇已知文献中找到了 5 篇。** 默认三个来源（Crossref、OpenAIRE、DOAJ）共同找到其中 4 篇；可选 OpenAlex 再补充 1 篇。此次 Crossref 单源在相同题名查询与取回预算下找到 1 篇。这只比较本次查询方式与结果窗口，不能解释为这些数据库的整体收录能力。

| 查询                                     | 已知研究命中 | 取回结果中 Crossref 未出现的候选题录 |
| ---------------------------------------- | -----------: | -----------------------------------: |
| Toni Morrison + Beloved + trauma         |        0 / 2 |                                  177 |
| Toni Morrison + Beloved + maternal       |        1 / 1 |                                  112 |
| Virginia Woolf + Mrs Dalloway + time     |        2 / 2 |                                  188 |
| Franz Kafka + Metamorphosis + abjection  |        0 / 1 |                                   94 |
| Franz Kafka + Metamorphosis + alienation |        1 / 1 |                                  123 |
| Virginia Woolf + aesthetic               |        1 / 1 |                                  209 |

右列是跨来源合并后的**候选题录增量**，并非经人工阅读确认的相关论文，也不证明 Crossref 整库没有收录。来源中可能有原著、书评和无关记录。不同查询之间还有重叠，不应相加作为“新增论文总量”。

具体补充例子：Harry Jansen 的 _Time, Narrative, and Fiction: The Uneasy Relationship between Ricoeur and a Heterogeneous Temporality_（2015，10.1111/hith.10738）由 OpenAIRE、OpenAlex 的主题查询命中，在此次 Crossref 题名查询前 100 条中未命中。出版社摘要确认它讨论 _Mrs Dalloway_ 等作品；题名本身没有作家、作品名称。这说明摘要等检索字段可以补充只搜题名的遗漏。

## 三篇漏检的诊断

对没有命中的三篇研究，另用完整发表题名在 Crossref 做诊断；[原始诊断结果](benchmark-diagnostics.json)保留了实际返回的状态与首条题录。

- Du Plooy（2012，10.1080/18125441.2012.747759）：完整题名检索能找到。主题查询没命中，不能解释成来源没收录；也不能只把 `trauma` 当作讨论记忆／历史身体经验的唯一词汇。
- Krause（2019，10.1080/10436928.2019.1673022）：完整题名检索能找到，说明宽泛作家／作品／主题的结果窗口仍会漏掉真实相关研究。
- Wyatt（2021，10.1017/9781108763691.007）：完整题名诊断也未在当前窗口匹配该 DOI；不能据此判断不存在，仍需原站、书籍章节及 DOI 元数据补查。

完整题名诊断**不计入**上面的主题检索命中数。不能因为事后知道文献标题就把主题检索分数改成 7/8。

## 方法与边界

已知题录来自[固定文献集](../tests/fixtures/literature-benchmark.json)所列的出版社、学术期刊与大学期刊页面。集合包括 7 篇期刊论文、1 篇书籍研究章节，不包含作家原著。1993 年 Wyatt 论文同时接受 DOI `10.1632/462616` 与 `10.2307/462616`；不把其 2020 年数字化上线时间当原始发表年。

匹配优先按 DOI / 已核实 DOI 别名；无 DOI 时按完整规范化题名、作者、年份匹配。来源错误与零结果分别保存。当前基准并非教师或图书馆员建立的标准全集，也没有覆盖中文文学和所有文学语种；**5/8 不是整库召回率或研究完整率**。所有题录仍需逐篇确认。

Crossref 使用 `query.title` 并明确 `sort=score&order=desc`，因为其游标查询不能依赖普通查询的隐式排序。OpenAIRE、OpenAlex 使用作家／作品短语与主题词相交的检索式；OpenAlex 相关性还含引用量因素。DOAJ 使用来源默认顺序，未宣称该顺序等于相关性。Semantic Scholar 在本轮前序访问中持续限流，不纳入最终四源比较；界面保留为可选且独立报告失败。

## 复跑

```bash
BENCHMARK_SOURCES=crossref,openaire,doaj,openalex node --experimental-strip-types scripts/benchmark.mjs
# 可对部署后的同一接口复跑（会消耗来源额度）
BENCHMARK_URL=https://littools-literary-search.qrong.chatgpt.site \
BENCHMARK_SOURCES=crossref,openaire,doaj node --experimental-strip-types scripts/benchmark.mjs
```

默认只测默认三个来源；环境变量可以选择其他来源。脚本保存 `docs/benchmark-results.json`，也可通过 `BENCHMARK_OUTPUT` 指定输出文件。真实结果随收录更新、排序和额度变化；公开网站的共享出口限流也可能与本机不同。自动化 CI 使用离线回归测试，不频繁访问这些公共接口。

报告中的 OpenAIRE Graph 元数据按 [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/) 使用，由 LitTools 规范化、去重并选取少量示例，未获 OpenAIRE 背书。DOAJ 文章元数据适用 CC0；其他来源及文献本身继续适用各自条款。报告不转载摘要或全文。
