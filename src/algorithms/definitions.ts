import type { GraphDefinition, GraphType } from '../types/graph';

export const graphOptions: { value: GraphType; label: string }[] = [
  { value: 'voronoi', label: 'Voronoi Diagram' },
  { value: 'delaunay', label: 'Delaunay Graph' },
  { value: 'rng', label: 'RNG' },
  { value: 'rngStar', label: 'RNG* (Sparse Neighborhood)' },
  { value: 'gabriel', label: 'Gabriel Graph' },
  { value: 'urquhart', label: 'Urquhart Graph' },
  { value: 'mrng', label: 'MRNG' },
  { value: 'nsg', label: 'NSG' },
  { value: 'nng', label: 'NNG' },
  { value: 'kNng', label: 'k-NNG' },
  { value: 'nnDescent', label: 'NN-Descent' },
];

export const definitions: Record<GraphType, GraphDefinition> = {
  voronoi: {
    label: 'Voronoi Diagram',
    definition: '把平面分给最近的 site，相邻 cell 的边界表示到两个 site 距离相等的位置。',
  },
  delaunay: {
    label: 'Delaunay Graph',
    definition: '连接存在空外接圆三角形的点对，是 Voronoi 相邻关系的对偶图。',
    note: '可在工具栏切换为库构建或分治法演示；分治法会展示排序、递归划分和左右子图合并过程。',
  },
  rng: {
    label: 'RNG',
    definition: '边 p-q 仅当 lune(p,q) 中没有第三个点时保留。',
  },
  rngStar: {
    label: 'RNG*',
    definition: 'Arya–Mount 的 Sparse Neighborhood Graph：每个起点按距离递增选择出邻居，并用已选邻居剪掉可经其导航的冗余候选。',
    note: '它不是非对称距离下的 Directed RNG，也不同于经典 Relative Neighborhood Graph。',
  },
  gabriel: {
    label: 'Gabriel Graph',
    definition: '边 p-q 仅当以 p-q 为直径的圆内没有第三个点时保留。',
  },
  urquhart: {
    label: 'Urquhart Graph',
    definition: '先构造 Delaunay 三角形，再删除每个三角形的最长边。',
    note: '它是 RNG 的快速近似，不等于严格 RNG。',
  },
  mrng: {
    label: 'MRNG',
    definition: '每个点按距离扫描候选，若候选被已选出邻居遮挡则跳过，否则保留有向出边。',
  },
  nsg: {
    label: 'NSG',
    definition: '按论文 Algorithm 2：在 kNN 预图上从导航点搜索候选池，用 MRNG 冲突规则剪枝，并通过 DFS 补边保证可达。',
    note: '教学规模下使用精确 kNN 作为预图；论文工程实现通常使用近似 kNN 预图以降低索引成本。',
  },
  nng: {
    label: 'NNG',
    definition: '每个点指向自己的最近邻，最近邻关系通常不是对称的。',
  },
  kNng: {
    label: 'k-NNG',
    definition: '每个点指向 k 个最近邻，用有向边表达邻居列表。',
  },
  nnDescent: {
    label: 'NN-Descent',
    definition: '随机初始化 kNN 列表，利用新/旧邻居、反向邻居和 Local Join 反复发现更近候选，直到更新率收敛。',
  },
};
