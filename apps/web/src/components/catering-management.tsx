"use client";

import { useCallback, useEffect, useState, type FormEvent } from "react";
import { Plus, Trash2, UtensilsCrossed } from "lucide-react";
import { apiFetch } from "@/lib/api";
import { ErrorPanel, LoadingPanel, StatusPill } from "@/components/portal-shell";

const CATEGORIES = [
  ["WELCOME_DRINKS", "Welcome Drinks"],
  ["BREAKFAST", "Breakfast"],
  ["LUNCH", "Lunch"],
  ["SNACKS", "Snacks"],
  ["DINNER", "Dinner"],
  ["DESSERTS", "Desserts"],
  ["BEVERAGES", "Beverages"],
  ["SPECIAL_MENU", "Special Menu"],
] as const;

const DIETARY_TYPES = [
  ["VEG", "Vegetarian"],
  ["NON_VEG", "Non-Vegetarian"],
  ["VEGAN", "Vegan"],
  ["JAIN", "Jain"],
] as const;

type MenuItem = {
  _id: string;
  name: string;
  description: string;
  category: string;
  dietaryType: string;
  quantity: number;
  costPerPlatePaise: number;
  totalCostPaise: number;
  supplierName: string;
  servingTime: string;
  dietaryNotes: string;
};

type CateringOrder = {
  _id: string;
  catererName: string;
  contactPerson: string;
  phone: string;
  email: string;
  guestCount: number;
  confirmedPlates: number;
  additionalPlates: number;
  wastageQuantity: number;
  costPerPlatePaise: number;
  totalPlates: number;
  totalCostPaise: number;
  estimatedBudgetPaise: number;
  advancePaidPaise: number;
  remainingPaise: number;
  paymentStatus: string;
  notes: string;
};

type CateringSummary = {
  totalEstimatedBudgetPaise: number;
  totalActualCostPaise: number;
  totalAdvancePaidPaise: number;
  totalRemainingPaise: number;
  remainingBudgetPaise: number;
  costPerGuestPaise: number;
  totalGuests: number;
  totalPlates: number;
};

