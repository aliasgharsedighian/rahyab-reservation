"use client";

import { ChevronLeftIcon, ChevronRightIcon } from "lucide-react";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import ReactPaginate from "react-paginate";
import useDetectMobile from "@/app/components/hooks/DetectMobile";
import styles from "./DashboardPagination.module.css";

interface PaginateProductsProps {
  per_page: string;
  page?: string;
  posts: number | string;
}

export default function DashboardPagination({
  per_page,
  posts,
}: PaginateProductsProps) {
  const pathname = usePathname();
  const { replace } = useRouter();
  const searchParams = useSearchParams();
  const isMobile = useDetectMobile();
  const pageCount = Math.max(1, Math.ceil(Number(posts) / Number(per_page)) || 1);
  const requestedPage = Number(searchParams.get("page") ?? "1");
  const currentPage = Number.isInteger(requestedPage)
    ? Math.min(Math.max(1, requestedPage), pageCount)
    : 1;

  function changePage({ selected }: { selected: number }) {
    const params = new URLSearchParams(searchParams);
    params.set("page", String(selected + 1));
    replace(`${pathname}?${params.toString()}`);
    window.scrollTo({ top: 0, left: 0, behavior: "smooth" });
  }

  const arrowClassName = `${styles.control} ${styles.arrow}`;

  return (
    <div className="flex min-w-0 justify-center sm:justify-end">
      <ReactPaginate
        previousLabel={
          <>
            <ChevronRightIcon className="size-4 shrink-0" aria-hidden="true" />
            <span className="hidden sm:inline">قبلی</span>
          </>
        }
        nextLabel={
          <>
            <span className="hidden sm:inline">بعدی</span>
            <ChevronLeftIcon className="size-4 shrink-0" aria-hidden="true" />
          </>
        }
        previousAriaLabel="صفحه قبلی"
        nextAriaLabel="صفحه بعدی"
        pageCount={pageCount}
        forcePage={currentPage - 1}
        onPageChange={changePage}
        containerClassName={styles.pagination}
        pageLinkClassName={styles.control}
        previousLinkClassName={arrowClassName}
        nextLinkClassName={arrowClassName}
        breakLabel="…"
        breakLinkClassName={`${styles.control} ${styles.break}`}
        breakAriaLabels={{ forward: "چند صفحه جلوتر", backward: "چند صفحه عقب‌تر" }}
        pageLabelBuilder={(page) => page.toLocaleString("fa-IR")}
        ariaLabelBuilder={(page) => `صفحه ${page.toLocaleString("fa-IR")}`}
        pageRangeDisplayed={3}
        marginPagesDisplayed={isMobile ? 1 : 3}
      />
    </div>
  );
}
