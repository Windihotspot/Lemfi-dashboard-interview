import type {
  Transfer,
  TransferApiRow,
  TransferStatus,
  TransferStatusFilter,
} from '~/types/transfer';

interface QueryParams {
  search?: string;
  status?: string;
  perPage?: number;
  currentPage?: number;
}

const STATUS_OPTIONS: TransferStatusFilter[] = [
  'all',
  'pending',
  'processing',
  'completed',
  'failed',
  'flagged',
];

const PER_PAGE_OPTIONS = [10, 25, 50];

const STATUS_CARDS: { key: TransferStatus; label: string }[] = [
  { key: 'pending', label: 'Pending' },
  { key: 'processing', label: 'Processing' },
  { key: 'completed', label: 'Completed' },
  { key: 'failed', label: 'Failed' },
  { key: 'flagged', label: 'Flagged' },
];

const normalizeTransfer = (row: TransferApiRow): Transfer => {
  const searchIndex = [
    row.transaction_id,
    row.sender_name,
    row.receiver_name,
    row.source_country,
    row.destination_country,
    row.corridor,
    row.sender_bank,
    row.receiver_bank,
    row.channel,
  ]
    .join(' ')
    .toLowerCase();

  return {
    id: row.id,
    transactionId: row.transaction_id,
    senderName: row.sender_name,
    receiverName: row.receiver_name,
    sourceCountry: row.source_country,
    destinationCountry: row.destination_country,
    corridor: row.corridor,
    sourceAmount: row.source_amount,
    sourceCurrency: row.source_currency,
    destinationAmount: row.destination_amount,
    destinationCurrency: row.destination_currency,
    feeAmount: row.fee_amount,
    status: row.status,
    channel: row.channel,
    riskScore: row.risk_score,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
    failureReason: row.failure_reason,
    note: row.note,
    senderBank: row.sender_bank,
    receiverBank: row.receiver_bank,
    createdAtMs: new Date(row.created_at).getTime(),
    searchIndex,
  };
};

//Helper function to query status ensuring only status options are passed
const getQueryStatus = (value: unknown): TransferStatusFilter => {
  return STATUS_OPTIONS.includes(value as TransferStatusFilter)
    ? (value as TransferStatusFilter)
    : 'all';
};

// Helper function to ensure valid per page options
const getQueryPerPage = (value: unknown) => {
  const parsed = Number(value);
  return !isNaN(parsed) && PER_PAGE_OPTIONS.includes(parsed) ? parsed : 25;
};

//Helper function to query numbers for the per page and current page ensuring they are valid numbers
const getQueryPage = (value: unknown, fallback: number) => {
  const parsed = Number(value);
  return isNaN(parsed) || parsed <= 0 ? fallback : parsed;
};

export const useTransfersDashboard = (rows: TransferApiRow[]) => {
  // Initialize route and router
  const route = useRoute();
  const router = useRouter();

  const transfers = ref<Transfer[]>(rows.map(normalizeTransfer));

  const searchTerm = ref((route.query.search as string) ?? '');
  const selectedStatus = ref<TransferStatusFilter>(getQueryStatus(route.query.status));
  const perPage = ref(getQueryPerPage(route.query.perPage));
  const currentPage = ref(getQueryPage(route.query.currentPage, 1));

  const selectedTransfer = ref<Transfer | null>(null);

  const normalizedSearchTerm = computed(() => searchTerm.value.trim().toLowerCase());

  const searchMatchedTransfers = computed(() => {
    if (!normalizedSearchTerm.value) {
      return transfers.value;
    }

    return transfers.value.filter((item) => item.searchIndex.includes(normalizedSearchTerm.value));
  });

  const filteredTransfers = computed(() => {
    const source =
      selectedStatus.value === 'all'
        ? searchMatchedTransfers.value
        : searchMatchedTransfers.value.filter((item) => item.status === selectedStatus.value);

    return [...source].sort((a, b) => b.createdAtMs - a.createdAtMs);
  });

  const statusCounts = computed(() => {
    const counts: Record<TransferStatus, number> = {
      pending: 0,
      processing: 0,
      completed: 0,
      failed: 0,
      flagged: 0,
    };

    for (const transfer of searchMatchedTransfers.value) {
      counts[transfer.status] += 1;
    }

    return counts;
  });

  const totalPages = computed(() =>
    Math.max(1, Math.ceil(filteredTransfers.value.length / perPage.value)),
  );

  const paginatedTransfers = computed(() => {
    const start = (currentPage.value - 1) * perPage.value;
    return filteredTransfers.value.slice(start, start + perPage.value);
  });

  watch([searchTerm, selectedStatus, perPage], () => {
    currentPage.value = 1;
  });

  watch(totalPages, (value) => {
    if (currentPage.value > value) {
      currentPage.value = value;
    }
  });

  const openDetails = (transfer: Transfer) => {
    selectedTransfer.value = transfer;
  };

  const closeDetails = () => {
    selectedTransfer.value = null;
  };

  // Build query params object
  const buildQuery = (): QueryParams => ({
    search: normalizedSearchTerm.value || undefined,
    status: selectedStatus.value !== 'all' ? selectedStatus.value : undefined,
    perPage: perPage.value !== 25 ? perPage.value : undefined,
    currentPage: currentPage.value !== 1 ? currentPage.value : undefined,
  });

  //check if there is a difference in the query params
  const isSameQuery = (a: QueryParams, b: QueryParams) => JSON.stringify(a) === JSON.stringify(b);

  //Synchronize dashboard state to URL query state
  watch(
    [searchTerm, selectedStatus, perPage, currentPage],
    () => {
      const nextQuery = buildQuery();
      if (!isSameQuery(route.query, nextQuery)) {
        router.replace({ query: nextQuery });
      }
    },
    { deep: true },
  );

  // Synchronize URL query state to dashboard state
  watch(
    () => route.query,
    (query) => {
      searchTerm.value = (query.search as string) ?? '';
      selectedStatus.value = getQueryStatus(query.status);
      perPage.value = getQueryPerPage(query.perPage);
      currentPage.value = getQueryPage(query.currentPage, 1);
    },
  );

  return {
    closeDetails,
    currentPage,
    filteredTransfers,
    openDetails,
    paginatedTransfers,
    perPage,
    searchTerm,
    selectedStatus,
    selectedTransfer,
    statusCards: STATUS_CARDS,
    statusCounts,
    statusOptions: STATUS_OPTIONS,
    totalPages,
  };
};
