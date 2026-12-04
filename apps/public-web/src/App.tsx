import { useState, type FormEvent } from "react";
import {
  Button,
  ButtonGroup,
  Card,
  Checkbox,
  FooterBar,
  FormErrorSummary,
  HeaderBar,
  Input,
  PageLayout,
  Stack,
  StatusBadge,
  Table,
  type FormErrorItem,
  type TableColumn,
} from "@welead/ui";

interface ImpactTier {
  id: string;
  contribution: string;
  impact: string;
  frequency: string;
}

const PRESET_AMOUNTS = [5, 20, 50] as const;

const IMPACT_TIERS: ImpactTier[] = [
  {
    id: "tier-5",
    contribution: "€5",
    impact: "Supports community learning resources",
    frequency: "One-off or monthly",
  },
  {
    id: "tier-20",
    contribution: "€20",
    impact: "Funds mentorship session logistics",
    frequency: "One-off or monthly",
  },
  {
    id: "tier-50",
    contribution: "€50",
    impact: "Helps sponsor a tech workshop seat",
    frequency: "One-off or monthly",
  },
];

const IMPACT_COLUMNS: TableColumn<ImpactTier>[] = [
  { key: "contribution", header: "Contribution", cell: (row) => <strong>{row.contribution}</strong> },
  { key: "impact", header: "How it helps", cell: (row) => row.impact },
  {
    key: "frequency",
    header: "Availability",
    align: "right",
    cell: (row) => <StatusBadge tone="success">{row.frequency}</StatusBadge>,
  },
];

export function App() {
  const [frequency, setFrequency] = useState<"ONE_OFF" | "MONTHLY">("ONE_OFF");
  const [amount, setAmount] = useState("20");
  const [donorName, setDonorName] = useState("");
  const [donorEmail, setDonorEmail] = useState("");
  const [newsletterOptIn, setNewsletterOptIn] = useState(false);
  const [submitted, setSubmitted] = useState(false);
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});
  const [formErrors, setFormErrors] = useState<FormErrorItem[]>([]);

  const handleSubmit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const nextFieldErrors: Record<string, string> = {};
    const nextSummary: FormErrorItem[] = [];

    const numericAmount = Number(amount);
    if (!Number.isFinite(numericAmount) || numericAmount < 5 || numericAmount > 10000) {
      const msg = "Amount must be between €5 and €10,000.";
      nextFieldErrors.amount = msg;
      nextSummary.push({ field: "Amount", message: msg, fieldId: "donation-amount" });
    }

    if (donorName.trim().length === 0) {
      const msg = "Please enter your name.";
      nextFieldErrors.name = msg;
      nextSummary.push({ field: "Name", message: msg, fieldId: "donor-name" });
    }

    if (!donorEmail.includes("@")) {
      const msg = "Please enter a valid email address.";
      nextFieldErrors.email = msg;
      nextSummary.push({ field: "Email", message: msg, fieldId: "donor-email" });
    }

    setFieldErrors(nextFieldErrors);
    setFormErrors(nextSummary);
    setSubmitted(nextSummary.length === 0);
  };

  return (
    <PageLayout
      variant="public"
      maxWidth="md"
      header={
        <HeaderBar
          brand="WE LEAD"
          actions={
            <a href="https://joinwelead.org" rel="noreferrer" target="_blank">
              Back to joinwelead.org
            </a>
          }
        />
      }
      footer={
        <FooterBar
          left="WE LEAD — Empowering women in tech and innovation in Greece."
          right="© 2026 WE LEAD"
        />
      }
    >
      <Stack gap="lg">
        <Card
          title="Support WE LEAD"
          subtitle="Make a one-off or monthly donation to help women enter, grow, and lead in tech."
          actions={<StatusBadge tone="info">Secure donation</StatusBadge>}
        >
          <form onSubmit={handleSubmit} noValidate>
            <Stack gap="md">
              <FormErrorSummary
                title="Please review the form before continuing"
                errors={formErrors}
                onDismiss={() => setFormErrors([])}
              />

              <ButtonGroup attached aria-label="Donation frequency">
                <Button
                  variant={frequency === "ONE_OFF" ? "primary" : "outline"}
                  aria-pressed={frequency === "ONE_OFF"}
                  onClick={() => setFrequency("ONE_OFF")}
                >
                  One-off
                </Button>
                <Button
                  variant={frequency === "MONTHLY" ? "primary" : "outline"}
                  aria-pressed={frequency === "MONTHLY"}
                  onClick={() => setFrequency("MONTHLY")}
                >
                  Monthly
                </Button>
              </ButtonGroup>

              <ButtonGroup aria-label="Preset amounts">
                {PRESET_AMOUNTS.map((preset) => (
                  <Button
                    key={preset}
                    variant={amount === String(preset) ? "secondary" : "outline"}
                    onClick={() => setAmount(String(preset))}
                  >
                    €{preset}
                  </Button>
                ))}
              </ButtonGroup>

              <Input
                id="donation-amount"
                label="Other amount"
                type="number"
                min={5}
                max={10000}
                prefix="€"
                suffix="EUR"
                required
                value={amount}
                onChange={(event) => setAmount(event.target.value)}
                error={fieldErrors.amount}
              />

              <Input
                id="donor-name"
                label="Full name"
                required
                value={donorName}
                onChange={(event) => setDonorName(event.target.value)}
                error={fieldErrors.name}
              />

              <Input
                id="donor-email"
                label="Email address"
                type="email"
                required
                value={donorEmail}
                onChange={(event) => setDonorEmail(event.target.value)}
                error={fieldErrors.email}
              />

              <Checkbox
                id="newsletter-opt-in"
                label="Keep me updated about WE LEAD's news and programs."
                checked={newsletterOptIn}
                onChange={(event) => setNewsletterOptIn(event.target.checked)}
              />

              <Stack direction="horizontal" justify="between" align="center" wrap>
                <Button type="submit" variant="primary" size="lg">
                  Continue to checkout
                </Button>
                {submitted && (
                  <StatusBadge tone="success">
                    Ready for {frequency === "MONTHLY" ? "monthly" : "one-off"} €{amount} donation
                  </StatusBadge>
                )}
              </Stack>
            </Stack>
          </form>
        </Card>

        <Card title="Your impact" subtitle="Every contribution supports WE LEAD programs in Greece.">
          <Table
            caption="Donation impact overview"
            hideCaption
            columns={IMPACT_COLUMNS}
            data={IMPACT_TIERS}
            rowKey={(row) => row.id}
            striped
          />
        </Card>
      </Stack>
    </PageLayout>
  );
}
