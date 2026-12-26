import { Button, Card, Stack, type TableColumn } from "@welead/ui";
import { fetchSubscriptions, stopSubscription } from "../api/subscriptions";
import { ConfirmDialog } from "../components/ConfirmDialog";
import { ListTable } from "../components/ListTable";
import { RowActionMessage } from "../components/RowActionMessage";
import { SearchField } from "../components/SearchField";
import { formatDate, formatEuros } from "../format";
import type { Subscription } from "../types";
import { useApiData } from "../useApiData";
import { usePagedSearch } from "../usePagedSearch";
import { useRowAction } from "../useRowAction";

const SUBSCRIPTION_COLUMNS: TableColumn<Subscription>[] = [
  {
    key: "donor",
    header: "Donor",
    cell: (row) => (
      <div className="admin-donation-donor">
        <span>{row.fullName}</span>
        <span>{row.email}</span>
      </div>
    ),
  },
  {
    key: "amountCents",
    header: "Every month",
    align: "right",
    cell: (row) => formatEuros(row.amountCents),
  },
  {
    key: "startedAt",
    header: "Started",
    cell: (row) => formatDate(row.startedAt),
  },
  {
    key: "nextChargeOn",
    header: "Next payment",
    cell: (row) => (row.nextChargeOn ? formatDate(row.nextChargeOn) : "—"),
  },
];

export function SubscriptionsPage() {
  const list = usePagedSearch();
  const subscriptions = useApiData(list.query, fetchSubscriptions);
  const stopping = useRowAction<Subscription>({
    list: subscriptions,
    run: (subscription) => stopSubscription(subscription.id),
    onPageChange: list.handlePageChange,
  });
  const { selected } = stopping;

  const columns: TableColumn<Subscription>[] = [
    ...SUBSCRIPTION_COLUMNS,
    {
      key: "actions",
      header: "Actions",
      cell: (row) => (
        <Button
          variant="outline"
          size="sm"
          aria-label={`Stop the monthly donation of ${row.fullName}`}
          loading={stopping.busyRow?.id === row.id}
          disabled={stopping.busyRow !== null}
          onClick={() => stopping.select(row)}
        >
          Stop
        </Button>
      ),
    },
  ];

  return (
    <Stack gap="md">
      <Stack direction="horizontal" align="center" justify="between" wrap>
        <div>
          <h1 className="admin-page-heading">Monthly donations</h1>
          <p className="admin-page-description">
            Donors who give every month, until they or you stop it.
          </p>
        </div>
        <span className="admin-role">Manager access</span>
      </Stack>

      <Card
        title="Running monthly donations"
        subtitle="Newest first. The payments themselves are on the Donations page."
      >
        <Stack gap="md">
          <div className="admin-donation-filters">
            <SearchField
              id="subscription-search"
              value={list.search}
              onChange={list.handleSearchChange}
            />
          </div>

          <RowActionMessage
            errorTitle="Unable to stop this monthly donation"
            errorMessage={stopping.errorMessage}
          >
            {stopping.doneRow &&
              `The monthly donation of ${stopping.doneRow.fullName} is stopped.`}
          </RowActionMessage>

          <ListTable
            name="monthly donations"
            caption="Running monthly donations"
            columns={columns}
            state={subscriptions}
            rowKey={(row) => row.id}
            className="admin-subscriptions-table"
            onPageChange={list.handlePageChange}
            onPageSizeChange={list.handlePageSizeChange}
          />
        </Stack>
      </Card>

      {selected && (
        <ConfirmDialog
          title={`Stop the monthly donation of ${selected.fullName}?`}
          confirmLabel="Stop donation"
          cancelLabel="Go back"
          onConfirm={() => void stopping.confirm()}
          onCancel={stopping.cancel}
        >
          <p>
            No more payments of {formatEuros(selected.amountCents)} will be
            taken from {selected.email}. Earlier payments are not refunded.
          </p>
          <p>
            You can&apos;t start it again: the donor has to donate again. They
            get no e-mail about this, so let them know yourself.
          </p>
        </ConfirmDialog>
      )}
    </Stack>
  );
}
