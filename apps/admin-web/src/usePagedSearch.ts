import { useEffect, useRef, useState } from "react";
import type { ListQuery } from "./types";

const SEARCH_DELAY_MS = 300;

/** Search text and page of a list. The query follows the typing after a short pause. */
export function usePagedSearch() {
  const [search, setSearch] = useState("");
  const [query, setQuery] = useState<ListQuery>({
    search: "",
    page: 1,
    pageSize: 25,
  });
  const searchTimer = useRef<number | undefined>(undefined);

  useEffect(() => () => window.clearTimeout(searchTimer.current), []);

  const handleSearchChange = (value: string) => {
    setSearch(value);
    window.clearTimeout(searchTimer.current);
    searchTimer.current = window.setTimeout(
      () =>
        setQuery((current) => ({ ...current, search: value.trim(), page: 1 })),
      SEARCH_DELAY_MS,
    );
  };

  return {
    search,
    query,
    handleSearchChange,
    handlePageChange: (page: number) =>
      setQuery((current) => ({ ...current, page })),
    handlePageSizeChange: (pageSize: number) =>
      setQuery((current) => ({ ...current, pageSize, page: 1 })),
  };
}
