# EnglishPal 课程数据 Schema（v1）

课程文件：`data/courses.json`，与代码完全分离。新增单元只需往 `units` 数组里追加对象，无需改动任何 JS。

## 顶层结构

```jsonc
{
  "version": 1,                 // 数据格式版本
  "course": "课程名称",
  "units": [ /* 单元数组，见下 */ ]
}
```

## 单元（Unit）

| 字段 | 类型 | 必填 | 说明 |
|---|---|---|---|
| id | string | ✅ | 唯一 ID，建议 `u05`、`u06` 递增 |
| stage | number | ✅ | 阶段：0=起步，1=入门，2=实用 |
| title | string | ✅ | 单元标题 |
| emoji | string | ✅ | 单元图标 |
| desc | string | ✅ | 一句话简介 |
| words | array | ✅ | 词条数组，15~20 个 |
| sentences | array | ✅ | 句型数组，8~10 个 |

每个单元自动生成 3 个关卡节点：`{unitId}-n1 新词闯关`、`-n2 句型闯关`、`-n3 综合复习`。

### 对话数据（dialogues，可选）

| 字段 | 类型 | 说明 |
|---|---|---|
| q.en / q.zh | string | 对方的话（英/中） |
| a.en / a.zh | string | 最合适的回应（英/中） |

用于「对话补全」题型：展示 q，从 4 个选项中选出 a。没有该字段时自动退化为填缺词题。
单元对话数 ≥ 2 时，自动追加「对话实战」关卡节点（`{unitId}-n4`）。

### 阅读短文（readings，可选）

| 字段 | 类型 | 说明 |
|---|---|---|
| title | string | 短文标题（英文） |
| text | string | 英文短文（A2~B1，60~110 词） |
| zh | string | 中文翻译（App 内可切换显示） |
| questions | array | 理解题，每题 4 选项 |
| questions[].q | string | 中文问题 |
| questions[].options | array[4] | 选项 |
| questions[].answer | number | 正确选项下标 0~3 |

有 readings 数据时自动追加「阅读理解」关卡节点（`{unitId}-n5`）。

## 词条（Word）

| 字段 | 类型 | 必填 | 说明 |
|---|---|---|---|
| id | string | ✅ | 唯一 ID，建议 `u05w01` 格式（SRS 与统计以此为键） |
| en | string | ✅ | 英文（单词/短语/字母） |
| zh | string | ✅ | 中文释义 |
| phonetic | string | ✅ | 音标（IPA） |
| emoji | string | ❌ | 可选图标；**有 emoji 的词条才会出「看图选词」题** |
| example | string | ✅ | 英文例句（成人实用语境） |
| exampleZh | string | ✅ | 例句翻译 |
| tags | array | ❌ | 场景标签，如 `["工作","礼貌"]` |

音频不存储文件，由 Web Speech API 按 `en` 字段实时朗读（语速 0.8 / 1.0 / 1.2 可在设置中调整）。

## 句型（Sentence）

| 字段 | 类型 | 必填 | 说明 |
|---|---|---|---|
| id | string | ✅ | 唯一 ID，建议 `u05s01` 格式 |
| en | string | ✅ | 英文句子（连词成句题按空格拆词块） |
| zh | string | ✅ | 中文翻译 |
| tags | array | ❌ | 场景标签 |

## 完整示例（可直接追加到 units 数组）

```json
{
  "id": "u05",
  "stage": 2,
  "title": "餐厅点餐",
  "emoji": "🍽️",
  "desc": "点菜、结账、提小需求",
  "words": [
    {
      "id": "u05w01",
      "en": "menu",
      "zh": "菜单",
      "phonetic": "/ˈmenjuː/",
      "emoji": "📋",
      "example": "Could we see the menu, please?",
      "exampleZh": "能看看菜单吗？",
      "tags": ["餐厅"]
    }
  ],
  "sentences": [
    {
      "id": "u05s01",
      "en": "I would like a table for two.",
      "zh": "我想要一张两人桌。",
      "tags": ["餐厅"]
    }
  ]
}
```

## 出题规则（引擎自动生成，无需在数据中声明）

| 题型 | 数据来源 | 条件 |
|---|---|---|
| 看图选词 | word | 词条有 `emoji` |
| 听音选词 | word | 任意词条（TTS 朗读 `en`） |
| 中译英选择 | word | 任意词条 |
| 连词成句 | sentence | 按空格拆词块，另加 1 个干扰词块 |
| 填缺词 | sentence | 随机挖一个长度 >2 的非首词，配 2 个干扰项 |
| 跟读评分 | sentence | 需要浏览器支持 SpeechRecognition，否则降级为自评 |