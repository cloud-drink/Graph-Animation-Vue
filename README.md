# Graph Animation Vue

一个用于学习和演示二维近邻图的交互式可视化工具。项目将图的构建、剪枝和搜索拆分为可播放的动画步骤，并同时展示几何辅助区域、计算过程和图结构变化。

## 主要功能

- 随机生成点集，或在画布中手动插入节点。
- 支持插入、删除和拖动节点。点集变化后会从第一步重新展示完整构建过程。
- 支持逐步前进、后退、自动播放、暂停、重置与播放速度调节。
- 展示候选边、保留边、删除边、遮挡边和新增边。
- 展示 Lune、直径圆、Delaunay 三角形、Voronoi Cell 和搜索路径等辅助几何信息。
- 可在已构建的图上放置查询点，演示入口节点、候选池扩展与近邻结果。

## 支持的图结构

| 结构 | 说明 |
| --- | --- |
| Voronoi Diagram | Fortune 扫描动画，展示 Site Event、Circle Event、扫描线和 Beach Line |
| Delaunay Graph | 通过空外接圆三角形展示 Voronoi 的对偶结构 |
| RNG | 使用 lune 内无第三点的条件保留边 |
| RNG* | Arya–Mount Sparse Neighborhood Graph |
| Gabriel Graph | 检查以候选边为直径的圆内是否存在第三点 |
| Urquhart Graph | 从 Delaunay 三角形中删除最长边 |
| MRNG | 按距离扫描候选并利用已选邻居剪枝 |
| NSG | 候选池搜索、MRNG 规则剪枝与连通性补边 |
| NNG | 每个节点指向最近邻居 |
| k-NNG | 每个节点指向 k 个最近邻居 |
| NN-Descent | 从随机邻居列表开始，通过 Local Join 反复改善近邻结果 |

## Fortune 扫描动画

Voronoi 模式将经典 Fortune 算法旋转为从左到右的扫描过程，以适配横向画布：

1. 将 sites 按 x 坐标排入事件队列。
2. 扫描线遇到 site 时处理 Site Event，在 Beach Line 中插入新的抛物线弧。
3. Beach Line 上的 breakpoint 随扫描线移动，并描绘 Voronoi 边。
4. 三条相邻弧产生 Circle Event 时，中间弧消失，共圆外心成为 Voronoi 顶点。
5. 事件处理完后，将未封闭边延伸至画布边界。

当前实现重点是演示 Fortune 的几何过程。Circle Event 由最终 Delaunay 空外接圆关系重建，最终 Cell 使用 `d3-delaunay` 进行边界裁剪和几何校验。本项目没有实现面向大规模数据的平衡搜索树和 DCEL。

## 运行项目

需要 Node.js 和 npm。

```bash
npm install
npm run dev
```

开发服务启动后，根据终端提示打开本地地址。

## 界面操作

- **结构选择**：切换要构建的图算法。
- **插入**：在画布空白位置点击添加节点。
- **删除**：点击现有节点将其删除。
- **拖动**：拖动节点改变坐标，松开后重新构建图。
- **搜索**：在画布中点击放置查询点。
- **n**：随机点数。
- **k**：k-NNG、NN-Descent 和图搜索使用的邻居数。
- **M**：与候选池或最大出度相关的教学参数。
- **随机**：重新生成随机点集。
- **逐个**：逐点放入随机点集，然后播放完整构建动画。
- **播放控制**：上一步、播放/暂停、下一步和重置。

左侧面板展示当前算法定义、步骤说明、公式和代入值；底部时间轴可以直接跳转到任意步骤。

## 项目结构

```text
src/
├── algorithms/
│   ├── builders.ts       # 图构建算法和动画步骤
│   ├── definitions.ts    # 结构名称与定义
│   └── search.ts         # 图上近邻搜索动画
├── components/              # 画布、工具栏、侧边栏和时间轴
├── types/graph.ts          # 图、动画和 Overlay 类型
├── App.vue                 # 应用状态与交互流程
├── main.ts                 # Vue 入口
└── styles.css              # 全局和可视化样式
scripts/
└── verify_algorithms.ts    # 关键算法不变量验证
```

## 验证与构建

运行算法不变量验证：

```bash
npm run verify:algorithms
```

当前验证覆盖 MRNG、NN-Descent、NSG 连通性、图搜索以及两点 Delaunay/Voronoi 情况。

进行 TypeScript 检查并构建生产版本：

```bash
npm run build
```

预览生产版本：

```bash
npm run preview
```

## 技术栈

- Vue 3
- TypeScript
- Vite
- SVG
- d3-delaunay
- Lucide Vue

## 参考

- Steven Fortune, [A Sweepline Algorithm for Voronoi Diagrams](https://doi.org/10.1007/BF01840357)
- Fu et al., [Fast Approximate Nearest Neighbor Search With The Navigating Spreading-out Graph](https://arxiv.org/abs/1707.00143)
- Dong et al., [Efficient K-Nearest Neighbor Graph Construction for Generic Similarity Measures](https://doi.org/10.1145/1963405.1963487)
