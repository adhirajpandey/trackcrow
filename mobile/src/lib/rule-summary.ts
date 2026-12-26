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
  if (rule.action.type === 'IGNORE') return 'Ignore new bank messages';
  const path = categoryPath(rule.action.categoryName, rule.action.subcategoryName);
  return path ? `File under ${path}` : 'File under a category';
}

/** The editor, quick actions and web dashboard can all supply a name automatically. */
export function distinctRuleName(
  name: string,
  recipient: string,
  subtitle: string,
  action: Pick<Rule['action'], 'type' | 'categoryName' | 'subcategoryName'>,
  repair: boolean,
) {
  const repeated = [recipient, subtitle];
  if (action.type === 'IGNORE') {
    repeated.push(`Ignore ${recipient}`);
  } else if (action.categoryName && !repair) {
    const path = [action.categoryName, action.subcategoryName].filter((part) => part !== null);
    repeated.push(
      ...path,
      path.join(', '),
      `File ${recipient} under ${action.categoryName}`,
      `${recipient} → ${path.join(' · ')}`,
    );
  }
  const normalize = (text: string) => text.trim().replace(/\s+/g, ' ').toLowerCase();
  const key = normalize(name);
  return key && !repeated.some((text) => normalize(text.slice(0, 100)) === key) ? name.trim() : null;
}
