import { useMemo, useState, type FormEvent } from "react";
import {
  Button,
  Card,
  FooterBar,
  FormErrorSummary,
  HeaderBar,
  Input,
  PageLayout,
  Select,
  Stack,
  StatusBadge,
  Table,
  TablePagination,
  type FormErrorItem,
  type StatusTone,
  type TableColumn,
} from "@welead/ui";

type DonationStatus = "PAID" | "PENDING" | "FAILED";

interface AdminDonationRow {
  ref: string;
  date: string;
  donorName: string;
  amountEur: string;
  frequency: "One-off" | "Monthly";
  status: DonationStatus;
}

const SAMPLE_DONATIONS: AdminDonationRow[] = [
  {
    ref: "WL-2026-001",
    date: "2026-12-01",
    donorName: "Maria K.",
    amountEur: "€50.00",
    frequency: "Monthly",
    status: "PAID",
  },
  {
    ref: "WL-2026-002",
    date: "2026-12-02",
    donorName: "Nikos P.",
    amountEur: "€20.00",
    frequency: "One-off",
    status: "PENDING",
  },
  {
    ref: "WL-2026-003",
    date: "2026-12-03",
    donorName: "Anna D.",
    amountEur: "€100.00",
    frequency: "One-off",
    status: "FAILED",
  },
];

const STATUS_TONE: Record<DonationStatus, StatusTone> = {
  PAID: "success",
  PENDING: "warning",
  FAILED: "danger",
};

const DONATION_COLUMNS: TableColumn<AdminDonationRow>[] = [
  { key: "date", header: "Date", cell: (row) => row.date },
  { key: "ref", header: "Reference", cell: (row) => <code>{row.ref}</code> },
  { key: "donorName", header: "Donor", cell: (row) => row.donorName },
  { key: "frequency", header: "Type", cell: (row) => row.frequency },
  { key: "amountEur", header: "Amount", align: "right", cell: (row) => row.amountEur },
  {
    key: "status",
    header: "Status",
    cell: (row) => <StatusBadge tone={STATUS_TONE[row.status]}>{row.status}</StatusBadge>,
  },
];

export function App() {
  const [section, setSection] = useState<"donations" | "login">("donations");
  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState("");
  const [page, setPage] = useState(1);

  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [loginErrors, setLoginErrors] = useState<FormErrorItem[]>([]);
  const [loginMessage, setLoginMessage] = useState<string | null>(null);

  const filteredRows = useMemo(() => {
    const query = search.trim().toLowerCase();
    return SAMPLE_DONATIONS.filter((row) => {
      const matchesStatus = !statusFilter || row.status === statusFilter;
      const matchesQuery =
        query.length === 0 ||
        row.donorName.toLowerCase().includes(query) ||
        row.ref.toLowerCase().includes(query);
      return matchesStatus && matchesQuery;
    });
  }, [search, statusFilter]);

  const handleLoginPreview = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const errors: FormErrorItem[] = [];
    if (!email.includes("@")) {
      errors.push({ field: "Work email", message: "Enter a valid work email.", fieldId: "admin-email" });
    }
    if (password.length < 8) {
      errors.push({
        field: "Password",
        message: "Password must be at least 8 characters.",
        fieldId: "admin-password",
      });
    }
    setLoginErrors(errors);
    setLoginMessage(errors.length === 0 ? "Credentials format validated." : null);
  };

  return (
    <PageLayout
      variant="admin"
      maxWidth="xl"
      header={
        <HeaderBar
          brand="WE LEAD Admin"
          actions={<StatusBadge tone="info">Staff Portal</StatusBadge>}
        />
      }
      sidebar={
        <Stack gap="sm" aria-label="Admin navigation">
          <Button
            variant={section === "donations" ? "secondary" : "ghost"}
            fullWidth
            onClick={() => setSection("donations")}
            style={section === "donations" ? undefined : { color: "#ffffff", justifyContent: "flex-start" }}
          >
            Donations
          </Button>
          <Button
            variant={section === "login" ? "secondary" : "ghost"}
            fullWidth
            onClick={() => setSection("login")}
            style={section === "login" ? undefined : { color: "#ffffff", justifyContent: "flex-start" }}
          >
            Login form
          </Button>
        </Stack>
      }
      footer={<FooterBar left="WE LEAD Admin Portal" right="Internal staff access" />}
    >
      {section === "donations" ? (
        <Card
          title="Donations"
          subtitle="Shared table, filter inputs, and status badges ready for T21 and T22."
          actions={
            <Button variant="secondary" size="sm">
              Export CSV
            </Button>
          }
        >
          <Stack gap="md">
            <Stack direction="horizontal" gap="md" wrap>
              <Input
                id="donation-search"
                label="Search"
                type="search"
                placeholder="Search by donor or reference"
                value={search}
                onChange={(event) => {
                  setSearch(event.target.value);
                  setPage(1);
                }}
                fullWidth={false}
              />
              <Select
                id="status-filter"
                label="Status"
                placeholder="All statuses"
                value={statusFilter}
                onChange={(event) => {
                  setStatusFilter(event.target.value);
                  setPage(1);
                }}
                options={[
                  { value: "PAID", label: "Paid" },
                  { value: "PENDING", label: "Pending" },
                  { value: "FAILED", label: "Failed" },
                ]}
                fullWidth={false}
              />
            </Stack>

            <Table
              caption="Donation records"
              hideCaption
              columns={DONATION_COLUMNS}
              data={filteredRows}
              rowKey={(row) => row.ref}
              emptyMessage="No matching donations."
              striped
            />

            <TablePagination
              page={page}
              pageSize={25}
              total={filteredRows.length}
              onPageChange={setPage}
            />
          </Stack>
        </Card>
      ) : (
        <Card
          title="Staff sign in"
          subtitle="Shared inputs, buttons, and form error display ready for T18."
          tone="accent"
        >
          <form onSubmit={handleLoginPreview} noValidate>
            <Stack gap="md">
              <FormErrorSummary
                title="Unable to sign in"
                errors={loginErrors}
                onDismiss={() => setLoginErrors([])}
              />

              <Input
                id="admin-email"
                label="Work email"
                type="email"
                required
                value={email}
                onChange={(event) => setEmail(event.target.value)}
              />

              <Input
                id="admin-password"
                label="Password"
                type="password"
                required
                value={password}
                onChange={(event) => setPassword(event.target.value)}
              />

              <Stack direction="horizontal" align="center" gap="md">
                <Button type="submit" variant="primary">
                  Sign in
                </Button>
                {loginMessage && <StatusBadge tone="success">{loginMessage}</StatusBadge>}
              </Stack>
            </Stack>
          </form>
        </Card>
      )}
    </PageLayout>
  );
}
