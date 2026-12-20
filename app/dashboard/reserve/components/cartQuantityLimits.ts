import type { FoodReserveList } from "../types";

export type CartQuantityLimits = ReadonlyMap<string, number>;

// The menu supplies limits for the quantity controls without changing cart items.
export function getCartQuantityLimits(menu: FoodReserveList | null): CartQuantityLimits {
  const limits = new Map<string, number>();
  for (const week of menu?.weeks ?? []) {
    for (const day of week.days) {
      for (const group of day.foods) {
        for (const food of group.items) {
          limits.set(String(food.weekly_menu_id), food.max_reservation_quantity);
        }
      }
    }
  }
  return limits;
}
