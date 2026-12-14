import { useCallback, useEffect, useMemo, useState } from "react";
import {
  Icon,
  apiRequest,
  formatINR,
  resolveImageUrl,
  useApp,
} from "../components/Protectedroute";

const EMPTY_FORM = {
  name: "",
  category: "",
  price: "",
  preparation_time: 20,
  is_veg: true,
  description: "",
};

export default function FoodManagement() {
  const { token, liveVersion, navigate, showToast } = useApp();

  const [foods, setFoods] = useState([]);
  const [restaurantStatus, setRestaurantStatus] = useState("approved");
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState("");

  // Add/Edit Modal
  const [modalOpen, setModalOpen] = useState(false);
  const [editingFood, setEditingFood] = useState(null);
  const [form, setForm] = useState(EMPTY_FORM);
  const [imageFile, setImageFile] = useState(null);
  const [saving, setSaving] = useState(false);
  const [uploadingId, setUploadingId] = useState(null);

  const loadMenu = useCallback(async () => {
    if (!token) return;
    try {
      const data = await apiRequest("/foods/my", {}, token);
      setFoods(data.foods || []);
      setRestaurantStatus(data.restaurant_status || "approved");
    } catch (err) {
      showToast(err.message || "Could not load menu items.", "error");
    } finally {
      setLoading(false);
    }
  }, [token, showToast]);

  useEffect(() => {
    loadMenu();
  }, [loadMenu, liveVersion]);

  function openCreateModal() {
    setEditingFood(null);
    setForm(EMPTY_FORM);
    setImageFile(null);
    setModalOpen(true);
  }

  function openEditModal(food) {
    setEditingFood(food);
    setForm({
      name: food.name || "",
      category: food.category || "",
      price: String(food.price || ""),
      preparation_time: Number(food.preparation_time || 20),
      is_veg: Boolean(food.is_veg),
      description: food.description || "",
    });
    setImageFile(null);
    setModalOpen(true);
  }

  async function handleSaveFood(event) {
    event.preventDefault();
    setSaving(true);

    try {
      const payload = {
        name: form.name.trim(),
        category: form.category.trim(),
        price: Number(form.price),
        preparation_time: Number(form.preparation_time) || 20,
        is_veg: Boolean(form.is_veg),
        description: form.description.trim(),
      };

      let savedFood;
      if (editingFood) {
        const res = await apiRequest(
          `/foods/${editingFood.id}`,
          {
            method: "PUT",
            body: JSON.stringify(payload),
          },
          token
        );
        savedFood = res.food;
        showToast(`${savedFood.name} updated!`, "success");
      } else {
        const res = await apiRequest(
          "/foods/",
          {
            method: "POST",
            body: JSON.stringify(payload),
          },
          token
        );
        savedFood = res.food;
        showToast(`${savedFood.name} added to your menu!`, "success");
      }

      if (imageFile && savedFood?.id) {
        const fd = new FormData();
        fd.append("image", imageFile);
        await apiRequest(
          `/foods/${savedFood.id}/image`,
          { method: "POST", body: fd },
          token
        );
      }

      setModalOpen(false);
      await loadMenu();
    } catch (err) {
      showToast(err.message || "Failed to save dish.", "error");
    } finally {
      setSaving(false);
    }
  }

  async function toggleAvailability(food) {
    try {
      await apiRequest(
        `/foods/${food.id}/availability`,
        {
          method: "PATCH",
          body: JSON.stringify({ available: !food.available }),
        },
        token
      );
      showToast(
        `${food.name} is now ${!food.available ? "Available" : "Unavailable"}.`,
        "info"
      );
      await loadMenu();
    } catch (err) {
      showToast(err.message || "Could not toggle availability.", "error");
    }
  }

  async function uploadFoodPhoto(foodId, file) {
    if (!file) return;
    setUploadingId(foodId);
    try {
      const fd = new FormData();
      fd.append("image", file);
      await apiRequest(
        `/foods/${foodId}/image`,
        { method: "POST", body: fd },
        token
      );
      showToast("Dish photograph uploaded!", "success");
      await loadMenu();
    } catch (err) {
      showToast(err.message || "Image upload failed.", "error");
    } finally {
      setUploadingId(null);
    }
  }

  const filteredFoods = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return foods;
    return foods.filter((f) =>
      `${f.name} ${f.category} ${f.description || ""}`
        .toLowerCase()
        .includes(q)
    );
  }, [foods, search]);

  const blocked = ["rejected", "suspended"].includes(restaurantStatus);

  return (
    <div className="fh-container fh-animate-in" style={{ paddingBottom: 56 }}>
      <div className="fh-page-header">
        <div>
          <h1>Menu Studio</h1>
          <p>
            Create, edit, photograph, and toggle dish availability in real time.
          </p>
        </div>

        <div style={{ display: "flex", gap: 10 }}>
          <button
            type="button"
            className="fh-btn fh-btn-outline"
            onClick={() => navigate("/restaurant/dashboard")}
          >
            <Icon name="arrowLeft" size={15} />
            Kitchen Console
          </button>
          <button
            type="button"
            className="fh-btn fh-btn-primary"
            disabled={blocked}
            onClick={openCreateModal}
          >
            <Icon name="plus" size={16} />
            Add New Dish
          </button>
        </div>
      </div>

      {blocked && (
        <div className="fh-alert error">
          <Icon name="alert" size={18} />
          <span>
            Menu edits are disabled because your restaurant is currently{" "}
            <strong>{restaurantStatus}</strong>.
          </span>
        </div>
      )}

      <div
        className="fh-filter-bar"
        style={{ marginBottom: 20 }}
      >
        <div className="fh-input-wrap" style={{ maxWidth: 360, width: "100%" }}>
          <span className="fh-input-icon">
            <Icon name="search" size={16} />
          </span>
          <input
            type="text"
            className="fh-input has-icon"
            placeholder="Search dishes or categories..."
            value={search}
            onChange={(e) => setSearch(e.target.value)}
          />
        </div>

        <div style={{ fontSize: 13.5, color: "var(--ink-secondary)" }}>
          <strong>{foods.filter((f) => f.available).length}</strong> active ·{" "}
          <strong>{foods.filter((f) => !f.available).length}</strong> paused
        </div>
      </div>

      {loading ? (
        <div className="fh-empty">Loading Menu Studio...</div>
      ) : filteredFoods.length === 0 ? (
        <div className="fh-empty">
          <p style={{ fontWeight: 700, marginBottom: 6 }}>
            No dishes found in your menu
          </p>
          <p style={{ fontSize: 13.5, marginBottom: 18 }}>
            Add your signature dishes so customers can order as soon as your
            kitchen opens.
          </p>
          <button
            type="button"
            className="fh-btn fh-btn-primary"
            disabled={blocked}
            onClick={openCreateModal}
          >
            <Icon name="plus" size={16} />
            Add First Dish
          </button>
        </div>
      ) : (
        <div className="fh-food-grid">
          {filteredFoods.map((food) => {
            const img = resolveImageUrl(food.image_url);
            return (
              <article className="fh-food-card" key={food.id}>
                <div className="fh-food-media">
                  {img ? (
                    <img src={img} alt={food.name} />
                  ) : (
                    <div className="fh-food-placeholder">
                      <Icon name="utensils" size={30} />
                      <span style={{ fontSize: 12 }}>{food.category}</span>
                    </div>
                  )}

                  <div className="fh-food-badges">
                    <span
                      className={`fh-veg-mark ${food.is_veg ? "veg" : "nonveg"}`}
                    >
                      <span className="fh-veg-dot" />
                    </span>

                    <span
                      className={`fh-badge ${
                        food.available ? "fh-badge-success" : "fh-badge-danger"
                      }`}
                    >
                      {food.available ? "In Stock" : "Paused"}
                    </span>
                  </div>
                </div>

                <div className="fh-food-body">
                  <div className="fh-food-top">
                    <span className="fh-food-category">{food.category}</span>
                    <span className="fh-food-restaurant">
                      {food.preparation_time} mins
                    </span>
                  </div>

                  <h3 className="fh-food-title">{food.name}</h3>
                  <p className="fh-food-desc">
                    {food.description || "No description provided."}
                  </p>

                  <div
                    style={{
                      display: "flex",
                      alignItems: "center",
                      justifyContent: "space-between",
                      marginBottom: 14,
                    }}
                  >
                    <span className="fh-price">{formatINR(food.price)}</span>
                  </div>

                  <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
                    <button
                      type="button"
                      className="fh-btn fh-btn-outline fh-btn-sm"
                      disabled={blocked}
                      onClick={() => openEditModal(food)}
                    >
                      <Icon name="edit" size={14} />
                      Edit
                    </button>

                    <button
                      type="button"
                      className={`fh-btn fh-btn-sm ${
                        food.available ? "fh-btn-danger" : "fh-btn-success"
                      }`}
                      disabled={blocked}
                      onClick={() => toggleAvailability(food)}
                    >
                      {food.available ? "Pause" : "Activate"}
                    </button>

                    <label
                      className="fh-btn fh-btn-ghost fh-btn-sm"
                      style={{ border: "1px solid var(--border-subtle)" }}
                    >
                      <Icon name="upload" size={14} />
                      {uploadingId === food.id ? "..." : "Photo"}
                      <input
                        type="file"
                        accept="image/jpeg,image/png,image/webp"
                        style={{ display: "none" }}
                        disabled={blocked || uploadingId === food.id}
                        onChange={(e) => {
                          const f = e.target.files?.[0];
                          if (f) uploadFoodPhoto(food.id, f);
                          e.target.value = "";
                        }}
                      />
                    </label>
                  </div>
                </div>
              </article>
            );
          })}
        </div>
      )}

      {/* Add / Edit Dish Modal */}
      {modalOpen && (
        <div className="fh-modal-backdrop">
          <div className="fh-modal" style={{ maxWidth: 520 }}>
            <div
              style={{
                display: "flex",
                justifyContent: "space-between",
                alignItems: "center",
                marginBottom: 16,
              }}
            >
              <h2 style={{ fontFamily: "var(--font-display)", fontSize: 22 }}>
                {editingFood ? `Edit ${editingFood.name}` : "Add New Dish"}
              </h2>
              <button
                type="button"
                className="fh-btn fh-btn-ghost fh-btn-sm"
                onClick={() => setModalOpen(false)}
              >
                <Icon name="x" size={16} />
              </button>
            </div>

            <form onSubmit={handleSaveFood}>
              <div className="fh-form-row">
                <div className="fh-form-group">
                  <label className="fh-label" htmlFor="fm-name">
                    Dish Name
                  </label>
                  <input
                    id="fm-name"
                    type="text"
                    className="fh-input"
                    placeholder="Paneer Tikka Masala"
                    value={form.name}
                    onChange={(e) =>
                      setForm((p) => ({ ...p, name: e.target.value }))
                    }
                    required
                  />
                </div>

                <div className="fh-form-group">
                  <label className="fh-label" htmlFor="fm-cat">
                    Category
                  </label>
                  <input
                    id="fm-cat"
                    type="text"
                    className="fh-input"
                    placeholder="Main Course, Biryani, Desserts..."
                    value={form.category}
                    onChange={(e) =>
                      setForm((p) => ({ ...p, category: e.target.value }))
                    }
                    required
                  />
                </div>
              </div>

              <div className="fh-form-row">
                <div className="fh-form-group">
                  <label className="fh-label" htmlFor="fm-price">
                    Price (₹)
                  </label>
                  <input
                    id="fm-price"
                    type="number"
                    min="1"
                    step="0.01"
                    className="fh-input"
                    placeholder="240"
                    value={form.price}
                    onChange={(e) =>
                      setForm((p) => ({ ...p, price: e.target.value }))
                    }
                    required
                  />
                </div>

                <div className="fh-form-group">
                  <label className="fh-label" htmlFor="fm-prep">
                    Prep Time (mins)
                  </label>
                  <input
                    id="fm-prep"
                    type="number"
                    min="1"
                    max="300"
                    className="fh-input"
                    value={form.preparation_time}
                    onChange={(e) =>
                      setForm((p) => ({
                        ...p,
                        preparation_time: e.target.value,
                      }))
                    }
                    required
                  />
                </div>
              </div>

              <div className="fh-form-group">
                <label className="fh-label" htmlFor="fm-desc">
                  Description
                </label>
                <textarea
                  id="fm-desc"
                  rows={2}
                  className="fh-textarea"
                  placeholder="Slow-cooked in a clay tandoor with charred peppers and saffron gravy."
                  value={form.description}
                  onChange={(e) =>
                    setForm((p) => ({ ...p, description: e.target.value }))
                  }
                />
              </div>

              <div
                style={{
                  display: "flex",
                  alignItems: "center",
                  justifyContent: "space-between",
                  gap: 12,
                  marginBottom: 18,
                  flexWrap: "wrap",
                }}
              >
                <label
                  style={{
                    display: "inline-flex",
                    alignItems: "center",
                    gap: 8,
                    fontWeight: 600,
                    fontSize: 14,
                    cursor: "pointer",
                  }}
                >
                  <input
                    type="checkbox"
                    checked={form.is_veg}
                    onChange={(e) =>
                      setForm((p) => ({ ...p, is_veg: e.target.checked }))
                    }
                  />
                  Vegetarian Dish
                </label>

                <label className="fh-btn fh-btn-outline fh-btn-sm">
                  <Icon name="upload" size={14} />
                  {imageFile ? imageFile.name : "Attach Photo (Optional)"}
                  <input
                    type="file"
                    accept="image/jpeg,image/png,image/webp"
                    style={{ display: "none" }}
                    onChange={(e) =>
                      setImageFile(e.target.files?.[0] || null)
                    }
                  />
                </label>
              </div>

              <div style={{ display: "flex", gap: 10 }}>
                <button
                  type="submit"
                  className="fh-btn fh-btn-primary"
                  style={{ flex: 1 }}
                  disabled={saving}
                >
                  {saving
                    ? "Saving Dish..."
                    : editingFood
                      ? "Save Changes"
                      : "Publish Dish"}
                </button>
                <button
                  type="button"
                  className="fh-btn fh-btn-outline"
                  onClick={() => setModalOpen(false)}
                >
                  Cancel
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
