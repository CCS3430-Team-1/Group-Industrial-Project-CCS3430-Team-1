import type { ReactElement } from "react";

interface DonationPaginationProps {
  page: number;
  pageSize: number;
  total: number;
  rangeStart: number;
  rangeEnd: number;
  pageNumbers: number[];
  onPageChange: (page: number) => void;
  onPageSizeChange: (pageSize: number) => void;
}

export function DonationPagination(props: DonationPaginationProps): ReactElement;
