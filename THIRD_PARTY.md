# 第三方组件说明

源代码包包含安装清单和锁文件。运行环境、依赖库、系统框架及模型权重需要另行获得，项目的 MIT 许可只涵盖有权授权的部分。

| 组件 | 用途 | 许可依据 |
| --- | --- | --- |
| [React](https://github.com/facebook/react)、[Vite](https://github.com/vitejs/vite)、[Express](https://github.com/expressjs/express)、[ExcelJS](https://github.com/exceljs/exceljs) | 交互、构建、本地服务、表格导出 | 各项目的 MIT 许可与版权声明 |
| [Qwen3-VL 2B 量化权重](https://huggingface.co/mlx-community/Qwen3-VL-2B-Instruct-4bit) | 本地视觉识别 | 模型卡标注 Apache-2.0，安装时下载，未打包 |
| [Apple Vision](https://developer.apple.com/documentation/vision) | 文字区域定位 | 由 macOS 提供，依照 Apple 对应条款使用 |
| [MLX](https://github.com/ml-explore/mlx) 与 [MLX-VLM](https://github.com/Blaizzy/mlx-vlm) | Apple Silicon 运行环境 | 依照各自的上游许可使用 |

上表列出主要组件。完整 Node 依赖见 package-lock.json，Python 直接依赖见 server/requirements.txt。若重新分发依赖、构建产物、模型或修改版，需按实际版本逐项核对上游许可证和声明要求。远程模型及图纸另受其提供方条款和使用授权约束。
