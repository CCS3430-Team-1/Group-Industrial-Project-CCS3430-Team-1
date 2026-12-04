/** A webhook body (1796 or 1798) shaped like Viva's documentation sample. */
export function vivaEventText(
  eventTypeId: number,
  transactionId: string,
  orderCode: string,
  extra: Record<string, unknown> = {},
): string {
  const data = JSON.stringify({
    Email: "maria@example.com",
    FullName: "Maria Papadopoulou",
    Phone: "+30 210 0000000",
    CardNumber: "414747XXXXXX0133",
    Amount: 20,
    StatusId: eventTypeId === 1796 ? "F" : "E",
    CurrencyCode: "978",
    MerchantTrns: "d_testref000001",
    TransactionTypeId: 5,
    ParentId: null,
    TransactionId: transactionId,
    ...extra,
  });
  // OrderCode as a raw JSON number, the way Viva sends it.
  return JSON.stringify({
    Url: "https://donate.example.org/api/v1/webhooks/viva",
    EventTypeId: eventTypeId,
    Created: "2026-12-04T10:00:00.000Z",
    CorrelationId: "c-1",
    MessageId: "m-1",
    RecipientId: "r-1",
    MessageTypeId: 512,
    EventData: "__DATA__",
  }).replace('"__DATA__"', data.replace(/^\{/, `{"OrderCode":${orderCode},`));
}
