# NutriScan 餐食营养估算

输入一张 RGB 餐图，估计整盘热量（kcal）、重量、蛋白质、碳水和脂肪（g）。项目比较了作者发布的 ResNet-50、Qwen 整盘估算，以及先识别食物、估计克数再查营养表的路线。

[![NutriScan 项目短片封面，点击下载 1080p 视频](NutriScan_deliverables/NutriScan-cover.jpg)](https://github.com/YuryLee/NutriScan/releases/download/showcase-v1/NutriScan-intro-1080p.mp4)

**[下载单文件网页](https://github.com/YuryLee/NutriScan/releases/download/showcase-v1/NutriScan.html) · [1080p 短片（76 秒）](https://github.com/YuryLee/NutriScan/releases/download/showcase-v1/NutriScan-intro-1080p.mp4) · [网页源码](docs/) · [全部下载与剪辑素材](https://github.com/YuryLee/NutriScan/releases/tag/showcase-v1)**

下载后双击 `NutriScan.html` 即可离线体验。克隆仓库后也可以直接打开 `docs/index.html`。先猜一餐的热量，再用 5 张样例餐照切换 6 种方法，查看保存的预测与真实标注，并比较三个测试集上的误差。

要上传自己的照片，请下载[本地推理演示包](https://github.com/YuryLee/NutriScan/releases/download/showcase-v1/NutriScan_demo.zip)，按包内说明运行 Python 服务。新图由作者发布的 ResNet-50 估算，首次运行需准备模型权重。

## 小组报告

小组协作可从[技术报告初稿](REPORT.md)开始。第 4、5 节给出同图比较和五项误差，第 6、7 节分析估重、遮秤与深度实验，第 8 节列出分工、演示步骤和 10 分钟汇报安排。[下载可编辑 Word 版](https://raw.githubusercontent.com/YuryLee/NutriScan/main/NutriScan_deliverables/NutriScan-report.docx)

## 三个测试集的结果

下表为热量平均绝对误差（MAE，kcal），越低越好。同一列的六种方法使用完全相同的图片。最后一列是 DFood-TJ 原始评估区的去重子集。

| 方法 | Nutrition5k 第一食堂 | Nutrition5k 第二食堂 | DFood-TJ 原始评估区 | DFood-TJ 去重子集 |
|---|---:|---:|---:|---:|
| ResNet-50 作者权重 | **47.65** | 87.27 | 162.74 | 149.13 |
| ResNet-50 在 DFood-TJ 微调 | 157.86 | 148.70 | 59.55 | 53.94 |
| Qwen3.5-9B 零样本 | 99.22 | 108.79 | 116.56 | 121.89 |
| Qwen3.5-9B 仅 Nutrition5k LoRA | 60.35 | **84.58** | 112.81 | 100.74 |
| Qwen3.5-9B 两库联合 LoRA | 58.07 | 84.71 | **49.33** | **45.70** |
| Qwen3.5-9B 分割、估重、查表 | 196.56 | 163.89 | 98.96 | 73.60 |
| 共同评分图数 / 输入图数 | 646 / 649 | 226 / 228 | 651 / 656 | 472 / 477 |

五项误差、每种方法的有效数和不同分母都保存在 CSV 中。`all_six` 表示六法都有效的图，`direct_five` 表示五种整盘方法都有效的图，`per_model` 使用该方法自身的有效图。[三域完整指标](NutriScan_VLM/three_domain_study/comparison/metrics.csv) · [分割与估重指标](NutriScan_VLM/three_domain_study/seg_weight/metrics.json)

第一食堂的 649 餐来自按作者 Notebook 和 Kaggle v6 行序重建的候选划分。作者用全部 3,244 餐拟合标签标准化器，且相邻扫描可能来自同一餐盘。第二食堂采用其余有俯拍图的 228 餐，重量取整餐值，四项营养由官方逐食材标注求和。DFood-TJ 沿用作者营养实验的后 656 张图作为评估区；用于新模型训练的 1,663 张图按参与者与评估区隔离。中餐部分照片可见厨房秤，仓库收录了对秤面做遮挡的对照实验。[划分复原](NutriScan_baseline/reference/reconstruct_author_split.py) · [三域清单构建](NutriScan_VLM/three_domain_study/build_manifests.py) · [秤面遮挡实验](NutriScan_VLM/three_domain_study/joint_direct/scale_occlusion)

## 加入深度图的实验

Nutrition5k 两个食堂使用实测距离，DFood-TJ 中餐使用从同一照片估出的相对深度。实验比较了 Qwen3.5-9B 零样本、既有 LoRA、使用深度图继续训练的 LoRA，以及四通道 ResNet-50。报告列出每个测试集的共同有效分母、恒定图对照和配对误差区间。[深度输入方法和实验结果](RGBD.md)

## 实验入口

| 要查看的实验 | 代码与结果 |
|---|---|
| 复现作者 ResNet-50；在中餐上微调该权重 | [作者权重推理](NutriScan_baseline/scripts/eval_released.py) · [中餐微调](NutriScan_VLM/three_domain_study/resnet_dfood/run.py) |
| 3B 与 9B 整盘估算、零样本与 LoRA | [Qwen2.5-VL-3B](NutriScan_VLM/scripts) · [Qwen3.5-9B](NutriScan_VLM/direct_qwen35) · [两库联合 LoRA](NutriScan_VLM/three_domain_study/joint_direct) |
| 先给食材名和克数再查表；直接估每种食材的热量 | [3B 与查表规则](NutriScan_VLM/ingredient_pipeline) · [9B 食材估重](NutriScan_VLM/ingredient_qwen35) · [9B 逐项热量](NutriScan_VLM/item_kcal_qwen35) |
| 分割食物、估计各份克数、查表加总 | [数据对齐、冻结 Qwen 特征、任务头训练与评分](NutriScan_VLM/three_domain_study/seg_weight) |
| FoodLMM、NutriVisRAG、两步估算、CalorieLLaVA 相关对照、DietAI24 本地移植 | [五条路线及各自的复现条件](NutriScan_VLM/published_inference/README.md) · [指标 CSV](NutriScan_VLM/published_inference/comparison/metrics.csv) |
| 历史 3B、逐食材及跨域结果 | [配对指标](NutriScan_deliverables/evidence/metrics.csv) · [复算脚本](NutriScan_deliverables/evidence/build_metrics.py) |

数据准备、固定模型版本、零样本与微调命令及评分顺序见[运行说明](RUNNING.md)。仓库保存代码、公开索引、小型配置、汇总指标和展示页所选的餐照与预测。完整实验数据、逐图推理结果和模型权重在运行时准备或生成。
