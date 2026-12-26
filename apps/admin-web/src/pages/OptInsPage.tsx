import { useEffect, useRef, useState } from "react";
import { Card, Stack, type TableColumn } from "@welead/ui";
import { fetchOptIns, OPT_INS_EXPORT_PATH } from "../api/optIns";
import { CsvDownloadButton } from "../components/CsvDownloadButton";
import { ListTable } from "../components/ListTable";
import { SearchField } from "../components/SearchField";
import { formatDate } from "../format";
import type { OptIn, OptInQuery } from "../types";
import { useApiData } from "../useApiData";

const SEARCH_DELAY_MS = 300;

const INITIAL_QUERY: OptInQuery = { search: "", page: 1, pageSize: 25 };

const OPT_IN_COLUMNS: TableColumn<OptIn>[] = [
  { key: "fullName", header: "Name", cell: (row) => row.fullName },
  { key: "email", header: "Email", cell: (row) => row.email },
  {
    key: "optInAt",
    header: "Opted in",
    cell: (row) => formatDate(row.optInAt),
  },
];

export function OptInsPage() {
  const [search, setSearch] = useState("");
  const [query, setQuery] = useState(INITIAL_QUERY);
  const searchTimer = useRef<number | undefined>(undefined);
  const optIns = useApiData(query, fetchOptIns);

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

  return (
    <Stack gap="md">
      <Stack direction="horizontal" align="center" justify="between" wrap>
        <div>
          <h1 className="admin-page-heading">Newsletter opt-ins</h1>
          <p className="admin-page-description">
            Donors who asked for news and have paid at least once.
          </p>
        </div>
        <span className="admin-role">Manager access</span>
      </Stack>

      <Card
        title="Opt-in list"
        subtitle="Newest first. The CSV file always has the full list."
        actions={<CsvDownloadButton path={OPT_INS_EXPORT_PATH} name="opt-ins" />}
      >
        <Stack gap="md">
          <div className="admin-donation-filters">
            <SearchField
              id="opt-in-search"
              value={search}
              onChange={handleSearchChange}
            />
          </div>

          <ListTable
            name="opt-ins"
            caption="Newsletter opt-ins"
            columns={OPT_IN_COLUMNS}
            state={optIns}
            rowKey={(row) => `${row.email}-${row.optInAt}`}
            className="admin-opt-ins-table"
            onPageChange={(page) =>
              setQuery((current) => ({ ...current, page }))
            }
            onPageSizeChange={(pageSize) =>
              setQuery((current) => ({ ...current, pageSize, page: 1 }))
            }
          />
        </Stack>
      </Card>
    </Stack>
  );
}
