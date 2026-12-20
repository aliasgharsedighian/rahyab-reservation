"use client";

import { Button } from "@/components/ui/button";
import { decrementReserveCount, incrementReserveCount, removeFromReserveBasket, reserveSelectItemCountById, reserveSelectItems } from "@/redux/features/reserveBasketSlice";
import { CupSodaIcon, ForkKnifeIcon, MinusIcon, PlusIcon, SaladIcon, Trash2Icon } from "lucide-react";
import { useDispatch, useStore } from "react-redux";
import type { ReserveCartItem } from "../types";
import { hasMainFoodForDate } from "../cartRules";
import type { CartQuantityLimits } from "./cartQuantityLimits";

const typeLabel = {
  breakfast: "صبحانه",
  lunch: "ناهار",
  dinner: "شام",
  drink: "نوشیدنی",
  appetizer: "پیش‌غذا",
};

export default function ReserveCartItems({ items, quantityLimits }: { items: ReserveCartItem[]; quantityLimits: CartQuantityLimits }) {
  const dispatch = useDispatch();
  const store = useStore<Parameters<typeof reserveSelectItems>[0]>();
  const days = Object.values(
    items.reduce<Record<string, ReserveCartItem[]>>((result, item) => {
      (result[item.date || item.jalali_date] ??= []).push(item);
      return result;
    }, {}),
  );

  return (
    <div className="flex flex-col gap-4 p-3">
      {days.map((dayItems) => {
        const sortedDayItems = [...dayItems].sort((a, b) => {
          const order = { breakfast: 0, lunch: 1, dinner: 2, drink: 3, appetizer: 4 };
          return (a.type ? order[a.type] : 0) - (b.type ? order[b.type] : 0);
        });
        const first = sortedDayItems[0];
        const mainNames = sortedDayItems
          .filter(
            (item) =>
              item.type === "breakfast" ||
              item.type === "lunch" ||
              item.type === "dinner" ||
              !item.type,
          )
          .map((item) => item.name)
          .join("، ");
        return (
          <section key={first.date || first.jalali_date} className="overflow-hidden rounded-xl border bg-background">
            <header className="border-b bg-(--light-green) px-3 py-2">
              <strong className="text-sm">{first.day} {first.jalali_date}</strong>
              {mainNames ? <p className="mt-1 max-w-full whitespace-normal wrap-break-word text-xs leading-5 text-(--secondary-text)">غذای اصلی: {mainNames}</p> : null}
            </header>
            <div className="divide-y px-3">
              {sortedDayItems.map((item) => {
                const Icon = item.type === "drink" ? CupSodaIcon : item.type === "appetizer" ? SaladIcon : ForkKnifeIcon;
                const isSide = item.type === "drink" || item.type === "appetizer";
                const itemTotal = item.price * item.count;
                const maxQuantity = quantityLimits.get(String(item.id));
                const isLastItem = item.count === 1;
                const canIncrease = maxQuantity !== undefined && item.count < maxQuantity &&
                  (!isSide || hasMainFoodForDate(items, item.date, item.reserved_food_day));
                const showIncrease = !isLastItem || maxQuantity === undefined || maxQuantity > 1;
                const quantityHint = maxQuantity === undefined
                  ? "برای افزایش تعداد، ظرفیت رزرو باید مشخص باشد."
                  : item.count >= maxQuantity
                    ? `حداکثر تعداد مجاز ${maxQuantity.toLocaleString("fa-IR")} عدد است.`
                    : !canIncrease ? "افزایش تعداد این غذا در حال حاضر امکان‌پذیر نیست." : undefined;
                return (
                  <div key={item.id} className={`grid grid-cols-[auto_minmax(0,1fr)] items-start gap-x-2 gap-y-2 py-3 ${isSide ? "mr-5 border-r-2 border-(--base-green)/25 pr-3" : ""}`}>
                    <span className="rounded-full bg-(--light-green) p-2">
                      <Icon className="size-4 text-(--base-green)" aria-hidden="true" />
                    </span>
                    <div className="min-w-0 text-sm">
                      <p className="font-medium leading-5 wrap-anywhere">{item.name}</p>
                      <p className="mt-1 text-xs text-(--secondary-text)">{item.type_fa || (item.type ? typeLabel[item.type] : "غذای اصلی")}</p>
                      {isSide ? <p className="mt-1 text-[11px] text-(--secondary-text)">همراه غذای اصلی این روز</p> : null}
                    </div>
                    <div className="col-span-full flex min-w-0 flex-wrap items-center justify-between gap-2">
                      <div className="min-w-0">
                        <strong className="inline-flex items-baseline gap-1 rounded-md bg-(--light-green) px-1.5 py-0.5 text-xs whitespace-nowrap text-green-700 dark:text-(--base-green)">
                          {item.count > 1 && <span className="text-[10px] font-normal">جمع</span>}
                          <span className="tabular-nums">{itemTotal.toLocaleString("fa-IR")}</span>
                          <span className="text-[10px] font-normal">تومان</span>
                        </strong>
                        {item.count > 1 && (
                          <p className="mt-1 text-[11px] text-(--secondary-text)">هر عدد {item.price.toLocaleString("fa-IR")} تومان</p>
                        )}
                      </div>
                      <div role="group" aria-label={`تعداد ${item.name}`} title={quantityHint}
                        className="ms-auto flex shrink-0 items-center gap-0.5 rounded-lg border border-(--base-green)/25 bg-(--light-green) p-0.5">
                        {showIncrease && (
                          <Button type="button" variant="ghost" size="icon-sm" disabled={!canIncrease} aria-label={`افزایش تعداد ${item.name}`}
                            className="size-7 rounded-md text-green-700 hover:bg-(--base-green)/15 hover:text-green-800 dark:text-(--base-green) dark:hover:text-(--base-green)"
                            onClick={() => {
                              const count = reserveSelectItemCountById(item.id)(store.getState());
                              if (canIncrease && maxQuantity !== undefined && count > 0 && count < maxQuantity) dispatch(incrementReserveCount(item.id));
                            }}>
                            <PlusIcon className="size-3.5" aria-hidden="true" />
                          </Button>
                        )}
                        <span aria-live="polite" aria-atomic="true" className="flex min-w-9 items-baseline justify-center gap-1 whitespace-nowrap px-1 text-sm font-bold tabular-nums text-green-700 dark:text-(--base-green)">
                          {item.count.toLocaleString("fa-IR")} <span className="text-[10px] font-normal">عدد</span>
                        </span>
                        <Button type="button" variant="ghost" size="icon-sm" aria-label={`${isLastItem ? "حذف" : "کاهش تعداد"} ${item.name}`}
                          className={`size-7 rounded-md ${isLastItem ? "text-red-500 hover:bg-red-100 hover:text-red-600 dark:text-red-400 dark:hover:bg-red-500/15 dark:hover:text-red-300" : "text-green-700 hover:bg-(--base-green)/15 hover:text-green-800 dark:text-(--base-green) dark:hover:text-(--base-green)"}`}
                          onClick={() => {
                            const count = reserveSelectItemCountById(item.id)(store.getState());
                            if (isLastItem && count === 1) dispatch(removeFromReserveBasket({ id: item.id }));
                            else if (!isLastItem && count > 1) dispatch(decrementReserveCount(item.id));
                          }}>
                          {isLastItem ? <Trash2Icon className="size-3.5" aria-hidden="true" /> : <MinusIcon className="size-3.5" aria-hidden="true" />}
                        </Button>
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          </section>
        );
      })}
    </div>
  );
}
