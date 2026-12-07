import { arxivCollector } from './arxiv';
import { feedCollectors } from './feeds';
import { githubReleasesCollector, githubReposCollector } from './github';
import { hfPapersCollector } from './hf-papers';
import { hfSpacesCollector } from './hf-spaces';
import { hnCollector } from './hn';
import { huggingfaceCollector } from './huggingface';
import { showHnCollector } from './showhn';
import type { Collector } from './types';

/** 统一采集注册表：新增数据源只需实现 Collector 并追加到此处，核心业务逻辑无需改动。 */
export const collectors: Collector[] = [
  // 开发者社区与新工具信号
  hnCollector,
  showHnCollector,
  // 官方与媒体 RSS / Atom
  ...feedCollectors,
  // 研究（含社区点赞与代码联动的 HF Daily Papers + arXiv）
  hfPapersCollector,
  arxivCollector,
  // 开源生态
  huggingfaceCollector,
  hfSpacesCollector,
  githubReposCollector,
  githubReleasesCollector,
];

export type { Collector } from './types';