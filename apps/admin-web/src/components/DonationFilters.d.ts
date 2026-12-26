import type { ReactElement } from "react";

interface DonationFiltersProps {
  search: string;
  status: string;
  type: string;
  fromDate: string;
  toDate: string;
  sortOrder: "newest" | "oldest";
  onSearchChange: (value: string) => void;
  onStatusChange: (value: string) => void;
  onTypeChange: (value: string) => void;
  onFromDateChange: (value: string) => void;
  onToDateChange: (value: string) => void;
  onSortOrderChange: (value: "newest" | "oldest") => void;
}

export function DonationFilters(props: DonationFiltersProps): ReactElement;
