# 微图智检 Lite · OpenBubble AI

单张机械图纸的 AI 气泡标注与尺寸检验工具。导入图片，识别尺寸文字，把每个标注映射回原图，再导出带气泡的 PNG 和可填写的 Excel 工作簿。

![轴承法兰样图的实际识别结果](docs/workbench.png)

## 在本机演示

已安装好依赖并构建过的项目可在项目目录执行 `npm start`，打开 [本地工作台](http://127.0.0.1:4187/)。初始页面显示的是样图上一次实际推理的结果，保存在 `src/sample.json`。真实识别路径只读取提交的图片像素，不读取该文件。

1. 点击顶栏文件名，选择「打开示例原图」，或直接导入自己的单张图纸。
2. 点击「AI 智能识别」。等待文字定位、视觉模型推理和尺寸校验结束。识别过程中可以取消。失败后不会替换原有标注。
3. 对照图纸检查编号、尺寸、公差及漏项。点表格编号定位气泡，点击标准值或铅笔修改数据。可直接拖动气泡，选中后拖动箭头端点，或用「添加气泡」补标。
4. 在实测值一栏录入尺寸，按回车确认。多孔项目点击「0 / 4」逐孔录入。仅内置样图有「··· → 填入模拟实测值」，会在工作簿中标注模拟数据。
5. 分别导出气泡图和 Excel。工作簿包含检验报告、气泡图、标注复核三张表。报告浅蓝列可以继续录入，Excel 根据偏差和标准值重算上下限与判定。

页面不持久化图纸和标注，离开前请下载结果。刷新将恢复默认示例。工具只提供检验项目草稿，实际检验前务必人工对照图纸。

## 全新安装

使用 Node.js 22.13+（本机测试为 25.9）及 npm。安装项目依赖后，可选择本地或远程模型。

```bash
git clone https://github.com/chrucy/openbubble-ai.git
cd openbubble-ai
npm ci
```

### 默认模式 · Apple Silicon

需要 Apple Silicon Mac、支持 MLX 的 macOS、Xcode 命令行工具和 uv。在本机验证的组合为 M3 Pro、macOS 26、Python 3.12。首次安装需联网下载 Python 环境、依赖和约 1.78 GB 的模型权重。后续推理离线运行，无需 API Key。

```bash
npm run setup:local
npm run build
npm start
```

安装脚本创建独立的 `.venv`，编译 `server/locate.swift`，并从 [MLX 社区的 Qwen3-VL-2B-Instruct-4bit](https://huggingface.co/mlx-community/Qwen3-VL-2B-Instruct-4bit) 下载固定版本到 `.local/`，校验模型权重和 tokenizer 文件的 SHA-256。每次识别单独启动 Python 进程，结束后释放模型占用。模型文件不随源码分发。依赖与模型按各自许可使用。

### 可选模式 · 视觉模型接口

可在其他平台选择支持图像输入的 Chat Completions 兼容服务。复制 `.env.example` 到 `.env`，指定 `AI_PROVIDER=openai`、`AI_BASE_URL`、`AI_MODEL`、`AI_API_KEY`，再运行 `npm run build` 和 `npm start`。地址填至 API 根路径（如 /v1），程序会附加 /chat/completions。仅允许 HTTPS 或本机 HTTP。无需安装 Apple 工具链。

启用此模式会将图片发给配置的服务，可能产生调用费用。页面确认后才发起识别。请仅使用获得授权的素材，不要将密钥放在前端变量或提交到仓库。本机验收使用本地模型，外部接口需在配置后单独验证。

### 只体验交互

没有安装模型时仍可用 `npm run dev` 启动应用，查看已识别样图、手动标注及导出。识别服务未就绪时会提示配置。

## 示例与技术说明

- [原图](public/OB-104.png) 为脚本绘制的教学零件。[气泡图](examples/OB-104-balloons.png) 与 [空白检验报告](examples/OB-104-inspection.xlsx) 由真实识别后导出。[模拟测量工作簿](examples/OB-104-simulation.xlsx) 提供一处超差的演示。
- 样图共 9 组尺寸，7 号气泡对应 4 个孔，因此报告有 12 行。界面按组统计，任一孔超差即为整组超差。工作簿按测点统计。
- 本地模式先由 Apple Vision 定位文字，再由 Qwen3-VL 读取原图裁片中的尺寸及符号。每批最多 12 个区域，按行号还原到原图位置。解析器只接收通过校验的结构化尺寸。
- 气泡与箭头坐标按图纸宽高归一化。候选位置按图像墨迹、文字框、已有气泡、引线相交与长度评分。画布与 PNG 共用箭头几何计算。
- 检验上、下限分别为标准值加上、下偏差，含边界。支持 6 位小数。公差缺失显示待核，实测值为空显示待测。

| 代码 | 用途 |
| --- | --- |
| `server/index.ts`、`server/recognize.ts` | 本机 Express 服务、图片校验、推理进度与取消 |
| `server/locate.swift`、`server/local.py` | 文字位置提取、裁片组装与本地视觉推理 |
| `server/parse.ts` | 提取尺寸、偏差、重复次数并按位置排序 |
| `src/geometry.ts`、`src/Canvas.tsx` | 自动气泡排布、指向、交互、图片导出 |
| `src/inspection.ts`、`src/report.ts` | 判定规则、分组测点与 ExcelJS 工作簿 |
| `scripts/sample.ts` | 生成轴承法兰示例 PNG |

## 边界

支持 PNG、JPEG、WebP，单张至多 16 MB、3200 万像素。优先使用清晰的横排毫米尺寸。本地模式每次最多处理 60 个带数字的候选文字区域。支持一般线性尺寸、直径、半径、重复孔和明确标注的对称或上下偏差。竖排、堆叠公差、密集引线、标题栏数字、扫描噪声都可能漏检或误判。暂不解释几何公差、角度、螺纹和未注公差，也不支持多页 PDF。未通过解析的标注可能被忽略。

服务仅绑定到 127.0.0.1，一次一个推理请求。默认端口 4187，修改 `.env` 中的 PORT 后重启生效。

## 验证与开发

```bash
npm test                  # 标注解析、数值边界、坐标映射
npm run build             # TypeScript 校验和生产构建
npm run dev               # 开发服务器，与 npm start 二选一
```

实际端到端验收需先启动本地模型模式，在另一个终端运行下列命令。脚本只连接本机服务，若配置为远程模式会中止。

```bash
npx playwright install chromium
npm run verify
```

验证脚本导入原图执行推理，检查图上编号、12 个测点的标准值与上下偏差、工作簿嵌图、公式和模拟判定。临时结果在 `.local/verified/`。

## 许可证和贡献

项目自编代码采用 [MIT 许可证](LICENSE)。示例图纸由项目脚本生成，实测数值为演示数据。依赖项和本地模型各自适用原许可证，详见[第三方组件](THIRD_PARTY.md)。本项目不分发模型权重。

可先阅读[贡献指南](CONTRIBUTING.md)。如需报告识别问题，请使用自行绘制或可合法公开的复现样图。
