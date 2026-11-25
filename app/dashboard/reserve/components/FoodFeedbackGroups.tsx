import type { ReactNode } from "react";
import type { FoodFeedbackData, FoodFeedbackItem } from "../types";

interface FoodFeedbackGroupsProps {
  data: FoodFeedbackData;
  renderFeedback: (item: FoodFeedbackItem, index: number) => ReactNode;
  itemsClassName: string;
}

export function FoodFeedbackGroups({ data, renderFeedback, itemsClassName }: FoodFeedbackGroupsProps) {
  const today: FoodFeedbackItem[] = [];
  const past: FoodFeedbackItem[] = [];

  for (const item of data.feedbacks) {
    if (data.today_jalali && item.reservation_date_jalali === data.today_jalali) {
      today.push(item);
    } else {
      past.push(item);
    }
  }

  const groups = [
    { title: "نظرات مربوط به غذای امروز", items: today },
    { title: "نظرات مربوط به رزرو این غذا در روزهای گذشته", items: past },
  ];

  return groups.filter(({ items }) => items.length > 0).map(({ title, items }) => (
    <section key={title} className="space-y-2">
      <h4 className="flex items-center gap-2 text-center before:h-px before:flex-1 before:bg-border after:h-px after:flex-1 after:bg-border">
        <span className="min-w-0 rounded-full bg-zinc-600 px-3 py-1 text-xs font-semibold leading-5 text-white dark:bg-zinc-700">
          {title}
        </span>
      </h4>
      <div className={itemsClassName}>{items.map(renderFeedback)}</div>
    </section>
  ));
}
