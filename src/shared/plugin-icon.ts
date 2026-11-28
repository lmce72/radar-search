import { addIcon } from 'obsidian';
import svg from '../../assets/search-radar.svg' with { type: 'text' };

export const PLUGIN_ICON_ID='primecore-search-logo';
export const AI_ICON_ID='primecore-ai-stars';
export function registerPluginIcon() {
  addIcon(AI_ICON_ID,'<path fill="currentColor" stroke="none" d="M42 8C46 34 53 42 79 46C53 50 46 58 42 84C38 58 30 50 5 46C30 42 38 34 42 8Z M82 3C84 15 88 19 99 21C88 23 84 27 82 39C80 27 76 23 65 21C76 19 80 15 82 3Z"/>');
  const paths=svg.trim().replace(/^<svg\b[^>]*>/,'').replace(/<\/svg>$/,'');
  // Obsidian custom icons use a 100 × 100 viewBox; the artwork uses 24 × 24.
  // Obsidian 自定义图标使用 100 × 100 坐标，统一缩放 24 × 24 原稿。
  addIcon(PLUGIN_ICON_ID,`<g transform="scale(${100/24})">${paths}</g>`);
}
