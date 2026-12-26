import { useEffect, useRef, useState } from "react";
import {
  Button,
  Card,
  FormErrorSummary,
  Stack,
  type TableColumn,
} from "@welead/ui";
import {
  fetchOptIns,
  OPT_INS_EXPORT_PATH,
  removeOptIn,
} from "../api/optIns";
import { ApiError } from "../api/request";
import { useAuth } from "../auth/AuthContext";
import { ConfirmDialog } from "../components/ConfirmDialog";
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

function getRemoveErrorMessage(error: unknown): string {
  if (error instanceof ApiError && error.status === 0) {
    return "Can't reach the server. Check your connection and try again.";
  }
  if (error instanceof ApiError && error.status === 403) {
    return "Your account can't remove people from this list.";
  }
  return "Something went wrong. Please try again.";
}

export function OptInsPage() {
  const { refreshSession } = useAuth();
  const [search, setSearch] = useState("");
  const [query, setQuery] = useState(INITIAL_QUERY);
  const searchTimer = useRef<number | undefined>(undefined);
  const optIns = useApiData(query, fetchOptIns);
  const [selected, setSelected] = useState<OptIn | null>(null);
  const [removingEmail, setRemovingEmail] = useState<string | null>(null);
  const [removedName, setRemovedName] = useState<string | null>(null);
  const [removeError, setRemoveError] = useState<string | null>(null);
  const messageRef = useRef<HTMLDivElement>(null);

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

  // Brings the message into view: the row, and its button, can be far down or gone.
  useEffect(() => {
    if (removedName || removeError) messageRef.current?.focus();
  }, [removedName, removeError]);

  const askToRemove = (optIn: OptIn) => {
    setRemovedName(null);
    setRemoveError(null);
    setSelected(optIn);
  };

  const handleRemove = async (optIn: OptIn) => {
    setSelected(null);
    setRemovingEmail(optIn.email);
    try {
      await removeOptIn(optIn.email);
      setRemovedName(optIn.fullName);
      if (optIns.data?.items.length === 1 && query.page > 1) {
        setQuery((current) => ({
          ...current,
          page: Math.max(1, current.page - 1),
        }));
      } else {
        optIns.retry();
      }
    } catch (error) {
      if (error instanceof ApiError && error.status === 401) {
        await refreshSession();
        return;
      }
      setRemoveError(getRemoveErrorMessage(error));
    } finally {
      setRemovingEmail(null);
    }
  };

  const columns: TableColumn<OptIn>[] = [
    ...OPT_IN_COLUMNS,
    {
      key: "actions",
      header: "Actions",
      cell: (row) => (
        <Button
          variant="outline"
          size="sm"
          aria-label={`Remove ${row.fullName}`}
          loading={removingEmail === row.email}
          disabled={removingEmail !== null}
          onClick={() => askToRemove(row)}
        >
          Remove
        </Button>
      ),
    },
  ];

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

          {(removedName || removeError) && (
            <div ref={messageRef} tabIndex={-1}>
              {removedName && (
                <p className="admin-page-description" role="status">
                  {removedName} is off the list.
                </p>
              )}
              {removeError && (
                <FormErrorSummary
                  title="Unable to remove this person"
                  message={removeError}
                />
              )}
            </div>
          )}

          <ListTable
            name="opt-ins"
            caption="Newsletter opt-ins"
            columns={columns}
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

      {selected && (
        <ConfirmDialog
          title={`Remove ${selected.fullName}?`}
          confirmLabel="Remove"
          cancelLabel="Cancel"
          onConfirm={() => void handleRemove(selected)}
          onCancel={() => setSelected(null)}
        >
          <p>
            {selected.email} will leave this list and the CSV export. They come
            back only if they ask for news again when they donate.
          </p>
          <p>
            If they are already in the newsletter service, unsubscribe them
            there too.
          </p>
        </ConfirmDialog>
      )}
    </Stack>
  );
}
