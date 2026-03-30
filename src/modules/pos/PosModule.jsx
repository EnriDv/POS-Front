import { useCallback, useEffect, useMemo, useState } from "react";
import { Btn, Field, Toast } from "../../components";
import { G } from "../../theme";
import CommandsView from "./CommandsView";
import OrdersHistoryView from "./OrdersHistoryView";
import PosDashboardView from "./PosDashboardView";
import TicketsView from "./TicketsView";
import WaitersView from "./WaitersView";

const TABS = [
  { id: "dashboard", label: "Dashboard" },
  { id: "waiters", label: "Meseros" },
  { id: "tickets", label: "Tickets" },
  { id: "commands", label: "Comandas" },
  { id: "history", label: "Completadas" },
];

const BLOCKED_TICKET_ITEM_STATUSES = new Set(["CANCELLED", "IN_COMMAND", "SERVED"]);
const COMMAND_TERMINAL_STATUSES = new Set(["READY", "CANCELLED"]);
const CHECKOUT_FINAL_ITEM_STATUSES = new Set(["SERVED", "CANCELLED", "READY"]);
const CHECKOUT_PENDING_ITEM_STATUSES = new Set(["PENDING"]);
const CHECKOUT_PREPARING_ITEM_STATUSES = new Set(["IN_COMMAND", "PREPARING"]);

const toNumber = (value, fallback = 0) => {
  const parsed = Number(value);
  return Number.isFinite(parsed) ? parsed : fallback;
};

const ensureArray = (value) => (Array.isArray(value) ? value : []);

const normalizedStatus = (value, fallback = "") => String(value || fallback).toUpperCase();

const isCompletedStatus = (status) => {
  const normalized = normalizedStatus(status);
  return ["READY", "PAID", "SERVED"].includes(normalized);
};

const isCancelledStatus = (status) => normalizedStatus(status).includes("CANCEL");

const roundMoney = (value) => Math.round((toNumber(value, 0) + Number.EPSILON) * 100) / 100;

const calculateTicketAmounts = (ticket) => {
  const items = ensureArray(ticket?.items);

  const subtotal = roundMoney(
    items.reduce((sum, item) => {
      if (isCancelledStatus(item?.status)) {
        return sum;
      }

      const unitPrice = toNumber(item?.unitPrice ?? item?.price, 0);
      const quantity = toNumber(item?.quantity, 0);
      const lineSubtotal = toNumber(item?.subtotal, unitPrice * quantity);
      return sum + lineSubtotal;
    }, 0)
  );

  const taxRate = toNumber(ticket?.taxRate, 0);
  const taxAmount = roundMoney(subtotal * (taxRate / 100));
  const totalAmount = roundMoney(subtotal + taxAmount);

  return {
    subtotal,
    taxRate,
    taxAmount,
    totalAmount,
  };
};

const resolveTicketTotalAmount = (ticket) => {
  const items = ensureArray(ticket?.items);
  if (!items.length) {
    return toNumber(ticket?.totalAmount, 0);
  }

  return calculateTicketAmounts(ticket).totalAmount;
};

const resolveProductId = (item, products) => {
  const directId = toNumber(item?.productId, 0);
  if (directId > 0) {
    return directId;
  }

  if (!item?.productName) {
    return 0;
  }

  const match = products.find((product) => String(product.name || "").trim() === String(item.productName || "").trim());
  return toNumber(match?.id, 0);
};

const normalizeProductStationRows = (rows) =>
  ensureArray(rows)
    .map((row) => ({
      productId: toNumber(row.productId ?? row.product_id ?? row.product?.id, 0),
      stationId: toNumber(row.stationId ?? row.station_id ?? row.commandStationId ?? row.station?.id, 0),
    }))
    .filter((row) => row.productId > 0 && row.stationId > 0);

const toIsoDate = (value) => {
  const date = new Date(value || "");
  return Number.isNaN(date.getTime()) ? null : date.toISOString();
};

const mapTicketHistoryRows = (rows) =>
  ensureArray(rows)
    .map((ticket) => {
      const status = normalizedStatus(ticket?.status, "OPEN");
      const resolvedDate =
        toIsoDate(ticket?.paidAt) ||
        toIsoDate(ticket?.cancelledAt) ||
        toIsoDate(ticket?.updatedAt) ||
        toIsoDate(ticket?.createdAt) ||
        new Date().toISOString();

      return {
        _id: `ticket-${ticket?.id ?? "na"}-${status}-${resolvedDate}`,
        createdAt: resolvedDate,
        type: "ticket",
        reference: ticket?.tableCode ? `${ticket.tableCode} / Ticket ${ticket.id}` : `Ticket ${ticket?.id ?? "-"}`,
        status,
        amount: resolveTicketTotalAmount(ticket),
        notes: status === "PAID" ? "Checkout" : status.includes("CANCEL") ? "Ticket cancelado" : "",
      };
    })
    .filter((entry) => isCompletedStatus(entry.status) || isCancelledStatus(entry.status));