const inr = (paise: number) =>
  `₹${(paise / 100).toLocaleString("en-IN", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;

const toPaise = (rupees: string) => Math.max(0, Math.round((Number(rupees) || 0) * 100));

const emptyMenu = {
  name: "",
  description: "",
  category: "LUNCH",
  dietaryType: "VEG",
  quantity: "100",
  costPerPlate: "0",
  supplierName: "",
  servingTime: "",
  dietaryNotes: "",
};

const emptyOrder = {
  catererName: "",
  contactPerson: "",
  phone: "",
  email: "",
  guestCount: "0",
  confirmedPlates: "0",
  additionalPlates: "0",
  wastageQuantity: "0",
  costPerPlate: "0",
  estimatedBudget: "0",
  advancePaid: "0",
  notes: "",
};

export function CateringManagement({ eventId }: { eventId: string }) {
  const [menuItems, setMenuItems] = useState<MenuItem[]>([]);
  const [totalMenuCostPaise, setTotalMenuCostPaise] = useState(0);
  const [orders, setOrders] = useState<CateringOrder[]>([]);
  const [summary, setSummary] = useState<CateringSummary>({
    totalEstimatedBudgetPaise: 0,
    totalActualCostPaise: 0,
    totalAdvancePaidPaise: 0,
    totalRemainingPaise: 0,
    remainingBudgetPaise: 0,
    costPerGuestPaise: 0,
    totalGuests: 0,
    totalPlates: 0,
  });
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [busy, setBusy] = useState(false);
  const [menuForm, setMenuForm] = useState(emptyMenu);
  const [orderForm, setOrderForm] = useState(emptyOrder);

  const load = useCallback(async () => {
    try {
      const [menuRes, cateringRes] = await Promise.all([
        apiFetch<{ items: MenuItem[]; totalMenuCostPaise: number }>(`/events/${eventId}/menu`),
        apiFetch<{ orders: CateringOrder[]; summary: CateringSummary }>(`/events/${eventId}/catering`),
      ]);
      setMenuItems(menuRes.items);
      setTotalMenuCostPaise(menuRes.totalMenuCostPaise);
      setOrders(cateringRes.orders);
      setSummary(cateringRes.summary);
      setError("");
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Could not load menu and catering data");
    } finally {
      setLoading(false);
    }
  }, [eventId]);

  useEffect(() => {
    const timer = window.setTimeout(() => void load(), 0);
    return () => window.clearTimeout(timer);
  }, [load]);

  async function addMenuItem(event: FormEvent) {
    event.preventDefault();
    setBusy(true);
    setNotice("");
    try {
      const created = await apiFetch<{ item: MenuItem }>(`/events/${eventId}/menu`, {
        method: "POST",
        body: JSON.stringify({
          name: menuForm.name,
          description: menuForm.description,
          category: menuForm.category,
          dietaryType: menuForm.dietaryType,
          quantity: Number(menuForm.quantity) || 0,
          costPerPlatePaise: toPaise(menuForm.costPerPlate),
          supplierName: menuForm.supplierName,
          servingTime: menuForm.servingTime,
          dietaryNotes: menuForm.dietaryNotes,
        }),
      });
      setMenuItems((prev) => [...prev, created.item]);
      setTotalMenuCostPaise((prev) => prev + (Number(created.item.totalCostPaise) || 0));
      setMenuForm(emptyMenu);
      setNotice("Menu item added");
      void load();
    } catch (cause) {
      setNotice(cause instanceof Error ? cause.message : "Could not add menu item");
    } finally {
      setBusy(false);
    }
  }

  async function deleteMenuItem(itemId: string) {
    setBusy(true);
    try {
      await apiFetch(`/events/${eventId}/menu/${itemId}`, { method: "DELETE" });
      await load();
    } catch (cause) {
      setNotice(cause instanceof Error ? cause.message : "Could not remove menu item");
    } finally {
      setBusy(false);
    }
  }

  async function addOrder(event: FormEvent) {
    event.preventDefault();
    setBusy(true);
    setNotice("");
    try {
      const created = await apiFetch<{ order: CateringOrder }>(`/events/${eventId}/catering`, {
        method: "POST",
        body: JSON.stringify({
          catererName: orderForm.catererName,
          contactPerson: orderForm.contactPerson,
          phone: orderForm.phone,
          email: orderForm.email,
          guestCount: Number(orderForm.guestCount) || 0,
          confirmedPlates: Number(orderForm.confirmedPlates) || 0,
          additionalPlates: Number(orderForm.additionalPlates) || 0,
          wastageQuantity: Number(orderForm.wastageQuantity) || 0,
          costPerPlatePaise: toPaise(orderForm.costPerPlate),
          estimatedBudgetPaise: toPaise(orderForm.estimatedBudget),
          advancePaidPaise: toPaise(orderForm.advancePaid),
          notes: orderForm.notes,
        }),
      });
      setOrders((prev) => [created.order, ...prev]);
      setOrderForm(emptyOrder);
      setNotice("Catering order saved");
      void load();
    } catch (cause) {
      setNotice(cause instanceof Error ? cause.message : "Could not save catering order");
    } finally {
      setBusy(false);
    }
  }

  async function deleteOrder(orderId: string) {
    setBusy(true);
    try {
      await apiFetch(`/events/${eventId}/catering/${orderId}`, { method: "DELETE" });
      await load();
    } catch (cause) {
      setNotice(cause instanceof Error ? cause.message : "Could not remove catering order");
    } finally {
      setBusy(false);
    }
  }

  if (loading) return <LoadingPanel label="Loading menu and catering" />;
  if (error) return <ErrorPanel message={error} retry={() => { setLoading(true); void load(); }} />;

  return (
    <div style={{ display: "grid", gap: 20 }}>
      {notice && <div className="phase3-notice" role="status">{notice}</div>}

      <div className="phase3-detail-stats">
        <article className="phase3-detail-stat"><span>Estimated food budget</span><b>{inr(summary.totalEstimatedBudgetPaise)}</b></article>
        <article className="phase3-detail-stat"><span>Actual catering cost</span><b>{inr(summary.totalActualCostPaise)}</b></article>
        <article className="phase3-detail-stat"><span>Cost per guest</span><b>{inr(summary.costPerGuestPaise)}</b></article>
        <article className="phase3-detail-stat"><span>Remaining budget</span><b>{inr(summary.remainingBudgetPaise)}</b></article>
      </div>

      <section className="phase3-panel" style={{ padding: 24 }}>
        <div className="phase3-panel-header" style={{ marginBottom: 20 }}>
          <div>
            <h2 style={{ display: "flex", alignItems: "center", gap: 8, margin: 0 }}><UtensilsCrossed size={18} /> Catering orders</h2>
            <p style={{ margin: "4px 0 0" }}>Total plates: {summary.totalPlates.toLocaleString()} · Advance paid: {inr(summary.totalAdvancePaidPaise)} · Balance due: {inr(summary.totalRemainingPaise)}</p>
          </div>
        </div>
        <form
          onSubmit={(e) => void addOrder(e)}
          style={{
            display: "grid",
            gridTemplateColumns: "repeat(auto-fit, minmax(210px, 1fr))",
            gap: 16,
            marginBottom: 24,
            padding: 20,
            borderRadius: 12,
            border: "1px solid rgba(0,0,0,0.08)",
            background: "rgba(0,0,0,0.015)",
          }}
        >
          <label className="phase3-field">Caterer name<input required value={orderForm.catererName} onChange={(e) => setOrderForm({ ...orderForm, catererName: e.target.value })} placeholder="Spice Craft Caterers" /></label>
          <label className="phase3-field">Contact person<input value={orderForm.contactPerson} onChange={(e) => setOrderForm({ ...orderForm, contactPerson: e.target.value })} /></label>
          <label className="phase3-field">Phone<input value={orderForm.phone} onChange={(e) => setOrderForm({ ...orderForm, phone: e.target.value })} /></label>
          <label className="phase3-field">Guests<input type="number" min="0" value={orderForm.guestCount} onChange={(e) => setOrderForm({ ...orderForm, guestCount: e.target.value })} /></label>
          <label className="phase3-field">Confirmed plates<input type="number" min="0" value={orderForm.confirmedPlates} onChange={(e) => setOrderForm({ ...orderForm, confirmedPlates: e.target.value })} /></label>
          <label className="phase3-field">Additional plates<input type="number" min="0" value={orderForm.additionalPlates} onChange={(e) => setOrderForm({ ...orderForm, additionalPlates: e.target.value })} /></label>
          <label className="phase3-field">Wastage qty<input type="number" min="0" value={orderForm.wastageQuantity} onChange={(e) => setOrderForm({ ...orderForm, wastageQuantity: e.target.value })} /></label>
          <label className="phase3-field">Cost per plate (₹)<input type="number" min="0" step="0.01" value={orderForm.costPerPlate} onChange={(e) => setOrderForm({ ...orderForm, costPerPlate: e.target.value })} /></label>
          <label className="phase3-field">Estimated budget (₹)<input type="number" min="0" step="0.01" value={orderForm.estimatedBudget} onChange={(e) => setOrderForm({ ...orderForm, estimatedBudget: e.target.value })} /></label>
          <label className="phase3-field">Advance paid (₹)<input type="number" min="0" step="0.01" value={orderForm.advancePaid} onChange={(e) => setOrderForm({ ...orderForm, advancePaid: e.target.value })} /></label>
          <div style={{ display: "flex", alignItems: "end" }}>
            <button className="phase3-button phase3-button-primary" disabled={busy}><Plus size={14} /> Add catering order</button>
          </div>
        </form>

        {orders.length ? (
          <div className="phase3-table-wrap phase3-table-embedded">
            <table className="phase3-table">
              <thead><tr><th>Caterer</th><th>Plates</th><th>Rate</th><th>Total</th><th>Advance</th><th>Remaining</th><th>Status</th><th /></tr></thead>
              <tbody>
                {orders.map((order) => (
                  <tr key={order._id}>
                    <td className="phase3-table-name">{order.catererName}<br /><small>{order.contactPerson || order.phone || ""}</small></td>
                    <td>{order.totalPlates} <small>({order.confirmedPlates}+{order.additionalPlates})</small></td>
                    <td>{inr(order.costPerPlatePaise)}</td>
                    <td>{inr(order.totalCostPaise)}</td>
                    <td>{inr(order.advancePaidPaise)}</td>
                    <td>{inr(order.remainingPaise)}</td>
                    <td><StatusPill status={order.paymentStatus} /></td>
                    <td><button className="phase3-icon-action" aria-label="Remove catering order" disabled={busy} onClick={() => void deleteOrder(order._id)}><Trash2 size={15} /></button></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : <p className="phase3-inline-empty">No catering orders added yet.</p>}
      </section>

      <section className="phase3-panel" style={{ padding: 24 }}>
        <div className="phase3-panel-header" style={{ marginBottom: 20 }}>
          <div>
            <h2 style={{ margin: 0 }}>Event menu items</h2>
            <p style={{ margin: "4px 0 0" }}>Estimated menu total: {inr(totalMenuCostPaise)}</p>
          </div>
        </div>
        <form
          onSubmit={(e) => void addMenuItem(e)}
          style={{
            display: "grid",
            gridTemplateColumns: "repeat(auto-fit, minmax(210px, 1fr))",
            gap: 16,
            marginBottom: 24,
            padding: 20,
            borderRadius: 12,
            border: "1px solid rgba(0,0,0,0.08)",
            background: "rgba(0,0,0,0.015)",
          }}
        >
          <label className="phase3-field">Item name<input required value={menuForm.name} onChange={(e) => setMenuForm({ ...menuForm, name: e.target.value })} placeholder="Veg Biryani" /></label>
          <label className="phase3-field">Category<select value={menuForm.category} onChange={(e) => setMenuForm({ ...menuForm, category: e.target.value })}>{CATEGORIES.map(([v, label]) => <option key={v} value={v}>{label}</option>)}</select></label>
          <label className="phase3-field">Dietary<select value={menuForm.dietaryType} onChange={(e) => setMenuForm({ ...menuForm, dietaryType: e.target.value })}>{DIETARY_TYPES.map(([v, label]) => <option key={v} value={v}>{label}</option>)}</select></label>
          <label className="phase3-field">Quantity<input type="number" min="0" value={menuForm.quantity} onChange={(e) => setMenuForm({ ...menuForm, quantity: e.target.value })} /></label>
          <label className="phase3-field">Cost per plate (₹)<input type="number" min="0" step="0.01" value={menuForm.costPerPlate} onChange={(e) => setMenuForm({ ...menuForm, costPerPlate: e.target.value })} /></label>
          <label className="phase3-field">Supplier<input value={menuForm.supplierName} onChange={(e) => setMenuForm({ ...menuForm, supplierName: e.target.value })} /></label>
          <label className="phase3-field">Serving time<input value={menuForm.servingTime} onChange={(e) => setMenuForm({ ...menuForm, servingTime: e.target.value })} placeholder="1:00 PM" /></label>
          <label className="phase3-field">Dietary notes<input value={menuForm.dietaryNotes} onChange={(e) => setMenuForm({ ...menuForm, dietaryNotes: e.target.value })} placeholder="Nut-free, gluten-free" /></label>
          <div style={{ display: "flex", alignItems: "end" }}>
            <button className="phase3-button phase3-button-primary" disabled={busy}><Plus size={14} /> Add menu item</button>
          </div>
        </form>

        {menuItems.length ? (
          <div className="phase3-table-wrap phase3-table-embedded">
            <table className="phase3-table">
              <thead><tr><th>Item</th><th>Category</th><th>Type</th><th>Qty</th><th>Rate</th><th>Total</th><th>Serving</th><th /></tr></thead>
              <tbody>
                {menuItems.map((item) => (
                  <tr key={item._id}>
                    <td className="phase3-table-name">{item.name}<br /><small>{item.supplierName || item.dietaryNotes || ""}</small></td>
                    <td>{item.category.replace(/_/g, " ")}</td>
                    <td>{item.dietaryType.replace(/_/g, "-")}</td>
                    <td>{item.quantity}</td>
                    <td>{inr(item.costPerPlatePaise)}</td>
                    <td>{inr(item.totalCostPaise)}</td>
                    <td>{item.servingTime || "—"}</td>
                    <td><button className="phase3-icon-action" aria-label="Remove menu item" disabled={busy} onClick={() => void deleteMenuItem(item._id)}><Trash2 size={15} /></button></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : <p className="phase3-inline-empty">No menu items added yet.</p>}
      </section>
    </div>
  );
}
