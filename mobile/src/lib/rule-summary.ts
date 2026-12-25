import type { Rule } from './api/rules';
import { categoryPath } from './category-visuals';

/** Plain-sentence subtitle for a rule row. */
export function ruleSentence(rule: Pick<Rule, 'actionStatus' | 'action'>): string {
  if (rule.actionStatus === 'NEEDS_REPAIR') {
    if (rule.action.type === 'CATEGORIZE' && !rule.action.categoryName) {
      return 'Needs repair, saved category is missing';
    }
    if (rule.action.type === 'CATEGORIZE' && rule.action.subcategoryUuid && !rule.action.subcategoryName) {
      return 'Needs repair, saved subcategory is missing';
    }
    return 'Needs repair, choose a category or ignore';
  }
  if (rule.action.type === 'IGNORE') return 'Ignore new SMS';
  const path = categoryPath(rule.action.categoryName, rule.action.subcategoryName);
  return path ? `File under ${path}` : 'File under a category';
}