const mapCommandHistoryRows = (rows) =>
  ensureArray(rows)
    .map((command) => {
      const status = normalizedStatus(command?.status, "PENDING");
      const resolvedDate =
        toIsoDate(command?.updatedAt) ||
        toIsoDate(command?.readyAt) ||
        toIsoDate(command?.sentAt) ||
        toIsoDate(command?.createdAt) ||
        new Date().toISOString();

      return {
        _id: `command-${command?.id ?? "na"}-${status}-${resolvedDate}`,
        createdAt: resolvedDate,
        type: "command",
        reference: `Comanda ${command?.id ?? "-"} / Ticket ${command?.ticketId ?? "-"}`,
        status,
        amount: 0,
        notes: command?.stationName ? `Estacion ${command.stationName}` : "",
      };
    })
    .filter((entry) => isCompletedStatus(entry.status) || isCancelledStatus(entry.status));

export default function PosModule({
  apis,
  companyId,
  locationId,
  locationOptions = [],
  loadingLocations = false,
  onLocationChange,
}) {
  const [activeTab, setActiveTab] = useState("dashboard");

  const [waiters, setWaiters] = useState([]);
  const [stations, setStations] = useState([]);
  const [products, setProducts] = useState([]);
  const [productStations, setProductStations] = useState([]);

  const [tickets, setTickets] = useState([]);
  const [selectedTicketId, setSelectedTicketId] = useState(null);
  const [selectedTicket, setSelectedTicket] = useState(null);

  const [selectedStationId, setSelectedStationId] = useState("");
  const [commands, setCommands] = useState([]);

  const [orderHistory, setOrderHistory] = useState([]);
  const [toast, setToast] = useState(null);

  const [loading, setLoading] = useState({
    waiters: false,
    stations: false,
    products: false,
    productStations: false,
    tickets: false,
    commands: false,
    history: false,
  });

  const activeCompanyId = toNumber(companyId, 1);
  const activeLocationId = toNumber(locationId, 1);

  const setLoadingKey = (key, value) => {
    setLoading((prev) => ({ ...prev, [key]: value }));
  };

  const showToast = useCallback((msg, type = "success") => {
    setToast({ msg, type });
    setTimeout(() => setToast(null), 2600);
  }, []);

  const reloadWaiters = useCallback(async () => {
    setLoadingKey("waiters", true);

    try {
      const response = await apis.sales.get(`/api/Vendor/company/${activeCompanyId}`);
      const data = ensureArray(response);
      const filtered = data.filter((item) => item.isWaiter === true || normalizedStatus(item.role) === "WAITER");
      setWaiters(filtered.length ? filtered : data);
    } catch {
      setWaiters([]);
    } finally {
      setLoadingKey("waiters", false);
    }
  }, [activeCompanyId, apis]);

  const reloadStations = useCallback(async () => {
    setLoadingKey("stations", true);

    try {
      const response = await apis.pos.get(`/api/CommandStation/company/${activeCompanyId}`);
      const normalized = ensureArray(response).map((item, index) => {
        const value = toNumber(item.id ?? item.stationId ?? index + 1, index + 1);
        return {
          ...item,
          value,
          label: item.name ?? item.code ?? `Estacion ${value}`,
        };
      });

      setStations(normalized);

      if (!normalized.length) {
        setSelectedStationId("");
        setCommands([]);
      } else {
        const current = toNumber(selectedStationId, -1);
        const exists = normalized.some((item) => item.value === current);
        if (!exists) {
          setSelectedStationId(normalized[0].value);
        }
      }
    } catch {
      setStations([]);
      setSelectedStationId("");
      setCommands([]);
    } finally {
      setLoadingKey("stations", false);
    }
  }, [activeCompanyId, apis, selectedStationId]);

  const reloadProducts = useCallback(async () => {
    setLoadingKey("products", true);

    try {
      const response = await apis.inv.get(`/api/Product/company/${activeCompanyId}`);
      setProducts(ensureArray(response));
    } catch {
      setProducts([]);
    } finally {
      setLoadingKey("products", false);
    }
  }, [activeCompanyId, apis]);

  const reloadProductStations = useCallback(async () => {
    setLoadingKey("productStations", true);

    try {
      const response = await apis.pos.get(`/api/ProductStation/company/${activeCompanyId}`);
      setProductStations(normalizeProductStationRows(response));
    } catch {
      setProductStations([]);
    } finally {
      setLoadingKey("productStations", false);
    }
  }, [activeCompanyId, apis]);

  const reloadTickets = useCallback(async () => {
    setLoadingKey("tickets", true);

    try {
      const response = await apis.sales.get(
        `/api/Ticket/company/${activeCompanyId}/location/${activeLocationId}/active`
      );

      const data = ensureArray(response);
      setTickets(data);

      if (!data.length) {
        setSelectedTicketId(null);
      } else {
        const exists = data.some((item) => item.id === selectedTicketId);
        if (!exists) {
          setSelectedTicketId(data[0].id);
        }
      }
    } catch {
      setTickets([]);
      setSelectedTicketId(null);
    } finally {
      setLoadingKey("tickets", false);
    }
  }, [activeCompanyId, activeLocationId, apis, selectedTicketId]);

  const reloadTicketDetail = useCallback(
    async (ticketId) => {
      if (!ticketId) {
        setSelectedTicket(null);
        return;
      }

      try {
        const response = await apis.sales.get(`/api/Ticket/company/${activeCompanyId}/${ticketId}`);
        setSelectedTicket(response ?? null);
      } catch {
        setSelectedTicket(null);
      }
    },
    [activeCompanyId, apis]
  );

  const syncTicketItemStatus = useCallback(
    async (ticketId, ticketItemId, status) => {
      const safeTicketId = toNumber(ticketId, 0);
      const safeTicketItemId = toNumber(ticketItemId, 0);
      if (!safeTicketId || !safeTicketItemId) {
        return false;
      }

      const patchPaths = [
        `/api/Ticket/company/${activeCompanyId}/${safeTicketId}/items/${safeTicketItemId}/status`,
        `/api/Ticket/company/${activeCompanyId}/${safeTicketId}/item/${safeTicketItemId}/status`,
      ];

      for (const path of patchPaths) {
        try {
          await apis.sales.patch(path, { status });
          return true;
        } catch {
          // Try fallback status path.
        }
      }

      return false;
    },
    [activeCompanyId, apis]
  );

  const reloadCommands = useCallback(
    async (stationId = selectedStationId) => {
      const normalizedStationId = toNumber(stationId, 0);
      if (!normalizedStationId) {
        setCommands([]);
        return;
      }

      setLoadingKey("commands", true);

      try {
        const response = await apis.pos.get(
          `/api/Command/company/${activeCompanyId}/station/${normalizedStationId}/active?locationId=${activeLocationId}`
        );
        setCommands(ensureArray(response));
      } catch {
        setCommands([]);
      } finally {
        setLoadingKey("commands", false);
      }
    },
    [activeCompanyId, activeLocationId, apis, selectedStationId]
  );

  const reloadHistory = useCallback(async () => {
    setLoadingKey("history", true);

    try {
      const [ticketRows, commandRows] = await Promise.all([
        apis.sales.get(`/api/Ticket/company/${activeCompanyId}/location/${activeLocationId}/history?take=200`),
        apis.pos.get(`/api/Command/company/${activeCompanyId}/location/${activeLocationId}/history?take=200`),
      ]);

      const merged = [...mapTicketHistoryRows(ticketRows), ...mapCommandHistoryRows(commandRows)]
        .sort((a, b) => new Date(b.createdAt) - new Date(a.createdAt))
        .slice(0, 500);

      setOrderHistory(merged);
    } catch {
      setOrderHistory([]);
    } finally {
      setLoadingKey("history", false);
    }
  }, [activeCompanyId, activeLocationId, apis]);

  useEffect(() => {
    if (!activeCompanyId) {
      return;
    }

    const bootstrap = async () => {
      await Promise.all([
        reloadWaiters(),
        reloadProducts(),
        reloadProductStations(),
        reloadTickets(),
        reloadStations(),
        reloadHistory(),
      ]);
    };

    bootstrap();
  }, [
    activeCompanyId,
    activeLocationId,
    reloadProducts,
    reloadProductStations,
    reloadHistory,
    reloadStations,
    reloadTickets,
    reloadWaiters,
  ]);

  useEffect(() => {
    reloadTicketDetail(selectedTicketId);
  }, [reloadTicketDetail, selectedTicketId]);

  useEffect(() => {
    if (!selectedStationId) {
      setCommands([]);
      return;
    }

    reloadCommands(selectedStationId);
  }, [reloadCommands, selectedStationId]);

  const createWaiter = useCallback(
    async (payload) => {
      try {
        await apis.sales.post(`/api/Vendor/company/${activeCompanyId}`, {
          name: payload.name,
          email: payload.email,
          phone: payload.phone,
          isWaiter: true,
        });

        showToast("Mesero creado");
        await reloadWaiters();
      } catch {
        showToast("No se pudo crear el mesero", "error");
      }
    },
    [activeCompanyId, apis, reloadWaiters, showToast]
  );

  const deleteWaiter = useCallback(
    async (waiterId) => {
      if (!waiterId) {
        return;
      }

      try {
        await apis.sales.del(`/api/Vendor/company/${activeCompanyId}/${waiterId}`);
        showToast("Mesero eliminado");
        await reloadWaiters();
      } catch {
        showToast("No se pudo eliminar el mesero", "error");
      }
    },
    [activeCompanyId, apis, reloadWaiters, showToast]
  );

  const createTicket = useCallback(
    async (payload) => {
      try {
        const response = await apis.sales.post(`/api/Ticket/company/${activeCompanyId}`, {
          locationId: toNumber(payload.locationId, activeLocationId),
          vendorId: payload.vendorId ?? null,
          customerId: null,
          serviceType: payload.serviceType || "DINE_IN",
          tableCode: payload.tableCode || null,
          notes: payload.notes || null,
        });

        showToast("Ticket creado");
        await reloadTickets();

        const newTicketId = response?.id ?? response?.ticketId;
        if (newTicketId) {
          setSelectedTicketId(newTicketId);
        }
      } catch {
        showToast("No se pudo crear el ticket", "error");
      }
    },
    [activeCompanyId, activeLocationId, apis, reloadTickets, showToast]
  );

  const addTicketItem = useCallback(
    async (ticketId, payload) => {
      if (!ticketId) {
        return;
      }

      try {
        await apis.sales.post(`/api/Ticket/company/${activeCompanyId}/${ticketId}/items`, {
          productId: toNumber(payload.productId),
          quantity: toNumber(payload.quantity, 1),
          unitPrice: Number(payload.unitPrice ?? 0),
          notes: payload.notes || null,
        });

        showToast("Item agregado");
        await reloadTickets();
        await reloadTicketDetail(ticketId);
      } catch {
        showToast("No se pudo agregar el item", "error");
      }
    },
    [activeCompanyId, apis, reloadTicketDetail, reloadTickets, showToast]
  );

  const removeTicketItem = useCallback(
    async (ticket, item) => {
      const ticketId = toNumber(ticket?.id, 0);
      if (!ticketId) {
        return;
      }

      const itemId = item?.id ?? item?.ticketItemId ?? item?.itemId;
      let removed = false;

      if (itemId !== undefined && itemId !== null) {
        const deletePaths = [
          `/api/Ticket/company/${activeCompanyId}/${ticketId}/items/${itemId}`,
          `/api/Ticket/company/${activeCompanyId}/${ticketId}/item/${itemId}`,
        ];

        for (const path of deletePaths) {
          try {
            await apis.sales.del(path);
            removed = true;
            break;
          } catch {
            // Continue trying known delete paths.
          }
        }

        if (!removed) {
          const patchPaths = [
            `/api/Ticket/company/${activeCompanyId}/${ticketId}/items/${itemId}/status`,
            `/api/Ticket/company/${activeCompanyId}/${ticketId}/item/${itemId}/status`,
          ];

          for (const path of patchPaths) {
            try {
              await apis.sales.patch(path, { status: "CANCELLED" });
              removed = true;
              break;
            } catch {
              // Continue fallback chain.
            }
          }
        }
      }

      if (!removed) {
        const quantity = Math.abs(toNumber(item?.quantity, 0));
        const productId = toNumber(item?.productId, 0);

        if (quantity > 0 && productId > 0) {
          try {
            await apis.sales.post(`/api/Ticket/company/${activeCompanyId}/${ticketId}/items`, {
              productId,
              quantity: quantity * -1,
              unitPrice: item?.unitPrice ?? item?.price ?? 0,
              notes: "Cancelacion de item",
            });
            removed = true;
          } catch {
            // Fallback exhausted.
          }
        }
      }

      if (!removed) {
        showToast("No existe endpoint disponible para quitar ese item del ticket", "error");
        return;
      }

      showToast("Item removido del ticket");
      await reloadTickets();
      await reloadTicketDetail(ticketId);
    },
    [activeCompanyId, apis, reloadTicketDetail, reloadTickets, showToast]
  );

  const sendCommand = useCallback(
    async (ticket, fallbackStationId) => {
      const ticketId = toNumber(ticket?.id, 0);
      if (!ticketId) {
        showToast("Selecciona un ticket", "error");
        return;
      }

      const stationFallback =
        toNumber(fallbackStationId, 0) || toNumber(selectedStationId, 0) || toNumber(stations[0]?.value, 0);

      try {
        const detailedTicket =
          selectedTicket?.id === ticketId
            ? selectedTicket
            : await apis.sales.get(`/api/Ticket/company/${activeCompanyId}/${ticketId}`);

        const stationByProduct = new Map(productStations.map((row) => [row.productId, row.stationId]));
        const stationIds = new Set(stations.map((station) => toNumber(station?.value, 0)).filter((id) => id > 0));

        if (!stationIds.size) {
          showToast("No hay estaciones activas para enviar comandas", "error");
          return;
        }

        const invalidItems = [];
        const pendingItems = ensureArray(detailedTicket?.items)
          .filter((item) => !BLOCKED_TICKET_ITEM_STATUSES.has(normalizedStatus(item?.status, "PENDING")))
          .map((item) => {
            const productId = resolveProductId(item, products);
            const ticketItemId = toNumber(item?.id ?? item?.ticketItemId ?? item?.ticketItem?.id, 0);
            const quantity = toNumber(item?.quantity, 0);

            if (!ticketItemId || !productId || quantity <= 0) {
              invalidItems.push(item);
              return null;
            }

            return {
              ticketItemId,
              productId,
              quantity,
              notes: item?.notes || null,
            };
          })
          .filter(Boolean);

        if (invalidItems.length) {
          showToast("Hay items sin ticketItemId o producto valido; recarga el ticket", "error");
          return;
        }

        if (!pendingItems.length) {
          showToast("No hay items pendientes para enviar a comanda", "error");
          return;
        }

        const groupedItems = new Map();

        for (const item of pendingItems) {
          const mappedStationId = stationByProduct.get(item.productId);
          const resolvedStation = stationIds.has(mappedStationId) ? mappedStationId : stationFallback;

          if (!resolvedStation || !stationIds.has(toNumber(resolvedStation, 0))) {
            showToast("Faltan estaciones para algunos productos (configura ProductStation)", "error");
            return;
          }

          const bucket = groupedItems.get(resolvedStation) || [];
          bucket.push(item);
          groupedItems.set(resolvedStation, bucket);
        }

        let sentCommands = 0;

        for (const [targetStationId, items] of groupedItems.entries()) {
          await apis.pos.post(`/api/Command/company/${activeCompanyId}/send`, {
            locationId: activeLocationId,
            ticketId,
            stationId: toNumber(targetStationId),
            isReorder: false,
            items,
          });

          for (const item of items) {
            await syncTicketItemStatus(ticketId, item.ticketItemId, "IN_COMMAND");
          }

          sentCommands += 1;
        }

        showToast(
          sentCommands > 1
            ? `Comandas enviadas automaticamente a ${sentCommands} estaciones`
            : "Comanda enviada automaticamente"
        );

        await Promise.all([reloadCommands(stationFallback), reloadTicketDetail(ticketId), reloadTickets()]);
      } catch (error) {
        const detail = error?.message ? `: ${error.message}` : "";
        showToast(`No se pudo enviar la comanda${detail}`, "error");
      }
    },
    [
      activeCompanyId,
      activeLocationId,
      apis,
      productStations,
      products,
      reloadCommands,
      reloadTicketDetail,
      reloadTickets,
      selectedStationId,
      selectedTicket,
      showToast,
      stations,
      syncTicketItemStatus,
    ]
  );

  const checkoutTicket = useCallback(
    async (ticket, paymentMethod) => {
      const ticketId = toNumber(ticket?.id, 0);
      if (!ticketId) {
        return;
      }

      try {
        const latestTicket = await apis.sales.get(`/api/Ticket/company/${activeCompanyId}/${ticketId}`);
        const latestItems = ensureArray(latestTicket?.items);

        if (!latestItems.length) {
          showToast("No puedes cobrar un ticket sin items", "error");
          return;
        }

        const normalizedItemStatuses = latestItems.map((item) => normalizedStatus(item?.status, "PENDING"));

        if (normalizedItemStatuses.some((status) => CHECKOUT_PENDING_ITEM_STATUSES.has(status))) {
          showToast("Primero envia la comanda antes de cobrar", "error");
          return;
        }

        if (normalizedItemStatuses.some((status) => CHECKOUT_PREPARING_ITEM_STATUSES.has(status))) {
          showToast("No puedes cobrar mientras haya items en preparacion", "error");
          return;
        }

        if (normalizedItemStatuses.some((status) => !CHECKOUT_FINAL_ITEM_STATUSES.has(status))) {
          showToast("Hay items sin cerrar. Completa o cancela antes de cobrar", "error");
          return;
        }

        await apis.sales.post(`/api/Ticket/company/${activeCompanyId}/${ticketId}/checkout`, {
          paymentMethod: paymentMethod || "CASH",
          amount: resolveTicketTotalAmount(latestTicket),
        });

        showToast("Ticket cobrado");
        await Promise.all([reloadTickets(), reloadHistory()]);
        setSelectedTicketId(null);
        setSelectedTicket(null);
      } catch {
        showToast("No se pudo cobrar el ticket", "error");
      }
    },
    [activeCompanyId, apis, reloadHistory, reloadTickets, showToast]
  );

  const syncCommandItemsToTicketStatus = useCallback(
    async (command, commandStatus) => {
      const ticketId = toNumber(command?.ticketId, 0);
      if (!ticketId) {
        return;
      }

      const normalizedCommandStatus = normalizedStatus(commandStatus);
      const mapToTicketStatus = {
        PREPARING: "IN_COMMAND",
        READY: "SERVED",
        CANCELLED: "CANCELLED",
      };
      const nextTicketStatus = mapToTicketStatus[normalizedCommandStatus];

      if (!nextTicketStatus) {
        return;
      }

      for (const commandItem of ensureArray(command?.items)) {
        if (
          normalizedCommandStatus === "READY" &&
          isCancelledStatus(commandItem?.status)
        ) {
          continue;
        }

        const ticketItemId = toNumber(
          commandItem?.ticketItemId ?? commandItem?.ticket_item_id ?? commandItem?.ticketItem?.id,
          0
        );

        if (ticketItemId > 0) {
          await syncTicketItemStatus(ticketId, ticketItemId, nextTicketStatus);
        }
      }
    },
    [syncTicketItemStatus]
  );

  const cancelActiveCommandsForTicket = useCallback(
    async (ticketId) => {
      const safeTicketId = toNumber(ticketId, 0);
      if (!safeTicketId) {
        return;
      }

      const stationIds = stations
        .map((station) => toNumber(station?.value, 0))
        .filter((stationId) => stationId > 0);

      if (!stationIds.length) {
        return;
      }

      const commandsToCancel = [];

      for (const stationId of stationIds) {
        try {
          const stationCommands = await apis.pos.get(
            `/api/Command/company/${activeCompanyId}/station/${stationId}/active?locationId=${activeLocationId}`
          );

          commandsToCancel.push(
            ...ensureArray(stationCommands).filter(
              (command) => toNumber(command?.ticketId, 0) === safeTicketId
            )
          );
        } catch {
          // Continue with remaining stations.
        }
      }

      for (const command of commandsToCancel) {
        const commandId = toNumber(command?.id, 0);
        if (!commandId) {
          continue;
        }

        try {
          await apis.pos.patch(`/api/Command/company/${activeCompanyId}/${commandId}/status`, {
            status: "CANCELLED",
          });

          await syncCommandItemsToTicketStatus(command, "CANCELLED");
        } catch {
          // Continue cancelling the remaining commands for this ticket.
        }
      }
    },
    [activeCompanyId, activeLocationId, apis, stations, syncCommandItemsToTicketStatus]
  );

  const cancelTicket = useCallback(
    async (ticket) => {
      const ticketId = toNumber(ticket?.id, 0);
      if (!ticketId) {
        return;
      }

      try {
        await cancelActiveCommandsForTicket(ticketId);
        await apis.sales.del(`/api/Ticket/company/${activeCompanyId}/${ticketId}`);

        showToast("Ticket cancelado");
        await Promise.all([
          reloadTickets(),
          reloadHistory(),
          selectedStationId ? reloadCommands(selectedStationId) : Promise.resolve(),
        ]);
        setSelectedTicketId(null);
        setSelectedTicket(null);
      } catch {
        showToast("No se pudo cancelar el ticket", "error");
      }
    },
    [
      activeCompanyId,
      apis,
      cancelActiveCommandsForTicket,
      reloadCommands,
      reloadHistory,
      reloadTickets,
      selectedStationId,
      showToast,
    ]
  );

  const updateCommandStatus = useCallback(
    async (command, status) => {
      const commandId = toNumber(command?.id, 0);
      const ticketId = toNumber(command?.ticketId, 0);
      if (!commandId) {
        return;
      }

      const normalizedNextStatus = normalizedStatus(status);

      if (normalizedNextStatus === "READY") {
        const pendingItems = ensureArray(command?.items).filter(
          (item) => !COMMAND_TERMINAL_STATUSES.has(normalizedStatus(item?.status, "PENDING"))
        );

        if (pendingItems.length) {
          showToast("No puedes marcar la comanda como lista si hay items pendientes", "error");
          return;
        }
      }

      try {
        await apis.pos.patch(`/api/Command/company/${activeCompanyId}/${commandId}/status`, {
          status: normalizedNextStatus,
        });

        if (normalizedNextStatus === "READY" || normalizedNextStatus === "CANCELLED") {
          await syncCommandItemsToTicketStatus(command, normalizedNextStatus);
        }

        showToast("Estado de comanda actualizado");

        if (ticketId > 0) {
          await Promise.all([
            reloadCommands(selectedStationId),
            reloadTicketDetail(ticketId),
            reloadTickets(),
            reloadHistory(),
          ]);
          return;
        }

        if (isCompletedStatus(normalizedNextStatus) || isCancelledStatus(normalizedNextStatus)) {
          await Promise.all([reloadCommands(selectedStationId), reloadHistory()]);
        } else {
          await reloadCommands(selectedStationId);
        }
      } catch {
        showToast("No se pudo actualizar la comanda", "error");
      }
    },
    [
      activeCompanyId,
      apis,
      reloadCommands,
      reloadHistory,
      reloadTicketDetail,
      reloadTickets,
      selectedStationId,
      showToast,
      syncCommandItemsToTicketStatus,
    ]
  );

  const updateCommandItemStatus = useCallback(
    async (command, item, status) => {
      const commandId = toNumber(command?.id, 0);
      const commandItemId = toNumber(item?.id ?? item?.commandItemId ?? item?.command_item_id, 0);
      const ticketItemId = toNumber(item?.ticketItemId ?? item?.ticket_item_id ?? item?.ticketItem?.id, 0);
      const ticketId = toNumber(command?.ticketId, 0);

      if (!commandId || !commandItemId) {
        showToast("El item no tiene ID valido para actualizar", "error");
        return;
      }

      const normalizedNextStatus = normalizedStatus(status);

      try {
        await apis.pos.patch(`/api/Command/company/${activeCompanyId}/${commandId}/items/${commandItemId}/status`, {
          status: normalizedNextStatus,
        });

        if (ticketId > 0 && ticketItemId > 0) {
          const mapToTicketStatus = {
            PREPARING: "IN_COMMAND",
            READY: "SERVED",
            CANCELLED: "CANCELLED",
          };
          const nextTicketStatus = mapToTicketStatus[normalizedNextStatus];
          if (nextTicketStatus) {
            await syncTicketItemStatus(ticketId, ticketItemId, nextTicketStatus);
          }
        }

        showToast("Estado de item actualizado");
        if (ticketId > 0) {
          await Promise.all([
            reloadCommands(selectedStationId),
            reloadTicketDetail(ticketId),
            reloadTickets(),
            reloadHistory(),
          ]);
        } else {
          await Promise.all([reloadCommands(selectedStationId), reloadHistory()]);
        }
      } catch {
        showToast("No se pudo actualizar el item", "error");
      }
    },
    [
      activeCompanyId,
      apis,
      reloadCommands,
      reloadHistory,
      reloadTicketDetail,
      reloadTickets,
      selectedStationId,
      showToast,
      syncTicketItemStatus,
    ]
  );

  const refreshAll = useCallback(async () => {
    await Promise.all([
      reloadWaiters(),
      reloadProducts(),
      reloadProductStations(),
      reloadStations(),
      reloadTickets(),
      reloadHistory(),
    ]);

    if (selectedStationId) {
      await reloadCommands(selectedStationId);
    }

    if (selectedTicketId) {
      await reloadTicketDetail(selectedTicketId);
    }

    showToast("Modulo actualizado");
  }, [
    reloadWaiters,
    reloadProducts,
    reloadProductStations,
    reloadHistory,
    reloadStations,
    reloadTickets,
    selectedStationId,
    reloadCommands,
    selectedTicketId,
    reloadTicketDetail,
    showToast,
  ]);
  const metrics = useMemo(() => {
    const completedOrders = orderHistory.filter((entry) => isCompletedStatus(entry.status)).length;
    const cancelledOrders = orderHistory.filter((entry) => isCancelledStatus(entry.status)).length;

    return {
      totalOrders: tickets.length + completedOrders + cancelledOrders,
      activeTickets: tickets.length,
      completedOrders,
      cancelledOrders,
      activeCommands: commands.length,
    };
  }, [commands.length, orderHistory, tickets.length]);

  const visibleHistory = useMemo(() => {
    return orderHistory
      .filter((entry) => isCompletedStatus(entry.status) || isCancelledStatus(entry.status))
      .sort((a, b) => new Date(b.createdAt) - new Date(a.createdAt));
  }, [orderHistory]);

  const checkoutGuard = useMemo(() => {
    if (!selectedTicket?.id) {
      return { allowed: false, reason: "Selecciona un ticket" };
    }

    const items = ensureArray(selectedTicket?.items);
    if (!items.length) {
      return { allowed: false, reason: "Agrega items al ticket" };
    }

    const statuses = items.map((item) => normalizedStatus(item?.status, "PENDING"));
    if (statuses.some((status) => CHECKOUT_PENDING_ITEM_STATUSES.has(status))) {
      return { allowed: false, reason: "Primero envia la comanda" };
    }

    if (statuses.some((status) => CHECKOUT_PREPARING_ITEM_STATUSES.has(status))) {
      return { allowed: false, reason: "Hay items en preparacion" };
    }

    if (statuses.some((status) => !CHECKOUT_FINAL_ITEM_STATUSES.has(status))) {
      return { allowed: false, reason: "Hay items sin cerrar" };
    }

    return { allowed: true, reason: "" };
  }, [selectedTicket]);

  const viewByTab = {
    dashboard: <PosDashboardView metrics={metrics} tickets={tickets} commands={commands} />,
    waiters: <WaitersView waiters={waiters} loading={loading.waiters} onCreate={createWaiter} onDelete={deleteWaiter} />,
    tickets: (
      <TicketsView
        tickets={tickets}
        selectedTicket={selectedTicket}
        waiters={waiters}
        products={products}
        stations={stations}
        productStations={productStations}
        locationId={activeLocationId}
        loading={loading.tickets}
        onSelectTicket={setSelectedTicketId}
        onCreateTicket={createTicket}
        onAddItem={addTicketItem}
        onRemoveItem={removeTicketItem}
        onSendCommand={sendCommand}
        onCheckout={checkoutTicket}
        onCancelTicket={cancelTicket}
        checkoutAllowed={checkoutGuard.allowed}
        checkoutHint={checkoutGuard.reason}
      />
    ),
    commands: (
      <CommandsView
        stations={stations}
        selectedStationId={selectedStationId}
        commands={commands}
        loading={loading.commands}
        onStationChange={(value) => setSelectedStationId(value)}
        onRefresh={() => reloadCommands(selectedStationId)}
        onUpdateCommandStatus={updateCommandStatus}
        onUpdateCommandItemStatus={updateCommandItemStatus}
      />
    ),
    history: <OrdersHistoryView history={visibleHistory} />,
  };

  return (
    <div>
      <div
        style={{
          display: "flex",
          justifyContent: "space-between",
          alignItems: "center",
          gap: 12,
          flexWrap: "wrap",
          marginBottom: 14,
        }}
      >
        <div>
          <div style={{ fontSize: 22, fontWeight: 700 }}>Punto de Venta</div>
          <div style={{ color: G.muted, fontSize: 12 }}>
            Empresa {activeCompanyId} | Sucursal {activeLocationId}
          </div>
        </div>

        <div style={{ display: "flex", gap: 10, alignItems: "end", flexWrap: "wrap" }}>
          {locationOptions.length > 0 && (
            <div style={{ minWidth: 260 }}>
              <Field
                label="Sucursal"
                value={activeLocationId}
                options={locationOptions}
                onChange={(value) => onLocationChange?.(toNumber(value, activeLocationId))}
              />
            </div>
          )}

          <Btn variant="outline" onClick={refreshAll} disabled={loadingLocations}>
            {loadingLocations ? "Cargando sucursales..." : "Actualizar modulo"}
          </Btn>
        </div>
      </div>

      <div style={{ display: "flex", gap: 8, flexWrap: "wrap", marginBottom: 12 }}>
        {TABS.map((tab) => (
          <Btn
            key={tab.id}
            variant={activeTab === tab.id ? "primary" : "ghost"}
            onClick={() => setActiveTab(tab.id)}
            style={activeTab === tab.id ? {} : { border: `1px solid ${G.border}` }}
          >
            {tab.label}
          </Btn>
        ))}
      </div>

      {viewByTab[activeTab]}

      {toast && <Toast msg={toast.msg} type={toast.type} />}
    </div>
  );
}
