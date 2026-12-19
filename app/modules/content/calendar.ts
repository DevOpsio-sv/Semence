export type CalendarTask = {
  id: string;
  crop_name: string;
  crop_slug: string;
  category_slug: string | null;
  month: number;
  action: 'seedlings' | 'sow_outdoor' | 'transplant' | 'care' | 'harvest';
  note: string | null;
  status: 'draft' | 'published' | 'archived';
  sort_order: number;
  updated_at: string;
};

export const CALENDAR_ACTIONS = ['seedlings', 'sow_outdoor', 'transplant', 'care', 'harvest'] as const;

export function actionLabel(action: CalendarTask['action']) {
  const labels: Record<CalendarTask['action'], string> = {
    seedlings: 'Сеитба за разсад',
    sow_outdoor: 'Сеитба на открито',
    transplant: 'Засаждане на разсад',
    care: 'Грижа',
    harvest: 'Беритба',
  };
  return labels[action] || action;
}
