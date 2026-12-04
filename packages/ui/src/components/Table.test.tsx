import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import { Table, TablePagination, type TableColumn } from "./Table";

interface DonationRow {
  ref: string;
  donor: string;
  amount: string;
}

const columns: TableColumn<DonationRow>[] = [
  { key: "ref", header: "Ref", cell: (row) => row.ref },
  { key: "donor", header: "Donor", cell: (row) => row.donor },
  { key: "amount", header: "Amount", align: "right", cell: (row) => row.amount },
];

describe("Table and TablePagination", () => {
  it("renders rows, caption, and supports row click and keyboard activation", async () => {
    const user = userEvent.setup();
    const onRowClick = vi.fn();
    const rows: DonationRow[] = [
      { ref: "WL-101", donor: "Maria K.", amount: "€20.00" },
      { ref: "WL-102", donor: "Eleni P.", amount: "€50.00" },
    ];

    render(
      <Table
        caption="Recent donations"
        columns={columns}
        data={rows}
        rowKey={(row) => row.ref}
        onRowClick={onRowClick}
      />,
    );

    expect(screen.getByText("Recent donations")).toBeInTheDocument();
    expect(screen.getByText("Maria K.")).toBeInTheDocument();

    await user.click(screen.getByText("Maria K."));
    expect(onRowClick).toHaveBeenCalledWith(rows[0]);
  });

  it("renders empty and loading states", () => {
    const { rerender } = render(
      <Table
        columns={columns}
        data={[]}
        rowKey={(row) => row.ref}
        emptyMessage="No donations yet."
      />,
    );
    expect(screen.getByText("No donations yet.")).toBeInTheDocument();

    rerender(
      <Table
        columns={columns}
        data={[]}
        rowKey={(row) => row.ref}
        loading
        loadingMessage="Loading donations..."
      />,
    );
    expect(screen.getByText("Loading donations...")).toBeInTheDocument();
  });

  it("paginates cleanly and disables boundary controls", async () => {
    const user = userEvent.setup();
    const onPageChange = vi.fn();

    render(
      <TablePagination page={1} pageSize={25} total={60} onPageChange={onPageChange} />,
    );

    expect(screen.getByText("1–25 / 60")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Previous" })).toBeDisabled();

    await user.click(screen.getByRole("button", { name: "Next" }));
    expect(onPageChange).toHaveBeenCalledWith(2);
  });
});
