import { Table, type TableColumn } from "@welead/ui";
import type { ReportMonth } from "../api/reportsClient";
import { formatEuros } from "../format";
import { formatMonth } from "./format";

const MONTH_COLUMNS: TableColumn<ReportMonth>[] = [
  { key: "month", header: "Month", cell: (row) => formatMonth(row.month) },
  {
    key: "count",
    header: "Donations",
    align: "right",
    cell: (row) => row.count,
  },
  {
    key: "amount",
    header: "Amount",
    align: "right",
    cell: (row) => formatEuros(row.amountCents),
  },
];

interface MonthlyFiguresTableProps {
  months: ReportMonth[];
}

export function MonthlyFiguresTable({ months }: MonthlyFiguresTableProps) {
  return (
    <Table
      caption="Donations and amount per month"
      hideCaption
      columns={MONTH_COLUMNS}
      data={[...months].reverse()}
      rowKey={(row) => row.month}
      striped
    />
  );
}
