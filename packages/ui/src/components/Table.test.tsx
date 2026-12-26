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

  const rows: DonationRow[] = [
    { ref: "WL-101", donor: "Maria K.", amount: "€20.00" },
    { ref: "WL-102", donor: "Eleni P.", amount: "€50.00" },
  ];

  it("opens a row with Enter or Space and ignores other keys", async () => {
    const user = userEvent.setup();
    const onRowClick = vi.fn();
    render(<Table columns={columns} data={rows} rowKey={(row) => row.ref} onRowClick={onRowClick} />);

    await user.tab();
    expect(screen.getByRole("row", { name: /WL-101/ })).toHaveFocus();
    await user.keyboard("{Enter}");
    expect(onRowClick).toHaveBeenLastCalledWith(rows[0]);

    await user.tab();
    await user.keyboard(" ");
    expect(onRowClick).toHaveBeenLastCalledWith(rows[1]);

    await user.keyboard("a");
    expect(onRowClick).toHaveBeenCalledTimes(2);
  });

  it("keeps rows out of the tab order when they cannot be opened", async () => {
    const user = userEvent.setup();
    render(<Table columns={columns} data={rows} rowKey={(row) => row.ref} />);
    await user.tab();
    expect(document.body).toHaveFocus();
  });

  it("names the table by its caption, also when the caption is hidden", () => {
    render(<Table caption="Donations" hideCaption striped compact columns={columns} data={rows} rowKey={(row) => row.ref} />);
    const table = screen.getByRole("table", { name: "Donations" });
    expect(table).toHaveClass("wl-table--striped", "wl-table--compact");
    expect(screen.getByText("Donations")).toHaveClass("wl-sr-only");
    expect(screen.getAllByRole("columnheader")).toHaveLength(3);
    expect(screen.getByRole("cell", { name: "€20.00" })).toHaveClass("wl-table__cell--right");
  });

  it("goes back from the last page, which may be shorter", async () => {
    const user = userEvent.setup();
    const onPageChange = vi.fn();
    render(<TablePagination page={3} pageSize={25} total={60} onPageChange={onPageChange} />);
    expect(screen.getByText("51–60 / 60")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Next" })).toBeDisabled();
    await user.click(screen.getByRole("button", { name: "Previous" }));
    expect(onPageChange).toHaveBeenCalledWith(2);
  });

  it.each([
    ["no records", 1, 0, "0–0 / 0"],
    ["a page past the end", 9, 30, "26–30 / 30"],
    ["a page before the start", 0, 10, "1–10 / 10"],
  ])("shows a sensible range for %s", (_, page, total, summary) => {
    render(<TablePagination page={page} pageSize={25} total={total} onPageChange={vi.fn()} />);
    expect(screen.getByText(summary)).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Next" })).toBeDisabled();
  });
});
